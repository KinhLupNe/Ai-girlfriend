// When Google's models are overloaded or slow, Lym retries once by herself and
// says something he can understand, instead of a raw HTTP error.
const test = require('node:test');
const assert = require('node:assert/strict');
const e = require('../electron/services/llmErrors.cjs');

const REAL = 'LLM gemini-3.5-flash-lite không phản hồi sau 8s | Fallback (gemini-3.1-flash-lite) lỗi: LLM HTTP 503: [{ "error": { "code": 503, "message": "This model is currently experiencing high demand." } }]';

test('phân loại lỗi: quá tải (503, kể cả khi có cả hết giờ), hết giờ, hết hạn mức, mất mạng, key sai, khác', () => {
  assert.equal(e.classifyLlmError(REAL), 'overload');
  assert.equal(e.classifyLlmError('LLM gemini-3.5-flash-lite không phản hồi sau 8s'), 'timeout');
  assert.equal(e.classifyLlmError('LLM HTTP 429: RESOURCE_EXHAUSTED quota exceeded'), 'quota');
  assert.equal(e.classifyLlmError('fetch failed: getaddrinfo ENOTFOUND generativelanguage.googleapis.com'), 'network');
  assert.equal(e.classifyLlmError('LLM HTTP 401: API key not valid'), 'auth');
  assert.equal(e.classifyLlmError('something odd'), 'other');
});

test('chỉ tự thử lại khi quá tải, hết giờ, mất mạng; không thử lại khi hết hạn mức hay key sai', () => {
  assert.deepEqual(['overload', 'timeout', 'network', 'quota', 'auth', 'other'].map(e.shouldRetry), [true, true, true, false, false, false]);
});

test('câu báo lỗi dễ hiểu, không có chữ HTTP hay tên model', () => {
  for (const kind of ['overload', 'timeout', 'quota', 'network', 'auth', 'other']) {
    const msg = e.friendlyLlmError(kind);
    assert.ok(msg.length > 10, kind);
    assert.doesNotMatch(msg, /HTTP|gemini|503|429|LLM/i, kind);
  }
  assert.match(e.friendlyLlmError('overload'), /quá tải/);
  assert.match(e.friendlyLlmError('quota'), /hạn mức|hết lượt/);
});

test('thử lại một lần: lần đầu quá tải, đợi rồi lần hai được thì trả kết quả', async () => {
  let calls = 0;
  const waits = [];
  const out = await e.withOneRetry(async () => {
    calls += 1;
    if (calls === 1) throw new Error(REAL);
    return 'ok';
  }, { delayMs: 5000, sleep: async (ms) => waits.push(ms), canRetry: () => true });
  assert.equal(out, 'ok');
  assert.equal(calls, 2);
  assert.deepEqual(waits, [5000]);
});

test('thử lại một lần: hết hạn mức thì không thử lại; đã ra chữ rồi thì không thử lại; hỏng hai lần thì ném lỗi', async () => {
  let calls = 0;
  await assert.rejects(e.withOneRetry(async () => { calls += 1; throw new Error('LLM HTTP 429 quota'); }, { sleep: async () => {}, canRetry: () => true }));
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(e.withOneRetry(async () => { calls += 1; throw new Error(REAL); }, { sleep: async () => {}, canRetry: () => false }));
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(e.withOneRetry(async () => { calls += 1; throw new Error(REAL); }, { sleep: async () => {}, canRetry: () => true }));
  assert.equal(calls, 2);
});
