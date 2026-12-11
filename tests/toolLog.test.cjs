// 11/12/2026: log công cụ để dò lỗi — việc gì, kết quả, vì sao lỗi. Không ghi nội dung tin nhắn hay tên người.
const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizeToolArgs, summarizeToolResult } = require('../electron/services/toolLog.cjs');

test('tham số: ghi action và kiểu, chỉ ghi độ dài phần anh nói, không ghi chữ', () => {
  const s = summarizeToolArgs({ action: 'send_message', recipient: 'anh trai', message: 'em là em dâu của anh', call_type: 'video' });
  assert.match(s, /action=send_message/);
  assert.match(s, /call_type=video/);
  assert.match(s, /recipient: 8 ký tự/);
  assert.match(s, /message: \d+ ký tự/);
  assert.equal(/anh trai|em dâu/.test(s), false);
});

test('tham số: chuỗi JSON hoặc rỗng đều được', () => {
  assert.match(summarizeToolArgs('{"action":"open_chat","recipient":"mẹ"}'), /action=open_chat · recipient: 2 ký tự/);
  assert.equal(summarizeToolArgs(''), '(không có tham số)');
  assert.equal(summarizeToolArgs('không phải json'), '(tham số không đọc được)');
});

test('kết quả lỗi: chưa thấy tên khớp → nói rõ, đếm số tên gợi ý, che tên trong ngoặc kép', () => {
  const s = summarizeToolResult({
    ok: false,
    needsChoice: true,
    candidates: ['A', 'B', 'C'],
    error: 'Chưa thấy đoạn chat nào tên đúng "anh trai" trên Messenger nên em CHƯA mở/gửi gì.'
  });
  assert.match(s, /^lỗi: chưa thấy ai tên khớp, trả 3 tên để chọn/);
  assert.match(s, /"…"/);
  assert.equal(s.includes('anh trai'), false);
});

test('kết quả lỗi khác: không tìm thấy, bị chặn, lỗi thường', () => {
  assert.match(summarizeToolResult({ ok: false, notFound: true, error: 'Không tìm thấy ai tên đúng "X".' }), /^lỗi: không tìm thấy người nhận/);
  assert.match(summarizeToolResult({ ok: false, blocked: 'Anh không nhờ việc này.' }), /^bị chặn/);
  assert.match(summarizeToolResult({ ok: false, error: 'Công cụ điều khiển Opera Extension đang tắt trong Cài đặt.' }), /^lỗi: Công cụ điều khiển Opera Extension đang tắt/);
  assert.match(summarizeToolResult({ ok: false }), /^lỗi: không rõ lý do/);
});

test('kết quả thành công: ghi các cờ quan trọng, không ghi tên', () => {
  const s = summarizeToolResult({ ok: true, openedName: 'Nguyễn Văn A', usedAlias: 'anh trai = Nguyễn Văn A', downgradedFromSend: true });
  assert.match(s, /^xong/);
  assert.match(s, /mở đúng chat/);
  assert.match(s, /dùng biệt danh đã nhớ/);
  assert.match(s, /chỉ mở chat, chưa gửi vì chưa có nội dung/);
  assert.equal(s.includes('Nguyễn'), false);
});

test('chuỗi JSON lỗi hay không phải JSON vẫn tóm tắt được', () => {
  assert.match(summarizeToolResult('{"ok":false,"error":"timeout"}'), /^lỗi: timeout/);
  assert.equal(summarizeToolResult('abc'), 'xong (kết quả không phải JSON)');
});

test('cửa sổ luồng: dòng gọi công cụ có tham số tóm tắt, dòng kết thúc có lý do lỗi', () => {
  const tt = require('../electron/services/turnTrace.cjs');
  assert.equal(
    tt.attemptLine({ type: 'tool_start', name: 'facebook_action', action: 'open_chat', args: 'action=open_chat · recipient: 8 ký tự' }),
    'gọi công cụ Facebook (open_chat) — action=open_chat · recipient: 8 ký tự'
  );
  assert.equal(
    tt.attemptLine({ type: 'tool_end', name: 'facebook_action', ok: false, ms: 4200, reason: 'lỗi: chưa thấy ai tên khớp, trả 3 tên để chọn' }),
    'Facebook lỗi sau 4.2s — lỗi: chưa thấy ai tên khớp, trả 3 tên để chọn'
  );
  // không có lý do thì như cũ
  assert.equal(tt.attemptLine({ type: 'tool_end', name: 'facebook_action', ok: false, ms: 2100 }), 'Facebook lỗi sau 2.1s');
});
