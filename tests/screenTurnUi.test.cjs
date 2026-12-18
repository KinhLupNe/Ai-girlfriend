// 2.3g phía giao diện: turnManager không tự kèm ảnh khi mắt bật nữa, chỉ báo
// main "mắt bật + luật dự phòng"; main kèm ảnh thì báo lại để đổi bong bóng.
const test = require('node:test');
const assert = require('node:assert/strict');

function fakeApi() {
  const sent = [];
  let onScreen = null;
  let release = null;
  const api = {
    sent,
    fireScreen: (p) => onScreen?.(p),
    finish: () => release?.(),
    onLlmChunk: () => () => {},
    onToolEvent: () => () => {},
    onScreenAttached: (h) => ((onScreen = h), () => {}),
    synthesizeSpeech: async () => ({ ok: true, base64: 'AAAA' }),
    recordError: () => {},
    recordLatency: () => {},
    abortTurn: () => {},
    chatStream: (p) => {
      sent.push(p);
      return new Promise((r) => {
        release = () => r({ ok: true, reply: 'ừ', emotion: 'neutral' });
      });
    }
  };
  return api;
}

async function make() {
  const { TurnManager } = await import('../src/voice/turnManager.js');
  const api = fakeApi();
  const bubbles = [];
  const users = [];
  const tm = new TurnManager({ api, onBubbleUpdate: (t) => bubbles.push(t), onUserMessage: (text, meta) => users.push([text, meta]) });
  tm.config = { ttsEnabled: false };
  return { tm, api, bubbles, users };
}

const tick = () => new Promise((r) => setTimeout(r, 5));

test('mắt bật, câu tâm sự: không đánh dấu kèm ảnh, gửi main eyeOn và luật dự phòng', async () => {
  const { tm, api, bubbles, users } = await make();
  tm.setAlwaysAttachScreen(true);
  const p = tm.sendText('anh nhớ em', { inputSource: 'typed' });
  await tick();
  assert.equal(api.sent[0].attachScreen, false);
  assert.equal(api.sent[0].eyeOn, true);
  assert.equal(api.sent[0].screenFallback, false);
  assert.equal(users[0][1].attachScreen, false);
  assert.ok(!bubbles.includes('Đang nhìn màn hình...'));
  api.finish();
  await p;
});

test('mắt bật, main báo đã kèm ảnh: bong bóng đổi thành "Đang nhìn màn hình..."', async () => {
  const { tm, api, bubbles } = await make();
  tm.setAlwaysAttachScreen(true);
  const p = tm.sendText('em thấy em bé này xinh không', { inputSource: 'typed' });
  await tick();
  assert.equal(api.sent[0].screenFallback, true);
  api.fireScreen({ turnId: api.sent[0].turnId + 99 });
  assert.ok(!bubbles.includes('Đang nhìn màn hình...'), 'lượt khác thì bỏ qua');
  api.fireScreen({ turnId: api.sent[0].turnId });
  assert.ok(bubbles.includes('Đang nhìn màn hình...'));
  api.finish();
  await p;
});

test('bảo rõ thì vẫn đánh dấu và hiện "Đang nhìn màn hình..." ngay như cũ', async () => {
  const { tm, api, bubbles, users } = await make();
  const p = tm.sendText('em nhìn màn hình xem', { inputSource: 'typed' });
  await tick();
  assert.equal(api.sent[0].attachScreen, true);
  assert.equal(users[0][1].attachScreen, true);
  assert.equal(bubbles[0], 'Đang nhìn màn hình...');
  api.finish();
  await p;
});

test('rà soát 4: câu của anh gửi kèm turnId để cửa sổ chat gắn "[màn hình]" đúng câu', async () => {
  const { tm, api, users } = await make();
  tm.setAlwaysAttachScreen(true);
  const p = tm.sendText('em thấy cái này sao', { inputSource: 'typed' });
  await tick();
  assert.equal(users[0][1].turnId, api.sent[0].turnId);
  api.finish();
  await p;
});
