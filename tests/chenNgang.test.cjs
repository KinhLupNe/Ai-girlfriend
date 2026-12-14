// 2.3f (anh muốn 11/12/2026): Lym mới nói tin 1 mà anh chen ngang thì các tin
// chưa nói bị bỏ: không hiện, không nằm trong lịch sử, không vào ký ức.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeStore } = require('./helpers.cjs');

function seed(store, cfg, charId, reply) {
  const convId = store.getActiveCharacter(cfg).activeConversationId || null;
  store.appendConversationMessages(
    [
      { role: 'user', content: 'chào em' },
      { role: 'assistant', content: 'chào anh' },
      { role: 'user', content: 'hôm nay em làm gì' },
      { role: 'assistant', content: reply }
    ],
    charId,
    convId,
    cfg
  );
  return store.getCharacterMemoryView(charId, convId, cfg).conversationId;
}

const messagesOf = (store, cfg, charId, convId) => store.getConversation(charId, convId, cfg).messages.map((m) => [m.role, m.content]);

test('chen ngang sau tin 1: lịch sử chỉ giữ tin 1', () => {
  const { store, cfg, charId } = makeStore();
  const convId = seed(store, cfg, charId, 'tin một\ntin hai\ntin ba');
  const res = store.trimLastAssistantReply(charId, convId, { expected: 'tin một\ntin hai\ntin ba', keepTins: 1 }, cfg);
  assert.equal(res.ok, true);
  assert.deepEqual(messagesOf(store, cfg, charId, convId).slice(-2), [
    ['user', 'hôm nay em làm gì'],
    ['assistant', 'tin một']
  ]);
});

test('chen ngang khi Lym chưa đọc tin nào: bỏ cả câu trả lời, giữ câu của anh', () => {
  const { store, cfg, charId } = makeStore();
  const convId = seed(store, cfg, charId, 'tin một\ntin hai');
  store.trimLastAssistantReply(charId, convId, { expected: 'tin một\ntin hai', keepTins: 0 }, cfg);
  const msgs = messagesOf(store, cfg, charId, convId);
  assert.deepEqual(msgs.at(-1), ['user', 'hôm nay em làm gì']);
  assert.equal(msgs.length, 3);
});

test('đã nói đủ các tin thì không đổi gì', () => {
  const { store, cfg, charId } = makeStore();
  const convId = seed(store, cfg, charId, 'tin một\ntin hai');
  const res = store.trimLastAssistantReply(charId, convId, { expected: 'tin một\ntin hai', keepTins: 2 }, cfg);
  assert.equal(res.changed, false);
  assert.deepEqual(messagesOf(store, cfg, charId, convId).at(-1), ['assistant', 'tin một\ntin hai']);
});

test('câu trả lời cuối không khớp (đã có lượt khác chen vào) thì không sửa gì', () => {
  const { store, cfg, charId } = makeStore();
  const convId = seed(store, cfg, charId, 'tin khác\ntin nữa');
  const res = store.trimLastAssistantReply(charId, convId, { expected: 'tin một\ntin hai', keepTins: 1 }, cfg);
  assert.equal(res.ok, false);
  assert.deepEqual(messagesOf(store, cfg, charId, convId).at(-1), ['assistant', 'tin khác\ntin nữa']);
});

// ---- Phía giao diện: đếm tin đã thật sự phát ra tiếng, báo main khi bị ngắt ----

function fakeApi(reply) {
  let onChunk = null;
  const calls = { cut: [], abort: [] };
  const api = {
    calls,
    onLlmChunk: (h) => ((onChunk = h), () => {}),
    onToolEvent: () => () => {},
    synthesizeSpeech: async () => ({ ok: true, base64: 'AAAA' }),
    recordError: () => {},
    recordLatency: () => {},
    abortTurn: (id) => calls.abort.push(id),
    cutReply: (p) => calls.cut.push(p),
    chatStream: async ({ turnId }) => {
      onChunk({ turnId, delta: `[emotion:happy] ${reply}` });
      return { ok: true, reply, emotion: 'happy' };
    }
  };
  return api;
}

