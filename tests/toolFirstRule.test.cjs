// Đo 09/12/2026: cùng prompt lượt "bật nhạc piano", 3.5 chỉ hứa "để em bật"
// mà không gọi công cụ; thay phần đầu prompt bằng 1 câu thì gọi ngay. Nghi luật
// "Dòng đầu tiên BẮT BUỘC mở đầu bằng tag cảm xúc" ép model viết chữ trước.
const test = require('node:test');
const assert = require('node:assert/strict');
const { assembleChatContext, TOOL_FIRST_RULE } = require('../electron/services/contextAssembler.cjs');

const base = { cfg: { personality: 'sweet' }, memory: {}, nowInfo: { time: '15:00', date: '2026-12-09' } };

test('có công cụ: luật định dạng dặn gọi công cụ trước rồi mới nói, không hứa suông; tag cảm xúc chỉ cho phần chữ', () => {
  const s = assembleChatContext({ ...base, toolsHint: '[CÔNG CỤ ĐANG BẬT (FUNCTION CALLING)]: youtube_action' }).systemInstruction;
  assert.ok(s.includes(TOOL_FIRST_RULE));
  assert.match(TOOL_FIRST_RULE, /gọi công cụ ngay/i);
  assert.match(TOOL_FIRST_RULE, /để em bật/);
  assert.doesNotMatch(s, /Dòng đầu tiên BẮT BUỘC/);
  assert.match(s, /Phần chữ .*mở đầu bằng đúng 1 tag cảm xúc/);
  assert.ok(s.indexOf(TOOL_FIRST_RULE) < s.indexOf('Phần chữ'), 'luật gọi công cụ đứng trước luật tag cảm xúc');
});

test('không có công cụ (công cụ tắt): không có dòng dặn gọi công cụ', () => {
  const s = assembleChatContext(base).systemInstruction;
  assert.ok(!s.includes(TOOL_FIRST_RULE));
  assert.match(s, /mở đầu bằng đúng 1 tag cảm xúc/);
});

test('luật hẹp lại (09/12, Lym tự đổi bài khi anh chỉ hỏi giờ): chỉ làm khi anh nhờ rõ hoặc đồng ý rõ; hỏi chuyện khác thì chỉ trả lời; không chắc thì hỏi', () => {
  assert.match(TOOL_FIRST_RULE, /nhờ rõ/);
  assert.match(TOOL_FIRST_RULE, /đồng ý rõ/);
  assert.match(TOOL_FIRST_RULE, /hỏi chuyện khác/);
  assert.match(TOOL_FIRST_RULE, /KHÔNG gọi công cụ nào/);
  assert.match(TOOL_FIRST_RULE, /không chắc.*thì hỏi anh/i);
  assert.doesNotMatch(TOOL_FIRST_RULE, /hoặc anh vừa đồng ý việc em rủ: GỌI/);
});
