// 11/12/2026 (2.1f): Fish Audio là giọng chính, rồi MiniMax, rồi VieNeu.
// Test giả fetch: không gọi mạng, không ghi vào data/.
const test = require('node:test');
const assert = require('node:assert/strict');

const tts = require('../electron/services/ttsService.cjs');

const SECRET = 'sk-fish-SECRET-123';

function mockFetch(impl) {
  const calls = [];
  const orig = global.fetch;
  global.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    return impl(String(url), opts, calls.length);
  };
  return { calls, restore: () => (global.fetch = orig) };
}

function audioResponse(bytes = Buffer.from([1, 2, 3])) {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    text: async () => ''
  };
}

function errorResponse(status, body = '{"status":0,"message":"nope"}') {
  return { ok: false, status, text: async () => body, arrayBuffer: async () => new ArrayBuffer(0) };
}

const baseCfg = {
  fishApiKey: SECRET,
  fishVoiceId: 'voice-abc',
  fishModel: 's3-pro-free',
  fishSpeed: 1.1
};

test.beforeEach(() => tts._resetTtsState());

// ---- Task 1: gọi Fish đọc một câu ----

test('Fish: gửi đúng địa chỉ, key, model và nội dung', async () => {
  const m = mockFetch(() => audioResponse());
  try {
    await tts.synthesizeFish('[sigh] Em nhớ anh', baseCfg);
  } finally {
    m.restore();
  }
  assert.equal(m.calls.length, 1);
  const { url, opts } = m.calls[0];
  assert.equal(url, 'https://api.fish.audio/v1/tts');
  assert.equal(opts.method, 'POST');
  assert.equal(opts.headers.Authorization, `Bearer ${SECRET}`);
  assert.equal(opts.headers.model, 's3-pro-free');
  assert.equal(opts.headers['Content-Type'], 'application/json');
  const body = JSON.parse(opts.body);
  assert.equal(body.text, '[sigh] Em nhớ anh');
  assert.equal(body.reference_id, 'voice-abc');
  assert.equal(body.format, 'mp3');
  assert.equal(body.latency, 'balanced');
  assert.equal(body.prosody.speed, 1.1);
});

test('Fish: trả về mp3 base64 cùng kiểu với MiniMax', async () => {
  const m = mockFetch(() => audioResponse(Buffer.from([9, 8, 7])));
  let res;
  try {
    res = await tts.synthesizeFish('chào anh', baseCfg);
  } finally {
    m.restore();
  }
  assert.equal(res.ok, true);
  assert.equal(res.mime, 'audio/mpeg');
  assert.equal(res.provider, 'fish');
  assert.equal(res.base64, Buffer.from([9, 8, 7]).toString('base64'));
});

test('Fish: model trống thì dùng s3-pro-free, chưa chọn giọng thì không gửi reference_id', async () => {
  const m = mockFetch(() => audioResponse());
  try {
    await tts.synthesizeFish('chào', { fishApiKey: SECRET });
  } finally {
    m.restore();
  }
  const { opts } = m.calls[0];
  assert.equal(opts.headers.model, 's3-pro-free');
  assert.equal('reference_id' in JSON.parse(opts.body), false);
});

test('Fish: thiếu key thì báo lỗi, không gọi mạng', async () => {
  const m = mockFetch(() => audioResponse());
  try {
    await assert.rejects(() => tts.synthesizeFish('chào', { fishApiKey: '  ' }), /Fish/);
  } finally {
    m.restore();
  }
  assert.equal(m.calls.length, 0);
});

test('Fish: lỗi HTTP kèm mã, không lộ key', async () => {
  for (const status of [401, 402, 429, 503]) {
    const m = mockFetch(() => errorResponse(status, `bad key ${SECRET}`));
    try {
      await assert.rejects(
        () => tts.synthesizeFish('chào', baseCfg),
        (err) => {
          assert.match(err.message, new RegExp(`Fish Audio HTTP ${status}`));
          assert.equal(err.message.includes(SECRET), false);
          assert.equal(err.status, status);
          return true;
        }
      );
    } finally {
      m.restore();
    }
  }
});

