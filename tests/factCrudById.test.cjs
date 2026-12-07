const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { makeStore, mkFact } = require('./helpers.cjs');

function seed(ctx, facts) {
  fs.writeFileSync(ctx.memFile, JSON.stringify({ facts, episodes: [] }));
}

test('updateCharacterFactById sửa đúng fact kể cả sau khi fact phía trước bị xóa', () => {
  const ctx = makeStore();
  seed(ctx, [mkFact({ id: 'a', text: 'A' }), mkFact({ id: 'b', text: 'B' }), mkFact({ id: 'c', text: 'C' })]);
  ctx.store.deleteCharacterFactById('a', ctx.charId, ctx.cfg);
  const view = ctx.store.updateCharacterFactById('c', 'C mới', ctx.charId, ctx.cfg);
  assert.deepEqual(view.facts.map((f) => f.text), ['B', 'C mới']);
});

test('deleteCharacterFactById với id không tồn tại không lỗi, không đổi số fact', () => {
  const ctx = makeStore();
  seed(ctx, [mkFact({ id: 'a' }), mkFact({ id: 'b' })]);
  const view = ctx.store.deleteCharacterFactById('khong-ton-tai', ctx.charId, ctx.cfg);
  assert.equal(view.facts.length, 2);
});

test('ghim fact thứ 31 bị từ chối với error pin_limit', () => {
  const ctx = makeStore();
  seed(ctx, [
    ...Array.from({ length: 30 }, (_, i) => mkFact({ id: `p${i}`, pinned: true })),
    mkFact({ id: 'x' })
  ]);
  const view = ctx.store.togglePinCharacterFactById('x', ctx.charId, ctx.cfg);
  assert.equal(view.error, 'pin_limit');
  assert.equal(view.facts.filter((f) => f.pinned).length, 30);
});

test('bỏ ghim luôn được phép', () => {
  const ctx = makeStore();
  seed(ctx, Array.from({ length: 30 }, (_, i) => mkFact({ id: `p${i}`, pinned: true })));
  const view = ctx.store.togglePinCharacterFactById('p0', ctx.charId, ctx.cfg);
  assert.equal(view.error, undefined);
  assert.equal(view.facts.filter((f) => f.pinned).length, 29);
});

test('addCharacterFact mặc định có source user', () => {
  const ctx = makeStore();
  const view = ctx.store.addCharacterFact('Anh thích mèo', '2026-12-08', ctx.charId, ctx.cfg);
  assert.equal(view.facts[0].source, 'user');
});

test('addCharacterFact nhận source/category/importance', () => {
  const ctx = makeStore();
  const view = ctx.store.addCharacterFact('Anh làm ca đêm', '', ctx.charId, ctx.cfg, {
    source: 'auto',
    category: 'profile',
    importance: 4
  });
  assert.equal(view.facts[0].source, 'auto');
  assert.equal(view.facts[0].category, 'profile');
  assert.equal(view.facts[0].importance, 4);
});

test('fact cũ không có source được coi là auto', () => {
  const ctx = makeStore();
  const legacy = mkFact({ id: 'old' });
  delete legacy.source;
  seed(ctx, [legacy]);
  const view = ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg);
  assert.equal(view.facts[0].source, 'auto');
});
