// 2.3c: the turn trace store behind the "Cửa sổ luồng xử lý" window. Each
// turn records which steps it went through, which model answered, what failed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createTurnTraceStore, redactTrace, STAGES } = require('../electron/services/turnTrace.cjs');
const { makeTempDir } = require('./helpers.cjs');

const SECRET = 'CÂU-RIÊNG-CỦA-ANH-xyz';

function clockStore(over = {}) {
  let t = 1000;
  const store = createTurnTraceStore({ now: () => t, saveDelayMs: 0, ...over });
  return { store, tick: (ms) => (t += ms) };
}

test('các bước: 11 bước của lượt chat cộng 3 bước của lượt ghi nhớ, chia luồng chính và nhánh song song', () => {
  assert.deepEqual(
    STAGES.map((s) => s.id),
    ['user_text', 'proactive', 'context', 'chat_model', 'split', 'voice', 'screen', 'appraisal', 'mood_proactive', 'action_decision', 'look_screen', 'mem_extract', 'mem_consolidate', 'mem_reflect']
  );
  assert.deepEqual(STAGES.filter((s) => s.lane === 'side').map((s) => s.id), ['appraisal', 'mood_proactive', 'action_decision', 'look_screen']);
});

test('một bước chuyển đang chờ → xong thì có thời gian bắt đầu và kết thúc', () => {
  const { store, tick } = clockStore();
  const id = store.start({ kind: 'chat', turnId: 7, title: 'anh gõ' });
  store.stage(id, 'chat_model', { state: 'running', model: 'gemini-3.5-flash-lite' });
  tick(2500);
  store.stage(id, 'chat_model', { state: 'done', summary: '3.5 Flash Lite' });
  const st = store.get(id).stages.chat_model;
  assert.deepEqual([st.state, st.startedAt, st.endedAt, st.model, st.summary], ['done', 1000, 3500, 'gemini-3.5-flash-lite', '3.5 Flash Lite']);
});

test('ghi theo turnId trúng đúng lượt khi hai lượt mở cùng lúc', () => {
  const { store } = clockStore();
  const a = store.start({ kind: 'proactive', turnId: 'p1', title: 'Lym nhắn' });
  const b = store.start({ kind: 'chat', turnId: 8, title: 'anh gõ' });
  store.stage('p1', 'split', { state: 'done', summary: 'im' });
  store.stage(8, 'split', { state: 'done', summary: '2 tin' });
  assert.equal(store.get(a).stages.split.summary, 'im');
  assert.equal(store.get(b).stages.split.summary, '2 tin');
});

test('giữ tối đa 30 lượt, bỏ lượt cũ nhất; danh sách mới nhất đứng đầu', () => {
  const { store, tick } = clockStore();
  const ids = [];
  for (let i = 0; i < 32; i++) {
    tick(10);
    ids.push(store.start({ kind: 'chat', turnId: i, title: 'anh gõ' }));
  }
  const list = store.list();
  assert.equal(list.length, 30);
  assert.equal(list[0].id, ids[31]);
  assert.equal(store.get(ids[0]), null);
});

test('trường quá dài bị cắt ở 20.000 ký tự', () => {
  const { store } = clockStore();
  const id = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.stage(id, 'context', { state: 'done', detail: { prompt: 'a'.repeat(30000) } });
  assert.ok(store.get(id).stages.context.detail.prompt.length <= 20020);
});

test('ẩn nội dung: không còn chữ nào trong detail, vẫn còn model, thời gian, lỗi', () => {
  const { store } = clockStore();
  const id = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.stage(id, 'user_text', { state: 'done', detail: { text: SECRET } });
  store.stage(id, 'chat_model', { state: 'error', model: 'gemini-3.5-flash-lite', error: '503 quá tải', detail: { raw: SECRET } });
  const red = redactTrace(store.get(id));
  assert.doesNotMatch(JSON.stringify(red), new RegExp(SECRET));
  assert.equal(red.stages.chat_model.error, '503 quá tải');
  assert.equal(red.stages.chat_model.model, 'gemini-3.5-flash-lite');
  assert.doesNotMatch(JSON.stringify(store.list()), new RegExp(SECRET));
});

test('lượt bị huỷ: bước đang chờ thành lỗi "đã huỷ"; bước chưa tới giữ nguyên', () => {
  const { store } = clockStore();
  const id = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.stage(id, 'chat_model', { state: 'running' });
  store.finish(id, { aborted: true });
  const t = store.get(id);
  assert.equal(t.stages.chat_model.state, 'error');
  assert.equal(t.stages.chat_model.error, 'đã huỷ');
  assert.ok(t.endedAt);
});

test('kết quả về muộn (chấm câu) vẫn ghi vào lượt cũ sau khi lượt đã xong', () => {
  const { store } = clockStore();
  const id = store.start({ kind: 'chat', turnId: 5, title: 'anh gõ' });
  store.finish(id);
  store.stage(5, 'appraisal', { state: 'done', summary: 'Gemma 26B · buon|ru_noi_chuyen' });
  assert.equal(store.get(id).stages.appraisal.state, 'done');
  assert.equal(store.list().length, 1);
});

