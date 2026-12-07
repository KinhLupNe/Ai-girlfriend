const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createModelRouter,
  nextPacificMidnight
} = require('../electron/services/modelRouter.cjs');
const { runWithRetryAndFallback } = require('../electron/services/resilience.cjs');

function fakeClock(startIso) {
  let t = Date.parse(startIso);
  const now = () => t;
  now.advance = (ms) => {
    t += ms;
  };
  return now;
}

function httpError(status, message = '') {
  const err = new Error(`HTTP ${status}: ${message}`);
  err.status = status;
  return err;
}

test('canUseForBackground chừa 3 suất RPM', () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z') });
  for (let i = 0; i < 11; i += 1) router.record('gemini-3.1-flash-lite');
  assert.equal(router.canUseForBackground('gemini-3.1-flash-lite'), true);
  router.record('gemini-3.1-flash-lite');
  assert.equal(router.usedInLastMinute('gemini-3.1-flash-lite'), 12);
  assert.equal(router.canUseForBackground('gemini-3.1-flash-lite'), false);
});

test('request cũ hơn 60s không còn tính vào RPM', () => {
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now });
  for (let i = 0; i < 12; i += 1) router.record('gemini-3.1-flash-lite');
  now.advance(61000);
  assert.equal(router.usedInLastMinute('gemini-3.1-flash-lite'), 0);
  assert.equal(router.canUseForBackground('gemini-3.1-flash-lite'), true);
});

test('503 → cooldown 60s rồi hết', () => {
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now });
  router.markFailure('gemma-4-31b-it', httpError(503, 'high demand'));
  assert.equal(router.isCoolingDown('gemma-4-31b-it'), true);
  assert.equal(router.canUseForBackground('gemma-4-31b-it'), false);
  now.advance(60001);
  assert.equal(router.isCoolingDown('gemma-4-31b-it'), false);
});

test('429 theo phút → cooldown 60s', () => {
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now });
  router.markFailure('gemini-3.5-flash-lite', httpError(429, 'quotaId GenerateRequestsPerMinutePerProjectPerModel-FreeTier'));
  assert.equal(router.cooldownUntil('gemini-3.5-flash-lite'), Date.parse('2026-12-08T10:01:00Z'));
});

test('429 quota ngày → cooldown tới 0h Pacific', () => {
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now });
  router.markFailure('gemini-3.5-flash-lite', httpError(429, 'quotaId GenerateRequestsPerDayPerProjectPerModel-FreeTier'));
  assert.equal(router.cooldownUntil('gemini-3.5-flash-lite'), Date.parse('2026-12-09T08:00:00Z'));
});

test('429 khi bộ đếm ngày đã chạm RPD → cooldown tới 0h Pacific', () => {
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now, limits: { 'tiny-model': { rpm: 100, rpd: 2 } } });
  router.record('tiny-model');
  router.record('tiny-model');
  router.markFailure('tiny-model', httpError(429, 'You exceeded your current quota'));
  assert.equal(router.cooldownUntil('tiny-model'), Date.parse('2026-12-09T08:00:00Z'));
});

test('lỗi khác 429/503 không gây cooldown', () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z') });
  router.markFailure('gemma-4-31b-it', httpError(400, 'bad request'));
  assert.equal(router.isCoolingDown('gemma-4-31b-it'), false);
});

test('model không có trong bảng giới hạn thì không bị chặn theo RPM', () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z') });
  for (let i = 0; i < 100; i += 1) router.record('some-unknown-model');
  assert.equal(router.canUseForBackground('some-unknown-model'), true);
});

test('tên model có tiền tố models/ hoặc google/ vẫn khớp bảng', () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z') });
  for (let i = 0; i < 12; i += 1) router.record('models/gemini-3.1-flash-lite');
  assert.equal(router.canUseForBackground('google/gemini-3.1-flash-lite'), false);
});

test('nextPacificMidnight giờ mùa đông', () => {
  assert.equal(
    nextPacificMidnight(Date.parse('2026-12-08T10:00:00Z')),
    Date.parse('2026-12-09T08:00:00Z')
  );
});

