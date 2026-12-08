const test = require('node:test');
const assert = require('node:assert/strict');
const { buildLiveSystemInstruction } = require('../electron/services/liveService.cjs');

test('Live sweet: có khối lõi và luật cố định, thẻ nhắc vai ở cuối', () => {
  const text = buildLiveSystemInstruction({ cfg: { personality: 'sweet', characterName: 'Lym' }, memory: { facts: [], episodes: [], recentMessages: [] } });
  assert.ok(text.includes('Điều em coi trọng:'));
  assert.ok(text.includes('[CÁCH EM THƯỜNG PHẢN ỨNG'));
  assert.ok(text.trimEnd().endsWith('không giọng trợ lý.'));
});
