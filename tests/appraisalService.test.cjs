// Reading his line moves off the chat model (stage 2.2I, addendum 2): its own
// model chain (3.1 → Gemma) running in parallel with the chat turn.
const test = require('node:test');
const assert = require('node:assert/strict');
const a = require('../electron/services/appraisalService.cjs');
const { callMemoryLlm } = require('../electron/services/memoryLlm.cjs');

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai';

test('chuỗi chấm câu: 3.1 → Gemma trước, model chat chỉ đứng cuối làm chỗ dựa (gọi riêng một lần, khi cả chuỗi bận)', () => {
  assert.deepEqual(a.resolveAppraisalChain({ llmBaseUrl: GEMINI, llmModel: 'gemini-3.5-flash-lite' }), [
    'gemini-3.1-flash-lite',
    'gemma-4-26b-a4b-it',
    'gemma-4-31b-it',
    'gemini-3.5-flash-lite'
  ]);
  assert.deepEqual(a.resolveAppraisalChain({ llmBaseUrl: GEMINI, llmModel: 'gemini-3.1-flash-lite' }), ['gemma-4-26b-a4b-it', 'gemma-4-31b-it', 'gemini-3.1-flash-lite']);
  assert.deepEqual(a.resolveAppraisalChain({ llmBaseUrl: GEMINI, llmModel: 'x', appraisalModelChain: ['m1', 'x', 'm2'] }), ['m1', 'm2', 'x']);
  assert.deepEqual(a.resolveAppraisalChain({ llmBaseUrl: GEMINI, llmModel: '' }), ['gemini-3.1-flash-lite', 'gemma-4-26b-a4b-it', 'gemma-4-31b-it']);
});

