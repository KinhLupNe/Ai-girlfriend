const test = require('node:test');
const assert = require('node:assert/strict');
const configStore = require('../electron/services/configStore.cjs');
const personaCore = require('../electron/services/personaCore.cjs');
const { assembleChatContext } = require('../electron/services/contextAssembler.cjs');

const OLD_LINE = 'Trả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà.';

test('bổ sung 3: prompt mẫu cũ đã lưu (câu "1-3 câu") được thay bằng luật mỗi tin một dòng; prompt tự viết khác thì giữ nguyên', () => {
  const old = `Bạn là Lym.\n${OLD_LINE} Không dùng markdown.`;
  const up = configStore.modernizePrompt(old);
  assert.doesNotMatch(up, /1-3 câu/);
  assert.match(up, /mỗi tin một dòng/);
  assert.match(up, /^Bạn là Lym\./);
  assert.equal(configStore.modernizePrompt('Prompt riêng của anh'), 'Prompt riêng của anh');
  for (const p of Object.values(configStore.PERSONALITY_PROMPTS)) assert.doesNotMatch(p, /1-3 câu/);
  const cfg = configStore.normalizeConfig({ systemPrompt: old });
  assert.doesNotMatch(cfg.systemPrompt, /1-3 câu/);
});

test('bổ sung 3: prompt chat dặn trả lời 1–3 tin, mỗi tin một dòng, cấm câu hỏi máy móc', () => {
  const chat = assembleChatContext({ cfg: { personality: 'sweet' }, memory: {}, nowInfo: { time: '15:00', date: '2026-12-09' } });
  const s = chat.systemInstruction;
  assert.doesNotMatch(s, /1-3 câu/);
  assert.match(s, /mỗi tin một dòng/);
});

test('bổ sung 3: nhịp lượt mới: phản ứng → chuyện của em → hỏi cụ thể; anh rủ thì dẫn luôn; cấm "anh muốn nói chuyện gì"', () => {
  const r = personaCore.TURN_RHYTHM;
  assert.match(r, /^\[NHỊP LƯỢT/);
  assert.match(r, /dẫn luôn/);
  assert.match(r, /anh muốn nói chuyện gì/);
  assert.match(r, /cụ thể/);
  assert.match(r, /chào tạm biệt/);
  assert.match(r, /không giả vờ/i);
});

// 18/12/2026 (anh muốn Lym nói ít lại): thường 1 tin 1–2 câu; nhịp lượt không ép đủ 3 phần.
test('nói ít: prompt chat dặn thường chỉ 1 tin; prompt mẫu (cả bản đã lưu kiểu "1–3 tin") cũng ngắn lại', () => {
  const chat = assembleChatContext({ cfg: { personality: 'sweet' }, memory: {}, nowInfo: { time: '15:00', date: '2026-12-09' } });
  assert.match(chat.systemInstruction, /thường chỉ 1 tin/);
  assert.doesNotMatch(chat.systemInstruction, /1–3 tin ngắn/);
  assert.match(personaCore.TURN_RHYTHM, /thường chỉ cần phản ứng/);
  const saved = 'Bạn là Lym.\nTrả lời ngắn gọn như nhắn tin: 1–3 tin, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt. Khác.';
  assert.match(configStore.modernizePrompt(saved), /thường 1 tin/);
  for (const p of Object.values(configStore.PERSONALITY_PROMPTS)) assert.doesNotMatch(p, /1–3 tin/);
});
