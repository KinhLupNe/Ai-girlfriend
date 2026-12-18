// 2.2M: Gemini Decision 1 decides "does he ask for a job, which one" in
// parallel with her reply (ý số 8). Never throws; off or failing → null.
const test = require('node:test');
const assert = require('node:assert/strict');
const ds = require('../electron/services/decisionService.cjs');

const answers = (asks, choice, conf = 0.95) => ({
  asks_action: { type: 'noul', noul: asks, confidence: Math.max(asks, 1 - asks) },
  which_tool: { type: 'choice', choice, confidence: conf, probabilities: { [choice]: conf } }
});

test('đọc kết quả: nhờ YouTube; không nhờ; nói nhờ nhưng không rõ việc gì thì coi như không nhờ', () => {
  assert.deepEqual(ds.parseActionDecision(answers(0.98, 'youtube')), { asks: true, family: 'youtube', confidence: 0.98 });
  assert.deepEqual(ds.parseActionDecision(answers(0.08, 'none')), { asks: false, family: 'none', confidence: 0.92 });
  assert.equal(ds.parseActionDecision(answers(0.9, 'none')).asks, false);
  assert.equal(ds.parseActionDecision(null), null);
  assert.equal(ds.ASK_THRESHOLD, 0.5);
});

test('nhóm công cụ theo việc; PowerShell không nằm trong nhóm nào', () => {
  assert.deepEqual(ds.TOOL_FAMILIES.youtube, ['youtube_action', 'media_control']);
  assert.ok(ds.TOOL_FAMILIES.web.includes('web_search'));
  assert.ok(ds.TOOL_FAMILIES.message.includes('zalo_action'));
  assert.ok(!Object.values(ds.TOOL_FAMILIES).flat().includes('run_powershell'));
});

test('đầu vào: 4 lượt gần nhất rồi câu cuối của anh', () => {
  const history = [1, 2, 3, 4, 5, 6].map((i) => ({ role: i % 2 ? 'user' : 'assistant', content: `c${i}` }));
  const input = ds.buildDecisionInput({ history, userText: 'bật nhạc đi' });
  assert.doesNotMatch(input, /c1|c2/);
  assert.match(input, /c3[\s\S]*c6/);
  assert.match(input, /Anh \(câu cuối\): bật nhạc đi$/);
});

