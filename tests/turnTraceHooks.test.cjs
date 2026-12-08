// 2.3c: what the chat turn records for the trace window: prompt parts with
// token counts, which model answered (and which failed first, why), and the
// appraisal chain's attempts.
const test = require('node:test');
const assert = require('node:assert/strict');
const { contextSections, describeModelOutcome, shortModel, shortError } = require('../electron/services/turnTrace.cjs');
const { appraiseTurn } = require('../electron/services/appraisalService.cjs');

test('tên model ngắn và lý do lỗi ngắn dễ đọc', () => {
  assert.equal(shortModel('gemini-3.5-flash-lite'), '3.5 Flash Lite');
  assert.equal(shortModel('gemini-3.1-flash-lite'), '3.1 Flash Lite');
  assert.equal(shortModel('gemma-4-26b-a4b-it'), 'Gemma 26B');
  assert.equal(shortModel('gemma-4-31b-it'), 'Gemma 31B');
  assert.equal(shortModel('la-model'), 'la-model');
  assert.equal(shortError('LLM HTTP 503: The model is overloaded'), '503 quá tải');
  assert.equal(shortError('HTTP 429 RESOURCE_EXHAUSTED'), '429 hết lượt');
  assert.equal(shortError('Model không phản hồi sau 8 giây'), 'hết giờ');
  assert.equal(shortError('fetch failed ENOTFOUND'), 'mất mạng');
});

test('ghép ngữ cảnh: chia sáu phần, token từng phần cộng lại bằng tổng', () => {
  const parts = contextSections({
    systemInstruction: 'hệ thống '.repeat(50),
    historyMessages: [
      { role: 'user', content: 'chào em' },
      { role: 'assistant', content: 'anh tới rồi' }
    ],
    situationBlock: '[NHỊP LƯỢT]: ...',
    personaCard: 'thẻ vai',
    safetyBlock: '',
    userContent: '[15:00] chán quá'
  });
  assert.deepEqual(parts.map((p) => p.name), ['hệ thống', 'lịch sử', 'tình huống', 'thẻ vai', 'an toàn', 'câu của anh']);
  assert.ok(parts.every((p) => Number.isFinite(p.tokens) && p.tokens >= 0));
  assert.equal(parts.find((p) => p.name === 'an toàn').tokens, 0);
  assert.match(parts.find((p) => p.name === 'lịch sử').text, /Anh: chào em/);
});

test('model chat: ghi rõ model nào lỗi, vì sao, rồi model nào trả lời', () => {
  const ok = describeModelOutcome({ target: { model: 'gemini-3.5-flash-lite' }, usedFallback: false }, []);
  assert.equal(ok.model, 'gemini-3.5-flash-lite');
  assert.equal(ok.summary, '3.5 Flash Lite');
  const fb = describeModelOutcome({ target: { model: 'gemini-3.1-flash-lite' }, usedFallback: true }, [
    { type: 'fallback', from: 'gemini-3.5-flash-lite', to: 'gemini-3.1-flash-lite', error: 'Model không phản hồi sau 8 giây' }
  ]);
  assert.equal(fb.summary, '3.5 Flash Lite hết giờ → 3.1 Flash Lite');
  const dead = describeModelOutcome(null, [{ type: 'fallback', from: 'gemini-3.5-flash-lite', to: 'gemini-3.1-flash-lite', error: 'HTTP 503' }], new Error('LLM HTTP 503 overloaded'));
  assert.equal(dead.summary, '3.5 Flash Lite 503 quá tải → 3.1 Flash Lite 503 quá tải');
  assert.equal(dead.error, '503 quá tải');
});

test('chấm câu báo lại cho cửa sổ: model nào lỗi vì sao, model nào chấm, nhãn gì', async () => {
  const seen = [];
  await appraiseTurn({
    cfg: {},
    userText: 'chán quá',
    llmCaller: async () => ({ ok: false, reason: 'models_busy', errors: ['gemini-3.1-flash-lite: HTTP 503'] }),
    onTrace: (info) => seen.push(info)
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].appraisal, null);
  assert.deepEqual(seen[0].errors, ['gemini-3.1-flash-lite: HTTP 503']);
  assert.ok(Number.isFinite(seen[0].ms));

  const res = await appraiseTurn({
    cfg: {},
    userText: 'chán quá',
    llmCaller: async () => ({ ok: true, content: '[anh:buon|ru_noi_chuyen]', model: 'gemma-4-26b-a4b-it', errors: ['gemini-3.1-flash-lite: HTTP 503'] }),
    onTrace: (info) => seen.push(info)
  });
  assert.equal(res.appraisal.state, 'buon');
  assert.equal(seen[1].model, 'gemma-4-26b-a4b-it');
  assert.deepEqual(seen[1].errors, ['gemini-3.1-flash-lite: HTTP 503']);
  assert.equal(seen[1].appraisal.cues[0], 'ru_noi_chuyen');
});

test('chấm câu: cửa sổ ghi lỗi cũng không làm hỏng kết quả chấm', async () => {
  const res = await appraiseTurn({
    cfg: {},
    userText: 'chán quá',
    llmCaller: async () => ({ ok: true, content: '[anh:vui|]', model: 'gemini-3.1-flash-lite' }),
    onTrace: () => {
      throw new Error('cửa sổ đóng');
    }
  });
  assert.equal(res.appraisal.state, 'vui');
});