test('Fish: chờ quá lâu thì huỷ', async () => {
  const m = mockFetch(
    (_url, opts) =>
      new Promise((_resolve, reject) => {
        opts.signal.addEventListener('abort', () => {
          const e = new Error('aborted');
          e.name = 'AbortError';
          reject(e);
        });
      })
  );
  try {
    await assert.rejects(() => tts.synthesizeFish('chào', baseCfg, null, { timeoutMs: 30 }));
  } finally {
    m.restore();
  }
});

test('Fish: tạm nghỉ lâu khi hết tiền hoặc sai key, nghỉ ngắn khi quá đông', () => {
  const now = 1_000_000;
  tts._fishPause.afterFailure({ status: 402 }, SECRET, now);
  assert.equal(tts._fishPause.isPaused(SECRET, now + 29 * 60_000), true);
  tts._resetTtsState();
  tts._fishPause.afterFailure({ status: 401 }, SECRET, now);
  assert.equal(tts._fishPause.isPaused(SECRET, now + 29 * 60_000), true);
  tts._resetTtsState();
  tts._fishPause.afterFailure({ status: 429 }, SECRET, now);
  assert.equal(tts._fishPause.isPaused(SECRET, now + 30_000), true);
  assert.equal(tts._fishPause.isPaused(SECRET, now + 61_000), false);
  // key khác thì không bị nghỉ theo
  assert.equal(tts._fishPause.isPaused('sk-other', now + 30_000), false);
});

// ---- Task 2: chuỗi ba nguồn Fish → MiniMax → VieNeu ----

const { planTtsChain, synthesizeSpeech, normalizeTtsProvider } = tts;
const all = { ttsAutoFallback: true, fishApiKey: 'f', minimaxApiKey: 'm' };

test('nguồn "fish" được nhận, nguồn lạ vẫn về MiniMax', () => {
  assert.equal(normalizeTtsProvider('fish'), 'fish');
  assert.equal(normalizeTtsProvider('edge'), 'minimax');
});

test('chuỗi: Fish chính, đủ key, bật dự phòng → Fish, MiniMax, VieNeu', () => {
  assert.deepEqual(planTtsChain('fish', all), ['fish', 'minimax', 'vieneu']);
});

test('chuỗi: chưa có key Fish thì nguồn kế làm chính', () => {
  assert.deepEqual(planTtsChain('fish', { ...all, fishApiKey: '' }), ['minimax', 'vieneu']);
  assert.deepEqual(planTtsChain('fish', { ttsAutoFallback: false, fishApiKey: '', minimaxApiKey: 'm' }), ['minimax']);
  assert.deepEqual(planTtsChain('fish', { ttsAutoFallback: true }), ['vieneu']);
});

test('chuỗi: Fish đang nghỉ thì bỏ Fish; tắt dự phòng thì chỉ còn Fish', () => {
  assert.deepEqual(planTtsChain('fish', all, { fishPaused: true }), ['minimax', 'vieneu']);
  assert.deepEqual(planTtsChain('fish', { ...all, ttsAutoFallback: false }), ['fish']);
  assert.deepEqual(planTtsChain('fish', { ...all, ttsAutoFallback: false }, { fishPaused: true }), []);
});

test('chuỗi: MiniMax chính thì giữ cặp MiniMax/VieNeu như 2.1c, Fish đứng cuối', () => {
  assert.deepEqual(planTtsChain('minimax', all), ['minimax', 'vieneu', 'fish']);
  assert.deepEqual(planTtsChain('vieneu', all), ['vieneu', 'fish', 'minimax']);
});

