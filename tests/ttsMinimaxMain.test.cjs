// 09/12/2026, anh chốt: MiniMax là giọng chính (cứng); MiniMax hỏng hay chậm thì
// chuyển sang VieNeu ngay cho mượt, không để Lym im lâu.
const test = require('node:test');
const assert = require('node:assert/strict');

const tts = require('../electron/services/ttsService.cjs');
const { planTtsChain, synthesizeSpeech } = tts;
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
const cfgOf = (key) => ({ ttsProvider: 'minimax', ttsAutoFallback: true, minimaxApiKey: key });

test.beforeEach(() => tts._resetTtsState());

// ---- Cấu hình: MiniMax là giọng chính ----

test('cấu hình mới mặc định đọc bằng MiniMax, VieNeu là dự phòng', () => {
  const cfg = normalizeConfig({});
  assert.equal(cfg.ttsProvider, 'minimax');
  assert.equal(cfg.ttsAutoFallback, true);
});

test('cấu hình đang để MiniMax thì giữ MiniMax, không tự đổi sang VieNeu', () => {
  assert.equal(normalizeConfig({ ttsProvider: 'minimax' }).ttsProvider, 'minimax');
  assert.equal(normalizeConfig({ ttsProvider: 'minimax', ttsVieneuMigrated: true }).ttsProvider, 'minimax');
});

test('nguồn cũ "edge" hoặc lạ về MiniMax; chọn hẳn VieNeu thì vẫn giữ', () => {
  assert.equal(normalizeConfig({ ttsProvider: 'edge' }).ttsProvider, 'minimax');
  assert.equal(normalizeConfig({ ttsProvider: '' }).ttsProvider, 'minimax');
  assert.equal(normalizeConfig({ ttsProvider: 'vieneu' }).ttsProvider, 'vieneu');
});

test('thứ tự nguồn: nguồn lạ coi là MiniMax, VieNeu dự phòng', () => {
  const cfg = { ttsAutoFallback: true, minimaxApiKey: 'k' };
  assert.deepEqual(planTtsChain('edge', cfg), ['minimax', 'vieneu']);
  assert.deepEqual(planTtsChain('', cfg), ['minimax', 'vieneu']);
});

// ---- Mượt: MiniMax hỏng hay chậm thì sang VieNeu ngay ----

test('MiniMax trả lời nhanh thì dùng MiniMax, không gọi VieNeu', async () => {
  let vieneuCalled = false;
  const { deps } = fakeDeps(
    {
      minimax: okAudio('minimax'),
      vieneu: async () => {
        vieneuCalled = true;
        return { ok: true, provider: 'vieneu' };
      }
    },
    { hedgeMs: 50 }
  );
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k-fast'), null, { deps });
  assert.equal(res.provider, 'minimax');
  assert.equal(res.usedFallback, undefined);
  assert.equal(vieneuCalled, false);
});

test('MiniMax chậm quá ngưỡng thì đọc luôn bằng VieNeu, huỷ yêu cầu MiniMax', async () => {
  let minimaxAborted = false;
  const { deps, usage } = fakeDeps(
    {
      minimax: (text, cfg, signal) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => {
            minimaxAborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
      vieneu: okAudio('vieneu')
    },
    { hedgeMs: 20 }
  );
  const started = Date.now();
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k-slow'), null, { deps });
  assert.equal(res.ok, true);
  assert.equal(res.provider, 'vieneu');
  assert.equal(res.usedFallback, true);
  assert.ok(Date.now() - started < 1000, 'không chờ MiniMax tới lúc hết hạn');
  assert.equal(minimaxAborted, true);
  assert.equal(usage.fallbacks, 1);
});

test('MiniMax hỏng một lần thì các câu sau một lúc đọc thẳng VieNeu, không thử lại MiniMax mỗi câu', async () => {
  let minimaxCalls = 0;
  let clock = 1_000_000;
  const { deps } = fakeDeps(
    {
      minimax: async () => {
        minimaxCalls += 1;
        throw new Error('MiniMax HTTP 503: busy');
      },
      vieneu: okAudio('vieneu')
    },
    { hedgeMs: 50, now: () => clock }
  );
  const first = await synthesizeSpeech('Câu một', cfgOf('k-down'), null, { deps });
  assert.equal(first.provider, 'vieneu');
  assert.equal(first.usedFallback, true);
  const second = await synthesizeSpeech('Câu hai', cfgOf('k-down'), null, { deps });
  assert.equal(second.provider, 'vieneu');
  assert.equal(minimaxCalls, 1, 'câu hai không gọi lại MiniMax');

  clock += 61_000; // hết thời gian nghỉ thì thử lại MiniMax
  await synthesizeSpeech('Câu ba', cfgOf('k-down'), null, { deps });
  assert.equal(minimaxCalls, 2);
});

const hangMinimax = (counter) => (text, cfg, signal) => {
  counter.n += 1;
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });
};

test('MiniMax chậm một câu thì câu đó đọc VieNeu, câu sau vẫn thử MiniMax', async () => {
  const counter = { n: 0 };
  const { deps } = fakeDeps({ minimax: hangMinimax(counter), vieneu: okAudio('vieneu') }, { hedgeMs: 20 });
  const first = await synthesizeSpeech('Câu một', cfgOf('k-slow2'), null, { deps });
  assert.equal(first.provider, 'vieneu');
  await synthesizeSpeech('Câu hai', cfgOf('k-slow2'), null, { deps });
  assert.equal(counter.n, 2, 'một câu chậm chưa đủ để nghỉ MiniMax');
});

