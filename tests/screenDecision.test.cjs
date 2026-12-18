// 2.3g: con mắt tự quyết. Mắt bật thì Decision 1 đoán câu nào nói về thứ trên
// màn hình mới kèm ảnh; mắt tắt như 2.3e (chỉ khi anh bảo rõ).
const test = require('node:test');
const assert = require('node:assert/strict');
const sd = require('../electron/services/screenDecision.cjs');
const GEMINI = { llmApiKey: 'k', llmBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' };

test('bảo rõ thì kèm ngay, không cần Decision', () => {
  assert.deepEqual(sd.resolveScreenAttach({ explicit: true, eyeOn: false }), { attach: true, reason: 'bao_ro' });
  assert.deepEqual(sd.resolveScreenAttach({ explicit: true, eyeOn: true, decision: { screen: { p: 0, look: false } } }), { attach: true, reason: 'bao_ro' });
});

test('mắt tắt mà không bảo rõ thì không kèm, kể cả câu trỏ "em bé này xinh không"', () => {
  assert.deepEqual(sd.resolveScreenAttach({ eyeOn: false, fallback: true }), { attach: false, reason: 'mat_tat' });
});

test('mắt bật: theo Decision', () => {
  assert.deepEqual(sd.resolveScreenAttach({ eyeOn: true, decision: { screen: { p: 0.8, look: true } } }), { attach: true, reason: 'decision_co' });
  assert.deepEqual(sd.resolveScreenAttach({ eyeOn: true, fallback: true, decision: { screen: { p: 0.1, look: false } } }), { attach: false, reason: 'decision_khong' });
});

test('mắt bật, Decision lỗi/chậm/không trả lời màn hình: dùng luật dự phòng', () => {
  assert.deepEqual(sd.resolveScreenAttach({ eyeOn: true, fallback: true, decision: null }), { attach: true, reason: 'du_phong_co' });
  assert.deepEqual(sd.resolveScreenAttach({ eyeOn: true, fallback: false, decision: { asks: false, screen: null } }), { attach: false, reason: 'du_phong_khong' });
});

test('mắt bật mà tắt tự quyết (screenDecisionEnabled false): câu nào cũng kèm như 2.3e', () => {
  assert.deepEqual(sd.resolveScreenAttach({ eyeOn: true, decisionEnabled: false }), { attach: true, reason: 'moi_cau' });
});

test('cần hỏi Decision chỉ khi mắt bật, chưa bảo rõ, có chữ, không có khách, không phải câu chào, tự quyết đang bật', () => {
  const base = { eyeOn: true, explicit: false, text: 'em thấy cái này sao', restricted: false, isGreeting: false, decisionEnabled: true };
  assert.equal(sd.needsScreenDecision(base), true);
  assert.equal(sd.needsScreenDecision({ ...base, eyeOn: false }), false);
  assert.equal(sd.needsScreenDecision({ ...base, explicit: true }), false);
  assert.equal(sd.needsScreenDecision({ ...base, text: '  ' }), false);
  assert.equal(sd.needsScreenDecision({ ...base, restricted: true }), false);
  assert.equal(sd.needsScreenDecision({ ...base, isGreeting: true }), false);
  assert.equal(sd.needsScreenDecision({ ...base, decisionEnabled: false }), false);
});

test('chờ Decision có hạn: hết giờ thì trả null, có kết quả thì trả ngay', async () => {
  assert.equal(await sd.waitWithin(new Promise(() => {}), 20), null);
  assert.deepEqual(await sd.waitWithin(Promise.resolve({ screen: { look: true } }), 1000), { screen: { look: true } });
  assert.equal(await sd.waitWithin(Promise.reject(new Error('x')), 1000), null);
  assert.equal(await sd.waitWithin(null, 1000), null);
});

test('dòng tóm tắt cho cửa sổ luồng', () => {
  assert.equal(sd.screenSummary({ attach: true, reason: 'decision_co' }, { screen: { p: 0.82 }, ms: 540 }), 'xem · Decision: nói về màn hình 82% · 0.5s');
  assert.equal(sd.screenSummary({ attach: false, reason: 'decision_khong' }, { screen: { p: 0.1 }, ms: 500 }), 'không xem · Decision: không về màn hình (10%) · 0.5s');
  assert.equal(sd.screenSummary({ attach: true, reason: 'du_phong_co' }, null), 'xem · Decision lỗi hoặc chậm, luật dự phòng: câu trỏ vào một thứ');
  assert.equal(sd.screenSummary({ attach: false, reason: 'du_phong_khong' }, null), 'không xem · Decision lỗi hoặc chậm, luật dự phòng: không');
  assert.equal(sd.screenSummary({ attach: true, reason: 'bao_ro' }), 'xem · anh bảo rõ');
  assert.equal(sd.screenSummary({ attach: true, reason: 'moi_cau' }), 'xem · tự quyết tắt hoặc không có key Gemini, mắt bật là xem mọi câu');
});

test('cửa sổ luồng có khối "xem màn hình" ở nhánh song song; không có ở lượt chủ động, chào, Live', async () => {
  const tt = require('../electron/services/turnTrace.cjs');
  const { stagesFor } = await import('../src/trace/traceView.js');
  const s = stagesFor('chat').find((x) => x.id === 'look_screen');
  assert.ok(s);
  assert.equal(s.label, 'xem màn hình');
  assert.equal(s.lane, 'side');
  for (const k of ['proactive', 'greeting', 'live']) assert.ok(!stagesFor(k).some((x) => x.id === 'look_screen'), k);
  assert.ok(tt.STAGES.some((x) => x.id === 'look_screen'));
});

test('Cấu hình: tự quyết bật sẵn', () => {
  const { normalizeConfig } = require('../electron/services/configStore.cjs');
  assert.equal(normalizeConfig({}).screenDecisionEnabled, true);
  assert.equal(normalizeConfig({ screenDecisionEnabled: false }).screenDecisionEnabled, false);
});

test('decideScreenForTurn: bảo rõ không chờ; mắt bật chờ Decision; hết 1,2 giây thì luật dự phòng; mắt tắt không xem', async () => {
  const never = new Promise(() => {});
  const r1 = await sd.decideScreenForTurn({ payload: { attachScreen: true, eyeOn: true }, screenDecisionPromise: never });
  assert.equal(r1.attach, true);
  assert.equal(r1.reason, 'bao_ro');
  const r2 = await sd.decideScreenForTurn({ payload: { eyeOn: true }, cfg: GEMINI, screenDecisionPromise: Promise.resolve({ screen: { p: 0.9, look: true }, ms: 500 }) });
  assert.equal(r2.reason, 'decision_co');
  assert.equal(r2.decision.screen.p, 0.9);
  // Đã quá 1,2 giây từ đầu lượt: không chờ nữa.
  const t = Date.now();
  const r3 = await sd.decideScreenForTurn({ payload: { eyeOn: true, screenFallback: true }, cfg: GEMINI, screenDecisionPromise: never, startedAt: t - 5000, now: () => t });
  assert.equal(r3.reason, 'du_phong_co');
  const r4 = await sd.decideScreenForTurn({ payload: { eyeOn: false, screenFallback: true } });
  assert.equal(r4.attach, false);
  const r5 = await sd.decideScreenForTurn({ payload: { eyeOn: true }, cfg: { screenDecisionEnabled: false } });
  assert.equal(r5.reason, 'moi_cau');
});

test('rà soát 5: không có key Gemini để hỏi Decision thì mắt bật xem mọi câu như 2.3e', async () => {
  assert.equal(sd.screenDecisionUsable(GEMINI), true);
  assert.equal(sd.screenDecisionUsable({ ...GEMINI, screenDecisionEnabled: false }), false);
  assert.equal(sd.screenDecisionUsable({ llmApiKey: 'sk-or', llmBaseUrl: 'https://openrouter.ai/api/v1' }), false);
  assert.equal(sd.screenDecisionUsable({ llmBaseUrl: 'https://openrouter.ai/api/v1', liveApiKey: 'live-k' }), true);
  const r = await sd.decideScreenForTurn({ payload: { eyeOn: true }, cfg: { llmApiKey: 'sk-or', llmBaseUrl: 'https://openrouter.ai/api/v1' } });
  assert.equal(r.reason, 'moi_cau');
});
