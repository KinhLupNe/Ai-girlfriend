const test = require('node:test');
const assert = require('node:assert/strict');
const { buildLiveSystemInstruction, handleInputTranscript } = require('../electron/services/liveService.cjs');

test('Live sweet: có khối lõi và luật cố định, thẻ nhắc vai ở cuối', () => {
  const text = buildLiveSystemInstruction({ cfg: { personality: 'sweet', characterName: 'Lym' }, memory: { facts: [], episodes: [], recentMessages: [] } });
  assert.ok(text.includes('Điều em coi trọng:'));
  assert.ok(text.includes('[CÁCH EM THƯỜNG PHẢN ỨNG'));
  assert.ok(text.trimEnd().endsWith('không giọng trợ lý.'));
});

test('Live: lời anh có dấu hiệu tự hại thì phát sự kiện support_card', () => {
  const events = [];
  assert.equal(handleInputTranscript('anh không muốn sống nữa', (e) => events.push(e)), true);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'support_card');
  assert.ok(events[0].card.lines.join(' ').includes('115'));
  assert.equal(handleInputTranscript('mệt muốn chết', (e) => events.push(e)), false);
  assert.equal(events.length, 1);
});

test('Live: model có công cụ show_support_card dù anh tắt công cụ khác, kèm lời dặn dùng khi nào', () => {
  const live = require('../electron/services/liveService.cjs');
  const tools = live.liveToolSchemas({ liveToolsEnabled: false, toolsEnabled: false });
  assert.deepEqual(tools.map((t) => t.function.name), ['show_support_card']);
  const hint = live.buildLiveToolsHint(tools, {});
  assert.match(hint, /show_support_card/);
  assert.match(hint, /nói vòng/);
});

test('Live: model gọi show_support_card thì phát thẻ hỗ trợ, công cụ khác thì không', () => {
  const live = require('../electron/services/liveService.cjs');
  const events = [];
  assert.equal(live.handleSafetyToolCall('show_support_card', (e) => events.push(e)), true);
  assert.equal(events[0].type, 'support_card');
  assert.equal(live.handleSafetyToolCall('vrm_action', (e) => events.push(e)), false);
  assert.equal(events.length, 1);
});
