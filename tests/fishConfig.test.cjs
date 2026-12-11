// 11/12/2026 (2.1f): cấu hình Fish Audio và giọng Fish riêng cho từng nhân vật.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');

const { normalizeConfig } = require('../electron/services/configStore.cjs');
const { makeStore } = require('./helpers.cjs');

test('cấu hình mới có sẵn ô Fish với giá trị mặc định', () => {
  const cfg = normalizeConfig({});
  assert.equal(cfg.fishApiKey, '');
  assert.equal(cfg.fishModel, 's3-pro-free');
  assert.equal(cfg.fishVoiceId, '');
  assert.equal(cfg.fishVoiceName, '');
  assert.deepEqual(cfg.fishVoiceAliases, {});
  assert.equal(cfg.fishSpeed, 1.0);
});

test('không tự đổi nguồn giọng của anh: cấu hình cũ vẫn giữ MiniMax', () => {
  assert.equal(normalizeConfig({}).ttsProvider, 'minimax');
  assert.equal(normalizeConfig({ ttsProvider: 'minimax' }).ttsProvider, 'minimax');
});

test('chọn Fish làm nguồn chính và làm giọng Live được giữ lại', () => {
  assert.equal(normalizeConfig({ ttsProvider: 'fish' }).ttsProvider, 'fish');
  assert.equal(normalizeConfig({ liveOutputVoiceMode: 'fish' }).liveOutputVoiceMode, 'fish');
  assert.equal(normalizeConfig({ liveOutputVoiceMode: 'lạ' }).liveOutputVoiceMode, 'native');
});

test('tốc độ Fish bị kẹp trong 0,5–2; model trống về s3-pro-free; tên gợi nhớ phải là object', () => {
  assert.equal(normalizeConfig({ fishSpeed: 9 }).fishSpeed, 2.0);
  assert.equal(normalizeConfig({ fishSpeed: 0.1 }).fishSpeed, 0.5);
  assert.equal(normalizeConfig({ fishModel: '  ' }).fishModel, 's3-pro-free');
  assert.equal(normalizeConfig({ fishModel: 'drama-3' }).fishModel, 'drama-3');
  assert.deepEqual(normalizeConfig({ fishVoiceAliases: 'x' }).fishVoiceAliases, {});
  assert.deepEqual(normalizeConfig({ fishVoiceAliases: { a: 'Lym' } }).fishVoiceAliases, { a: 'Lym' });
});

test('nhân vật chọn được Fish và mã giọng Fish riêng', () => {
  const { store, cfg, charId, dataDir } = makeStore();
  try {
    const res = store.updateCharacter(
      charId,
      { voiceOverride: true, ttsProvider: 'fish', fishVoiceId: 'voice-xyz', fishVoiceName: 'Lym clone' },
      cfg
    );
    assert.equal(res.ok, true);
    const ch = store.getActiveCharacter(cfg);
    assert.equal(ch.ttsProvider, 'fish');
    assert.equal(ch.fishVoiceId, 'voice-xyz');
    assert.equal(ch.fishVoiceName, 'Lym clone');
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('nhân vật chưa chọn giọng Fish riêng thì để trống (lúc đọc mới lấy giọng chung), không chép cứng giọng chung', () => {
  const { store, charId, dataDir } = makeStore();
  const cfg = { fishVoiceId: 'voice-global' };
  try {
    store.updateCharacter(charId, { voiceOverride: true, name: 'Lym' }, cfg);
    assert.equal(store.getActiveCharacter(cfg).fishVoiceId, '');
    assert.equal(store.getActiveCharacter({ fishVoiceId: 'voice-moi' }).fishVoiceId, '');
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
