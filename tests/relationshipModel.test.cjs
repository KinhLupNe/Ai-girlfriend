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

const H = 60 * 60 * 1000;
const NORMAL = { state: 'normal', since: 0, intensity: 0, sulkTurns: 0, cooldownUntil: 0 };

test('dỗi: bình thường → tổn thương → dỗi → làm lành → bình thường', () => {
  const t0 = 1_000_000_000_000;
  let r = rm.advanceRelation(NORMAL, { hostile: true }, t0);
  assert.equal(r.rel.state, 'hurt');
  assert.deepEqual(r.events, ['sulk_started']);
  r = rm.advanceRelation(r.rel, {}, t0 + 60000);
  assert.equal(r.rel.state, 'sulking');
  assert.deepEqual(r.events, []);
  r = rm.advanceRelation(r.rel, { apology: true }, t0 + 120000);
  assert.equal(r.rel.state, 'reconciling');
  assert.deepEqual(r.events, ['reconciled']);
  r = rm.advanceRelation(r.rel, {}, t0 + 180000);
  assert.equal(r.rel.state, 'normal');
  assert.ok(r.rel.cooldownUntil >= t0 + 180000 + 2 * H - 1);
});

test('không dỗi khi đang trong 2 giờ nghỉ hoặc khi anh đang buồn', () => {
  const t0 = 1_000_000_000_000;
  const cooling = { ...NORMAL, cooldownUntil: t0 + H };
  let r = rm.advanceRelation(cooling, { hostile: true }, t0);
  assert.equal(r.rel.state, 'normal');
  assert.deepEqual(r.events, []);
  r = rm.advanceRelation(NORMAL, { hostile: true, distressed: true }, t0);
  assert.equal(r.rel.state, 'normal');
});

test('đang dỗi mà anh buồn/mệt → thôi dỗi ngay', () => {
  const t0 = 1_000_000_000_000;
  const sulking = { state: 'sulking', since: t0, intensity: 1, sulkTurns: 1, cooldownUntil: 0 };
  const r = rm.advanceRelation(sulking, { distressed: true }, t0 + 60000);
  assert.equal(r.rel.state, 'normal');
  assert.deepEqual(r.events, ['sulk_dropped']);
});

test('xin lỗi lúc bình thường không phải làm lành', () => {
  const r = rm.advanceRelation(NORMAL, { apology: true }, 1_000_000_000_000);
  assert.equal(r.rel.state, 'normal');
  assert.deepEqual(r.events, []);
});

test('giận tự hết sau 12 giờ, nhưng không tự dịu sau 3 lượt', () => {
  const t0 = 1_000_000_000_000;
  const sulking = { state: 'sulking', since: t0, intensity: 1, sulkTurns: 1, cooldownUntil: 0 };
  let r = rm.advanceRelation(sulking, {}, t0 + 12 * H);
  assert.equal(r.rel.state, 'normal');
  assert.deepEqual(r.events, ['sulk_timeout']);
  r = rm.advanceRelation({ ...sulking, sulkTurns: 5 }, {}, t0 + 60000);
  assert.equal(r.rel.state, 'sulking');
  assert.ok(r.rel.intensity > 0.9, String(r.rel.intensity));
});

test('nhận ra lời xin lỗi và lúc anh buồn', () => {
  assert.equal(rm.detectApology('anh xin lỗi em mà'), true);
  assert.equal(rm.detectApology('Anh sai rồi, đừng giận anh nha'), true);
  assert.equal(rm.detectApology('hôm nay đẹp trời'), false);
  assert.equal(rm.detectDistress('hôm nay anh mệt quá'), true);
  assert.equal(rm.detectDistress('anh thấy cô đơn ghê'), true);
  assert.equal(rm.detectDistress('anh vừa ăn phở'), false);
});

