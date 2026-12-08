// Anh muốn (09/12/2026): khung chat không hiện dòng giữ chỗ "(Em chủ động bắt
// chuyện)", "(Anh vừa mở app lên gặp em)"; tin anh gõ hiện giữa màn hình như khi nói mic.
const test = require('node:test');
const assert = require('node:assert/strict');

test('khung chat ẩn dòng giữ chỗ của lượt Lym tự nhắn và lượt chào khi mở app; câu thật của anh vẫn hiện', async () => {
  const { isHiddenHistoryRow } = await import('../src/chat/historyFilter.js');
  assert.equal(isHiddenHistoryRow({ role: 'user', content: '(Em chủ động bắt chuyện)' }), true);
  assert.equal(isHiddenHistoryRow({ role: 'user', content: '(Anh vừa mở app lên gặp em)' }), true);
  assert.equal(isHiddenHistoryRow({ role: 'user', content: 'em chủ động bắt chuyện đi' }), false);
  assert.equal(isHiddenHistoryRow({ role: 'assistant', content: '(Em chủ động bắt chuyện)' }), false);
});

test('chữ giữa màn hình (HUD): tin anh gõ cũng hiện như khi nói mic; lượt chào và Lym tự nhắn thì không', async () => {
  const { showsOnHud } = await import('../src/hud/hudPolicy.js');
  assert.equal(showsOnHud('voice'), true);
  assert.equal(showsOnHud('text'), true);
  assert.equal(showsOnHud('greeting'), false);
  assert.equal(showsOnHud('vision'), false);
  assert.equal(showsOnHud(null), false);
});
