// Anh chọn (09/12/2026): lượt chat không đưa công cụ cử chỉ cho model nữa (mỗi lần
// model gọi nó phải chờ thêm một vòng, có lượt mất 13,7 giây); app tự đổi nét mặt
// và làm động tác theo tag cảm xúc ở đầu câu.
const test = require('node:test');
const assert = require('node:assert/strict');

const toolCfg = {
  toolsEnabled: true,
  toolsVrmEnabled: true,
  toolsMediaEnabled: true,
  toolsWebEnabled: true,
  toolsShellEnabled: true,
  toolsOperaExtEnabled: true
};

test('lượt chat: không gửi công cụ cử chỉ cho model, các công cụ làm việc vẫn còn', () => {
  const { turnToolSchemas } = require('../electron/services/llmService.cjs');
  const names = turnToolSchemas({ text: 'chán quá' }, toolCfg).map((t) => t.function.name);
  assert.ok(!names.includes('vrm_action'), names.join(','));
  assert.ok(names.includes('media_control'), names.join(','));
});

test('động tác theo tag cảm xúc: vui thì nhún hay gật, ngại thì nghiêng đầu, dỗi thì lắc, buồn thì đứng yên', async () => {
  const { gestureForEmotion } = await import('../src/voice/emotionGesture.js');
  const always = () => 0;
  assert.ok(['bounce', 'nod'].includes(gestureForEmotion('happy', { rand: always })));
  assert.ok(['bounce', 'nod'].includes(gestureForEmotion('excited', { rand: always })));
  assert.equal(gestureForEmotion('shy', { rand: always }), 'tilt');
  assert.equal(gestureForEmotion('tsundere', { rand: always }), 'sassy_shake');
  assert.equal(gestureForEmotion('teasing', { rand: always }), 'sassy_shake');
  assert.equal(gestureForEmotion('sad', { rand: always }), 'none');
  assert.equal(gestureForEmotion('neutral', { rand: always }), 'none');
});

test('không lượt nào cũng múa: khoảng một nửa số lượt mới có động tác; lượt chào thì vẫy tay', async () => {
  const { gestureForEmotion } = await import('../src/voice/emotionGesture.js');
  assert.equal(gestureForEmotion('happy', { rand: () => 0.9 }), 'none');
  assert.equal(gestureForEmotion('neutral', { isGreeting: true, rand: () => 0.9 }), 'wave');
});
