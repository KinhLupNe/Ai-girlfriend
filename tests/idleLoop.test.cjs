// The renderer's idle loop (stage 2.2I): random wait, 25% skip, never while
// Lym is busy; main decides the rest and says when to ask again.
const test = require('node:test');
const assert = require('node:assert/strict');

async function makeLoop({ busy = false, rand = () => 0.9, result = { spoke: false, reason: 'busy', nextDelayMs: 30 * 60000 } } = {}) {
  const { IdleLoop } = await import('../src/proactive/idleLoop.js');
  const timers = [];
  const calls = { tries: [], presented: [] };
  const loop = new IdleLoop({
    api: { tryProactive: async (info) => { calls.tries.push(info); return result; } },
    turnManager: { isBusy: () => busy, presentProactiveTurn: (t) => { calls.presented.push(t); return true; } },
    isLiveOn: () => false,
    isWatchOn: () => true,
    rand,
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimer: () => {}
  });
  return { loop, timers, calls };
}

test('bắt đầu: hẹn lần hỏi đầu tiên, chưa gọi main ngay', async () => {
  const { loop, timers, calls } = await makeLoop();
  loop.start();
  assert.equal(timers.length, 1);
  assert.equal(calls.tries.length, 0);
});

test('đến giờ: hỏi main, báo Live và nhìn màn hình; hẹn lần sau theo main trả về', async () => {
  const { loop, timers, calls } = await makeLoop();
  await loop.tick();
  assert.deepEqual(calls.tries[0], { lymBusy: false, liveOn: false, watchOn: true });
  assert.equal(timers.at(-1).ms, 30 * 60000);
});

test('main cho nói: hiện tin chủ động lên như lời chào', async () => {
  const turn = { reply: 'Hôm qua anh phỏng vấn sao rồi?', emotion: 'happy', badge: 'x' };
  const { loop, calls } = await makeLoop({ result: { spoke: true, turn, nextDelayMs: 25 * 60000 } });
  await loop.tick();
  assert.equal(calls.presented.length, 1);
  assert.equal(calls.presented[0].reply, turn.reply);
});

test('Lym đang bận: không hỏi main, thử lại sau 2 phút', async () => {
  const { loop, timers, calls } = await makeLoop({ busy: true });
  await loop.tick();
  assert.equal(calls.tries.length, 0);
  assert.equal(timers.at(-1).ms, 2 * 60000);
});

test('25% số lần bỏ qua: không hỏi main nhưng vẫn hẹn lần sau', async () => {
  const { loop, timers, calls } = await makeLoop({ rand: () => 0.1 });
  await loop.tick();
  assert.equal(calls.tries.length, 0);
  assert.equal(timers.length, 1);
  assert.ok(timers[0].ms >= 20 * 60000);
});

test('dừng rồi thì không hẹn nữa', async () => {
  const { loop, timers } = await makeLoop();
  loop.start();
  loop.stop();
  await loop.tick();
  assert.equal(timers.length, 1);
});

test('main bảo hẹn lại (anh rủ nói chuyện, hẹn giờ…) thì vòng chờ đổi giờ hỏi ngay', async () => {
  const { loop, timers } = await makeLoop();
  loop.start();
  loop.reschedule(60000);
  assert.equal(timers.at(-1).ms, 60000);
  loop.stop();
  loop.reschedule(5000);
  assert.equal(timers.at(-1).ms, 60000, 'đã dừng thì không hẹn');
});

test('rà soát: chỉ bỏ qua ngẫu nhiên ở kiểu thường; tới giờ hẹn hay đang bầu bạn thì không bỏ', async () => {
  const { loop, calls } = await makeLoop({ rand: () => 0.1 });
  loop.reschedule(3 * 3600000, 'callback');
  await loop.tick();
  assert.equal(calls.tries.length, 1);
});

test('rà soát Q2: tin chủ động hiện dưới đúng số lượt của main, để giọng đọc ghi đúng lượt trong cửa sổ luồng', async () => {
  const turn = { reply: 'Anh ơi', emotion: 'happy', badge: 'x', turnId: 1796700000000 };
  const { loop, calls } = await makeLoop({ result: { spoke: true, turn, nextDelayMs: 60000 } });
  await loop.tick();
  assert.equal(calls.presented[0].turnId, 1796700000000);
});
