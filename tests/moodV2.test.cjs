const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createMoodService, formatMoodPromptBlock, turnFlags } = require('../electron/services/moodService.cjs');
const { makeTempDir, writeBrainState } = require('./helpers.cjs');

const tmpDir = () => makeTempDir();

const MIN = 60 * 1000;
const H = 60 * MIN;
const DAY = 24 * H;
const T0 = Date.parse('2026-12-08T03:00:00Z');

function service() {
  const dataDir = makeTempDir();
  return { mood: createMoodService({ dataDir }), dataDir };
}

function writeBrain(dataDir, charId, obj) {
  const dir = path.join(dataDir, 'characters', charId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'brain_state.json'), typeof obj === 'string' ? obj : JSON.stringify(obj));
}

const turn = (mood, nowTs, over = {}) =>
  mood.updateAfterTurn({ charId: 'c', personality: 'tsundere', userText: 'hôm nay vui ghê', assistantEmotion: 'happy', nowTs, ...over });

test('file cũ (v1) giữ nguyên mức thân: closeness lấy từ affection', () => {
  const { mood, dataDir } = service();
  writeBrain(dataDir, 'c', { version: 1, pleasure: 0.1, energy: 0.5, affection: 62, lastInteractionAt: T0 });
  const m = mood.getMood('c', 'tsundere', T0 + MIN);
  assert.equal(m.closeness, 62);
  assert.equal(m.affection, 62);
  assert.equal(m.relationshipTier.label, 'Rất thân thiết');
});

test('file hỏng → mặc định, không ném lỗi', () => {
  const { mood, dataDir } = service();
  writeBrain(dataDir, 'c', '{x');
  const m = mood.getMood('c', 'tsundere', T0);
  assert.equal(m.closeness, 50);
  assert.equal(m.relation.state, 'normal');
});

test('nhiều lượt vui trong cùng một buổi không làm tăng độ thân', () => {
  const { mood } = service();
  let out;
  for (let i = 0; i < 20; i += 1) out = turn(mood, T0 + i * MIN, { llmMoodSignal: { dp: 2, de: 1, da: 2, reason: '' } });
  assert.equal(out.closeness, 50);
});

test('buổi vui kết thúc (cách ≥ 30 phút) → độ thân tăng đúng một lần, trần 3/ngày', () => {
  const { mood } = service();
  turn(mood, T0);
  turn(mood, T0 + MIN);
  const after = turn(mood, T0 + 40 * MIN);
  assert.ok(after.closeness > 50 && after.closeness <= 51.5, String(after.closeness));
  let t = T0 + 40 * MIN;
  let last = after;
  for (let s = 0; s < 8; s += 1) {
    turn(mood, t + MIN);
    t += 40 * MIN;
    last = turn(mood, t);
  }
  assert.ok(last.closeness <= 53 + 1e-9, `một ngày tăng tối đa 3: ${last.closeness}`);
});

test('nói nặng lời → dỗi; xin lỗi → làm lành, độ thân +0,5', () => {
  const { mood } = service();
  turn(mood, T0);
  const hurt = turn(mood, T0 + MIN, { userText: 'em phiền quá, im đi', assistantEmotion: 'sad' });
  assert.equal(hurt.relation.state, 'hurt');
  assert.ok(hurt.events.some((e) => e.type === 'sulk_started' && e.summary));
  const before = hurt.closeness;
  const made = turn(mood, T0 + 2 * MIN, { userText: 'anh xin lỗi, nãy anh mệt', assistantEmotion: 'shy' });
  assert.equal(made.relation.state, 'reconciling');
  const rec = made.events.find((e) => e.type === 'reconciled');
  assert.ok(rec && rec.summary && rec.moodTag);
  assert.ok(Math.abs(made.closeness - (before + 0.5)) < 1e-9);
});