test('MiniMax chậm hai câu liền thì nghỉ MiniMax, câu thứ ba đọc thẳng VieNeu', async () => {
  const counter = { n: 0 };
  const { deps } = fakeDeps({ minimax: hangMinimax(counter), vieneu: okAudio('vieneu') }, { hedgeMs: 20 });
  await synthesizeSpeech('Câu một', cfgOf('k-slow3'), null, { deps });
  await synthesizeSpeech('Câu hai', cfgOf('k-slow3'), null, { deps });
  const third = await synthesizeSpeech('Câu ba', cfgOf('k-slow3'), null, { deps });
  assert.equal(third.provider, 'vieneu');
  assert.equal(counter.n, 2);
});

test('câu dài thì chờ MiniMax lâu hơn trước khi đọc song song, tối đa 5 giây', () => {
  assert.equal(tts.hedgeDelayFor('Anh ơi'), 2500);
  assert.ok(tts.hedgeDelayFor('a'.repeat(120)) > 2500);
  assert.equal(tts.hedgeDelayFor('a'.repeat(2000)), 5000);
});

test('cả hai cùng hỏng: lỗi ghi đúng tên từng giọng; MiniMax hết tiền thì nghỉ 10 phút', async () => {
  let clock = 5_000_000;
  let minimaxCalls = 0;
  const { deps } = fakeDeps(
    {
      minimax: async () => {
        minimaxCalls += 1;
        await new Promise((r) => setTimeout(r, 40));
        throw new Error('MiniMax HTTP 200: insufficient balance');
      },
      vieneu: async () => {
        throw new Error('VieNeu chưa sẵn sàng');
      }
    },
    { hedgeMs: 10, now: () => clock }
  );
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k-bill'), null, { deps });
  assert.equal(res.ok, false);
  assert.match(res.error, /MiniMax: .*insufficient balance/);
  assert.match(res.error, /VieNeu: .*chưa sẵn sàng/);
  clock += 2 * 60_000;
  await synthesizeSpeech('Câu sau', cfgOf('k-bill'), null, { deps });
  assert.equal(minimaxCalls, 1, 'hết tiền thì 2 phút sau vẫn chưa gọi lại MiniMax');
});

test('MiniMax hết tiền sau khi VieNeu đã đọc thay: vẫn nghỉ 10 phút', async () => {
  let clock = 7_000_000;
  let minimaxCalls = 0;
  const { deps } = fakeDeps(
    {
      minimax: async () => {
        minimaxCalls += 1;
        await new Promise((r) => setTimeout(r, 30));
        throw new Error('insufficient balance');
      },
      vieneu: okAudio('vieneu')
    },
    { hedgeMs: 5, now: () => clock }
  );
  // VieNeu thắng trước; MiniMax báo hết tiền sau đó.
  await synthesizeSpeech('Câu một', cfgOf('k-bill2'), null, { deps });
  await new Promise((r) => setTimeout(r, 60));
  clock += 2 * 60_000;
  await synthesizeSpeech('Câu hai', cfgOf('k-bill2'), null, { deps });
  assert.equal(minimaxCalls, 1);
});

test('tắt dự phòng: MiniMax lỗi một lần thì câu sau vẫn thử MiniMax, không im cả phút', async () => {
  let minimaxCalls = 0;
  const { deps } = fakeDeps(
    {
      minimax: async () => {
        minimaxCalls += 1;
        if (minimaxCalls === 1) throw new Error('MiniMax HTTP 503: busy');
        return { ok: true, provider: 'minimax' };
      }
    },
    { hedgeMs: 10 }
  );
  const cfg = { ttsProvider: 'minimax', ttsAutoFallback: false, minimaxApiKey: 'k-nofb2' };
  await synthesizeSpeech('Câu một', cfg, null, { deps });
  const second = await synthesizeSpeech('Câu hai', cfg, null, { deps });
  assert.equal(second.provider, 'minimax');
  assert.equal(minimaxCalls, 2);
});

test('nói chen lúc đang chờ bên còn lại (nguồn không nghe lệnh huỷ) vẫn dừng ngay', async () => {
  const controller = new AbortController();
  const slowIgnore = () => new Promise((r) => setTimeout(() => r({ ok: true, provider: 'minimax' }), 400));
  const { deps } = fakeDeps(
    {
      minimax: slowIgnore,
      vieneu: async () => {
        controller.abort();
        throw new Error('VieNeu lỗi');
      }
    },
    { hedgeMs: 5 }
  );
  const started = Date.now();
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k-abort3'), controller.signal, { deps });
  assert.equal(res.aborted, true);
  assert.ok(Date.now() - started < 200);
});

test('tắt dự phòng thì không đọc song song VieNeu, chỉ chờ MiniMax', async () => {
  let vieneuCalled = false;
  const { deps } = fakeDeps(
    {
      minimax: async () => {
        await new Promise((r) => setTimeout(r, 60));
        return { ok: true, provider: 'minimax' };
      },
      vieneu: async () => {
        vieneuCalled = true;
        return { ok: true, provider: 'vieneu' };
      }
    },
    { hedgeMs: 10 }
  );
  const res = await synthesizeSpeech(
    'Anh ơi',
    { ttsProvider: 'minimax', ttsAutoFallback: false, minimaxApiKey: 'k-nofb' },
    null,
    { deps }
  );
  assert.equal(res.provider, 'minimax');
  assert.equal(vieneuCalled, false);
});

test('anh nói chen lúc đang chờ cả hai thì dừng hẳn', async () => {
  const controller = new AbortController();
  const hang = (text, cfg, signal) =>
    new Promise((resolve, reject) => {
      signal?.addEventListener?.('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    });
  const { deps } = fakeDeps({ minimax: hang, vieneu: hang }, { hedgeMs: 10 });
  setTimeout(() => controller.abort(), 40);
  const res = await synthesizeSpeech('Anh ơi', cfgOf('k-abort2'), controller.signal, { deps });
  assert.equal(res.aborted, true);
});