test('câu nhắc trong prompt: theo tính cách, không có chữ số', () => {
  assert.equal(rm.relationPromptLine(NORMAL, 'tsundere'), '');
  for (const personality of ['tsundere', 'sweet', 'funny', 'la']) {
    for (const state of ['hurt', 'sulking', 'reconciling']) {
      for (const intensity of [1, 0.2]) {
        const s = rm.relationPromptLine({ ...NORMAL, state, intensity }, personality);
        assert.ok(s.length > 10 && !/\d/.test(s), s);
      }
    }
  }
  assert.ok(rm.relationPromptLine({ ...NORMAL, state: 'sulking', intensity: 1 }, 'tsundere').includes('chối'));
  assert.ok(rm.relationPromptLine({ ...NORMAL, state: 'sulking', intensity: 1 }, 'sweet').includes('ít nói'));
  assert.ok(rm.relationPromptLine({ ...NORMAL, state: 'sulking', intensity: 1 }, 'funny').includes('đùa'));
});

test('ngày kỷ niệm: đúng mốc mới có, câu nhắc không chữ số', () => {
  assert.equal(rm.milestoneToday('2026-11-01', '2026-12-01'), 30);
  assert.equal(rm.milestoneToday('2026-11-01', '2026-12-02'), null);
  assert.equal(rm.milestoneToday('2026-11-24', '2026-12-01'), 7);
  assert.equal(rm.milestoneToday('', '2026-12-01'), null);
  for (const n of rm.MILESTONE_DAYS) {
    const s = rm.milestonePromptLine(n);
    assert.ok(s.length > 10 && !/\d/.test(s), s);
  }
});

test('turnValence tính cả việc Lym có thích lượt đó không', () => {
  assert.equal(rm.turnValence({ lymFeeling: 1 }), 0.5);
  assert.equal(rm.turnValence({ lymFeeling: -1 }), -0.5);
  assert.equal(rm.turnValence({ warm: true, lymFeeling: 1 }), 1);
  assert.equal(rm.turnValence({ hostile: true, lymFeeling: -1 }), -2);
  assert.equal(rm.turnValence({ lymFeeling: -1, isFarewell: true }), 0);
});

test('làm lành: nhận nhiều kiểu chứ không chỉ "xin lỗi"', () => {
  for (const s of ['thôi mà, đừng giận nữa', 'anh thương em mà', 'anh không cố ý', 'làm lành nhé em', 'mình làm hoà đi']) {
    assert.equal(rm.detectApology(s), true, s);
  }
  assert.equal(rm.detectApology('thôi anh đi ngủ đây'), false);
});

test('gắt lây: câu cộc ngắn; không tính câu dài, câu ấm, câu xúc phạm', () => {
  for (const s of ['kệ anh', 'biết rồi', 'nói mãi', 'đừng hỏi nữa', 'để anh yên', 'lại nữa à']) {
    assert.equal(rm.detectSnap(s), true, s);
  }
  assert.equal(rm.detectSnap('anh biết rồi, cảm ơn em', { warm: true }), false);
  assert.equal(rm.detectSnap('công việc phiền quá'), false);
  assert.equal(rm.detectSnap('kệ anh đi em ơi hôm nay anh muốn ngồi một mình nghe nhạc thôi'), false);
  assert.equal(rm.detectSnap('im đi', { hostile: true }), false);
  assert.equal(rm.SNAPS_TO_ANGER, 3);
});

test('câu giận của sweet: ít nói, không đòi dỗ', () => {
  const line = rm.relationPromptLine({ state: 'sulking', intensity: 1 }, 'sweet');
  assert.ok(line.includes('ít nói hẳn'));
  assert.ok(!line.includes('mong anh dỗ'));
});

test('gắt lây: câu thường giống chữ khi bỏ dấu thì không tính (kể anh, nói mai, ừ anh biết rồi)', () => {
  for (const s of ['em kể anh nghe đi', 'kể anh nghe chuyện hôm nay của em', 'ừ anh biết rồi', 'ok anh biết rồi', 'mai nói mai tính', 'em ngồi kế anh nhé']) {
    assert.equal(rm.detectSnap(s), false, s);
  }
  for (const s of ['kệ anh', 'biết rồi', 'anh biết rồi mà', 'nói mãi', 'đừng hỏi nữa']) {
    assert.equal(rm.detectSnap(s), true, s);
  }
});

test('làm lành: không bắt anh hứa, không nhắc lại chuyện cũ', () => {
  const line = rm.relationPromptLine({ state: 'reconciling' }, 'sweet');
  assert.ok(line.includes('không bắt anh hứa'));
});
