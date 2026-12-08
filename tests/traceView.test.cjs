// 2.3c: pure helpers of the "luồng xử lý" window: one line per step, the copy
// text (with content hidden for screenshots), one row per turn in the history.
const test = require('node:test');
const assert = require('node:assert/strict');

const SECRET = 'CÂU-RIÊNG-CỦA-ANH-xyz';
const T = 1_000_000;

const sampleTrace = () => ({
  id: 't1',
  kind: 'chat',
  turnId: 4,
  title: 'anh gõ',
  startedAt: T,
  endedAt: T + 4800,
  stages: {
    user_text: { state: 'done', startedAt: T, endedAt: T, summary: '33 ký tự', detail: { text: SECRET } },
    context: { state: 'done', startedAt: T, endedAt: T + 12, summary: '~3920 token', detail: { sections: [{ name: 'hệ thống', tokens: 3000, text: SECRET }] } },
    chat_model: { state: 'done', startedAt: T + 12, endedAt: T + 2900, model: 'gemini-3.5-flash-lite', summary: '3.5 Flash Lite · chữ đầu 1.2s', detail: { raw: SECRET } },
    split: { state: 'done', startedAt: T + 2900, endedAt: T + 2900, summary: '3 tin', detail: { messages: [SECRET] } },
    appraisal: { state: 'error', startedAt: T, endedAt: T + 6100, summary: '3.1 Flash Lite 503 quá tải → Gemma 26B 503 quá tải', error: 'cả chuỗi lỗi' }
  }
});

test('một dòng cho mỗi bước: xám chưa tới, xanh dương đang chờ có bộ đếm giây, xanh lá xong có thời gian, đỏ lỗi có lý do', async () => {
  const { stageLine } = await import('../src/trace/traceView.js');
  assert.deepEqual(stageLine(undefined, T), { icon: '○', color: 'grey', text: 'chưa tới' });
  const running = stageLine({ state: 'running', startedAt: T, summary: '3.5 Flash Lite' }, T + 3200);
  assert.equal(running.color, 'blue');
  assert.match(running.text, /^đang chờ 3s…/);
  assert.match(running.text, /3\.5 Flash Lite/);
  const done = stageLine({ state: 'done', startedAt: T, endedAt: T + 2400, summary: '3.5 Flash Lite' }, T + 9000, 'chat_model');
  assert.deepEqual([done.icon, done.color], ['✔', 'green']);
  assert.match(done.text, /^mất 2\.4s · 3\.5 Flash Lite$/);
  const err = stageLine({ state: 'error', startedAt: T, endedAt: T + 100, error: '503 quá tải' }, T);
  assert.deepEqual([err.icon, err.color], ['✘', 'red']);
  assert.match(err.text, /503 quá tải/);
});

test('bản sao chép khi ẩn nội dung: không có chữ nào của anh hay của model, vẫn có model, thời gian, lỗi', async () => {
  const { traceToText } = await import('../src/trace/traceView.js');
  const hidden = traceToText(sampleTrace(), { hideContent: true });
  assert.doesNotMatch(hidden, new RegExp(SECRET));
  assert.match(hidden, /3\.5 Flash Lite/);
  assert.match(hidden, /cả chuỗi lỗi/);
  assert.match(hidden, /model chat/);
  const shown = traceToText(sampleTrace(), { hideContent: false });
  assert.match(shown, new RegExp(SECRET));
});

test('các bước hiện theo loại lượt: lượt chủ động không có tin của anh và chấm câu; lượt chat không có khối chủ động', async () => {
  const { stagesFor } = await import('../src/trace/traceView.js');
  const chat = stagesFor('chat').map((s) => s.id);
  assert.ok(chat.includes('user_text') && chat.includes('appraisal') && !chat.includes('proactive'));
  const pro = stagesFor('proactive').map((s) => s.id);
  assert.ok(pro.includes('proactive') && !pro.includes('user_text') && !pro.includes('appraisal'));
});