test('MiniMax chính, có key Fish: MiniMax chậm thì VieNeu đọc song song, không chờ Fish', async () => {
  let fishCalls = 0;
  const { deps } = depsOf({
    fish: async () => (fishCalls += 1),
    minimax: () => new Promise((resolve) => setTimeout(() => resolve({ ok: true, base64: 'AA==', provider: 'minimax' }), 300)),
    vieneu: ok('vieneu')
  });
  const res = await synthesizeSpeech('chào anh', { ...all, ttsProvider: 'minimax' }, null, { deps });
  assert.equal(res.provider, 'vieneu');
  assert.equal(res.usedFallback, true);
  assert.equal(fishCalls, 0);
});

test('MiniMax chính: MiniMax và VieNeu cùng hỏng thì Fish đỡ cuối cùng', async () => {
  const { deps } = depsOf({ fish: ok('fish'), minimax: boom(500), vieneu: boom(500) });
  const res = await synthesizeSpeech('chào anh', { ...all, ttsProvider: 'minimax' }, null, { deps });
  assert.equal(res.ok, true);
  assert.equal(res.provider, 'fish');
  assert.equal(res.usedFallback, true);
});

function depsOf(handlers) {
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
      hedgeMs: 5
    }
  };
}
const ok = (provider) => async () => ({ ok: true, mime: 'audio/mpeg', base64: 'AA==', provider });
const boom = (status) => async () => {
  const e = new Error(`HTTP ${status}`);
  e.status = status;
  throw e;
};

test('Fish đọc được thì không gọi MiniMax hay VieNeu', async () => {
  let others = 0;
  const { deps, usage } = depsOf({
    fish: ok('fish'),
    minimax: async () => (others += 1),
    vieneu: async () => (others += 1)
  });
  const res = await synthesizeSpeech('chào anh', { ...all, ttsProvider: 'fish' }, null, { deps });
  assert.equal(res.provider, 'fish');
  assert.equal(res.usedFallback, undefined);
  assert.equal(others, 0);
  assert.deepEqual(usage.calls, ['fish']);
});

test('Fish lỗi thì chuyển sang MiniMax, ghi là dự phòng từ Fish', async () => {
  const { deps, usage } = depsOf({ fish: boom(503), minimax: ok('minimax'), vieneu: ok('vieneu') });
  const res = await synthesizeSpeech('chào anh', { ...all, ttsProvider: 'fish' }, null, { deps });
  assert.equal(res.provider, 'minimax');
  assert.equal(res.usedFallback, true);
  assert.equal(res.fallbackFrom, 'Fish Audio');
  assert.equal(res.fallbackTo, 'MiniMax');
  assert.equal(usage.fallbacks, 1);
});

test('Fish và MiniMax cùng lỗi thì VieNeu đọc', async () => {
  const { deps } = depsOf({ fish: boom(402), minimax: boom(500), vieneu: ok('vieneu') });
  const res = await synthesizeSpeech('chào anh', { ...all, ttsProvider: 'fish' }, null, { deps });
  assert.equal(res.ok, true);
  assert.equal(res.provider, 'vieneu');
  assert.equal(res.usedFallback, true);
});

test('Fish hết tiền thì câu sau bỏ qua Fish luôn', async () => {
  let fishCalls = 0;
  const { deps } = depsOf({
    fish: async () => {
      fishCalls += 1;
      const e = new Error('HTTP 402');
      e.status = 402;
      throw e;
    },
    minimax: ok('minimax'),
    vieneu: ok('vieneu')
  });
  const cfg = { ...all, ttsProvider: 'fish', fishApiKey: 'f-402' };
  await synthesizeSpeech('câu một', cfg, null, { deps });
  const res = await synthesizeSpeech('câu hai', cfg, null, { deps });
  assert.equal(fishCalls, 1);
  assert.equal(res.provider, 'minimax');
});

