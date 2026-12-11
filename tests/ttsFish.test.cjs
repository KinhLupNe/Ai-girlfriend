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
