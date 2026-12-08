// Anh muốn (09/12/2026): ô chi tiết khối model chat ghi rõ từng lần thử theo
// thời gian ("+8s 3.5 im 8 giây → chuyển sang 3.1"…), không chỉ một con số tổng;
// và cửa sổ luồng có cả lượt nói qua Live.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTurnTraceStore, redactTrace, attemptLine, shortModel } = require('../electron/services/turnTrace.cjs');

test('mỗi lần thử viết thành một câu thường', () => {
  assert.equal(attemptLine({ type: 'call', model: 'gemini-3.5-flash-lite' }), 'gọi 3.5 Flash Lite');
  assert.equal(
    attemptLine({ type: 'fallback', from: 'gemini-3.5-flash-lite', to: 'gemini-3.1-flash-lite', error: 'LLM gemini-3.5-flash-lite không phản hồi sau 8s' }),
    '3.5 Flash Lite im 8 giây → chuyển sang 3.1 Flash Lite'
  );
  assert.equal(
    attemptLine({ type: 'hedge', model: 'gemini-3.1-flash-lite', afterMs: 3000 }),
    '3.1 Flash Lite im 3 giây → gửi thêm 1 yêu cầu 3.1 Flash Lite song song'
  );
  assert.equal(
    attemptLine({ type: 'retry', target: { model: 'gemini-3.1-flash-lite' }, error: 'LLM gemini-3.1-flash-lite không phản hồi sau 8s' }),
    '3.1 Flash Lite im 8 giây → thử lại 3.1 Flash Lite lần nữa'
  );
  assert.equal(
    attemptLine({ type: 'retry', target: { model: 'gemini-3.1-flash-lite' }, error: 'LLM HTTP 503: high demand' }),
    '3.1 Flash Lite báo lỗi 503 quá tải → thử lại 3.1 Flash Lite lần nữa'
  );
  assert.equal(
    attemptLine({ type: 'fallback', from: 'gemini-3.5-flash-lite', to: 'gemini-3.1-flash-lite', error: 'gemini-3.5-flash-lite đang tạm nghỉ (cooldown)' }),
    '3.5 Flash Lite đang bị cho nghỉ vì vừa lỗi → chuyển sang 3.1 Flash Lite'
  );
  assert.equal(attemptLine({ type: 'first_text', model: 'gemini-3.1-flash-lite' }), '3.1 Flash Lite bắt đầu có chữ');
  assert.equal(attemptLine({ type: 'whole_retry', error: 'LLM HTTP 503', delayMs: 5000 }), 'cả lượt lỗi (503 quá tải) → đợi 5 giây rồi thử lại cả lượt');
  assert.equal(attemptLine({ type: 'give_up', error: 'LLM HTTP 503' }), 'hết cách, báo lỗi cho anh (503 quá tải)');
  assert.equal(shortModel('gemini-3.8-live'), '3.8 Live');
});

test('dòng thời gian được ghi theo giờ, giữ lại khi ẩn nội dung (không có chữ của anh trong đó)', () => {
  let t = 1000;
  const store = createTurnTraceStore({ now: () => t });
  const id = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.note(id, 'chat_model', 'gọi 3.5 Flash Lite');
  t += 8000;
  store.note(1, 'chat_model', '3.5 Flash Lite im 8 giây → chuyển sang 3.1 Flash Lite');
  const tl = redactTrace(store.get(id)).stages.chat_model.timeline;
  assert.deepEqual(tl, [
    { at: 1000, text: 'gọi 3.5 Flash Lite' },
    { at: 9000, text: '3.5 Flash Lite im 8 giây → chuyển sang 3.1 Flash Lite' }
  ]);
});

