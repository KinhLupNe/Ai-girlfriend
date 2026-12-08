// 2.2M: what the chat turn does once Decision 1 has answered.
const test = require('node:test');
const assert = require('node:assert/strict');
const { actionGate } = require('../electron/services/llmService.cjs');

const asks = { asks: true, family: 'youtube', confidence: 0.98 };
const not = { asks: false, family: 'none', confidence: 0.92 };
const call = (name) => ({ function: { name } });

test('anh nhờ việc, Lym chưa nói chữ nào, chưa gọi gì: huỷ và gửi lại, bắt gọi đúng công cụ', () => {
  assert.equal(actionGate({ decision: asks, emittedText: false, toolCalls: [], roundDone: false }), 'restart_forced');
});

test('anh nhờ việc, Lym đã nói xong mà không gọi công cụ: thêm một vòng bắt gọi', () => {
  assert.equal(actionGate({ decision: asks, emittedText: true, toolCalls: [], roundDone: true }), 'extra_forced_round');
  assert.equal(actionGate({ decision: asks, emittedText: false, toolCalls: [], roundDone: true }), 'extra_forced_round');
});

test('anh nhờ việc, Lym đang nói dở: đợi hết vòng rồi mới xét; đã gọi công cụ rồi thì thôi', () => {
  assert.equal(actionGate({ decision: asks, emittedText: true, toolCalls: [], roundDone: false }), 'none');
  assert.equal(actionGate({ decision: asks, emittedText: true, toolCalls: [call('youtube_action')], roundDone: true }), 'none');
});

test('anh không nhờ mà Lym gọi công cụ: chặn; riêng PowerShell (có hộp xác nhận) thì không chặn', () => {
  assert.equal(actionGate({ decision: not, emittedText: false, toolCalls: [call('youtube_action')], roundDone: true }), 'block_tools');
  assert.equal(actionGate({ decision: not, emittedText: false, toolCalls: [call('run_powershell')], roundDone: true }), 'none');
  assert.equal(actionGate({ decision: not, emittedText: true, toolCalls: [], roundDone: true }), 'none');
});

test('Decision lỗi, tắt hay chưa về: không can thiệp gì, chạy như cũ', () => {
  assert.equal(actionGate({ decision: null, emittedText: false, toolCalls: [call('youtube_action')], roundDone: true }), 'none');
  assert.equal(actionGate({ decision: undefined, emittedText: false, toolCalls: [], roundDone: false }), 'none');
});

test('rà soát 1: cử chỉ nhân vật không tính là "đã làm việc"; anh nhờ YouTube mà Lym chỉ gọi công cụ khác nhóm thì vẫn bắt gọi', () => {
  const gesture = [{ function: { name: 'vrm_action' } }];
  assert.equal(actionGate({ decision: not, emittedText: false, toolCalls: gesture, roundDone: true }), 'none');
  assert.equal(actionGate({ decision: asks, emittedText: true, toolCalls: gesture, roundDone: true }), 'extra_forced_round');
  assert.equal(actionGate({ decision: asks, emittedText: true, toolCalls: [{ function: { name: 'web_search' } }], roundDone: true }), 'extra_forced_round');
});

test('rà soát 8: Lym đang hỏi lại cho rõ (câu kết bằng dấu hỏi) thì không ép gọi', () => {
  assert.equal(actionGate({ decision: asks, emittedText: true, toolCalls: [], roundDone: true, lastText: 'Anh muốn nghe bài gì nè?' }), 'none');
  assert.equal(actionGate({ decision: asks, emittedText: true, toolCalls: [], roundDone: true, lastText: 'Để em bật nha.' }), 'extra_forced_round');
});
