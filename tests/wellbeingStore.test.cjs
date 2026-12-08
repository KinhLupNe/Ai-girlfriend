const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ws = require('../electron/services/wellbeingStore.cjs');
const { makeTempDir } = require('./helpers.cjs');

const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const store = (dir = makeTempDir()) => ws.createWellbeingStore({ dataDir: dir });

test('phút: cộng khoảng cách dưới 10 phút, khoảng dài chỉ tính 1 phút', () => {
  const s = store();
  for (const t of [at(8, 20, 0), at(8, 20, 5), at(8, 20, 9), at(8, 21, 30)]) s.recordTurn(t);
  // 1 (lượt đầu) + 5 + 4 + 1
  assert.equal(s.view(at(8, 21, 31)).todayMinutes, 11);
});

test('đêm vắt qua 0 giờ: 23:50 ngày 8 và 1:00 ngày 9 cùng một đêm', () => {
  assert.equal(ws.nightKey(at(8, 23, 50)), '2026-12-08');
  assert.equal(ws.nightKey(at(9, 1, 0)), '2026-12-08');
  assert.equal(ws.nightKey(at(9, 6, 0)), '2026-12-09');
  assert.equal(ws.isLate(at(8, 23, 29)), false);
  assert.equal(ws.isLate(at(8, 23, 30)), true);
  assert.equal(ws.isLate(at(9, 4, 59)), true);
  assert.equal(ws.isLate(at(9, 5, 0)), false);
  const s = store();
  for (const t of [at(8, 23, 40), at(8, 23, 50), at(9, 0, 10)]) s.recordTurn(t);
  assert.equal(s.view(at(9, 0, 11)).tonightLate, true);
});

test('chuỗi đêm: hai đêm liền mỗi đêm 3 lượt khuya → lateStreak 2; cách một đêm → 1', () => {
  const s = store();
  for (const t of [at(7, 23, 40), at(7, 23, 45), at(7, 23, 50)]) s.recordTurn(t);
  for (const t of [at(8, 23, 40), at(8, 23, 45), at(8, 23, 50)]) s.recordTurn(t);
  assert.equal(s.view(at(8, 23, 51)).lateStreak, 2);
  const g = store();
  for (const t of [at(6, 23, 40), at(6, 23, 45), at(6, 23, 50)]) g.recordTurn(t);
  for (const t of [at(8, 23, 40), at(8, 23, 45), at(8, 23, 50)]) g.recordTurn(t);
  assert.equal(g.view(at(8, 23, 51)).lateStreak, 1);
});

test('cờ đã nhắc còn sau khi tạo store mới (tắt mở app)', () => {
  const dir = makeTempDir();
  store(dir).markNudged('sleep', at(8, 23, 45));
  assert.equal(store(dir).view(at(9, 1, 0)).flags.sleepNudged, true);
  assert.equal(store(dir).view(at(9, 23, 45)).flags.sleepNudged, false);
  store(dir).markNudged('usage', at(8, 15, 0));
  assert.equal(store(dir).view(at(8, 18, 0)).flags.usageNudged, true);
  assert.equal(store(dir).view(at(9, 18, 0)).flags.usageNudged, false);
});

test('file hỏng hoặc chưa có: view rỗng, không lỗi', () => {
  const dir = makeTempDir();
  assert.equal(store(dir).view(at(8, 12)).todayMinutes, 0);
  fs.writeFileSync(path.join(dir, 'wellbeing.json'), '{rác', 'utf-8');
  const v = store(dir).view(at(8, 12));
  assert.equal(v.todayMinutes, 0);
  assert.equal(v.lateStreak, 0);
});

test('bỏ ngày cũ hơn 60 ngày', () => {
  const dir = makeTempDir();
  const s = store(dir);
  s.recordTurn(new Date(2026, 8, 1, 12).getTime());
  s.recordTurn(at(8, 12));
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'wellbeing.json'), 'utf-8'));
  assert.deepEqual(Object.keys(raw.days), ['2026-12-08']);
});

test('avg7Minutes và lateNights7 tính trên 7 ngày gần nhất', () => {
  const s = store();
  for (const d of [2, 3, 4, 5, 6, 7, 8]) {
    s.recordTurn(at(d, 20, 0));
    s.recordTurn(at(d, 20, 6)); // 1 + 6 = 7 phút mỗi ngày
    if (d === 5) for (const t of [at(5, 23, 40), at(5, 23, 45), at(5, 23, 50)]) s.recordTurn(t); // +1 +5 +5
  }
  const v = s.view(at(8, 21));
  assert.equal(v.avg7Minutes, Math.round((7 * 7 + 1 + 5 + 5) / 7));
  assert.equal(v.lateNights7, 1);
});

test('rà soát: đã nói lo (worry) thì coi như đã nhắc ngủ đêm đó', () => {
  const s = store();
  s.markNudged('worry', at(8, 23, 50));
  const v = s.view(at(9, 0, 30));
  assert.equal(v.flags.worryNudged, true);
  assert.equal(v.flags.sleepNudged, true);
});
