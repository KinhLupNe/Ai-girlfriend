const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { makeStore, mkFact } = require('./helpers.cjs');

function seed(ctx, facts) {
  fs.writeFileSync(ctx.memFile, JSON.stringify({ facts, episodes: [] }));
}

function facts(ctx) {
  return ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg).facts;
}

test('applyFactOps bỏ qua id không tồn tại', () => {
  const ctx = makeStore();
  seed(ctx, [mkFact({ id: 'a', text: 'Anh thích mèo' })]);
  const res = ctx.store.applyFactOps(
    {
      charId: ctx.charId,
      ops: [
        { op: 'UPDATE', id: 'f9', text: 'xyz' },
        { op: 'DELETE', id: 'f1', text: '' }
      ],
      shortIdMap: { f1: 'da-bi-xoa' },
      dateStr: '2026-12-08 10:00'
    },
    ctx.cfg
  );
  assert.equal(res.applied, 0);
  assert.equal(facts(ctx)[0].text, 'Anh thích mèo');
});

test('không UPDATE/DELETE fact ghim hoặc source user', () => {
  const ctx = makeStore();
  seed(ctx, [
    mkFact({ id: 'p', text: 'Tên anh là Long', pinned: true, source: 'auto' }),
    mkFact({ id: 'u', text: 'Anh dị ứng tôm', source: 'user' })
  ]);
  const res = ctx.store.applyFactOps(
    {
      charId: ctx.charId,
      ops: [
        { op: 'UPDATE', id: 'f1', text: 'Tên anh là Minh' },
        { op: 'DELETE', id: 'f2' }
      ],
      shortIdMap: { f1: 'p', f2: 'u' },
      dateStr: ''
    },
    ctx.cfg
  );
  assert.equal(res.applied, 0);
  assert.deepEqual(facts(ctx).map((f) => f.text), ['Tên anh là Long', 'Anh dị ứng tôm']);
});

test('ADD trùng (bỏ dấu, Jaccard ≥0.8) → bỏ qua', () => {
  const ctx = makeStore();
  seed(ctx, [mkFact({ id: 'a', text: 'Anh rất thích ăn phở bò buổi sáng' })]);
  const res = ctx.store.applyFactOps(
    {
      charId: ctx.charId,
      ops: [
        { op: 'ADD', text: 'anh rat thich an pho bo buoi sang' },
        { op: 'ADD', text: 'Anh rất thích ăn phở bò vào buổi sáng' },
        { op: 'ADD', text: 'Anh làm kỹ sư thang máy', category: 'profile', importance: 4 }
      ],
      shortIdMap: {},
      dateStr: '2026-12-08 10:00'
    },
    ctx.cfg
  );
  assert.equal(res.applied, 1);
  const all = facts(ctx);
  assert.equal(all.length, 2);
  assert.equal(all[1].source, 'auto');
  assert.equal(all[1].category, 'profile');
  assert.equal(all[1].importance, 4);
});

test('UPDATE ghi oldText vào changes', () => {
  const ctx = makeStore();
  seed(ctx, [mkFact({ id: 'a', text: 'Anh làm ca ngày' })]);
  const res = ctx.store.applyFactOps(
    {
      charId: ctx.charId,
      ops: [{ op: 'UPDATE', id: 'f1', text: 'Anh chuyển sang làm ca đêm' }],
      shortIdMap: { f1: 'a' },
      dateStr: ''
    },
    ctx.cfg
  );
  assert.equal(res.applied, 1);
  assert.deepEqual(res.changes[0], { op: 'UPDATE', text: 'Anh chuyển sang làm ca đêm', oldText: 'Anh làm ca ngày' });
  assert.equal(facts(ctx)[0].text, 'Anh chuyển sang làm ca đêm');
  assert.equal(facts(ctx)[0].source, 'auto');
});

test('DELETE ghi oldText và NOOP không làm gì', () => {
  const ctx = makeStore();
  seed(ctx, [mkFact({ id: 'a', text: 'Anh đang ốm' }), mkFact({ id: 'b', text: 'Anh thích mưa' })]);
  const res = ctx.store.applyFactOps(
    {
      charId: ctx.charId,
      ops: [
        { op: 'DELETE', id: 'f1' },
        { op: 'NOOP', id: 'f2' }
      ],
      shortIdMap: { f1: 'a', f2: 'b' },
      dateStr: ''
    },
    ctx.cfg
  );
  assert.equal(res.applied, 1);
  assert.deepEqual(res.changes, [{ op: 'DELETE', text: '', oldText: 'Anh đang ốm' }]);
  assert.deepEqual(facts(ctx).map((f) => f.text), ['Anh thích mưa']);
});

test('memory log giữ tối đa 30 lần chạy, mới nhất trước', () => {
  const ctx = makeStore();
  for (let i = 0; i < 35; i += 1) {
    ctx.store.appendMemoryLog(ctx.charId, { ts: i, kind: 'extract', userOps: i });
  }
  const runs = ctx.store.readMemoryLog(ctx.charId, 100);
  assert.equal(runs.length, 30);
  assert.equal(runs[0].ts, 34);
  assert.equal(ctx.store.readMemoryLog(ctx.charId).length, 10);
});

test('hint: queue rồi take đúng những hint đã dùng', () => {
  const ctx = makeStore();
  const convId = ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg).conversationId;
  ctx.store.queueMemoryHint(ctx.charId, convId, 'Anh thích mèo');
  ctx.store.queueMemoryHint(ctx.charId, convId, 'Anh sắp đi Đà Lạt');
  ctx.store.queueMemoryHint(ctx.charId, convId, 'Anh thích mèo');
  const slice = ctx.store.getExtractionSlice(ctx.charId, convId, ctx.cfg);
  assert.deepEqual(slice.hints, ['Anh thích mèo', 'Anh sắp đi Đà Lạt']);
  ctx.store.takeMemoryHints(ctx.charId, convId, ['Anh thích mèo']);
  assert.deepEqual(ctx.store.getExtractionSlice(ctx.charId, convId, ctx.cfg).hints, ['Anh sắp đi Đà Lạt']);
});

test('ADD làm đầy 80 fact → fact bị cắt được ghi vào changes', () => {
  const ctx = makeStore();
  seed(ctx, Array.from({ length: 80 }, (_, i) => mkFact({ id: `a${i}`, text: `điều số ${i} về anh`, source: 'auto', updatedAt: 100 + i })));
  const res = ctx.store.applyFactOps(
    { charId: ctx.charId, ops: [{ op: 'ADD', text: 'Anh thích mèo' }], shortIdMap: {}, dateStr: '2026-12-08' },
    ctx.cfg
  );
  assert.equal(facts(ctx).length, 80);
  assert.ok(res.changes.some((c) => c.op === 'DELETE' && c.oldText === 'điều số 0 về anh' && c.evicted === true));
});

test('applyFactOps bỏ qua khi nhân vật không còn tồn tại', () => {
  const ctx = makeStore();
  const res = ctx.store.applyFactOps(
    { charId: 'nhan_vat_da_xoa', ops: [{ op: 'ADD', text: 'Anh thích mèo' }], shortIdMap: {}, dateStr: '' },
    ctx.cfg
  );
  assert.equal(res.applied, 0);
  assert.ok(!facts(ctx).some((f) => f.text === 'Anh thích mèo'), 'không ghi sang nhân vật đang active');
});