test('nhật ký: một dòng mỗi lượt, lượt chủ động ghi lần mấy trên 3, lượt lỗi ghi bước lỗi', async () => {
  const { historyRow } = await import('../src/trace/traceView.js');
  const pro = historyRow({
    id: 'p',
    kind: 'proactive',
    title: 'Lym tự nhắn',
    startedAt: T,
    endedAt: T + 2200,
    stages: { proactive: { state: 'done', summary: 'followup lần 1/3 · 2 chuyện ứng viên' }, split: { state: 'done', summary: '2 tin' } }
  });
  assert.match(pro, /followup lần 1\/3/);
  assert.match(pro, /✔/);
  const bad = historyRow({ ...sampleTrace(), stages: { chat_model: { state: 'error', error: '503 quá tải' } } });
  assert.match(bad, /✘/);
  assert.match(bad, /model chat: 503 quá tải/);
});

test('lý do chủ động bị chặn viết bằng lời thường', async () => {
  const { reasonText } = await import('../src/trace/traceView.js');
  assert.equal(reasonText('typing'), 'anh đang gõ');
  assert.equal(reasonText('followups_done'), 'đã nhắn đủ 3 lần');
  assert.equal(reasonText('la_lam'), 'la_lam');
});

test('lượt còn bước đang chờ: tổng thời gian tính tới bây giờ, không dừng ở bước xong cuối cùng', async () => {
  const { totalMs } = await import('../src/trace/traceView.js');
  const t = { kind: 'chat', startedAt: T, endedAt: 0, stages: { context: { state: 'done', startedAt: T, endedAt: T + 12 }, chat_model: { state: 'running', startedAt: T + 12 } } };
  assert.equal(totalMs(t, T + 5000), 5000);
  assert.equal(totalMs({ ...t, stages: { context: t.stages.context } }, T + 5000), 12);
});

test('bước "đang chờ" quá 90 giây: ghi "không thấy báo xong", thôi đếm, tổng thời gian không tăng mãi', async () => {
  const { stageLine, totalMs, STALE_MS } = await import('../src/trace/traceView.js');
  assert.equal(STALE_MS, 90000);
  const line = stageLine({ state: 'running', startedAt: T }, T + 240000);
  assert.equal(line.color, 'amber');
  assert.match(line.text, /không thấy báo xong/);
  const t = { kind: 'chat', startedAt: T, endedAt: T + 3000, stages: { chat_model: { state: 'done', startedAt: T, endedAt: T + 3000 }, appraisal: { state: 'running', startedAt: T } } };
  assert.equal(totalMs(t, T + 240000), 3000);
  assert.equal(totalMs(t, T + 5000), 5000);
});

test('cách ghi rõ: "mất" chỉ ở bước có thời gian đáng xem; bước tách tin, màn hình, giọng đọc chỉ ghi lời đã viết sẵn; có chú thích', async () => {
  const { stageLine, historyRow, LEGEND } = await import('../src/trace/traceView.js');
  const split = stageLine({ state: 'done', startedAt: T, endedAt: T, summary: 'chia thành 1 tin' }, T, 'split');
  assert.equal(split.text, 'chia thành 1 tin');
  const voice = stageLine({ state: 'done', startedAt: T, endedAt: T + 15300, summary: 'Edge (MiniMax lỗi nên dùng dự phòng) · nghe tiếng đầu sau 8.9s · đọc xong sau 18.7s' }, T, 'voice');
  assert.doesNotMatch(voice.text, /15\.3/);
  assert.match(stageLine({ state: 'done', startedAt: T, endedAt: T + 1200, summary: 'lời gửi model dài ~2510 token' }, T, 'context').text, /^mất 1\.2s · lời gửi/);
  assert.match(LEGEND, /mất = /);
  assert.match(LEGEND, /sau = /);
  const row = historyRow({ kind: 'greeting', title: 'Lym chào', startedAt: T, endedAt: T + 18700, stages: { chat_model: { state: 'done', summary: '3.5 Flash Lite' } } });
  assert.match(row, /cả lượt 18\.7s/);
});
