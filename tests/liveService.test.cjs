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

test('bổ sung 2: Live chấm câu của anh bằng luồng riêng sau mỗi lượt: ghi trạng thái, báo nhãn cho vòng chủ động, khủng hoảng thì hiện thẻ', async () => {
  const live = require('../electron/services/liveService.cjs');
  const events = [];
  const noted = [];
  const asked = [];
  const appraise = async (args) => {
    asked.push(args.userText);
    return { appraisal: { state: 'khung_hoang', cues: [], params: {} }, model: 'gemini-3.1-flash-lite' };
  };
  const res = await live.appraiseLiveTurn({
    cfg: { personality: 'sweet' },
    userText: 'anh muốn biến mất',
    history: [],
    crisisShown: false,
    appraise,
    emit: (e) => events.push(e),
    noteState: (s) => noted.push(s)
  });
  assert.deepEqual(asked, ['anh muốn biến mất']);
  assert.equal(res.state, 'khung_hoang');
  assert.deepEqual(noted, ['khung_hoang']);
  assert.deepEqual(events.map((e) => e.type), ['support_card', 'user_appraisal']);
  assert.equal(events[1].appraisal.state, 'khung_hoang');

  // Thẻ đã hiện ở lượt này (lưới từ khóa) thì không hiện lần hai; chấm hỏng thì vẫn báo để vòng chủ động hẹn lại.
  const ev2 = [];
  await live.appraiseLiveTurn({ cfg: {}, userText: 'x', crisisShown: true, appraise, emit: (e) => ev2.push(e), noteState: () => {} });
  assert.deepEqual(ev2.map((e) => e.type), ['user_appraisal']);
  const ev3 = [];
  await live.appraiseLiveTurn({ cfg: {}, userText: 'x', appraise: async () => null, emit: (e) => ev3.push(e), noteState: () => assert.fail('không ghi gì') });
  assert.deepEqual(ev3, [{ type: 'user_appraisal', appraisal: null }]);
});

test('2.2L: lời chuyển trong transcript Live ("em chào mẹ anh đi") → phát audience_switch, không lưu lượt đó', () => {
  const live = require('../electron/services/liveService.cjs');
  const memoryStore = require('../electron/services/memoryStore.cjs');
  const mgr = new live.LiveSessionManager();
  const events = [];
  mgr.configureCallbacks({
    onEvent: (e) => events.push(e),
    onMemoryUpdated: () => assert.fail('không ghi trí nhớ'),
    addresseeContext: () => ({ resolveAlias: (t) => (/^mẹ( anh)?$/i.test(String(t).trim()) ? 'p_me' : null), presentIds: [] })
  });
  const orig = memoryStore.appendMessages;
  memoryStore.appendMessages = () => assert.fail('không lưu lượt đã chuyển sang đường thường');
  try {
    mgr.currentInputTranscript = 'em chào mẹ anh đi';
    mgr.currentOutputTranscript = 'dạ';
    mgr._persistTurnTranscripts({ interactionStatus: 'IDLE' });
  } finally {
    memoryStore.appendMessages = orig;
  }
  const sw = events.find((e) => e.type === 'audience_switch');
  assert.ok(sw, JSON.stringify(events.map((e) => e.type)));
  assert.equal(sw.personId, 'p_me');
  assert.equal(sw.text, 'em chào mẹ anh đi');
  assert.ok(!events.some((e) => e.type === 'user_turn' || e.type === 'turn_complete'));
  assert.equal(mgr.currentInputTranscript, '');
});

test('2.2L: Live tắt bắt lời chuyển bằng giọng (audienceVoiceSwitch false) thì không phát audience_switch', () => {
  const live = require('../electron/services/liveService.cjs');
  const mgr = new live.LiveSessionManager();
  mgr.activeCfg = { audienceVoiceSwitch: false };
  assert.equal(mgr._audienceSwitchIn('em chào mẹ anh đi'), null);
  mgr.activeCfg = {};
  assert.equal(mgr._audienceSwitchIn('hôm qua anh nói chuyện với mẹ anh'), null);
  assert.equal(mgr._audienceSwitchIn('em chào mẹ anh đi').type, 'switch');
});

test('F4: câu gõ trong Live có lời chuyển thì chuyển dù tắt bắt lời chuyển bằng giọng, không gửi cho Live', () => {
  const live = require('../electron/services/liveService.cjs');
  const mgr = new live.LiveSessionManager();
  const events = [];
  const sent = [];
  mgr.configureCallbacks({
    onEvent: (e) => events.push(e),
    addresseeContext: () => ({ resolveAlias: (t) => (/^mẹ( anh)?$/i.test(String(t).trim()) ? 'p_me' : null), presentIds: [] })
  });
  mgr.activeCfg = { audienceVoiceSwitch: false };
  mgr.session = { sendRealtimeInput: (x) => sent.push(x) };
  mgr.status = 'connected';
  const r = mgr.sendText('em chào mẹ anh đi');
  assert.equal(r.ok, true);
  const sw = events.find((e) => e.type === 'audience_switch');
  assert.ok(sw, JSON.stringify(events.map((e) => e.type)));
  assert.equal(sw.personId, 'p_me');
  assert.equal(sw.typed, true);
  assert.deepEqual(sent, [], 'Live không được trả lời câu này bằng trí nhớ riêng');
  // A normal typed line still goes to Live.
  assert.equal(mgr.sendText('hôm nay em thế nào').ok, true);
  assert.equal(sent.length, 1);
  // Voice lines still follow the toggle.
  assert.equal(mgr._audienceSwitchIn('em chào mẹ anh đi'), null);
});

// 10/12/2026: gọi Live thật cho thấy khung hình gửi bằng sendRealtimeInput({ video })
// bị bỏ qua ("Tôi không thấy hình ảnh nào"). Ảnh đưa vào ngữ cảnh bằng
// sendClientContent (chưa xong lượt) thì Live đọc được, cả khi anh hỏi bằng giọng.
test('ảnh màn hình vào Live bằng ngữ cảnh (sendClientContent, chưa xong lượt), không phải khung video', () => {
  const { LiveSessionManager } = require('../electron/services/liveService.cjs');
  const mgr = new LiveSessionManager();
  const sent = { client: [], realtime: [] };
  mgr.session = {
    sendClientContent: (x) => sent.client.push(x),
    sendRealtimeInput: (x) => sent.realtime.push(x)
  };
  mgr.status = 'connected';
  assert.equal(mgr.sendVideoFrame('data:image/jpeg;base64,QUJD'), true);
  assert.equal(sent.realtime.length, 0);
  assert.equal(sent.client.length, 1);
  const msg = sent.client[0];
  assert.equal(msg.turnComplete, false);
  assert.deepEqual(msg.turns[0].parts[0], { inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
  assert.equal(msg.turns[0].role, 'user');
});

test('chưa kết nối Live hay ảnh rỗng thì không gửi', () => {
  const { LiveSessionManager } = require('../electron/services/liveService.cjs');
  const mgr = new LiveSessionManager();
  assert.equal(mgr.sendVideoFrame('QUJD'), false);
  mgr.session = { sendClientContent: () => assert.fail('không được gửi') };
  mgr.status = 'connected';
  assert.equal(mgr.sendVideoFrame(''), false);
});
