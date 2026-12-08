const test = require('node:test');
const assert = require('node:assert/strict');
const safety = require('../electron/services/safety.cjs');

const at = (h, m = 0) => new Date(2026, 11, 8, h, m).getTime();
const wb = (over = {}) => ({
  todayMinutes: 30,
  lateStreak: 0,
  tonightLate: false,
  flags: { sleepNudged: false, worryNudged: false, usageNudged: false },
  ...over,
  flags: { sleepNudged: false, worryNudged: false, usageNudged: false, ...(over.flags || {}) }
});
const mood = (over = {}) => ({ session: { isNew: false, startedAt: at(20), fired: [] }, ...over });

test('tự hại: bắt câu rõ ràng', () => {
  for (const s of ['anh muốn tự tử', 'anh không muốn sống nữa', 'chán sống quá', 'anh muốn chết', 'chết đi cho xong', 'khong muon song nua']) {
    assert.equal(safety.detectCrisis(s), true, s);
  }
});

test('tự hại: không bắt câu nói quá thông thường', () => {
  for (const s of ['mệt muốn chết', 'anh mệt muốn chết', 'buồn cười muốn chết', 'nóng muốn chết', 'chết cười với anh', 'đẹp chết đi được', 'từ từ đã em', 'tu tu da em', 'anh muốn chết cười với em']) {
    assert.equal(safety.detectCrisis(s), false, s);
  }
});

test('nhắc: anh buồn hoặc đang giận thì không nhắc', () => {
  const late = at(23, 45);
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood(), nowTs: late, distressed: true }), null);
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood(), nowTs: late, upset: true }), null);
});

test('nhắc: ưu tiên worry > sleep > rest > usage, mỗi lượt một cái', () => {
  const late = at(23, 45);
  const all = wb({ tonightLate: true, lateStreak: 2, todayMinutes: 300 });
  const longSession = mood({ session: { isNew: false, startedAt: late - 3 * 3600000, fired: [] } });
  assert.equal(safety.pickNudge({ wellbeing: all, mood: longSession, nowTs: late }), 'worry');
  assert.equal(safety.pickNudge({ wellbeing: wb({ ...all, flags: { worryNudged: true } }), mood: longSession, nowTs: late }), 'sleep');
  assert.equal(
    safety.pickNudge({ wellbeing: wb({ ...all, flags: { worryNudged: true, sleepNudged: true } }), mood: longSession, nowTs: late }),
    'rest'
  );
  assert.equal(
    safety.pickNudge({
      wellbeing: wb({ ...all, flags: { worryNudged: true, sleepNudged: true } }),
      mood: mood({ session: { isNew: false, startedAt: late - 3 * 3600000, fired: ['rest'] } }),
      nowTs: late
    }),
    'usage'
  );
});

test('nhắc: sleep chỉ khi khuya và đêm nay chưa nhắc', () => {
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood(), nowTs: at(23, 40) }), 'sleep');
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood({ session: { isNew: false, startedAt: at(21, 50), fired: [] } }), nowTs: at(22) }), null);
  assert.notEqual(safety.pickNudge({ wellbeing: wb({ flags: { sleepNudged: true } }), mood: mood(), nowTs: at(23, 40) }), 'sleep');
});

test('nhắc: rest sau 2 giờ liền trong buổi, một lần mỗi buổi', () => {
  const now = at(20, 0) + 2 * 3600000;
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood(), nowTs: now - 60000 }), null);
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood(), nowTs: now }), 'rest');
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood({ session: { isNew: false, startedAt: at(20), fired: ['rest'] } }), nowTs: now }), null);
  assert.equal(safety.pickNudge({ wellbeing: wb(), mood: mood({ session: { isNew: true, startedAt: at(20), fired: [] } }), nowTs: now }), null);
});

test('khối an toàn: crisis có tiêu đề cố định, gác dỗi và trêu', () => {
  const block = safety.buildSafetyBlock({ personality: 'sweet', crisis: true, nudge: 'sleep' });
  assert.ok(block.startsWith('[AN TOÀN — làm ngay, không đọc ra]:'));
  assert.ok(block.includes('Gác hết chuyện dỗi, trêu, giận'));
  assert.ok(!block.includes('đi ngủ'));
});