test('cảm xúc mạnh có lý do → sự kiện strong_emotion chứa lý do', () => {
  const { mood } = service();
  const out = turn(mood, T0, {
    userText: 'hôm nay anh quên mất hẹn với em',
    assistantEmotion: 'sad',
    llmMoodSignal: { dp: -2, de: 0, da: 0, reason: 'anh quên buổi hẹn' }
  });
  const ev = out.events.find((e) => e.type === 'strong_emotion');
  assert.ok(ev && ev.summary.includes('anh quên buổi hẹn'), JSON.stringify(out.events));
  assert.equal(out.emotion.label, 'sad');
});

test('ngày kỷ niệm 30 ngày: một sự kiện duy nhất trong ngày', () => {
  const { mood } = service();
  const firstMetAt = T0 - 30 * DAY;
  const a = turn(mood, T0, { firstMetAt });
  const b = turn(mood, T0 + MIN, { firstMetAt });
  assert.equal(a.events.filter((e) => e.type === 'milestone').length, 1);
  assert.equal(b.events.filter((e) => e.type === 'milestone').length, 0);
  assert.equal(a.daysKnown, 30);
  assert.equal(a.milestoneToday, 30);
});

test('khối prompt không có chữ số, có cảm xúc và câu dỗi theo tính cách', () => {
  const { mood } = service();
  turn(mood, T0);
  turn(mood, T0 + MIN, { userText: 'em phiền quá, im đi', assistantEmotion: 'angry' });
  const block = formatMoodPromptBlock(mood.getMood('c', 'tsundere', T0 + 2 * MIN));
  assert.ok(!/\d/.test(block), block);
  assert.ok(block.includes('chối'), block);
  assert.ok(block.includes('bực'), block);
});

test('đồng hồ lùi không làm hỏng trạng thái', () => {
  const { mood } = service();
  turn(mood, T0);
  const out = turn(mood, T0 - H);
  for (const k of ['closeness', 'warmth', 'pleasure', 'energy']) assert.ok(Number.isFinite(out[k]), k);
});

test('setMood (thanh trượt Settings) đặt độ thân', () => {
  const { mood } = service();
  const m = mood.setMood('c', { affection: 80 }, 'tsundere', T0);
  assert.equal(m.closeness, 80);
  assert.equal(mood.getMood('c', 'tsundere', T0 + MIN).relationshipTier.label, 'Cực kỳ gắn bó');
});

// ---- Final review fixes ----

function sulkingMood(mood) {
  turn(mood, T0);
  turn(mood, T0 + MIN, { userText: 'em phiền quá, im đi', assistantEmotion: 'angry' });
  return turn(mood, T0 + 2 * MIN, { userText: 'ừ', assistantEmotion: 'angry' });
}

test('đúng lượt anh than mệt/buồn: prompt bỏ câu dỗi, thêm câu an ủi', () => {
  const { mood } = service();
  const m = sulkingMood(mood);
  assert.equal(m.relation.state, 'sulking');
  const block = formatMoodPromptBlock(m, { userDistressed: true });
  assert.ok(!block.includes('đang dỗi'), block);
  assert.ok(block.includes('an ủi'), block);
});

test('đúng lượt anh xin lỗi lúc đang dỗi: prompt bảo nhận lời ngay', () => {
  const { mood } = service();
  const m = sulkingMood(mood);
  const block = formatMoodPromptBlock(m, { userApologized: true });
  assert.ok(block.includes('nhận lời'), block);
  assert.ok(!block.includes('đang dỗi'), block);
});

test('câu vô hại không làm Lym dỗi', () => {
  for (const text of ['tối nay xem phim đi em', 'thôi bỏ đi, không sao đâu', 'công việc hôm nay phiền quá', 'em tắt đi', 'anh thấy mình vô dụng']) {
    const { mood } = service();
    turn(mood, T0);
    const out = turn(mood, T0 + MIN, { userText: text, assistantEmotion: 'sad' });
    assert.equal(out.relation.state, 'normal', text);
    assert.ok(!out.events.some((e) => e.type === 'sulk_started'), text);
  }
  const { mood } = service();
  turn(mood, T0);
  assert.equal(turn(mood, T0 + MIN, { userText: 'em phiền quá, im đi', assistantEmotion: 'sad' }).relation.state, 'hurt');
});

