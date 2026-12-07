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

const MIN = 60 * 1000;

test('cảm xúc phai với half-life 90 phút, hết hẳn sau vài giờ', () => {
  const t0 = 1_000_000_000_000;
  const e = { label: 'sad', intensity: 0.8, at: t0 };
  near(rm.currentEmotion(e, t0 + 90 * MIN).intensity, 0.4);
  assert.equal(rm.currentEmotion(e, t0 + 6 * 60 * MIN), null);
  assert.equal(rm.currentEmotion(null, t0), null);
});

test('nextEmotion: cường độ theo |dp|, cùng nhãn thì cộng dồn ≤ 1, neutral giữ cảm xúc cũ', () => {
  const t0 = 1_000_000_000_000;
  const a = rm.nextEmotion(null, 'happy', 1, t0);
  near(a.intensity, 0.6);
  const b = rm.nextEmotion(a, 'happy', 3, t0 + 1000);
  assert.ok(b.intensity > a.intensity && b.intensity <= 1);
  assert.equal(rm.nextEmotion(null, 'sad', null, t0).intensity, 0.5);
  const kept = rm.nextEmotion(a, 'neutral', null, t0 + 1000);
  assert.equal(kept.label, 'happy');
  assert.equal(rm.nextEmotion(null, 'neutral', null, t0), null);
});

test('pullPleasure kéo tâm trạng về phía cảm xúc', () => {
  near(rm.pullPleasure(0, { label: 'sad', intensity: 1 }), -0.075);
  assert.equal(rm.pullPleasure(0.2, null), 0.2);
  assert.equal(rm.pullPleasure(0.2, { label: 'neutral', intensity: 1 }), 0.2);
});

test('describeFeeling: bằng lời, không có chữ số', () => {
  assert.ok(rm.describeFeeling({ moodLabel: 'bình tĩnh', emotion: { label: 'sad', intensity: 0.8 }, warmth: 0 }).includes('rất tủi thân'));
  const labels = ['happy', 'excited', 'teasing', 'shy', 'tsundere', 'sad', 'angry'];
  for (const label of labels) {
    for (const intensity of [0.2, 0.5, 0.9]) {
      for (const warmth of [-0.5, 0, 0.5]) {
        const s = rm.describeFeeling({ moodLabel: 'ấm áp & vui vẻ', emotion: { label, intensity }, warmth });
        assert.ok(!/\d/.test(s), s);
        assert.ok(s.length > 5);
      }
    }
  }
  assert.ok(rm.describeFeeling({ moodLabel: 'x', emotion: null, warmth: -0.5 }).includes('chạnh lòng'));
  assert.ok(rm.describeFeeling({ moodLabel: 'x', emotion: null, warmth: 0.5 }).includes('ấm lòng'));
});
