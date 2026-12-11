// 11/12/2026 (2.1f): Live đọc lại chữ bằng giọng app khi chọn Fish hoặc MiniMax.
const test = require('node:test');
const assert = require('node:assert/strict');

test('giọng lai Live bật cho Fish và MiniMax, tắt cho giọng gốc', async () => {
  const { isLiveHybridVoice } = await import('../src/voice/liveVoiceMode.js');
  assert.equal(isLiveHybridVoice('fish'), true);
  assert.equal(isLiveHybridVoice('minimax'), true);
  assert.equal(isLiveHybridVoice('native'), false);
  assert.equal(isLiveHybridVoice(undefined), false);
});

test('câu thông báo khi bật Live nói đúng giọng đang dùng', async () => {
  const { liveVoiceNotice } = await import('../src/voice/liveVoiceMode.js');
  assert.match(liveVoiceNotice('fish'), /Fish Audio/);
  assert.match(liveVoiceNotice('minimax'), /MiniMax/);
  assert.match(liveVoiceNotice('native'), /Gemini 3\.8 Live/);
});