test('nextPacificMidnight đúng cả giờ mùa hè', () => {
  assert.equal(
    nextPacificMidnight(Date.parse('2026-07-01T10:00:00Z')),
    Date.parse('2026-07-02T07:00:00Z')
  );
});

const PRIMARY = { model: 'gemini-3.5-flash-lite', label: 'primary' };
const FALLBACK = { model: 'gemini-3.1-flash-lite', label: 'fallback' };

test('model đang cooldown bị bỏ qua', async () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z') });
  router.markFailure(PRIMARY.model, httpError(429, 'PerDay'));
  const calls = [];
  const out = await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    fallbackTarget: FALLBACK,
    maxRetries: 1,
    router,
    execute: async (target) => {
      calls.push(target.model);
      return 'ok';
    }
  });
  assert.deepEqual(calls, [FALLBACK.model]);
  assert.equal(out.usedFallback, true);
});

test('429 có fallback → không retry primary', async () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z') });
  const calls = [];
  const out = await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    fallbackTarget: FALLBACK,
    maxRetries: 1,
    router,
    execute: async (target) => {
      calls.push(target.model);
      if (target === PRIMARY) throw httpError(429, 'PerMinute');
      return 'ok';
    }
  });
  assert.deepEqual(calls, [PRIMARY.model, FALLBACK.model]);
  assert.equal(out.value, 'ok');
  assert.equal(router.isCoolingDown(PRIMARY.model), true);
  assert.equal(router.usedInLastMinute(PRIMARY.model), 1);
  assert.equal(router.usedInLastMinute(FALLBACK.model), 1);
});

test('không truyền router → hành vi cũ (retry primary)', async () => {
  const calls = [];
  const out = await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    fallbackTarget: FALLBACK,
    maxRetries: 1,
    execute: async (target) => {
      calls.push(target.model);
      if (target === PRIMARY) throw httpError(429, 'PerMinute');
      return 'ok';
    }
  });
  assert.deepEqual(calls, [PRIMARY.model, PRIMARY.model, FALLBACK.model]);
  assert.equal(out.value, 'ok');
});

test('buildHttpError: dấu PerDay nằm sau ký tự 240 vẫn nhận ra quota ngày', () => {
  const { buildHttpError } = require('../electron/services/modelRouter.cjs');
  const body = JSON.stringify({
    error: {
      code: 429,
      message: 'You exceeded your current quota, please check your plan and billing details. '.repeat(6),
      details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }]
    }
  });
  const err = buildHttpError('LLM', 429, body, 240);
  assert.ok(err.message.length < 300, 'message vẫn được cắt ngắn');
  assert.equal(err.status, 429);
  assert.equal(err.dailyQuota, true);
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now });
  router.markFailure('gemini-3.5-flash-lite', err);
  assert.equal(router.cooldownUntil('gemini-3.5-flash-lite'), Date.parse('2026-12-09T08:00:00Z'));
});

test('buildHttpError: retryDelay của Gemini dùng làm thời gian cooldown theo phút', () => {
  const { buildHttpError } = require('../electron/services/modelRouter.cjs');
  const body = JSON.stringify({ error: { code: 429, message: 'x', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '34s' }] } });
  const err = buildHttpError('LLM', 429, body, 240);
  assert.equal(err.dailyQuota, false);
  assert.equal(err.retryAfterMs, 34000);
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now });
  router.markFailure('gemini-3.5-flash-lite', err);
  assert.equal(router.cooldownUntil('gemini-3.5-flash-lite'), Date.parse('2026-12-08T10:00:34Z'));
});

test('canUseForBackground chừa 10% RPD cho chat', () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z'), limits: { m: { rpm: 1000, rpd: 100 } } });
  for (let i = 0; i < 89; i += 1) router.record('m');
  assert.equal(router.canUseForBackground('m'), true);
  router.record('m');
  assert.equal(router.canUseForBackground('m'), false);
});
