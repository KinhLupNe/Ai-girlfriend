// 11/12/2026 (2.1f): bộ đếm chi phí tính phần Fish theo byte UTF-8 và giá từng model.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { createUsageTracker, fishPricePer1MBytes } = require('../electron/services/usageTracker.cjs');
const { makeTempDir } = require('./helpers.cjs');

function tracker() {
  const dir = makeTempDir('yuiism-usage-');
  return { t: createUsageTracker(path.join(dir, 'usage.json')), dir };
}

test('giá Fish theo model: bản free 0 USD, Drama 3 đắt nhất, model lạ tính như S3 Pro', () => {
  assert.equal(fishPricePer1MBytes('s3-pro-free'), 0);
  assert.equal(fishPricePer1MBytes('s3-pro'), 15);
  assert.equal(fishPricePer1MBytes('drama-3'), 50);
  assert.equal(fishPricePer1MBytes(''), 0); // để trống = s3-pro-free
  assert.equal(fishPricePer1MBytes('model-moi'), 15);
});

test('đếm byte Fish và cộng tiền; bản free không tốn tiền', () => {
  const { t, dir } = tracker();
  try {
    t.recordTtsUsage({ provider: 'fish', chars: 10, bytes: 1_000_000, model: 'drama-3' });
    t.recordTtsUsage({ provider: 'fish', chars: 10, bytes: 1_000_000, model: 's3-pro-free' });
    const s = t.getSummary({});
    assert.equal(s.today.ttsCalls, 2);
    assert.equal(s.today.ttsFishBytes, 2_000_000);
    assert.equal(s.today.ttsMinimaxChars, 0);
    assert.equal(s.today.estimatedUsd, 50);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MiniMax vẫn đếm như cũ', () => {
  const { t, dir } = tracker();
  try {
    t.recordTtsUsage({ provider: 'minimax', chars: 1000 });
    const s = t.getSummary({});
    assert.equal(s.today.ttsMinimaxChars, 1000);
    assert.equal(s.today.ttsFishBytes, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Fish đọc thì ghi số byte UTF-8 thật của câu, kèm model', async () => {
  const tts = require('../electron/services/ttsService.cjs');
  tts._resetTtsState();
  const seen = [];
  await tts.synthesizeSpeech(
    'Em nhớ anh',
    { ttsProvider: 'fish', ttsAutoFallback: true, fishApiKey: 'f', fishModel: 'drama-3' },
    null,
    {
      deps: {
        synthesizers: { fish: async () => ({ ok: true, base64: 'AA==', provider: 'fish' }) },
        usage: { recordTtsUsage: (x) => seen.push(x), recordFallback() {} },
        log() {}
      }
    }
  );
  assert.equal(seen.length, 1);
  assert.equal(seen[0].provider, 'fish');
  assert.equal(seen[0].model, 'drama-3');
  assert.equal(seen[0].bytes, Buffer.byteLength('Em nhớ anh', 'utf8'));
});
