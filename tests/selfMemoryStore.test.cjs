const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  createSelfMemoryStore,
  normalizeIsoDate,
  isAnniversaryToday,
  daysUntilAnniversary,
  SELF_KINDS,
  MAX_SELF_ITEMS,
  CURRENT_SELF_MAX_CHARS
} = require('../electron/services/selfMemoryStore.cjs');
const { tokenizeVietnamese } = require('../electron/services/contextAssembler.cjs');
const { makeTempDir } = require('./helpers.cjs');

const CHAR = 'char_test';

function makeSelf() {
  const dataDir = makeTempDir();
  return { self: createSelfMemoryStore({ dataDir }), dataDir };
}

test('normalizeIsoDate', () => {
  assert.equal(normalizeIsoDate('2026-12-24'), '2026-12-24');
  assert.equal(normalizeIsoDate('mai'), '');
  assert.equal(normalizeIsoDate('2026-13-01'), '');
  assert.equal(normalizeIsoDate('2026-02-30'), '');
  assert.equal(normalizeIsoDate('24/12/2026'), '');
  assert.equal(normalizeIsoDate(''), '');
  assert.equal(normalizeIsoDate(null), '');
});

test('kỷ niệm 29/02 rơi vào 28/02 năm không nhuận', () => {
  assert.equal(isAnniversaryToday('2024-02-29', '2027-02-28'), true);
  assert.equal(isAnniversaryToday('2024-02-29', '2028-02-28'), false);
  assert.equal(isAnniversaryToday('2024-02-29', '2028-02-29'), true);
});

test('isAnniversaryToday so khớp tháng-ngày', () => {
  assert.equal(isAnniversaryToday('2025-12-08', '2026-12-08'), true);
  assert.equal(isAnniversaryToday('2025-12-09', '2026-12-08'), false);
  assert.equal(isAnniversaryToday('', '2026-12-08'), false);
});

test('daysUntilAnniversary', () => {
  assert.equal(daysUntilAnniversary('2025-12-10', '2026-12-08'), 2);
  assert.equal(daysUntilAnniversary('2025-12-01', '2026-12-08'), 358);
  assert.equal(daysUntilAnniversary('2025-12-08', '2026-12-08'), 0);
});

test('SELF_KINDS đủ 6 loại', () => {
  assert.deepEqual(SELF_KINDS, ['promise', 'opinion', 'nickname', 'inside_joke', 'ritual', 'anniversary']);
});

test('addItem chặn trùng (bỏ dấu, chữ thường) và kind lạ', () => {
  const { self } = makeSelf();
  const a = self.addItem(CHAR, { kind: 'nickname', text: 'Gọi anh là Gấu', source: 'auto' });
  assert.ok(a && a.id);
  assert.equal(self.addItem(CHAR, { kind: 'nickname', text: 'goi anh la gau' }), null);
  assert.equal(self.addItem(CHAR, { kind: 'abc', text: 'gì đó' }), null);
  assert.equal(self.addItem(CHAR, { kind: 'promise', text: '   ' }), null);
  assert.equal(self.read(CHAR).items.length, 1);
});

test('addItem chuẩn hóa ngày, sai định dạng thì để trống', () => {
  const { self } = makeSelf();
  const a = self.addItem(CHAR, { kind: 'promise', text: 'Nhắc anh gọi mẹ', date: 'ngày mai' });
  assert.equal(a.date, '');
  assert.equal(a.status, 'active');
  const b = self.addItem(CHAR, { kind: 'anniversary', text: 'Ngày quen nhau', date: '2026-03-14' });
  assert.equal(b.date, '2026-03-14');
});

test('updateItem và deleteItem theo id', () => {
  const { self } = makeSelf();
  const a = self.addItem(CHAR, { kind: 'promise', text: 'Nhắc anh uống nước' });
  const up = self.updateItem(CHAR, a.id, { status: 'done', text: 'Nhắc anh uống nước mỗi tối' });
  assert.equal(up.status, 'done');
  assert.equal(up.text, 'Nhắc anh uống nước mỗi tối');
  assert.equal(self.updateItem(CHAR, 'khong-co', { status: 'done' }), null);
  assert.equal(self.deleteItem(CHAR, a.id), true);
  assert.equal(self.deleteItem(CHAR, a.id), false);
});

