// Anh muốn (09/12/2026): giữa các tin có khoảng nghỉ ngẫu nhiên vài giây kèm
// "đang gõ…", tin hiện ra cùng lúc Lym đọc nó, đọc lần lượt từ đầu tới cuối.
const test = require('node:test');
const assert = require('node:assert/strict');

test('bộ tách câu báo chỗ hết một tin (xuống dòng), kể cả khi dấu xuống dòng tới ở đoạn chữ sau', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const events = [];
  const c = new SentenceChunker({ onSentence: (s) => events.push(`câu:${s}`), onTinBreak: () => events.push('hết tin') });
  c.push('[emotion:happy] Chán hả anh, để em kể nha.');
  c.push('\nHồi sáng em nghe một bài hay lắm.\n');
  c.push('Anh thích nghe nhạc lúc làm việc không?');
  c.finish();
  assert.deepEqual(events, [
    'câu:Chán hả anh, để em kể nha.',
    'hết tin',
    'câu:Hồi sáng em nghe một bài hay lắm.',
    'hết tin',
    'câu:Anh thích nghe nhạc lúc làm việc không?'
  ]);
});

test('một tin nhiều câu thì không có chỗ hết tin ở giữa', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const events = [];
  const c = new SentenceChunker({ onSentence: () => events.push('câu'), onTinBreak: () => events.push('hết tin') });
  c.push('Câu thứ nhất dài đủ nè. Câu thứ hai cũng dài nè.');
  c.finish();
  assert.deepEqual(events, ['câu', 'câu']);
});

// 11/12/2026 (2.3f): anh thấy nghỉ 1–2,5 giây quá lâu, muốn nói liền mạch:
// chỉ còn một nhịp ngắn 0,2–0,4 giây giữa hai tin.
test('khoảng nghỉ giữa các tin: nhịp ngắn 0,2 tới 0,4 giây', async () => {
  const { randomTinPauseMs } = await import('../src/voice/audioQueue.js');
  assert.equal(randomTinPauseMs(() => 0), 200);
  assert.equal(randomTinPauseMs(() => 0.999999), 400);
});

test('hàng đợi giọng: đọc lần lượt, nghỉ giữa hai tin, báo tin nào bắt đầu để màn hình hiện đúng lúc', async () => {
  const { AudioQueue } = await import('../src/voice/audioQueue.js');
  const said = [];
  const starts = [];
  const api = {
    synthesizeSpeech: async ({ text }) => {
      said.push(text);
      return { ok: false, error: 'giả' };
    },
    recordError: () => {}
  };
  const q = new AudioQueue({ api, onTinStart: (turnId, i) => starts.push([i, Date.now()]) });
  q.startTurn(1);
  q.enqueue(1, 'tin một', 'happy', { tinIndex: 0 });
  q.enqueuePause(1, 120);
  q.enqueue(1, 'tin hai', 'happy', { tinIndex: 1 });
  q.markStreamDone(1);
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual(said, ['tin một', 'tin hai']);
  assert.deepEqual(starts.map((s) => s[0]), [0, 1]);
  assert.ok(starts[1][1] - starts[0][1] >= 110, `nghỉ ${starts[1][1] - starts[0][1]}ms`);
});

test('anh ngắt lời giữa lúc nghỉ thì không đọc tin sau', async () => {
  const { AudioQueue } = await import('../src/voice/audioQueue.js');
  const said = [];
  const api = { synthesizeSpeech: async ({ text }) => (said.push(text), { ok: false }), recordError: () => {} };
  const started = [];
  const q = new AudioQueue({ api, onTinStart: (_t, i) => started.push(i) });
  q.startTurn(1);
  q.enqueue(1, 'tin một', 'happy', { tinIndex: 0 });
  q.enqueuePause(1, 150);
  q.enqueue(1, 'tin hai', 'happy', { tinIndex: 1 });
  await new Promise((r) => setTimeout(r, 40));
  q.stopAndClear();
  await new Promise((r) => setTimeout(r, 250));
  // Tin hai may be prepared during the pause, but it never starts.
  assert.deepEqual(started, [0]);
});

test('khung chat theo giọng: tin sau chỉ hiện khi giọng báo tới tin đó; giọng im quá lâu thì tự hiện tiếp', async () => {
  const { TinRevealer, VOICE_STALL_MS } = await import('../src/chat/tinPacing.js');
  let t = 0;
  const timers = [];
  const clock = {
    now: () => t,
    setTimer: (fn, ms) => (timers.push({ at: t + ms, fn }), timers.at(-1)),
    clearTimer: (h) => timers.splice(timers.indexOf(h) >>> 0, timers.includes(h) ? 1 : 0)
  };
  const advance = (ms) => {
    t += ms;
    for (const h of timers.filter((x) => x.at <= t).sort((a, b) => a.at - b.at)) {
      timers.splice(timers.indexOf(h), 1);
      h.fn();
    }
  };
  let last;
  const r = new TinRevealer({ onRender: (tins, meta) => (last = { n: tins.length, typing: meta.typing }), ...clock });
  r.setVoicePaced(true);
  r.update('a\nb\nc');
  assert.deepEqual(last, { n: 1, typing: true });
  advance(5000);
  assert.equal(last.n, 1);
  r.allow(2);
  assert.deepEqual(last, { n: 2, typing: true });
  advance(VOICE_STALL_MS + 10);
  assert.deepEqual(last, { n: 3, typing: false });
});

test('tắt giọng: tin sau hiện sau thời gian đọc tin trước cộng khoảng nghỉ ngẫu nhiên, không quá 4 giây', async () => {
  const { tinDelayMs } = await import('../src/chat/tinPacing.js');
  assert.ok(tinDelayMs('ngắn', () => 0) >= 1000);
  assert.ok(tinDelayMs('x'.repeat(500), () => 0.99) <= 4000);
});
