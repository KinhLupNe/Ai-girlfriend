// 2.3h Task 6: nút DUPLEX riêng, Cài đặt thẻ Live Duplex, IPC riêng.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf-8');

test('cấu hình Duplex: mặc định và chuẩn hoá', () => {
  const { normalizeConfig } = require('../electron/services/configStore.cjs');
  const d = normalizeConfig({});
  assert.equal(d.liveDuplexVoice, 'vi-vn-assistant-8');
  assert.equal(d.liveDuplexThinking, 'low');
  assert.equal(d.liveDuplexFrameMs, 1000);
  assert.equal(d.liveDuplexTools, false);
  const n = normalizeConfig({ liveDuplexVoice: '  ', liveDuplexThinking: 'minimal', liveDuplexFrameMs: '2000', liveDuplexTools: 'yes' });
  assert.equal(n.liveDuplexVoice, 'vi-vn-assistant-8');
  assert.equal(n.liveDuplexThinking, 'low');
  assert.equal(n.liveDuplexFrameMs, 2000);
  assert.equal(n.liveDuplexTools, false);
  assert.equal(normalizeConfig({ liveDuplexFrameMs: 500 }).liveDuplexFrameMs, 1000);
});

test('nút DUPLEX trên thanh nổi, cạnh nút LIVE', () => {
  const html = read('index.html');
  assert.match(html, /id="btn-duplex-mode"/);
  assert.ok(html.indexOf('btn-duplex-mode') > html.indexOf('btn-live-mode'));
});

test('Cài đặt: thẻ Live Duplex có giọng, mức suy nghĩ, nhịp màn hình; ô Model Live không có Duplex', () => {
  const html = read('settings.html');
  for (const id of ['cfg-duplex-voice', 'cfg-duplex-thinking', 'cfg-duplex-frame', 'btn-duplex-voices']) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /5 phiên\/ngày/);
  const modelSelect = html.slice(html.indexOf('id="cfg-live-model"'), html.indexOf('</select>', html.indexOf('id="cfg-live-model"')));
  assert.doesNotMatch(modelSelect, /duplex/i);
  const js = read('src/settings/settings.js');
  for (const k of ['liveDuplexVoice', 'liveDuplexThinking', 'liveDuplexFrameMs']) assert.match(js, new RegExp(k), k);
});

test('preload và main có kênh duplex riêng', () => {
  const pre = read('electron/preload.cjs');
  for (const k of ['duplexConnect', 'duplexDisconnect', 'duplexSendAudio', 'duplexScreen', 'duplexVoices', 'onDuplexEvent']) assert.match(pre, new RegExp(k), k);
  const main = read('electron/main.cjs');
  for (const ch of ['duplex:connect', 'duplex:disconnect', 'duplex:send-audio', 'duplex:screen', 'duplex:voices', 'duplex:event']) assert.match(main, new RegExp(`'${ch}'`), ch);
});

test('giao diện: chen thật (từ 3 từ lúc Lym đang phát) thì bỏ hàng chờ, mỗi đoạn một lần; "ừ" thì không', async () => {
  const { shouldDropForBargeIn, duplexNotice, DUPLEX_TYPED_BLOCKED } = await import('../src/voice/duplexUi.js');
  const dropped = new Set();
  assert.equal(shouldDropForBargeIn({ playing: true, words: 1, id: 'a', dropped }), false);
  assert.equal(shouldDropForBargeIn({ playing: true, words: 3, id: 'a', dropped }), true);
  assert.equal(shouldDropForBargeIn({ playing: true, words: 5, id: 'a', dropped }), false, 'đã bỏ cho đoạn này rồi');
  assert.equal(shouldDropForBargeIn({ playing: false, words: 6, id: 'b', dropped }), false);
  assert.match(duplexNotice(true), /màn hình/);
  assert.doesNotMatch(duplexNotice(false), /đang xem màn hình/);
  assert.match(DUPLEX_TYPED_BLOCKED, /giọng nói/);
});

test('giao diện main.js: có nút DUPLEX và rẽ nhánh theo liveKind', () => {
  const js = read('src/main.js');
  assert.match(js, /btn-duplex-mode/);
  assert.match(js, /liveKind/);
  assert.match(js, /onDuplexEvent/);
  assert.match(js, /duplexScreen/);
});

test('sửa lag: tiến trình chính không tự chụp màn hình cho Duplex; giao diện gửi khung qua duplex:frame', () => {
  const main = read('electron/main.cjs');
  assert.match(main, /'duplex:frame'/);
  assert.doesNotMatch(main, /captureFrame:\s*\(\)\s*=>\s*screenService\.captureForStream/);
  assert.match(read('electron/preload.cjs'), /duplexFrame/);
  const js = read('src/main.js');
  assert.match(js, /ScreenStreamer/);
  assert.match(js, /duplexFrame/);
});
