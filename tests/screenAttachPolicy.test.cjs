// Con mắt (10/12/2026, anh chốt):
// - bật: câu nào anh nói hay gõ cũng kèm ảnh màn hình, cả chế độ thường lẫn Live;
// - tắt: anh bảo "nhìn màn hình", "em nhìn đây"… thì vẫn kèm ảnh, cả Live.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/vision/screenAttachPolicy.js');

test('nhận ra câu bảo nhìn màn hình, kể cả "em nhìn đây"', async () => {
  const { wantsScreen } = await load();
  for (const s of [
    'em nhìn màn hình xem',
    'xem màn hình giúp anh',
    'em nhìn đây này',
    'nhìn này em',
    'em xem cái này đi',
    'cái này là gì vậy em',
    'lỗi gì đây',
    'trên màn hình có gì',
    'nhìn xem anh đang chơi gì'
  ]) {
    assert.equal(wantsScreen(s), true, s);
  }
});

test('câu thường không kèm ảnh', async () => {
  const { wantsScreen } = await load();
  for (const s of ['anh mệt quá', 'em thích nghe nhạc gì', 'hôm nay trời đẹp ghê', 'anh nhớ em', '']) {
    assert.equal(wantsScreen(s), false, s);
  }
});

test('con mắt bật thì câu nào cũng kèm; tắt thì chỉ khi bảo nhìn; câu chào thì không', async () => {
  const { shouldAttachScreen } = await load();
  assert.equal(shouldAttachScreen({ eyeOn: true, text: 'anh mệt quá' }), true);
  assert.equal(shouldAttachScreen({ eyeOn: false, text: 'anh mệt quá' }), false);
  assert.equal(shouldAttachScreen({ eyeOn: false, text: 'em nhìn đây' }), true);
  assert.equal(shouldAttachScreen({ eyeOn: false, text: 'anh mệt', attachScreen: true }), true);
  assert.equal(shouldAttachScreen({ eyeOn: true, text: '', isGreeting: true }), false);
});

// ---- Live: gửi ảnh vào phiên khi anh nói ----

test('Live, mắt bật: anh bắt đầu nói là gửi ảnh, mỗi câu một lần', async () => {
  const { createLiveScreenGate } = await load();
  let t = 0;
  const gate = createLiveScreenGate({ now: () => t });
  assert.equal(gate.onSpeechStart({ eyeOn: true }), true);
  assert.equal(gate.onTranscript('anh mệt quá', { eyeOn: true }), false, 'đã gửi cho câu này rồi');
  gate.onTurnEnd();
  t = 5000;
  assert.equal(gate.onSpeechStart({ eyeOn: true }), true, 'câu sau gửi ảnh mới');
});

test('Live, mắt bật mà không có tín hiệu bắt đầu nói: gửi khi có chữ đầu tiên', async () => {
  const { createLiveScreenGate } = await load();
  const gate = createLiveScreenGate({ now: () => 0 });
  assert.equal(gate.onTranscript('anh', { eyeOn: true }), true);
  assert.equal(gate.onTranscript('anh mệt', { eyeOn: true }), false);
});

test('Live, mắt tắt: chỉ gửi khi anh bảo nhìn, một lần mỗi câu', async () => {
  const { createLiveScreenGate } = await load();
  let t = 0;
  const gate = createLiveScreenGate({ now: () => t });
  assert.equal(gate.onSpeechStart({ eyeOn: false }), false);
  assert.equal(gate.onTranscript('anh mệt', { eyeOn: false }), false);
  assert.equal(gate.onTranscript('anh mệt em nhìn đây', { eyeOn: false }), true);
  assert.equal(gate.onTranscript('anh mệt em nhìn đây này', { eyeOn: false }), false);
  gate.onTurnEnd();
  t = 5000;
  assert.equal(gate.onTranscript('anh mệt', { eyeOn: false }), false);
});

test('Live: ngắt quãng ngắn trong cùng một câu không gửi dồn ảnh (cách nhau ít nhất 1,5 giây)', async () => {
  const { createLiveScreenGate } = await load();
  let t = 0;
  const gate = createLiveScreenGate({ now: () => t });
  assert.equal(gate.onSpeechStart({ eyeOn: true }), true);
  gate.onTurnEnd();
  t = 500;
  assert.equal(gate.onSpeechStart({ eyeOn: true }), false);
  t = 2000;
  assert.equal(gate.onSpeechStart({ eyeOn: true }), true);
});

test('Live: câu gõ đã kèm ảnh thì chữ ghi lại của câu đó không gửi thêm ảnh', async () => {
  const { createLiveScreenGate } = await load();
  const gate = createLiveScreenGate({ now: () => 0 });
  gate.noteSent();
  assert.equal(gate.onTranscript('em nhìn đây', { eyeOn: true }), false);
});

// ---- 2.3g: luật dự phòng rộng khi mắt bật mà Decision không trả lời ----

test('looksAboutScreen: câu trỏ vào một thứ và hỏi nhận xét là về màn hình', async () => {
  const { looksAboutScreen } = await load();
  for (const s of [
    'em thấy em bé này xinh không',
    'em nghĩ bài viết này như nào',
    'cái áo kia được không',
    'bài hát này hay không em',
    'đoạn code này sai chỗ nào',
    'em thấy cái đó thế nào',
    'nhìn màn hình xem'
  ]) {
    assert.equal(looksAboutScreen(s), true, s);
  }
});

test('looksAboutScreen: tâm sự, hỏi han, "dạo này", "lúc đó" không tính', async () => {
  const { looksAboutScreen } = await load();
  for (const s of [
    'anh nhớ em',
    'hôm nay anh mệt quá',
    'em ăn cơm chưa',
    'dạo này em sao rồi',
    'dạo này em thấy thế nào',
    'lúc đó em thấy sao',
    'em thấy anh đẹp trai không',
    ''
  ]) {
    assert.equal(looksAboutScreen(s), false, s);
  }
});

test('2.3g screenPlan: bảo rõ thì explicit; mắt bật gửi eyeOn và kết quả luật dự phòng; câu chào không gì', async () => {
  const { screenPlan } = await load();
  assert.deepEqual(screenPlan({ eyeOn: false, text: 'em nhìn đây' }), { attachScreen: true, eyeOn: false, screenFallback: true });
  assert.deepEqual(screenPlan({ eyeOn: true, text: 'em thấy em bé này xinh không' }), { attachScreen: false, eyeOn: true, screenFallback: true });
  assert.deepEqual(screenPlan({ eyeOn: true, text: 'anh nhớ em' }), { attachScreen: false, eyeOn: true, screenFallback: false });
  assert.deepEqual(screenPlan({ eyeOn: false, text: 'anh mệt', attachScreen: true }), { attachScreen: true, eyeOn: false, screenFallback: false });
  assert.deepEqual(screenPlan({ eyeOn: true, text: '', isGreeting: true }), { attachScreen: false, eyeOn: false, screenFallback: false });
});