test('gọi Decision: đúng địa chỉ, đúng model; trả kết quả kèm thời gian', async () => {
  let seen = null;
  const fetchImpl = async (url, opts) => {
    seen = { url, body: JSON.parse(opts.body), key: opts.headers['x-goog-api-key'] };
    return { ok: true, status: 200, json: async () => ({ answers: answers(0.97, 'youtube') }) };
  };
  const r = await ds.decideAction({ cfg: { llmApiKey: 'k-test', llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' }, history: [], userText: 'bật nhạc đi', fetchImpl });
  assert.match(seen.url, /\/v1beta\/decisions$/);
  assert.equal(seen.body.model, 'gemini-decision-1');
  assert.deepEqual(Object.keys(seen.body.questions), ['asks_action', 'which_tool']);
  assert.equal(seen.key, 'k-test');
  assert.equal(r.asks, true);
  assert.equal(r.family, 'youtube');
  assert.ok(Number.isFinite(r.ms));
});

test('lỗi 503, quá giờ, JSON hỏng, tắt trong Cài đặt, không có key hay câu trống: trả null, không ném lỗi', async () => {
  const cfg = { llmApiKey: 'k', llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' };
  assert.equal(await ds.decideAction({ cfg, userText: 'x', fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }) }), null);
  assert.equal(await ds.decideAction({ cfg, userText: 'x', fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('hỏng'); } }) }), null);
  assert.equal(await ds.decideAction({ cfg, userText: 'x', timeoutMs: 20, fetchImpl: () => new Promise(() => {}) }), null);
  let called = false;
  const spy = async () => ((called = true), { ok: true, json: async () => ({}) });
  assert.equal(await ds.decideAction({ cfg: { ...cfg, actionDecisionEnabled: false }, userText: 'x', fetchImpl: spy }), null);
  assert.equal(await ds.decideAction({ cfg: { llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' }, userText: 'x', fetchImpl: spy }), null);
  assert.equal(await ds.decideAction({ cfg, userText: '   ', fetchImpl: spy }), null);
  assert.equal(called, false);
});

test('rà soát 5: chỉ gọi Decision khi đang dùng Gemini (không gửi key OpenRouter sang Google)', async () => {
  let called = false;
  const spy = async () => ((called = true), { ok: true, json: async () => ({}) });
  assert.equal(await ds.decideAction({ cfg: { llmApiKey: 'sk-or-x', llmBaseUrl: 'https://openrouter.ai/api/v1' }, userText: 'bật nhạc', fetchImpl: spy }), null);
  assert.equal(called, false);
});

test('rà soát 10: mỗi lần gọi Decision được đếm vào bộ định tuyến', async () => {
  const recorded = [];
  await ds.decideAction({
    cfg: { llmApiKey: 'k', llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' },
    userText: 'bật nhạc',
    router: { record: (m) => recorded.push(m) },
    fetchImpl: async () => ({ ok: true, json: async () => ({ answers: { asks_action: { noul: 0.9 }, which_tool: { choice: 'youtube' } } }) })
  });
  assert.deepEqual(recorded, ['gemini-decision-1']);
});

// ---- 2.3g: câu hỏi "câu này có nói về thứ trên màn hình không" ----

const GEMINI = { llmApiKey: 'k', llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' };
const withScreen = (p) => ({ ...answers(0.05, 'none'), about_screen: { type: 'noul', noul: p, confidence: Math.max(p, 1 - p) } });

test('2.3g: mắt bật thì hỏi thêm about_screen trong cùng lượt gọi; mắt tắt thì không', async () => {
  const bodies = [];
  const fetchImpl = async (_url, opts) => {
    bodies.push(JSON.parse(opts.body));
    return { ok: true, status: 200, json: async () => ({ answers: withScreen(0.8) }) };
  };
  const r = await ds.decideAction({ cfg: GEMINI, userText: 'em thấy em bé này xinh không', askScreen: true, fetchImpl });
  assert.deepEqual(Object.keys(bodies[0].questions), ['asks_action', 'which_tool', 'about_screen']);
  assert.equal(bodies[0].questions.about_screen.type, 'noul');
  assert.deepEqual(r.screen, { p: 0.8, look: true });
  assert.equal(r.actionAsked, true);
  assert.equal(r.asks, false);
  await ds.decideAction({ cfg: GEMINI, userText: 'anh nhớ em', fetchImpl });
  assert.deepEqual(Object.keys(bodies[1].questions), ['asks_action', 'which_tool']);
});

test('2.3g: ngưỡng xem 0,35 (dễ xem); thiếu câu trả lời about_screen thì screen null, phần việc vẫn đúng', () => {
  assert.equal(ds.SCREEN_THRESHOLD, 0.35);
  assert.equal(ds.parseScreenDecision(withScreen(0.35)).look, true);
  assert.equal(ds.parseScreenDecision(withScreen(0.34)).look, false);
  assert.equal(ds.parseScreenDecision(answers(0.9, 'youtube')), null);
  assert.equal(ds.parseScreenDecision(null), null);
});

test('2.3g: chỉ hỏi màn hình (Live, hoặc quyết việc đang tắt) thì không gửi câu hỏi việc, actionAsked false', async () => {
  let body = null;
  const fetchImpl = async (_url, opts) => {
    body = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ answers: { about_screen: { type: 'noul', noul: 0.1 } } }) };
  };
  const r = await ds.decideAction({ cfg: GEMINI, userText: 'anh nhớ em', askScreen: true, onlyScreen: true, fetchImpl });
  assert.deepEqual(Object.keys(body.questions), ['about_screen']);
  assert.equal(r.actionAsked, false);
  assert.deepEqual(r.screen, { p: 0.1, look: false });
  const r2 = await ds.decideAction({ cfg: { ...GEMINI, actionDecisionEnabled: false }, userText: 'x', askScreen: true, fetchImpl });
  assert.deepEqual(Object.keys(body.questions), ['about_screen']);
  assert.equal(r2.actionAsked, false);
});

test('2.3k: hỏi thêm "anh có bảo Lym biểu diễn không" trong cùng lượt gọi', async () => {
  let seen = null;
  const fetchImpl = async (url, opts) => {
    seen = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ answers: { ...answers(0.05, 'none'), perform: { type: 'choice', choice: 'nhay', confidence: 0.9 } } }) };
  };
  const cfg = { llmApiKey: 'k-test', llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' };
  const r = await ds.decideAction({ cfg, history: [], userText: 'nhảy cho anh xem đi', askPerform: true, fetchImpl });
  assert.ok(seen.questions.perform);
  assert.deepEqual(Object.keys(seen.questions.perform.criteria).sort(), ['khoe_do', 'nhay', 'none', 'tap', 'xin_loi', 'xoay']);
  assert.equal(r.perform, 'nhay');
  assert.equal(r.actionAsked, true);
});

test('2.3k: đọc lựa chọn biểu diễn: none, lạ hay không chắc thì không biểu diễn', () => {
  assert.equal(ds.parsePerformDecision({ perform: { choice: 'xoay', confidence: 0.8 } }), 'xoay');
  assert.equal(ds.parsePerformDecision({ perform: { choice: 'none', confidence: 0.9 } }), null);
  assert.equal(ds.parsePerformDecision({ perform: { choice: 'bay', confidence: 0.9 } }), null);
  assert.equal(ds.parsePerformDecision({ perform: { choice: 'nhay', confidence: 0.4 } }), null);
  assert.equal(ds.parsePerformDecision(null), null);
});

test('rà soát 2.3k: Decision trả "none" thì báo none (khác với không trả lời); thiếu độ tin cậy thì không nhận', async () => {
  const cfg = { llmApiKey: 'k-test', llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' };
  const mk = (perform) => async () => ({ ok: true, status: 200, json: async () => ({ answers: { ...answers(0.05, 'none'), ...(perform ? { perform } : {}) } }) });
  const none = await ds.decideAction({ cfg, history: [], userText: 'con mèo nhảy đi đâu rồi', askPerform: true, fetchImpl: mk({ choice: 'none', confidence: 0.9 }) });
  assert.equal(none.perform, 'none');
  const missing = await ds.decideAction({ cfg, history: [], userText: 'chào em', askPerform: true, fetchImpl: mk(null) });
  assert.equal(missing.perform, null);
  assert.equal(ds.parsePerformDecision({ perform: { choice: 'nhay' } }), null);
  assert.equal(ds.parsePerformDecision({ perform: { choice: 'toString', confidence: 0.9 } }), null);
});