test('cap 60 không xóa anniversary và mục ghim', () => {
  const { self, dataDir } = makeSelf();
  const items = [
    { id: 'ann', kind: 'anniversary', text: 'Kỷ niệm', date: '2025-01-01', createdAt: 1, updatedAt: 1 },
    { id: 'pin', kind: 'opinion', text: 'Em ghét mưa', pinned: true, createdAt: 2, updatedAt: 2 },
    ...Array.from({ length: 60 }, (_, i) => ({
      id: `o${i}`,
      kind: 'opinion',
      text: `quan điểm ${i}`,
      createdAt: 100 + i,
      updatedAt: 100 + i
    }))
  ];
  const file = path.join(dataDir, 'characters', CHAR, 'self_memory.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ version: 1, items }));
  self.addItem(CHAR, { kind: 'ritual', text: 'Chúc ngủ ngon lúc 23h' });
  const after = self.read(CHAR).items;
  assert.equal(after.length, MAX_SELF_ITEMS);
  assert.ok(after.some((i) => i.id === 'ann'));
  assert.ok(after.some((i) => i.id === 'pin'));
  assert.ok(!after.some((i) => i.id === 'o0'));
  assert.ok(after.some((i) => i.kind === 'ritual'));
});

test('selectForPrompt ưu tiên lời hứa active, biệt danh, kỷ niệm ≤7 ngày', () => {
  const { self } = makeSelf();
  self.addItem(CHAR, { kind: 'opinion', text: 'Em thích trà sữa' });
  self.addItem(CHAR, { kind: 'opinion', text: 'Em thấy game kinh dị đáng sợ' });
  const done = self.addItem(CHAR, { kind: 'promise', text: 'Nhắc anh ngủ sớm' });
  self.updateItem(CHAR, done.id, { status: 'done' });
  self.addItem(CHAR, { kind: 'promise', text: 'Tối nay cùng xem phim' });
  self.addItem(CHAR, { kind: 'nickname', text: 'Anh gọi em là Mèo' });
  self.addItem(CHAR, { kind: 'anniversary', text: 'Ngày quen nhau', date: '2025-12-10' });
  self.addItem(CHAR, { kind: 'anniversary', text: 'Sinh nhật em', date: '2025-06-01' });

  const picked = self.selectForPrompt(CHAR, {
    queryTokens: new Set(tokenizeVietnamese('anh muốn uống trà sữa')),
    todayStr: '2026-12-08'
  });
  const texts = picked.map((i) => i.text);
  assert.equal(texts[0], 'Tối nay cùng xem phim');
  assert.equal(texts[1], 'Anh gọi em là Mèo');
  assert.equal(texts[2], 'Ngày quen nhau');
  assert.ok(texts.includes('Em thích trà sữa'));
  assert.ok(!texts.includes('Nhắc anh ngủ sớm'), 'lời hứa đã xong không lên prompt');
  assert.ok(!texts.includes('Sinh nhật em'), 'kỷ niệm xa và không liên quan không lên prompt');
  const ann = picked.find((i) => i.text === 'Ngày quen nhau');
  assert.equal(ann.daysUntil, 2);
  assert.equal(ann.isToday, false);
});

test('selectForPrompt đánh dấu isToday cho kỷ niệm hôm nay', () => {
  const { self } = makeSelf();
  self.addItem(CHAR, { kind: 'anniversary', text: 'Ngày quen nhau', date: '2025-12-08' });
  const picked = self.selectForPrompt(CHAR, { queryTokens: new Set(), todayStr: '2026-12-08' });
  assert.equal(picked[0].isToday, true);
});

test('setCurrentSelf cắt 600 ký tự', () => {
  const { self } = makeSelf();
  const out = self.setCurrentSelf(CHAR, 'a'.repeat(900));
  assert.equal(CURRENT_SELF_MAX_CHARS, 600);
  assert.equal(out.text.length, 600);
  assert.equal(self.read(CHAR).currentSelf.text.length, 600);
});

test('đọc file chưa tồn tại trả về rỗng', () => {
  const { self } = makeSelf();
  assert.deepEqual(self.read(CHAR), { items: [], currentSelf: { text: '', updatedAt: 0 } });
});

test('selectForPrompt: kỷ niệm hôm nay đứng đầu, lời hứa quá hạn >7 ngày không chiếm chỗ', () => {
  const { self } = makeSelf();
  for (let i = 0; i < 20; i += 1) {
    self.addItem(CHAR, { kind: 'promise', text: `Lời hứa cũ số ${i} về một chuyện khá dài dòng để chiếm nhiều token trong prompt`, date: '2026-11-01' });
  }
  self.addItem(CHAR, { kind: 'promise', text: 'Tối nay cùng xem phim' });
  self.addItem(CHAR, { kind: 'anniversary', text: 'Ngày quen nhau', date: '2025-12-08' });
  const picked = self.selectForPrompt(CHAR, { queryTokens: new Set(), todayStr: '2026-12-08' });
  const texts = picked.map((i) => i.text);
  assert.equal(texts[0], 'Ngày quen nhau');
  assert.ok(texts.includes('Tối nay cùng xem phim'));
  assert.ok(!texts.some((t) => t.startsWith('Lời hứa cũ')), 'lời hứa quá hạn không tự lên prompt');
});