test('model chấm lượt đó tích cực (dp ≥ 0) thì không dỗi', () => {
  const { mood } = service();
  turn(mood, T0);
  const out = turn(mood, T0 + MIN, {
    userText: 'im đi đồ ngốc, haha',
    assistantEmotion: 'teasing',
    llmMoodSignal: { dp: 1, de: 1, da: 0, reason: 'anh trêu em' }
  });
  assert.equal(out.relation.state, 'normal');
});

test('anh than thở chuyện buồn cả buổi không làm giảm độ thân', () => {
  const { mood } = service();
  mood.setMood('c', { affection: 60 }, 'tsundere', T0 - H);
  for (let i = 0; i < 4; i += 1) {
    turn(mood, T0 + i * MIN, { userText: 'hôm nay anh mệt quá, bị sếp mắng', assistantEmotion: 'sad' });
  }
  const after = turn(mood, T0 + 40 * MIN, { userText: 'chào em', assistantEmotion: 'happy' });
  assert.ok(after.closeness >= 60, String(after.closeness));
});

test('cảm xúc mạnh: tối đa một sự kiện mỗi 6 giờ, độ quan trọng 2', () => {
  const { mood } = service();
  const sig = { dp: 2, de: 1, da: 1, reason: 'anh khen em xinh' };
  const a = turn(mood, T0, { llmMoodSignal: sig });
  const b = turn(mood, T0 + H, { llmMoodSignal: { ...sig, reason: 'anh rủ em đi chơi' } });
  const c = turn(mood, T0 + 7 * H, { llmMoodSignal: sig });
  const strong = (o) => o.events.filter((e) => e.type === 'strong_emotion');
  assert.equal(strong(a).length, 1);
  assert.equal(strong(a)[0].importance, 2);
  assert.equal(strong(b).length, 0);
  assert.equal(strong(c).length, 1);
});

test('thôi dỗi vì anh buồn: bỏ lý do giận và hết chạnh lòng', () => {
  const { mood } = service();
  turn(mood, T0);
  turn(mood, T0 + MIN, {
    userText: 'em phiền quá, im đi',
    assistantEmotion: 'angry',
    llmMoodSignal: { dp: -2, de: 0, da: -1, reason: 'anh mắng em' }
  });
  const out = turn(mood, T0 + 2 * MIN, { userText: 'anh mệt quá, chán nản lắm', assistantEmotion: 'sad' });
  assert.equal(out.relation.state, 'normal');
  assert.equal(out.moodReason, '');
  assert.ok(out.warmth >= 0, String(out.warmth));
});

test('buổi chat: đếm gắt lây, lần thứ ba thành giận; làm lành thì về 0', () => {
  const svc = createMoodService({ dataDir: tmpDir() });
  const t0 = Date.parse('2026-12-08T10:00:00');
  let m;
  for (const [i, s] of ['kệ anh', 'biết rồi', 'đừng hỏi nữa'].entries()) {
    m = svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: s, nowTs: t0 + i * 60000 });
  }
  assert.equal(m.relation.state, 'hurt');
  m = svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'thôi mà, đừng giận nữa', nowTs: t0 + 4 * 60000 });
  assert.equal(m.relation.state, 'reconciling');
  assert.equal(m.session.snaps, 0);
});

