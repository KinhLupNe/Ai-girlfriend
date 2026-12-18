// 18/12/2026, anh chốt: bỏ VieNeu. Chỉ còn Fish Audio và MiniMax đỡ nhau; cả hai không
// đọc được thì báo lỗi rõ ràng, không đọc bằng giọng nào khác.
const test = require('node:test');
const assert = require('node:assert/strict');

const tts = require('../electron/services/ttsService.cjs');
const { planTtsChain, synthesizeSpeech, emptyChainError, createTtsErrorGate } = tts;
const { normalizeConfig } = require('../electron/services/configStore.cjs');

function fakeDeps(handlers, extra = {}) {
  const usage = { calls: [], fallbacks: 0 };
  return {
    usage,
    deps: {
      synthesizers: handlers,
      usage: {
        recordTtsUsage: (x) => usage.calls.push(x.provider),
        recordFallback: () => (usage.fallbacks += 1)
      },
      log: () => {},
      ...extra
    }
  };
}
const okAudio = (provider) => async () => ({ ok: true, mime: 'audio/wav', base64: 'AA==', provider });
const cfgOf = (key, extra = {}) => ({ ttsProvider: 'minimax', ttsAutoFallback: true, minimaxApiKey: key, ...extra });

test.beforeEach(() => tts._resetTtsState());

// ---- Cấu hình ----

test('cấu hình mới mặc định đọc bằng MiniMax, có dự phòng, không còn khoá VieNeu', () => {
  const cfg = normalizeConfig({});
  assert.equal(cfg.ttsProvider, 'minimax');
  assert.equal(cfg.ttsAutoFallback, true);
  for (const k of ['vieneuDir', 'vieneuVoice', 'vieneuPort']) assert.equal(k in cfg, false, k);
});

test('cấu hình cũ chọn VieNeu: có key Fish thì sang Fish, không thì MiniMax; "edge" về MiniMax', () => {
  assert.equal(normalizeConfig({ ttsProvider: 'vieneu', fishApiKey: 'f' }).ttsProvider, 'fish');
  assert.equal(normalizeConfig({ ttsProvider: 'vieneu' }).ttsProvider, 'minimax');
  assert.equal(normalizeConfig({ ttsProvider: 'edge' }).ttsProvider, 'minimax');
  assert.equal(normalizeConfig({ ttsProvider: 'minimax' }).ttsProvider, 'minimax');
  const old = normalizeConfig({ vieneuDir: 'D:\\x', vieneuVoice: 'Trúc Ly', vieneuPort: 8765 });
  assert.equal('vieneuDir' in old, false);
});

// ---- Thứ tự nguồn ----

test('chuỗi chỉ có Fish và MiniMax, theo nguồn chính', () => {
  const both = { fishApiKey: 'f', minimaxApiKey: 'm', ttsAutoFallback: true };
  assert.deepEqual(planTtsChain('minimax', both), ['minimax', 'fish']);
  assert.deepEqual(planTtsChain('fish', both), ['fish', 'minimax']);
  assert.deepEqual(planTtsChain('vieneu', both), ['minimax', 'fish']);
  assert.deepEqual(planTtsChain('fish', { ...both, ttsAutoFallback: false }), ['fish']);
  assert.deepEqual(planTtsChain('fish', both, { fishPaused: true }), ['minimax']);
  assert.deepEqual(planTtsChain('fish', { minimaxApiKey: 'm', ttsAutoFallback: false }), ['minimax']);
  assert.deepEqual(planTtsChain('minimax', {}), []);
});

// ---- Đọc ----

test('MiniMax đọc được thì không gọi Fish', async () => {
  let fishCalled = false;
  const { deps, usage } = fakeDeps({
    minimax: okAudio('minimax'),
    fish: async () => {
      fishCalled = true;
      return { ok: true, provider: 'fish' };
    }
  });
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k1', { fishApiKey: 'f' }), null, { deps });
  assert.equal(res.provider, 'minimax');
  assert.equal(fishCalled, false);
  assert.deepEqual(usage.calls, ['minimax']);
});

test('cả Fish và MiniMax cùng hỏng: báo lỗi có tên từng nguồn, không đọc bằng giọng khác', async () => {
  const called = [];
  const boom = (name, msg) => async () => {
    called.push(name);
    throw new Error(msg);
  };
  const { deps } = fakeDeps({
    fish: boom('fish', 'HTTP 500'),
    minimax: boom('minimax', 'HTTP 502'),
    vieneu: okAudio('vieneu')
  });
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k2', { ttsProvider: 'fish', fishApiKey: 'f' }), null, { deps });
  assert.equal(res.ok, false);
  assert.match(res.error, /Fish Audio: HTTP 500/);
  assert.match(res.error, /MiniMax: HTTP 502/);
  assert.deepEqual(called, ['fish', 'minimax']);
});

test('chưa có key nào thì báo rõ phải nhập key ở đâu', async () => {
  const { deps } = fakeDeps({ vieneu: okAudio('vieneu') });
  const res = await synthesizeSpeech('Anh ơi', { ttsProvider: 'minimax', ttsAutoFallback: true }, null, { deps });
  assert.equal(res.ok, false);
  assert.match(res.error, /Chưa có key Fish Audio hay MiniMax/);
  assert.match(emptyChainError({ minimaxApiKey: 'm' }), /tạm nghỉ/);
});

test('MiniMax hết tiền thì nghỉ 10 phút, câu sau báo lỗi ngay không gọi lại', async () => {
  let clock = 5_000_000;
  let minimaxCalls = 0;
  const { deps } = fakeDeps(
    {
      minimax: async () => {
        minimaxCalls += 1;
        throw new Error('MiniMax HTTP 200: insufficient balance');
      }
    },
    { now: () => clock }
  );
  const first = await synthesizeSpeech('Anh ơi', cfgOf('k-bill'), null, { deps });
  assert.match(first.error, /insufficient balance/);
  clock += 2 * 60_000;
  const second = await synthesizeSpeech('Câu sau', cfgOf('k-bill'), null, { deps });
  assert.equal(minimaxCalls, 1);
  assert.equal(second.ok, false);
});

test('anh nói chen lúc đang chờ thì dừng hẳn', async () => {
  const controller = new AbortController();
  const hang = (text, cfg, signal) =>
    new Promise((resolve, reject) => {
      signal?.addEventListener?.('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    });
  const { deps } = fakeDeps({ minimax: hang });
  setTimeout(() => controller.abort(), 30);
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k-abort'), controller.signal, { deps });
  assert.equal(res.aborted, true);
});

test('báo lỗi giọng lên màn hình tối đa một lần mỗi 20 giây', () => {
  const gate = createTtsErrorGate(20_000);
  assert.equal(gate(1_000), true);
  assert.equal(gate(5_000), false);
  assert.equal(gate(20_999), false);
  assert.equal(gate(21_000), true);
});
