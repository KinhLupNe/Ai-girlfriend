// 18/12/2026: thêm Gemini Live 1 (gemini-live-1, GA 16/12/2026) vào lựa chọn model Live.
// Live 1 không nhận thinkingLevel khi để mặc định (minimal) nên không gửi thinkingConfig.
const test = require('node:test');
const assert = require('node:assert/strict');
const live = require('../electron/services/liveService.cjs');
const { normalizeConfig } = require('../electron/services/configStore.cjs');

test('chọn model Live: 3 lựa chọn, lạ thì về 3.8 Live', () => {
  assert.equal(live.liveModelId({ liveModel: 'gemini-live-1' }), 'gemini-live-1');
  assert.equal(live.liveModelId({ liveModel: 'gemini-3.8-live-extended-thinking' }), 'gemini-3.8-live-extended-thinking');
  assert.equal(live.liveModelId({ liveModel: 'gemini-3.8-live' }), 'gemini-3.8-live');
  assert.equal(live.liveModelId({ liveModel: 'gemini-live-duplex-1' }), 'gemini-3.8-live', 'Duplex chưa hỗ trợ (không chạy trên BidiGenerateContent)');
  assert.equal(live.liveModelId({}), 'gemini-3.8-live');
});

test('Cài đặt lưu được gemini-live-1, không bị đổi về mặc định', () => {
  assert.equal(normalizeConfig({ liveModel: 'gemini-live-1' }).liveModel, 'gemini-live-1');
  assert.equal(normalizeConfig({ liveModel: 'linh-tinh' }).liveModel, 'gemini-3.8-live');
});

test('cấu hình phiên Live 1: không gửi thinkingConfig, giữ âm thanh, giọng, chữ ghi lại', () => {
  const c = live.buildLiveConnectConfig({ cfg: { liveModel: 'gemini-live-1', liveThinkingLevel: 'high' }, systemInstruction: 'x' });
  assert.equal(c.thinkingConfig, undefined);
  assert.deepEqual(c.responseModalities, ['AUDIO']);
  assert.ok(c.inputAudioTranscription && c.outputAudioTranscription);
  assert.equal(c.enableAffectiveDialog, undefined);
  const t = live.buildLiveConnectConfig({ cfg: { liveModel: 'gemini-3.8-live-extended-thinking', liveThinkingLevel: 'high' } });
  assert.deepEqual(t.thinkingConfig, { thinkingLevel: 'high' });
});

test('ô chọn model trong Cài đặt có Gemini Live 1', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'settings.html'), 'utf-8');
  assert.match(html, /<option value="gemini-live-1">Gemini Live 1/);
});