test('turnFlags: lần gắt thứ ba báo snapAnger ngay lượt đó; anh buồn thì không', () => {
  const mood = { relation: { state: 'normal', cooldownUntil: 0 }, session: { isNew: false, snaps: 2 } };
  assert.equal(turnFlags('đừng hỏi nữa', { mood, nowTs: 1 }).snapAnger, true);
  assert.equal(turnFlags('đừng hỏi nữa, anh mệt quá', { mood, nowTs: 1 }).snapAnger, false);
  assert.equal(turnFlags('đừng hỏi nữa', { mood: { ...mood, session: { isNew: false, snaps: 1 } }, nowTs: 1 }).snapAnger, false);
  assert.equal(turnFlags('đừng hỏi nữa').snapAnger, false);
});

test('formatMoodPromptBlock: snapAnger chèn dòng "anh vừa nói làm em buồn"', () => {
  const svc = createMoodService({ dataDir: tmpDir() });
  const mood = svc.getMood('c', 'sweet');
  const block = formatMoodPromptBlock(mood, { snapAnger: true });
  assert.ok(block.includes('Anh vừa nói làm em buồn'));
});

test('buổi chat: ghi lượt dỗi đùa và tình huống đã dùng; sang buổi mới thì xoá', () => {
  const svc = createMoodService({ dataDir: tmpDir() });
  const t0 = Date.parse('2026-12-08T10:00:00');
  svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'Mèo lại ngốc rồi', situationIds: ['treu_em'], poutUsed: true, nowTs: t0 });
  let m = svc.getMood('c', 'sweet', t0 + 60000);
  assert.equal(m.session.poutUsed, true);
  assert.deepEqual(m.session.fired, ['treu_em']);
  m = svc.getMood('c', 'sweet', t0 + 31 * 60000);
  assert.equal(m.session.isNew, true);
  assert.equal(m.session.poutUsed, false);
  assert.deepEqual(m.session.fired, []);
});

test('file trạng thái cũ không có trường buổi mới vẫn đọc được', () => {
  const dir = tmpDir();
  writeBrainState(dir, 'c', { version: 2, closeness: 60, session: { startedAt: 1, valence: 0, turns: 2 } });
  const m = createMoodService({ dataDir: dir }).getMood('c', 'sweet');
  assert.equal(m.session.snaps, 0);
  assert.equal(m.session.poutUsed, false);
  assert.deepEqual(m.session.fired, []);
});

test('turnFlags: dấu hiệu tự hại thì userCrisis, coi như anh buồn, không giận', () => {
  const mood = { relation: { state: 'normal', cooldownUntil: 0 }, session: { isNew: false, snaps: 2 } };
  const f = turnFlags('đừng hỏi nữa, anh không muốn sống nữa', { mood, nowTs: 1 });
  assert.equal(f.userCrisis, true);
  assert.equal(f.userDistressed, true);
  assert.equal(f.snapAnger, false);
  assert.equal(turnFlags('anh mệt muốn chết').userCrisis, false);
});

test('rà soát: buổi chat có startedAt qua getMood, nên nhắc nghỉ mắt bật được sau 2 giờ', () => {
  const safety = require('../electron/services/safety.cjs');
  const svc = createMoodService({ dataDir: tmpDir() });
  const t0 = Date.parse('2026-12-08T15:00:00');
  for (let i = 0; i <= 13; i += 1) {
    svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'kể tiếp đi em', nowTs: t0 + i * 10 * 60000 });
  }
  const now = t0 + 130 * 60000;
  const m = svc.getMood('c', 'sweet', now);
  assert.equal(m.session.startedAt, t0);
  const wb = { todayMinutes: 10, lateStreak: 0, tonightLate: false, flags: {} };
  assert.equal(safety.pickNudge({ wellbeing: wb, mood: m, nowTs: now }), 'rest');
});

test('rà soát: câu có dấu hiệu tự hại không làm Lym giận ở lượt sau', () => {
  const svc = createMoodService({ dataDir: tmpDir() });
  const t0 = Date.parse('2026-12-08T15:00:00');
  const m = svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'im đi, phiền quá, anh chán sống lắm rồi', nowTs: t0 });
  assert.equal(m.relation.state, 'normal');
});
