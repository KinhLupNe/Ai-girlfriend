const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { capFacts, MAX_FACTS_PER_CHAR } = require('../electron/services/characterStore.cjs');
const { makeStore, mkFact } = require('./helpers.cjs');

test('capFacts giữ mọi fact ghim dù vượt 80', () => {
  const facts = [
    ...Array.from({ length: 25 }, (_, i) => mkFact({ id: `p${i}`, pinned: true, updatedAt: i })),
    ...Array.from({ length: 90 }, (_, i) => mkFact({ id: `n${i}`, importance: i < 10 ? 1 : 3, updatedAt: 100 + i }))
  ];
  const out = capFacts(facts);
  assert.equal(MAX_FACTS_PER_CHAR, 80);
  assert.equal(out.length, 80);
  assert.equal(out.filter((f) => f.pinned).length, 25);
  assert.ok(!out.some((f) => ['n0', 'n9'].includes(f.id)), 'importance 1 bị bỏ trước');
});

test('capFacts bỏ fact thường cũ hơn khi cùng importance', () => {
  const facts = Array.from({ length: 82 }, (_, i) => mkFact({ id: `n${i}`, updatedAt: 1000 + i }));
  const out = capFacts(facts);
  assert.equal(out.length, 80);
  assert.ok(!out.some((f) => f.id === 'n0' || f.id === 'n1'));
});

test('capFacts giữ nguyên thứ tự ban đầu', () => {
  const facts = [
    mkFact({ id: 'a', importance: 5, updatedAt: 5 }),
    mkFact({ id: 'b', pinned: true, updatedAt: 1 }),
    ...Array.from({ length: 80 }, (_, i) => mkFact({ id: `n${i}`, updatedAt: 100 + i }))
  ];
  const out = capFacts(facts);
  assert.equal(out[0].id, 'a');
  assert.equal(out[1].id, 'b');
});

test('capFacts không đổi gì khi chưa tới giới hạn', () => {
  const facts = Array.from({ length: 10 }, (_, i) => mkFact({ id: `n${i}` }));
  assert.deepEqual(capFacts(facts).map((f) => f.id), facts.map((f) => f.id));
});

test('ghi rồi đọc lại memory.json có 100 fact (40 ghim) không mất fact ghim', () => {
  const { store, cfg, charId, memFile } = makeStore();
  const facts = [
    ...Array.from({ length: 40 }, (_, i) => mkFact({ id: `pin${i}`, pinned: true, updatedAt: 1 })),
    ...Array.from({ length: 60 }, (_, i) => mkFact({ id: `n${i}`, updatedAt: 1000 + i }))
  ];
  fs.writeFileSync(memFile, JSON.stringify({ facts, episodes: [] }));
  const view = store.getCharacterMemoryView(charId, null, cfg);
  assert.equal(view.facts.length, 80);
  assert.equal(view.facts.filter((f) => f.pinned).length, 40);
});

test('capFacts bỏ fact tự nhớ trước fact anh tự thêm (source user)', () => {
  const facts = [
    mkFact({ id: 'u0', source: 'user', updatedAt: 1 }),
    ...Array.from({ length: 80 }, (_, i) => mkFact({ id: `a${i}`, source: 'auto', updatedAt: 100 + i }))
  ];
  const out = capFacts(facts);
  assert.equal(out.length, 80);
  assert.ok(out.some((f) => f.id === 'u0'), 'fact anh thêm tay phải còn');
  assert.ok(!out.some((f) => f.id === 'a0'), 'fact tự nhớ cũ nhất bị bỏ');
});
