// 18/12/2026 (anh muốn): nút thu gọn thanh công cụ. Thu gọn thì chỉ còn ô nhỏ để
// bung lại và nút mic; mic tắt thì có gạch chéo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf-8');

test('có nút thu gọn trên thanh công cụ và ô bung lại (ẩn sẵn)', () => {
  const html = read('index.html');
  assert.match(html, /id="btn-collapse-bars"/);
  assert.match(html, /<button id="btn-expand-bars"[^>]*class="[^"]*interactive[^"]*hidden/);
  const bar = html.slice(html.indexOf('id="top-bar"'), html.indexOf('id="dropdown-menu"'));
  assert.match(bar, /btn-collapse-bars/);
});

test('CSS: thu gọn thì ẩn thanh trên và mọi nút thanh chat trừ mic', () => {
  const css = read('src/style.css');
  // Anh muốn thêm 18/12: thu gọn vẫn giữ nút Kéo cạnh ô tròn.
  assert.match(css, /#app\.bars-collapsed #top-bar > :not\(#drag-handle\)/);
  assert.match(css, /#app\.bars-collapsed #top-bar-zone\s*\{[^}]*flex-direction:\s*row/);
  assert.match(css, /#app\.bars-collapsed #chat-bar > :not\(#btn-mic\)/);
  assert.match(css, /\.mic-btn\.mic-off \.mic-slash/);
  // Anh muốn thêm 18/12: thu gọn thì ẩn luôn bong bóng lời nói của nhân vật.
  assert.match(css, /#app\.bars-collapsed #speech-bubble/);
});

test('nút mic có nét gạch chéo (ẩn khi mic bật)', () => {
  const html = read('index.html');
  const mic = html.slice(html.indexOf('id="btn-mic"'), html.indexOf('id="btn-attach-screen"'));
  assert.match(mic, /class="mic-slash"/);
});

test('cấu hình: barsCollapsed mặc định tắt, lưu được', () => {
  const { normalizeConfig } = require('../electron/services/configStore.cjs');
  assert.equal(normalizeConfig({}).barsCollapsed, false);
  assert.equal(normalizeConfig({ barsCollapsed: true }).barsCollapsed, true);
});

test('mic tắt là khi: Live/Duplex tắt tiếng; chế độ thường mic off hoặc VAD đang tạm tắt', async () => {
  const { isMicOff } = await import('../src/voice/micState.js');
  assert.equal(isMicOff({ live: true, liveMuted: true }), true);
  assert.equal(isMicOff({ live: true, liveMuted: false, micMode: 'off' }), false, 'Live theo tiếng của Live');
  assert.equal(isMicOff({ micMode: 'off' }), true);
  assert.equal(isMicOff({ micMode: 'vad', vadMuted: true }), true);
  assert.equal(isMicOff({ micMode: 'vad', vadMuted: false }), false);
  assert.equal(isMicOff({ micMode: 'vad', vadMuted: true, sttProvider: 'webspeech' }), false, 'Web Speech là bấm để nói');
  assert.equal(isMicOff({ micMode: 'ptt' }), false);
});

test('main.js nối nút thu gọn, ô bung lại và lớp mic-off', () => {
  const js = read('src/main.js');
  assert.match(js, /btn-collapse-bars/);
  assert.match(js, /btn-expand-bars/);
  assert.match(js, /barsCollapsed/);
  assert.match(js, /mic-off/);
});
