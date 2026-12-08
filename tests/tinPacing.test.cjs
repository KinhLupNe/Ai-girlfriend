// Bổ sung 3: Lym's reply arrives as 1–3 short messages (one per line); the
// chat window and the bubble show them one after another, like texting.
const test = require('node:test');
const assert = require('node:assert/strict');

function fakeClock() {
  let t = 1000;
  const timers = [];
  return {
    now: () => t,
    setTimer: (fn, ms) => {
      const h = { at: t + ms, fn };
      timers.push(h);
      return h;
    },
    clearTimer: (h) => {
      const i = timers.indexOf(h);
      if (i >= 0) timers.splice(i, 1);
    },
    advance(ms) {
      t += ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const due = timers[0];
        if (!due || due.at > t) break;
        timers.shift();
        due.fn();
      }
    }
  };
}

test('tách tin cho giao diện: theo dòng, bỏ dòng trống, tối đa 3', async () => {
  const { splitTins, tinDelayMs } = await import('../src/chat/tinPacing.js');
  assert.deepEqual(splitTins('a\n\n b \nc\nd'), ['a', 'b', 'c d']);
  assert.deepEqual(splitTins(''), []);
  assert.equal(tinDelayMs('ab', () => 0), 300 + 50 + 700);
  assert.ok(tinDelayMs('x'.repeat(500), () => 0.99) <= 4000);
});

test('hiện tin lần lượt: tin đầu ngay, tin sau chờ theo độ dài tin trước, giữa chừng có "đang gõ"', async () => {
  const { TinRevealer, tinDelayMs } = await import('../src/chat/tinPacing.js');
  const clock = fakeClock();
  const renders = [];
  const r = new TinRevealer({ onRender: (tins, meta) => renders.push([tins.length, meta.typing]), rand: () => 0, ...clock });
  r.update('Chán hả\nĐể em kể anh nghe cái này\nAnh có nuôi mèo không?');
  assert.deepEqual(renders.at(-1), [1, true]);
  clock.advance(tinDelayMs('Chán hả', () => 0) - 1);
  assert.deepEqual(renders.at(-1), [1, true]);
  clock.advance(1);
  assert.deepEqual(renders.at(-1), [2, true]);
  clock.advance(tinDelayMs('Để em kể anh nghe cái này', () => 0));
  assert.deepEqual(renders.at(-1), [3, false]);
  assert.equal(r.done, true);
});

test('chữ còn đang chạy vào thì tin đang hiện được cập nhật; xong hết ngay thì hiện hết (flush)', async () => {
  const { TinRevealer } = await import('../src/chat/tinPacing.js');
  const clock = fakeClock();
  let last = null;
  const r = new TinRevealer({ onRender: (tins, meta) => (last = { tins, meta }), ...clock });
  r.update('Chán');
  r.update('Chán hả anh');
  assert.deepEqual(last.tins, ['Chán hả anh']);
  r.update('Chán hả anh\nTin hai');
  assert.deepEqual(last.tins, ['Chán hả anh']);
  r.flush();
  assert.deepEqual(last.tins, ['Chán hả anh', 'Tin hai']);
  assert.equal(last.meta.typing, false);
});
