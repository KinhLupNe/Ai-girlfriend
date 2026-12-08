const test = require('node:test');
const assert = require('node:assert/strict');
const {
  detectFarewell,
  createMoodService,
  formatMoodPromptBlock,
  applyTimeDecay
} = require('../electron/services/moodService.cjs');
const { makeTempDir } = require('./helpers.cjs');

const FAREWELL = [
  'bye em',
  'tạm biệt nhé',
  'anh đi ngủ đây',
  'ngủ ngon nha',
  'anh off đây',
  'anh đi làm đây',
  'mai nói chuyện tiếp',
  'thôi anh đi tắm đã',
  'gn em',
  'anh đi học nhé',
  'Thôi anh đi ngủ đây, em ngủ ngon nhé!',
  'bai bai em',
  'bai em nhé',
  'thôi anh đi tắm rồi nói chuyện sau'
];
const NOT_FAREWELL = [
  'em ngủ ngon không',
  'hôm qua anh đi làm mệt lắm',
  'bye bye là gì',
  'anh không muốn tạm biệt em',
  'chơi game tiếp nào',
  'anh chưa đi ngủ đâu',
  'em đi ngủ chưa?',
  'bài hát này hay quá',
  'anh đang làm bài tập',
  'em mở bài nhạc đi',
  'cuối tuần mình đi ăn nhé',
  'mai mình đi chơi nhé',
  'anh vừa đi tắm rồi',
  'hôm nay anh đã đi làm rồi',
  ''
];

test('detectFarewell nhận đúng', () => {
  for (const t of FAREWELL) assert.equal(detectFarewell(t), true, t);
});

test('detectFarewell không bắt nhầm', () => {
  for (const t of NOT_FAREWELL) assert.equal(detectFarewell(t), false, t);
});

function makeMood() {
  return createMoodService({ dataDir: makeTempDir() });
}

const T0 = Date.parse('2026-12-08T13:00:00Z');

test('tạm biệt không trừ affection và trả về isFarewell', () => {
  const mood = makeMood();
  mood.updateAfterTurn({ charId: 'c', userText: 'chào em', nowTs: T0 });
  const before = mood.getMood('c', 'tsundere', T0 + 1000).affection;
  const after = mood.updateAfterTurn({
    charId: 'c',
    userText: 'anh đi ngủ đây',
    assistantEmotion: 'sad',
    llmMoodSignal: { dp: -2, de: 0, da: -2, reason: 'buồn vì anh đi' },
    nowTs: T0 + 2000
  });
  assert.equal(after.isFarewell, true);
  assert.ok(after.affection >= before, `${after.affection} >= ${before}`);
});

test('câu thường trả về isFarewell false', () => {
  const mood = makeMood();
  const out = mood.updateAfterTurn({ charId: 'c', userText: 'hôm nay trời đẹp', nowTs: T0 });
  assert.equal(out.isFarewell, false);
});

test('sulkStreak tăng với angry/sad, reset với happy', () => {
  const mood = makeMood();
  let out = mood.updateAfterTurn({ charId: 'c', userText: 'x', assistantEmotion: 'angry', nowTs: T0 });
  assert.equal(out.sulkStreak, 1);
  out = mood.updateAfterTurn({ charId: 'c', userText: 'x', assistantEmotion: 'sad', nowTs: T0 + 1000 });
  assert.equal(out.sulkStreak, 2);
  out = mood.updateAfterTurn({ charId: 'c', userText: 'x', assistantEmotion: 'happy', nowTs: T0 + 2000 });
  assert.equal(out.sulkStreak, 0);
});

test('sulkStreak về 0 sau khi vắng ≥ 4h', () => {
  const decayed = applyTimeDecay({ lastInteractionAt: T0, pleasure: 0, energy: 0.5, affection: 50, sulkStreak: 3 }, 'tsundere', T0 + 4 * 3600000);
  assert.equal(decayed.sulkStreak, 0);
  const fresh = applyTimeDecay({ lastInteractionAt: T0, pleasure: 0, energy: 0.5, affection: 50, sulkStreak: 3 }, 'tsundere', T0 + 3600000);
  assert.equal(fresh.sulkStreak, 3);
});

test('formatMoodPromptBlock thêm dòng dịu lại khi sulkStreak>=2', () => {
  const mood = makeMood();
  mood.updateAfterTurn({ charId: 'c', userText: 'x', assistantEmotion: 'angry', nowTs: T0 });
  const out = mood.updateAfterTurn({ charId: 'c', userText: 'x', assistantEmotion: 'angry', nowTs: T0 + 1000 });
  const block = formatMoodPromptBlock(out);
  assert.ok(block.includes('- Em đã dỗi đủ rồi: lượt này hãy dịu lại, nói chuyện bình thường với anh.'));
  const calm = mood.updateAfterTurn({ charId: 'c', userText: 'x', assistantEmotion: 'happy', nowTs: T0 + 2000 });
  assert.ok(!formatMoodPromptBlock(calm).includes('dỗi đủ rồi'));
});

test('formatMoodPromptBlock thêm dòng tạm biệt khi isFarewell', () => {
  const mood = makeMood();
  const m = mood.getMood('c', 'tsundere', T0);
  assert.ok(
    formatMoodPromptBlock(m, { isFarewell: true }).includes(
      '- Anh đang chào tạm biệt: đáp ngắn, ấm áp, chúc anh, không níu kéo.'
    )
  );
  assert.ok(!formatMoodPromptBlock(m).includes('Anh đang chào tạm biệt'));
});

test('absenceNote 48h: dỗi yêu một câu, không hỏi đi đâu, không kể em chờ, không đếm số ngày', () => {
  const decayed = applyTimeDecay({ lastInteractionAt: T0, pleasure: 0, energy: 0.5, affection: 50 }, 'tsundere', T0 + 50 * 3600000);
  assert.ok(!decayed.absenceNote.includes('muốn trách yêu nhẹ một chút'));
  assert.equal(
    decayed.absenceNote,
    'Anh vắng mấy ngày mới quay lại; em nhớ anh, có thể dỗi yêu đúng một câu rồi mừng và hỏi thăm anh. Không hỏi anh đi đâu, không kể là em đã chờ.'
  );
});