test('ô chi tiết và bản sao chép in dòng thời gian dạng "+8.0s  …", kể cả khi ẩn nội dung', async () => {
  const { timelineText, traceToText } = await import('../src/trace/traceView.js');
  const stage = {
    state: 'done',
    startedAt: 1000,
    endedAt: 32000,
    summary: '3.1 Flash Lite',
    timeline: [
      { at: 1000, text: 'gọi 3.5 Flash Lite' },
      { at: 9000, text: '3.5 Flash Lite im 8 giây → chuyển sang 3.1 Flash Lite' },
      { at: 32000, text: '3.1 Flash Lite bắt đầu có chữ' }
    ]
  };
  assert.equal(
    timelineText(stage, 1000),
    ['+0.0s   gọi 3.5 Flash Lite', '+8.0s   3.5 Flash Lite im 8 giây → chuyển sang 3.1 Flash Lite', '+31.0s  3.1 Flash Lite bắt đầu có chữ'].join('\n')
  );
  const text = traceToText({ kind: 'chat', title: 'anh gõ', startedAt: 1000, stages: { chat_model: stage } }, { hideContent: true, nowTs: 40000 });
  assert.match(text, /\+8\.0s\s+3\.5 Flash Lite im 8 giây/);
});

test('cửa sổ luồng có lượt Live: câu anh nói → model Live → giọng → chấm câu → tâm trạng/chủ động', async () => {
  const { stagesFor, stageLabel } = await import('../src/trace/traceView.js');
  assert.deepEqual(stagesFor('live').map((s) => s.id), ['user_text', 'chat_model', 'voice', 'appraisal', 'mood_proactive']);
  assert.equal(stageLabel('chat_model', 'live'), 'model Live');
  assert.equal(stageLabel('user_text', 'live'), 'câu anh nói');
  assert.equal(stageLabel('chat_model', 'chat'), 'model chat');
});

test('Live ghi từng lượt: bắt đầu khi anh nói, model Live xong khi có tiếng đầu, giọng xong khi hết lượt', () => {
  const { createLiveTraceTracker } = require('../electron/services/liveService.cjs');
  let t = 0;
  const ops = [];
  const tr = createLiveTraceTracker({ emit: (e) => ops.push(e), now: () => t, model: 'gemini-3.8-live', voiceLabel: () => 'giọng Live' });
  tr.onInput(5);
  t = 2000;
  tr.onInput(20);
  t = 3200;
  tr.onOutput('audio');
  tr.onOutput('audio');
  const key = tr.currentKey();
  t = 6000;
  tr.onTurnEnd({ interrupted: false, hasUserText: true });
  assert.equal(ops[0].op, 'start');
  assert.equal(ops[0].kind, 'live');
  const stage = (id) => ops.filter((o) => o.op === 'stage' && o.stageId === id).map((o) => o.patch);
  assert.equal(stage('user_text').at(-1).state, 'done');
  assert.match(stage('user_text').at(-1).summary, /anh nói 20 ký tự/);
  assert.equal(stage('chat_model').at(-1).state, 'done');
  assert.match(stage('chat_model').at(-1).summary, /3\.8 Live · có tiếng sau 1\.2s từ lúc anh ngừng nói/);
  assert.equal(stage('voice').at(-1).state, 'done');
  assert.equal(stage('appraisal').at(-1).state, 'running');
  assert.deepEqual(ops.at(-1), { op: 'finish', key, opts: {} });
  assert.equal(tr.currentKey(), null);
});

test('Live: anh nói chen thì giọng ghi "anh nói chen, Lym dừng"; lượt không có câu của anh thì không chấm', () => {
  const { createLiveTraceTracker } = require('../electron/services/liveService.cjs');
  let t = 0;
  const ops = [];
  const tr = createLiveTraceTracker({ emit: (e) => ops.push(e), now: () => t, model: 'gemini-3.8-live' });
  tr.onOutput('audio');
  t = 1500;
  tr.onTurnEnd({ interrupted: true, hasUserText: false });
  const voice = ops.filter((o) => o.stageId === 'voice').at(-1).patch;
  assert.equal(voice.state, 'error');
  assert.match(voice.error, /anh nói chen/);
  const appr = ops.filter((o) => o.stageId === 'appraisal').at(-1).patch;
  assert.equal(appr.state, 'done');
  assert.match(appr.summary, /không có câu của anh/);
});

test('bước có thời gian 0 (như model Live: số thật nằm trong dòng tóm tắt) thì không ghi "mất 0ms"', async () => {
  const { stageLine } = await import('../src/trace/traceView.js');
  const line = stageLine({ state: 'done', startedAt: 5, endedAt: 5, summary: '3.8 Live · có tiếng sau 1.2s từ lúc anh ngừng nói' }, 10, 'chat_model');
  assert.equal(line.text, '3.8 Live · có tiếng sau 1.2s từ lúc anh ngừng nói');
});
