const test = require('node:test');
const assert = require('node:assert/strict');
const rm = require('../electron/services/relationshipModel.cjs');

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('turnValence: thù địch -2, ấm áp +1, kẹp phần dương của LLM, tạm biệt không âm', () => {
  assert.equal(rm.turnValence({ hostile: true }), -2);
  assert.equal(rm.turnValence({ warm: true, llmDa: 2 }), 1);
  assert.equal(rm.turnValence({ llmDa: 2 }), 1);
  assert.equal(rm.turnValence({ llmDa: 1 }), 0.5);
  assert.equal(rm.turnValence({ llmDa: -2 }), -2);
  assert.equal(rm.turnValence({ hostile: true, isFarewell: true }), 0);
  assert.equal(rm.turnValence({}), 0);
});

test('closeSession: lợi ích giảm dần, trần mỗi ngày, phiên ngắn không tính', () => {
  near(rm.closeSession({ closeness: 50, sessionValence: 3, sessionTurns: 4, gainedToday: 0 }).delta, 1.5 * (1 - 50 / 110));
  near(rm.closeSession({ closeness: 50, sessionValence: 3, sessionTurns: 4, gainedToday: 2.5 }).delta, 0.5);
  assert.equal(rm.closeSession({ closeness: 50, sessionValence: 1, sessionTurns: 1, gainedToday: 0 }).delta, 0);
  assert.equal(rm.closeSession({ closeness: 50, sessionValence: -4, sessionTurns: 4, gainedToday: 0 }).delta, -1);
  assert.equal(rm.closeSession({ closeness: 50, sessionValence: 0, sessionTurns: 4, gainedToday: 0 }).delta, 0);
  assert.ok(rm.closeSession({ closeness: 99.9, sessionValence: 4, sessionTurns: 4, gainedToday: 0 }).closeness <= 100);
});

test('fadeCloseness: chỉ phai sau 7 ngày, sàn 20, không kéo lên', () => {
  assert.equal(rm.fadeCloseness(60, 100), 60);
  near(rm.fadeCloseness(60, 168 + 48), 59.4);
  assert.equal(rm.fadeCloseness(21, 9999), 20);
  assert.equal(rm.fadeCloseness(10, 9999), 10);
});

test('nextWarmth: phai về 0 theo half-life 12h, kẹp, đồng hồ lùi không NaN', () => {
  near(rm.nextWarmth(-0.6, 0, 12), -0.3);
  assert.ok(rm.nextWarmth(0.95, 1, 0) <= 1);
  near(rm.nextWarmth(0, 1, 0), 0.1);
  near(rm.nextWarmth(0, -2, -5), -0.3);
  assert.ok(Number.isFinite(rm.nextWarmth(NaN, 0, 1)));
});