test('anh nói chen lúc Fish đang đọc thì dừng hẳn, không chuyển nguồn', async () => {
  const ctrl = new AbortController();
  let others = 0;
  const { deps } = depsOf({
    fish: async () => {
      ctrl.abort();
      const e = new Error('aborted');
      e.name = 'AbortError';
      throw e;
    },
    minimax: async () => (others += 1),
    vieneu: async () => (others += 1)
  });
  const res = await synthesizeSpeech('chào anh', { ...all, ttsProvider: 'fish' }, ctrl.signal, { deps });
  assert.equal(res.aborted, true);
  assert.equal(others, 0);
});

test('Live chọn giọng Fish qua providerOverride', async () => {
  const { deps } = depsOf({ fish: ok('fish'), minimax: ok('minimax'), vieneu: ok('vieneu') });
  const res = await synthesizeSpeech('chào', { ...all, ttsProvider: 'minimax' }, null, {
    deps,
    providerOverride: 'fish'
  });
  assert.equal(res.provider, 'fish');
});

// ---- Task 5: tải danh sách giọng Fish ----

function jsonResponse(obj) {
  return { ok: true, status: 200, json: async () => obj, text: async () => JSON.stringify(obj) };
}

test('tải giọng: giọng của anh đứng đầu, rồi giọng tiếng Việt công khai, áp tên gợi nhớ', async () => {
  const m = mockFetch((url) => {
    if (url.includes('self=true')) {
      return jsonResponse({
        total: 2,
        items: [
          { _id: 'mine-1', title: 'Lym clone', state: 'trained', languages: ['vi'], description: '' },
          { _id: 'mine-2', title: 'Đang tập', state: 'training', languages: ['vi'] }
        ]
      });
    }
    return jsonResponse({
      total: 2,
      items: [
        { _id: 'pub-1', title: 'Giọng nữ miền Nam', state: 'trained', languages: ['vi'], task_count: 900 },
        { _id: 'mine-1', title: 'trùng', state: 'trained', languages: ['vi'] }
      ]
    });
  });
  let res;
  try {
    res = await tts.fetchFishVoices({ apiKey: SECRET }, { 'pub-1': 'Chị Nam' });
  } finally {
    m.restore();
  }
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.voices.map((v) => v.id),
    ['mine-1', 'mine-2', 'pub-1']
  );
  assert.equal(res.voices[0].name, 'Lym clone');
  assert.equal(res.voices[0].tag, 'Của bạn');
  assert.match(res.voices[1].desc, /chưa xong|đang/i);
  assert.equal(res.voices[2].name, 'Chị Nam');
  // gọi đúng địa chỉ và có key
  assert.ok(m.calls.every((c) => c.url.startsWith('https://api.fish.audio/model?')));
  assert.ok(m.calls.some((c) => /self=true/.test(c.url) && /page_size=100/.test(c.url)));
  assert.ok(m.calls.some((c) => /language=vi/.test(c.url)));
  assert.ok(m.calls.every((c) => c.opts.headers.Authorization === `Bearer ${SECRET}`));
});

test('tải giọng: chưa có key thì báo, sai key thì báo dễ hiểu, không lộ key', async () => {
  const none = await tts.fetchFishVoices({ apiKey: '' });
  assert.equal(none.ok, false);
  assert.match(none.error, /API Key/);
  const m = mockFetch(() => errorResponse(401, `invalid ${SECRET}`));
  let res;
  try {
    res = await tts.fetchFishVoices({ apiKey: SECRET });
  } finally {
    m.restore();
  }
  assert.equal(res.ok, false);
  assert.match(res.error, /401/);
  assert.equal(res.error.includes(SECRET), false);
});

test('tải giọng: danh sách công khai lỗi thì vẫn trả giọng của anh', async () => {
  const m = mockFetch((url) =>
    url.includes('self=true')
      ? jsonResponse({ total: 1, items: [{ _id: 'mine-1', title: 'Lym', state: 'trained' }] })
      : errorResponse(503)
  );
  let res;
  try {
    res = await tts.fetchFishVoices({ apiKey: SECRET });
  } finally {
    m.restore();
  }
  assert.equal(res.ok, true);
  assert.deepEqual(res.voices.map((v) => v.id), ['mine-1']);
});