test('lời nhờ chấm: có câu vừa rồi của anh, vài lượt trước để hiểu ngữ cảnh, luật chấm và ví dụ rủ nói chuyện', () => {
  const msgs = a.buildAppraisalMessages({
    userText: 'chán quá em nói chuyện với anh đi',
    history: [
      { role: 'user', content: 'anh về rồi' },
      { role: 'assistant', content: 'Anh về rồi à, hôm nay thế nào?' }
    ]
  });
  const all = msgs.map((m) => m.content).join('\n');
  assert.match(all, /chán quá em nói chuyện với anh đi/);
  assert.match(all, /Anh về rồi à/);
  assert.match(all, /\[anh:/);
  assert.match(all, /ru_noi_chuyen/);
  assert.match(all, /chán quá/);
});

test('chấm câu: đọc ra nhãn từ câu trả lời của model; model lỗi hết hay trả rác thì null', async () => {
  const ok = await a.appraiseTurn({ cfg: {}, userText: 'chán quá', llmCaller: async () => ({ ok: true, content: '[anh:buon|ru_noi_chuyen]', model: 'gemini-3.1-flash-lite' }) });
  assert.deepEqual(ok.appraisal, { state: 'buon', cues: ['ru_noi_chuyen'] });
  assert.equal(ok.model, 'gemini-3.1-flash-lite');
  assert.equal(await a.appraiseTurn({ cfg: {}, userText: 'x', llmCaller: async () => ({ ok: false, reason: 'models_busy' }) }), null);
  assert.equal(await a.appraiseTurn({ cfg: {}, userText: 'x', llmCaller: async () => ({ ok: true, content: 'không có nhãn' }) }), null);
  assert.equal(await a.appraiseTurn({ cfg: {}, userText: '   ', llmCaller: async () => { throw new Error('không được gọi'); } }), null);
});

test('callMemoryLlm nhận chuỗi model riêng (cho việc chấm câu)', async () => {
  const called = [];
  const fetchImpl = async (_url, opts) => {
    called.push(JSON.parse(opts.body).model);
    return { ok: true, json: async () => ({ choices: [{ message: { content: '[anh:vui|]' } }] }) };
  };
  const res = await callMemoryLlm({
    cfg: { llmApiKey: 'k', llmBaseUrl: GEMINI, llmModel: 'gemini-3.5-flash-lite' },
    messages: [{ role: 'user', content: 'x' }],
    chain: ['gemma-4-26b-a4b-it'],
    router: null,
    fetchImpl,
    recordUsage: () => {}
  });
  assert.equal(res.ok, true);
  assert.deepEqual(called, ['gemma-4-26b-a4b-it']);
});

test('đợi kết quả chấm có giới hạn: kịp thì lấy, không kịp thì null (không giữ câu trả lời)', async () => {
  assert.deepEqual(await a.waitForAppraisal(Promise.resolve({ appraisal: { state: 'vui', cues: [] } }), 50), { state: 'vui', cues: [] });
  assert.equal(await a.waitForAppraisal(new Promise(() => {}), 20), null);
  assert.equal(await a.waitForAppraisal(Promise.reject(new Error('x')), 20), null);
  assert.equal(await a.waitForAppraisal(null, 20), null);
});

test('nhãn cho lượt chat: nhãn trong câu trả lời (nếu model chat lỡ ghi) ưu tiên; không có thì đợi luồng chấm; lượt chào thì không có', async () => {
  const { appraisalForTurn } = require('../electron/services/appraisalService.cjs');
  const fromChain = { state: 'buon', cues: ['ru_noi_chuyen'], params: {} };
  const inReply = { state: 'vui', cues: [], params: {} };
  const ready = Promise.resolve({ appraisal: fromChain, model: 'gemini-3.1-flash-lite' });
  assert.deepEqual(await appraisalForTurn({ parsedAppraisal: inReply, appraisalPromise: ready, waitMs: 50 }), { appraisal: inReply, pending: false });
  assert.deepEqual(await appraisalForTurn({ parsedAppraisal: null, appraisalPromise: ready, waitMs: 50 }), { appraisal: fromChain, pending: false });
  const slow = new Promise(() => {});
  assert.deepEqual(await appraisalForTurn({ parsedAppraisal: null, appraisalPromise: slow, waitMs: 20 }), { appraisal: null, pending: true });
  assert.deepEqual(await appraisalForTurn({ parsedAppraisal: null, appraisalPromise: null, waitMs: 20 }), { appraisal: null, pending: false });
  assert.deepEqual(await appraisalForTurn({ isGreeting: true, parsedAppraisal: inReply, appraisalPromise: ready, waitMs: 20 }), { appraisal: null, pending: false });
});

test('nhãn về muộn: khủng hoảng thì hiện thẻ (nếu lượt đó chưa hiện); trạng thái thì ghi cho lượt sau', () => {
  const { lateAppraisalEffects } = require('../electron/services/appraisalService.cjs');
  const crisis = { state: 'khung_hoang', cues: [], params: {} };
  assert.deepEqual(lateAppraisalEffects({ appraisal: crisis, crisisShown: false }), { cardNow: true, state: 'khung_hoang' });
  assert.deepEqual(lateAppraisalEffects({ appraisal: crisis, crisisShown: true }), { cardNow: false, state: 'khung_hoang' });
  assert.deepEqual(lateAppraisalEffects({ appraisal: { state: 'buon', cues: ['ru_noi_chuyen'], params: {} } }), { cardNow: false, state: 'buon' });
  assert.deepEqual(lateAppraisalEffects({ appraisal: null }), { cardNow: false, state: '' });
});

test('cuối lượt chat không chờ luồng chấm: đã xong thì dùng ngay, chưa xong thì để main áp dụng khi về (không làm trễ câu cuối của Lym)', async () => {
  const { appraisalForTurn } = require('../electron/services/appraisalService.cjs');
  assert.equal(require('../electron/services/llmService.cjs').APPRAISAL_WAIT_MS, 0);
  const done = { state: 'vui', cues: [], params: {} };
  assert.deepEqual(await appraisalForTurn({ appraisalPromise: Promise.resolve({ appraisal: done }), waitMs: 0 }), { appraisal: done, pending: false });
  const t0 = Date.now();
  assert.deepEqual(await appraisalForTurn({ appraisalPromise: new Promise(() => {}), waitMs: 0 }), { appraisal: null, pending: true });
  assert.ok(Date.now() - t0 < 100);
});