async function makeTurnManager(reply, playMs = 60) {
  const { TurnManager } = await import('../src/voice/turnManager.js');
  const api = fakeApi(reply);
  const cuts = [];
  const tm = new TurnManager({ api, onReplyCut: (turnId, keep) => cuts.push([turnId, keep]) });
  tm.config = { ttsEnabled: true };
  tm.audioQueue.setTtsEnabled(true);
  tm.audioQueue._playBase64 = () => new Promise((r) => setTimeout(r, playMs));
  return { tm, api, cuts };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('hàng đợi giọng báo tin nào thật sự phát ra tiếng (lỗi giọng thì không tính)', async () => {
  const { AudioQueue } = await import('../src/voice/audioQueue.js');
  const heard = [];
  let fail = false;
  const api = { synthesizeSpeech: async () => (fail ? { ok: false, error: 'giả' } : { ok: true, base64: 'AAAA' }), recordError: () => {} };
  const q = new AudioQueue({ api, onTinAudible: (turnId, i) => heard.push([turnId, i]) });
  q._playBase64 = async () => {};
  q.startTurn(7);
  q.enqueue(7, 'tin một', 'happy', { tinIndex: 0 });
  await wait(30);
  fail = true;
  q.enqueue(7, 'tin hai', 'happy', { tinIndex: 1 });
  await wait(30);
  assert.deepEqual(heard, [[7, 0]]);
});

test('Lym mới nói tin 1 mà anh gõ câu mới: báo main giữ 1 tin, màn hình cắt còn 1 tin', async () => {
  const { tm, api, cuts } = await makeTurnManager('Tin một nè.\nTin hai nè.\nTin ba nè.', 150);
  const first = tm.sendText('kể chuyện đi', { inputSource: 'typed' });
  await first;
  await wait(60); // tin một đang phát
  tm.interruptCurrentTurn('new_text');
  assert.deepEqual(api.calls.cut, [{ turnId: 1, keepTins: 1 }]);
  assert.deepEqual(cuts, [[1, 1]]);
});

test('Lym đọc xong cả 3 tin rồi anh mới nói: không cắt gì', async () => {
  const { tm, api } = await makeTurnManager('Tin một nè.\nTin hai nè.', 5);
  await tm.sendText('kể chuyện đi', { inputSource: 'typed' });
  await wait(1200);
  assert.equal(tm.state, 'IDLE');
  tm.interruptCurrentTurn('new_text');
  assert.deepEqual(api.calls.cut, []);
});

test('tắt giọng thì chen ngang không cắt gì', async () => {
  const { tm, api } = await makeTurnManager('Tin một nè.\nTin hai nè.');
  tm.config = { ttsEnabled: false };
  tm.audioQueue.setTtsEnabled(false);
  await tm.sendText('kể chuyện đi', { inputSource: 'typed' });
  tm.interruptCurrentTurn('new_text');
  assert.deepEqual(api.calls.cut, []);
});

test('khung chat: cắt còn n tin thì bỏ các tin sau và dòng "đang gõ"', async () => {
  const { TinRevealer } = await import('../src/chat/tinPacing.js');
  let last;
  const r = new TinRevealer({ onRender: (tins, meta) => (last = { tins, typing: meta.typing }), setTimer: () => 1, clearTimer: () => {} });
  r.setVoicePaced(true);
  r.update('a\nb\nc');
  r.allow(2);
  r.cut(1);
  assert.deepEqual(last, { tins: ['a'], typing: false });
  r.update('a\nb\nc'); // chữ cũ tới muộn cũng không làm hiện lại
  assert.deepEqual(last, { tins: ['a'], typing: false });
});

// ---- Phía main: việc ký ức chờ Lym nói xong hoặc bị ngắt ----

test('việc ký ức của lượt chỉ chạy khi lượt xong hoặc bị ngắt, đúng một lần', () => {
  const { createPendingTurnJobs } = require('../electron/services/pendingTurnJobs.cjs');
  const timers = [];
  const p = createPendingTurnJobs({ setTimer: (fn) => (timers.push(fn), timers.length), clearTimer: () => {} });
  let ran = 0;
  p.defer(5, () => (ran += 1));
  assert.equal(ran, 0);
  assert.equal(p.release(5), true);
  assert.equal(p.release(5), false);
  assert.equal(ran, 1);
});

test('không ai báo lại thì hết giờ việc ký ức vẫn chạy', () => {
  const { createPendingTurnJobs } = require('../electron/services/pendingTurnJobs.cjs');
  const timers = [];
  const p = createPendingTurnJobs({ setTimer: (fn) => (timers.push(fn), timers.length), clearTimer: () => {} });
  let ran = 0;
  p.defer(6, () => (ran += 1));
  timers[0]();
  assert.equal(ran, 1);
  assert.equal(p.pending(), 0);
});

test('nhớ câu trả lời đã lưu theo lượt, lấy ra một lần', () => {
  const { createPendingTurnJobs } = require('../electron/services/pendingTurnJobs.cjs');
  const p = createPendingTurnJobs({ setTimer: () => 0, clearTimer: () => {} });
  p.rememberReply(3, { charId: 'c', convId: 'v', reply: 'a\nb' });
  assert.deepEqual(p.takeReply(3), { charId: 'c', convId: 'v', reply: 'a\nb' });
  assert.equal(p.takeReply(3), null);
});

// ---- Sửa sau rà soát ----

test('tắt giọng giữa lúc Lym đang nói: lượt kết thúc, giữ đủ các tin, không cắt khi anh gõ tiếp', async () => {
  const { tm, api } = await makeTurnManager('Tin một nè.\nTin hai nè.\nTin ba nè.', 150);
  const latency = [];
  api.recordLatency = (e) => latency.push(e.turnId);
  await tm.sendText('kể chuyện đi', { inputSource: 'typed' });
  await wait(60);
  tm.config = { ttsEnabled: false };
  tm.stopVoice();
  assert.equal(tm.state, 'IDLE');
  assert.deepEqual(latency, [1]);
  tm.interruptCurrentTurn('new_text');
  assert.deepEqual(api.calls.cut, []);
});

test('anh chen ngang đúng lúc main vừa lưu mà giao diện chưa nhận kết quả: vẫn báo cắt', async () => {
  const { tm, api } = await makeTurnManager('Tin một nè.\nTin hai nè.');
  let release;
  api.chatStream = ({ turnId }) => new Promise((r) => (release = () => r({ ok: true, reply: 'Tin một nè.\nTin hai nè.', emotion: 'happy', turnId })));
  const pending = tm.sendText('kể chuyện đi', { inputSource: 'typed' });
  await wait(10);
  tm.interruptCurrentTurn('barge_in');
  release();
  await pending;
  assert.deepEqual(api.calls.cut, [{ turnId: 1, keepTins: 0 }]);
});

test('lượt bị huỷ trước khi lưu thì không báo cắt gì', async () => {
  const { tm, api } = await makeTurnManager('x');
  let release;
  api.chatStream = () => new Promise((r) => (release = () => r({ ok: false, aborted: true })));
  const pending = tm.sendText('kể chuyện đi', { inputSource: 'typed' });
  await wait(10);
  tm.interruptCurrentTurn('new_text');
  release();
  await pending;
  assert.deepEqual(api.calls.cut, []);
});

test('chatStream báo main biết giọng đang bật hay tắt', async () => {
  const { tm, api } = await makeTurnManager('Tin một nè.', 5);
  const seen = [];
  const orig = api.chatStream;
  api.chatStream = (p) => (seen.push(p.ttsEnabled), orig(p));
  await tm.sendText('a', { inputSource: 'typed' });
  assert.deepEqual(seen, [true]);
});

test('tắt app thì việc ký ức còn chờ chạy ngay', () => {
  const { createPendingTurnJobs } = require('../electron/services/pendingTurnJobs.cjs');
  const p = createPendingTurnJobs({ setTimer: () => 0, clearTimer: () => {} });
  let ran = 0;
  p.defer(1, () => (ran += 1));
  p.defer(2, () => (ran += 1));
  p.flushAll();
  assert.equal(ran, 2);
  assert.equal(p.pending(), 0);
});