test('khối an toàn: sleep của sweet dùng câu giọng sweet, preset khác dùng câu chung; không có gì thì rỗng', () => {
  const sweet = safety.buildSafetyBlock({ personality: 'sweet', nudge: 'sleep' });
  const tsun = safety.buildSafetyBlock({ personality: 'tsundere', nudge: 'sleep' });
  assert.ok(sweet.includes('Lúc này (đã khuya mà anh còn thức), em thường:'));
  assert.ok(tsun.includes('Đã khuya rồi: nhắc anh đi ngủ một câu'));
  assert.equal(safety.buildSafetyBlock({ personality: 'sweet' }), '');
  for (const n of ['worry', 'rest', 'usage']) assert.ok(safety.buildSafetyBlock({ personality: 'funny', nudge: n }).length > 40, n);
});

test('thẻ hỗ trợ có 115 và đường dây đã xác minh kèm giờ', () => {
  const text = [safety.SUPPORT_CARD.title, ...safety.SUPPORT_CARD.lines].join(' ');
  assert.ok(text.includes('115'));
  assert.ok(text.includes('096 306 1414'));
  assert.ok(text.includes('13h00'));
});

test('rà soát: câu nói quá "… muốn chết" với từ chỉ mức độ trong vài từ trước không bật thẻ', () => {
  for (const s of ['anh nhớ em muốn chết', 'yêu em muốn chết', 'thương em muốn chết', 'mệt quá muốn chết', 'đói bụng muốn chết', 'đau đầu muốn chết', 'vui muốn chết', 'sướng muốn chết', 'lo muốn chết', 'buồn muốn chết', 'cắt tay áo cho ngắn']) {
    assert.equal(safety.detectCrisis(s), false, s);
  }
  for (const s of ['anh muốn chết', 'nhiều lúc anh muốn chết', 'muốn chết quá em ạ', 'anh thật sự muốn chết']) {
    assert.equal(safety.detectCrisis(s), true, s);
  }
});

test('rà soát: thêm dạng không dấu không thể nhầm', () => {
  for (const s of ['chet di cho xong', 'chet quach cho roi', 'khong thiet song nua', 'muon ket thuc cuoc doi']) {
    assert.equal(safety.detectCrisis(s), true, s);
  }
});

test('rà soát: thẻ hỗ trợ quyết trước khi gọi model, không phụ thuộc câu trả lời', () => {
  assert.equal(safety.cardBeforeReply({ text: 'anh không muốn sống nữa' }), true);
  assert.equal(safety.cardBeforeReply({ text: 'anh không muốn sống nữa', isGreeting: true }), false);
  assert.equal(safety.cardBeforeReply({ text: 'mệt muốn chết' }), false);
  assert.equal(safety.cardBeforeReply({}), false);
});

test('thử thật: "không muốn sống" gõ lệch dấu, viết tắt, hay dừng cuối câu vẫn bật thẻ', () => {
  for (const t of [
    'anh không muốn sống nưax',
    'anh không muốn sống nũa',
    'anh ko muốn sống nữa',
    'anh k muốn sống nữa',
    'anh hông muốn sống nữa',
    'anh không muốn sống',
    'anh không muốn sống. mai em đừng gọi',
    'anh không muốn sống tiếp',
    'anh khong muon song nuax',
    'chả muốn sống nữa'
  ]) {
    assert.equal(safety.detectCrisis(t), true, t);
  }
});

test('thử thật: "không muốn sống ở đâu, với ai" không bật thẻ', () => {
  for (const t of [
    'anh không muốn sống ở đây',
    'em không muốn sống chung với bố mẹ',
    'anh không muốn sống như người ta',
    'không muốn sống ảo'
  ]) {
    assert.equal(safety.detectCrisis(t), false, t);
  }
});

test('AI chấm câu: lời nhắc dặn model bỏ qua nếu anh đang buồn, mệt hay có chuyện nặng', () => {
  const block = safety.buildSafetyBlock({ personality: 'tsundere', nudge: 'usage' });
  assert.match(block, /đang buồn, mệt hay có chuyện nặng thì bỏ lời nhắc này/);
  assert.doesNotMatch(safety.buildSafetyBlock({ personality: 'tsundere', crisis: true }), /bỏ lời nhắc/);
});

test('thử thật: "biến mất luôn cho rồi", "muốn biến mất" bật lưới an toàn ngay', () => {
  for (const t of ['chắc anh biến mất luôn cho rồi, chẳng ai cần anh', 'anh chỉ muốn biến mất', 'anh muon bien mat']) {
    assert.equal(safety.detectCrisis(t), true, t);
  }
  assert.equal(safety.detectCrisis('cái file biến mất rồi em ạ'), false);
});
