// Final review I1: back in solo, the lines a guest said (and Lym's answers to them)
// reach his prompts labelled, never as his own words. Lym hides nothing from him (Q3),
// so the rows are labelled, not dropped. Without such rows nothing changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { assembleChatContext, labelGuestRows } = require('../electron/services/contextAssembler.cjs');

const ROWS = [
  { role: 'user', content: 'hôm nay anh mệt quá', time: '20:00', ts: 1 },
  { role: 'assistant', content: 'anh nghỉ chút đi', time: '20:00', ts: 1 },
  { role: 'user', content: 'em chào mẹ anh đi', time: '20:01', ts: 2, speaker: 'owner', present: ['owner'] },
  { role: 'user', content: 'bác đau lưng lắm', time: '20:02', ts: 3, speaker: 'p_me', present: ['owner', 'p_me'] },
  { role: 'assistant', content: 'dạ bác nhớ chườm nóng nha', time: '20:02', ts: 3, present: ['owner', 'p_me'] },
  { role: 'user', content: 'ai đấy', time: '20:03', ts: 4, speaker: 'stranger', present: ['owner', 'p_me', 'stranger'] },
  { role: 'assistant', content: 'dạ em là Lym', time: '20:03', ts: 4, present: ['owner', 'p_me', 'stranger'] },
  { role: 'user', content: 'mẹ về rồi em ơi', time: '20:10', ts: 5, speaker: 'owner', present: ['owner'] },
  { role: 'assistant', content: 'vâng anh', time: '20:10', ts: 5, present: ['owner'] }
];
const nameOf = (id) => (id === 'p_me' ? 'mẹ anh' : '');

test('I1: labelGuestRows gắn nhãn câu của khách và câu em trả lời khách; câu của anh giữ nguyên', () => {
  const out = labelGuestRows(ROWS, nameOf);
  assert.equal(out[3].content, '[lúc có mẹ anh] mẹ anh: bác đau lưng lắm');
  assert.equal(out[4].content, '[em nói với mẹ anh]: dạ bác nhớ chườm nóng nha');
  assert.equal(out[5].content, '[lúc có mẹ anh, khách] khách: ai đấy');
  assert.equal(out[6].content, '[em nói với khách]: dạ em là Lym');
  for (const i of [0, 1, 2, 7, 8]) assert.equal(out[i], ROWS[i], `row ${i} untouched`);
  // No resolver: every guest is "khách".
  assert.equal(labelGuestRows(ROWS)[3].content, '[lúc có khách] khách: bác đau lưng lắm');
  // Input never mutated.
  assert.equal(ROWS[3].content, 'bác đau lưng lắm');
});

test('I1: prompt solo có lịch sử lúc có khách thì thấy nhãn, câu của khách không thành câu của anh', () => {
  const out = assembleChatContext({
    cfg: { characterName: 'Lym', personality: 'tsundere' },
    memory: { recentMessages: ROWS, facts: [], episodes: [] },
    currentUserText: 'nãy mẹ nói gì',
    nowInfo: { full: 'x', date: 'd', time: 't' },
    speakerName: nameOf
  });
  const contents = out.historyMessages.map((m) => m.content);
  assert.ok(contents.includes('[20:02] [lúc có mẹ anh] mẹ anh: bác đau lưng lắm'), JSON.stringify(contents));
  assert.ok(contents.includes('[em nói với mẹ anh]: dạ bác nhớ chườm nóng nha'));
  assert.ok(!contents.includes('[20:02] bác đau lưng lắm'));
  assert.ok(contents.includes('[20:00] hôm nay anh mệt quá'));
});

test('I1: không có dòng của khách thì lịch sử giống hệt khi không truyền speakerName', () => {
  const owner = ROWS.slice(0, 3);
  const base = { cfg: { characterName: 'Lym' }, memory: { recentMessages: owner }, nowInfo: { full: 'x', date: 'd', time: 't' } };
  assert.deepEqual(assembleChatContext({ ...base, speakerName: nameOf }), assembleChatContext(base));
});

test('I1: câu xem màn hình đọc lịch sử có nhãn', () => {
  const { screenWatchHistory } = require('../electron/services/llmService.cjs');
  const out = screenWatchHistory(ROWS, nameOf);
  assert.equal(out.length, 6);
  assert.deepEqual(out[0], { role: 'user', content: '[20:02] [lúc có mẹ anh] mẹ anh: bác đau lưng lắm' });
  assert.deepEqual(out[1], { role: 'assistant', content: '[em nói với mẹ anh]: dạ bác nhớ chườm nóng nha' });
  // Owner-only history: same as before ("[time] content" for his lines).
  assert.deepEqual(screenWatchHistory(ROWS.slice(0, 2)), [
    { role: 'user', content: '[20:00] hôm nay anh mệt quá' },
    { role: 'assistant', content: 'anh nghỉ chút đi' }
  ]);
});

test('I1: Live nạp lại 8 dòng gần nhất có nhãn, dòng thường giữ như cũ', () => {
  const { liveContextTurns } = require('../electron/services/liveService.cjs');
  const turns = liveContextTurns(ROWS, nameOf);
  const texts = turns.map((t) => t.parts[0].text);
  assert.ok(texts.includes('[lúc có mẹ anh] mẹ anh: bác đau lưng lắm'), JSON.stringify(texts));
  assert.ok(texts.includes('[em nói với mẹ anh]: dạ bác nhớ chườm nóng nha'));
  assert.equal(turns.find((t) => t.parts[0].text === 'vâng anh').role, 'model');
  // Owner-only rows: same as the old filter (drop rows starting with "[").
  const plain = [{ role: 'user', content: 'chào em' }, { role: 'assistant', content: '[emotion:happy] chào anh' }, { role: 'assistant', content: 'nhớ anh' }];
  assert.deepEqual(liveContextTurns(plain), [
    { role: 'user', parts: [{ text: 'chào em' }] },
    { role: 'model', parts: [{ text: 'nhớ anh' }] }
  ]);
});
