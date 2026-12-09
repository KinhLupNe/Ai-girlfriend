// Final review I3: the reply guard fails closed. A guard that throws, or a check that
// returns junk, must count as a possible leak (regenerate, then the safe line).
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkReply } = require('../electron/services/replyGuard.cjs');
const { runGuardedReply } = require('../electron/services/llmService.cjs');

test('I3: checkReply lỗi giữa chừng → leak_suspect, không phải sạch', () => {
  const address = {};
  Object.defineProperty(address, 'self', { get() { throw new Error('boom'); }, enumerable: true });
  const codes = checkReply({ reply: 'Dạ cháu chào bác ạ.', mode: 'guest', frame: 'elder', address });
  assert.deepEqual(codes, ['leak_suspect']);
  // An empty reply is still nothing to check.
  assert.deepEqual(checkReply({ reply: '', mode: 'guest', frame: 'elder' }), []);
});

test('I3: runGuardedReply coi kết quả soát không phải mảng hay soát bị lỗi là có thể lộ', async () => {
  for (const check of [() => undefined, () => 'x', () => { throw new Error('boom'); }]) {
    let calls = 0;
    const out = await runGuardedReply({
      generate: async () => { calls += 1; return 'Dạ cháu chào bác ạ.'; },
      check,
      fixNote: (codes) => codes.join(','),
      safeReply: () => 'SAFE'
    });
    assert.equal(calls, 2, 'regenerated once');
    assert.equal(out.usedSafeLine, true);
    assert.equal(out.text, 'SAFE');
  }
  // A clean array stays clean.
  const ok = await runGuardedReply({
    generate: async () => 'Dạ cháu chào bác ạ.',
    check: () => [],
    fixNote: () => '',
    safeReply: () => 'SAFE'
  });
  assert.equal(ok.usedSafeLine, false);
  assert.equal(ok.text, 'Dạ cháu chào bác ạ.');
});

// ---- F6: support card while someone else listens ----

test('F6: thẻ hỗ trợ: có người nghe thì dùng thẻ trung tính, chỉ anh thì thẻ của anh', () => {
  const { supportCardArgs, SUPPORT_CARD_ANYONE, GUEST_SUPPORT_HUD } = require('../electron/services/guestCare.cjs');
  const [card, hud] = supportCardArgs(true);
  assert.equal(card, SUPPORT_CARD_ANYONE);
  assert.ok(hud && hud === GUEST_SUPPORT_HUD);
  assert.deepEqual(supportCardArgs(false), [null, '']);
  // Unknown is the closed side.
  assert.equal(supportCardArgs(undefined)[0], SUPPORT_CARD_ANYONE);
});

// ---- F7: trace title of a guest turn ----

test('F7: tên lượt trong cửa sổ luồng: lượt có người nghe không ghi "anh gõ"', () => {
  const { chatTraceTitle, userTextSummary, createTurnTraceStore } = require('../electron/services/turnTrace.cjs');
  assert.equal(chatTraceTitle({ isGreeting: true }), 'Lym chào');
  assert.equal(chatTraceTitle({}), 'anh gõ');
  assert.equal(chatTraceTitle({ attachScreen: true }), 'anh gõ + màn hình');
  const guest = chatTraceTitle({ restricted: true });
  assert.ok(!/anh gõ/.test(guest), guest);
  assert.equal(userTextSummary(5, false), 'anh gõ 5 ký tự');
  assert.ok(!/anh/.test(userTextSummary(5, true)));
  const store = createTurnTraceStore({});
  store.start({ kind: 'chat', turnId: 7, title: 'anh gõ' });
  store.retitle(7, guest);
  assert.equal(store.get(7).title, guest);
});
