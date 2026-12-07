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

test('có fallback (kể cả không có router) → không retry primary, chuyển ngay', async () => {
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
  assert.deepEqual(calls, [PRIMARY.model, FALLBACK.model]);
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


test('fallback nhanh: lỗi 500/mạng ở primary → sang fallback ngay, không ngủ chờ', async () => {
  for (const err of [httpError(500, 'boom'), Object.assign(new Error('fetch failed'), {})]) {
    const calls = [];
    const t0 = Date.now();
    const out = await runWithRetryAndFallback({
      primaryTarget: PRIMARY,
      fallbackTarget: FALLBACK,
      maxRetries: 3,
      router: createModelRouter(),
      execute: async (target) => {
        calls.push(target.model);
        if (target === PRIMARY) throw err;
        return 'ok';
      }
    });
    assert.deepEqual(calls, [PRIMARY.model, FALLBACK.model]);
    assert.equal(out.usedFallback, true);
    assert.ok(Date.now() - t0 < 200, 'không có sleep trước khi chuyển');
  }
});

test('không có fallback → vẫn retry primary như cũ', async () => {
  const calls = [];
  const out = await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    maxRetries: 1,
    execute: async (target) => {
      calls.push(target.model);
      if (calls.length === 1) throw httpError(503, 'busy');
      return 'ok';
    }
  });
  assert.deepEqual(calls, [PRIMARY.model, PRIMARY.model]);
  assert.equal(out.value, 'ok');
});

test('primary đã dùng hết RPM trong phút này → bỏ qua, không tốn request bị 429', async () => {
  const router = createModelRouter({ now: fakeClock('2026-12-08T10:00:00Z') });
  for (let i = 0; i < 15; i += 1) router.record(PRIMARY.model);
  const calls = [];
  await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    fallbackTarget: FALLBACK,
    router,
    execute: async (target) => {
      calls.push(target.model);
      return 'ok';
    }
  });
  assert.deepEqual(calls, [FALLBACK.model]);
});

test('primary bị treo (stalled) → sang fallback và primary nghỉ 60s', async () => {
  const now = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now });
  const out = await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    fallbackTarget: FALLBACK,
    router,
    execute: async (target) => {
      if (target === PRIMARY) throw Object.assign(new Error('LLM không phản hồi sau 8s'), { name: 'AbortError', stalled: true });
      return 'ok';
    }
  });
  assert.equal(out.usedFallback, true);
  assert.equal(router.cooldownUntil(PRIMARY.model), Date.parse('2026-12-08T10:01:00Z'));
});

test('createStallWatchdog: không có chunk đầu trong hạn → abort và đánh dấu stalled', async () => {
  const { createStallWatchdog } = require('../electron/services/resilience.cjs');
  const controller = new AbortController();
  const dog = createStallWatchdog({ controller, firstChunkMs: 30, idleMs: 1000 });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(controller.signal.aborted, true);
  assert.equal(dog.stalled, true);
  dog.stop();
});

test('createStallWatchdog: chunk đến đều thì không abort; im quá idleMs thì abort', async () => {
  const { createStallWatchdog } = require('../electron/services/resilience.cjs');
  const controller = new AbortController();
  const dog = createStallWatchdog({ controller, firstChunkMs: 40, idleMs: 40 });
  for (let i = 0; i < 4; i += 1) {
    await new Promise((r) => setTimeout(r, 20));
    dog.touch();
  }
  assert.equal(controller.signal.aborted, false);
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(controller.signal.aborted, true);
  assert.equal(dog.stalled, true);
  dog.stop();
});

test('fallback bị 503 (quá tải tạm thời) → thử lại fallback 1 lần ngay', async () => {
  const calls = [];
  let fbTries = 0;
  const t0 = Date.now();
  const out = await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    fallbackTarget: FALLBACK,
    execute: async (target) => {
      calls.push(target.model);
      if (target === PRIMARY) throw httpError(404, 'not found');
      fbTries += 1;
      if (fbTries === 1) throw httpError(503, 'overloaded');
      return 'ok';
    }
  });
  assert.deepEqual(calls, [PRIMARY.model, FALLBACK.model, FALLBACK.model]);
  assert.equal(out.value, 'ok');
  assert.equal(out.usedFallback, true);
  assert.ok(Date.now() - t0 < 1500, 'không được chờ lâu');
});