test('lưu ra file rồi đọc lại; file hỏng thì bắt đầu trống; lượt không tồn tại thì không ném lỗi', () => {
  const dir = makeTempDir();
  const filePath = path.join(dir, 'turn-traces.json');
  const { store } = clockStore({ filePath });
  const id = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.stage(id, 'split', { state: 'done', summary: '3 tin' });
  store.setProactiveStatus({ at: 2000, ok: false, reason: 'chat_wait', mode: 'chat' });
  store.flush();
  const again = createTurnTraceStore({ filePath });
  assert.equal(again.get(id).stages.split.summary, '3 tin');
  assert.equal(again.proactiveStatus().reason, 'chat_wait');
  fs.writeFileSync(filePath, '{hỏng');
  assert.deepEqual(createTurnTraceStore({ filePath }).list(), []);
  assert.doesNotThrow(() => again.stage('không-có', 'split', { state: 'done' }));
});

test('báo thay đổi cho cửa sổ mỗi khi một bước đổi', () => {
  const changed = [];
  const { store } = clockStore({ onChange: (id) => changed.push(id) });
  const id = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.stage(id, 'split', { state: 'done' });
  assert.ok(changed.filter((x) => x === id).length >= 2);
});

test('lượt lỗi hẳn: bước đang chờ thành lỗi kèm lý do ngắn', () => {
  const { store } = clockStore();
  const id = store.start({ kind: 'chat', turnId: 3, title: 'anh gõ' });
  store.stage(id, 'chat_model', { state: 'running', summary: '3.5 Flash Lite hết giờ → thử 3.1 Flash Lite' });
  store.finish(3, { error: '503 quá tải' });
  const st = store.get(id).stages.chat_model;
  assert.deepEqual([st.state, st.error, st.summary], ['error', '503 quá tải', '3.5 Flash Lite hết giờ → thử 3.1 Flash Lite']);
});

test('mở lại app: lượt cũ đọc từ file không bị nhận nhầm theo turnId (bộ đếm lượt đã đặt lại)', () => {
  const dir = makeTempDir();
  const filePath = path.join(dir, 'turn-traces.json');
  const { store } = clockStore({ filePath });
  const old = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.flush();
  const again = createTurnTraceStore({ filePath, saveDelayMs: 0 });
  again.stage(1, 'split', { state: 'done', summary: '2 tin' });
  assert.equal(again.get(old).stages.split, undefined);
  const fresh = again.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  again.stage(1, 'split', { state: 'done', summary: '2 tin' });
  assert.equal(again.get(fresh).stages.split.summary, '2 tin');
});

test('lượt chủ động: dòng tóm tắt ghi kiểu và lần mấy trên 3; lần kiểm chủ động không tạo lượt mới', () => {
  const { proactiveSummary } = require('../electron/services/turnTrace.cjs');
  assert.equal(proactiveSummary({ mode: 'followup', followUpIndex: 2, topics: [{}, {}] }), 'followup lần 2/3 · 2 chuyện ứng viên');
  assert.equal(proactiveSummary({ mode: 'buddy', topics: [] }), 'ngồi cùng');
  assert.equal(proactiveSummary({ mode: 'normal', topics: [{}] }), 'tự bắt chuyện · 1 chuyện ứng viên');
  const { store } = clockStore();
  store.setProactiveStatus({ ok: false, reason: 'chat_wait', mode: 'chat' });
  store.setProactiveStatus({ ok: true, reason: 'ok', mode: 'followup', followUpIndex: 1 });
  assert.equal(store.list().length, 0);
  assert.equal(store.proactiveStatus().mode, 'followup');
});

test('rà soát Q1: mở lại app thì bước còn "đang chờ" của lần chạy trước thành lỗi "app tắt giữa chừng", không quay mãi', () => {
  const dir = makeTempDir();
  const filePath = path.join(dir, 'turn-traces.json');
  const { store } = clockStore({ filePath });
  const id = store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.stage(id, 'voice', { state: 'running' });
  store.flush();
  const again = createTurnTraceStore({ filePath });
  assert.deepEqual([again.get(id).stages.voice.state, again.get(id).stages.voice.error], ['error', 'app tắt giữa chừng']);
});

test('rà soát Q3: "Xóa log" xoá luôn nhật ký lượt, cả trong bộ nhớ lẫn file', () => {
  const dir = makeTempDir();
  const filePath = path.join(dir, 'turn-traces.json');
  const { store } = clockStore({ filePath });
  store.start({ kind: 'chat', turnId: 1, title: 'anh gõ' });
  store.setProactiveStatus({ ok: false, reason: 'typing' });
  store.flush();
  store.clear();
  assert.deepEqual(store.list(), []);
  assert.equal(store.proactiveStatus(), null);
  assert.deepEqual(createTurnTraceStore({ filePath }).list(), []);
});

test('rà soát N4: bước bị null trong file không làm cửa sổ trống', () => {
  const dir = makeTempDir();
  const filePath = path.join(dir, 'turn-traces.json');
  fs.writeFileSync(filePath, JSON.stringify({ traces: [{ id: 'x', kind: 'chat', startedAt: 1, stages: { voice: null, split: { state: 'done' } } }] }));
  const store = createTurnTraceStore({ filePath });
  assert.equal(store.list().length, 1);
  assert.equal(redactTrace(store.get('x')).stages.split.state, 'done');
});
