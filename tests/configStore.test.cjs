// Task 12 (2.2L): general audience options in config (design 13, plan constraints).
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_CONFIG, normalizeConfig } = require('../electron/services/configStore.cjs');

test('audienceIdleMinutes mặc định 10, kẹp 1–120', () => {
  assert.equal(DEFAULT_CONFIG.audienceIdleMinutes, 10);
  assert.equal(normalizeConfig({}).audienceIdleMinutes, 10);
  assert.equal(normalizeConfig({ audienceIdleMinutes: 0 }).audienceIdleMinutes, 1);
  assert.equal(normalizeConfig({ audienceIdleMinutes: 999 }).audienceIdleMinutes, 120);
  assert.equal(normalizeConfig({ audienceIdleMinutes: '25' }).audienceIdleMinutes, 25);
  assert.equal(normalizeConfig({ audienceIdleMinutes: 'abc' }).audienceIdleMinutes, 10);
});

test('audienceVoiceSwitch mặc định bật, chỉ false mới tắt', () => {
  assert.equal(DEFAULT_CONFIG.audienceVoiceSwitch, true);
  assert.equal(normalizeConfig({}).audienceVoiceSwitch, true);
  assert.equal(normalizeConfig({ audienceVoiceSwitch: false }).audienceVoiceSwitch, false);
  assert.equal(normalizeConfig({ audienceVoiceSwitch: 'x' }).audienceVoiceSwitch, true);
});