test('fallback bị 429 → không thử lại (hết lượt thì thử lại cũng vô ích)', async () => {
  const calls = [];
  await assert.rejects(
    runWithRetryAndFallback({
      primaryTarget: PRIMARY,
      fallbackTarget: FALLBACK,
      execute: async (target) => {
        calls.push(target.model);
        if (target === PRIMARY) throw httpError(404, 'not found');
        throw httpError(429, 'PerMinute');
      }
    }),
    /Fallback/
  );
  assert.deepEqual(calls, [PRIMARY.model, FALLBACK.model]);
});

test('fallback bị treo (watchdog cắt) → thử lại fallback 1 lần', async () => {
  let fbTries = 0;
  const out = await runWithRetryAndFallback({
    primaryTarget: PRIMARY,
    fallbackTarget: FALLBACK,
    execute: async (target) => {
      if (target === PRIMARY) throw httpError(503, 'overloaded');
      fbTries += 1;
      if (fbTries === 1) {
        const err = new Error('LLM fallback không phản hồi sau 8s');
        err.name = 'AbortError';
        err.stalled = true;
        throw err;
      }
      return 'ok';
    }
  });
  assert.equal(fbTries, 2);
  assert.equal(out.value, 'ok');
});

test('snapshot: số lượt, đang nghỉ, hết lượt của từng model', () => {
  const clock = fakeClock('2026-12-08T10:00:00Z');
  const router = createModelRouter({ now: clock });
  router.record('gemini-3.5-flash-lite');
  router.record('gemini-3.5-flash-lite');
  router.markFailure('gemini-3.1-flash-lite', httpError(503, 'overloaded'));
  const snap = router.snapshot();
  const a = snap.find((s) => s.model === 'gemini-3.5-flash-lite');
  const b = snap.find((s) => s.model === 'gemini-3.1-flash-lite');
  assert.equal(a.usedToday, 2);
  assert.equal(a.usedLastMinute, 2);
  assert.equal(a.rpd, 500);
  assert.equal(a.coolingDown, false);
  assert.equal(b.coolingDown, true);
  assert.ok(b.cooldownUntil > clock());
  assert.ok(snap.some((s) => s.model === 'gemma-4-26b-a4b-it'), 'có cả model chưa gọi lần nào');
});

test('bộ đếm và cooldown được lưu xuống file, mở lại app vẫn nhớ', () => {
  const path = require('path');
  const { makeTempDir } = require('./helpers.cjs');
  const storePath = path.join(makeTempDir(), 'router-state.json');
  const clock = fakeClock('2026-12-08T10:00:00Z');
  const r1 = createModelRouter({ now: clock, storePath });
  r1.record('gemini-3.5-flash-lite');
  r1.record('gemini-3.5-flash-lite');
  r1.record('gemini-3.5-flash-lite');
  r1.markFailure('gemini-3.1-flash-lite', httpError(503, 'overloaded'));
  r1.flush();

  clock.advance(10 * 1000);
  const r2 = createModelRouter({ now: clock, storePath });
  const a = r2.snapshot().find((s) => s.model === 'gemini-3.5-flash-lite');
  assert.equal(a.usedToday, 3);
  assert.equal(a.usedLastMinute, 3);
  assert.equal(r2.isCoolingDown('gemini-3.1-flash-lite'), true);
});

test('file trạng thái hỏng hoặc của ngày cũ thì bỏ qua, không lỗi', () => {
  const fs = require('fs');
  const path = require('path');
  const { makeTempDir } = require('./helpers.cjs');
  const storePath = path.join(makeTempDir(), 'router-state.json');
  fs.writeFileSync(storePath, '{hỏng');
  const clock = fakeClock('2026-12-08T10:00:00Z');
  const r1 = createModelRouter({ now: clock, storePath });
  assert.equal(r1.snapshot().find((s) => s.model === 'gemini-3.5-flash-lite').usedToday, 0);
  r1.record('gemini-3.5-flash-lite');
  r1.flush();
  clock.advance(24 * 60 * 60 * 1000);
  const r2 = createModelRouter({ now: clock, storePath });
  assert.equal(r2.snapshot().find((s) => s.model === 'gemini-3.5-flash-lite').usedToday, 0);
});
