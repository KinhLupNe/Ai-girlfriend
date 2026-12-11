// 11/12/2026 (2.1f): thẻ Fish đi nguyên tới Fish, nhưng MiniMax/VieNeu không được đọc to "sigh".
const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizeForTts, stripFishTags } = require('../electron/services/ttsNormalizer.cjs');
const tts = require('../electron/services/ttsService.cjs');

test('stripFishTags xoá thẻ ngoặc vuông và cặp thẻ, giữ chữ bên trong', () => {
  assert.equal(stripFishTags('[sigh] Em <whisper>nhớ anh</whisper> lắm'), 'Em nhớ anh lắm');
  assert.equal(
    stripFishTags('[ngạc nhiên, hơi tủi thân] Ủa, sao anh bảo giọng em <stress>khó nghe</stress> thế chứ. [pause]'),
    'Ủa, sao anh bảo giọng em khó nghe thế chứ.'
  );
  assert.equal(stripFishTags('Dỗi rồi [pause] !'), 'Dỗi rồi!');
  assert.equal(stripFishTags('Câu thường không có thẻ.'), 'Câu thường không có thẻ.');
});

test('stripFishTags không đụng chữ thường có ngoặc', () => {
  assert.equal(stripFishTags('3 < 5 mà anh'), '3 < 5 mà anh');
  assert.equal(stripFishTags('Mảng a[0] và List<String> nha'), 'Mảng a[0] và List<String> nha');
  assert.equal(stripFishTags('Xem [hướng dẫn](đường dẫn) nhé'), 'Xem [hướng dẫn](đường dẫn) nhé');
  assert.equal(stripFishTags('kiểu x<y> trong code'), 'kiểu x<y> trong code');
});

test('chuẩn hoá câu giữ nguyên thẻ Fish, kể cả chữ tiếng Anh trong thẻ', () => {
  const out = normalizeForTts('[excited, AI tone] Anh ơi <whisper>API này hay ghê</whisper> [laughing]', {});
  assert.match(out, /^\[excited, AI tone\] /);
  assert.match(out, /<whisper>/);
  assert.match(out, /<\/whisper>/);
  assert.match(out, /\[laughing\]$/);
  // phần chữ thường bên ngoài thẻ vẫn được chuẩn hoá như cũ
  assert.equal(out.includes('API này'), false);
});

const ok = (provider, seen) => async (text) => {
  seen[provider] = text;
  return { ok: true, mime: 'audio/mpeg', base64: 'AA==', provider };
};
const fail = (seen, provider) => async (text) => {
  seen[provider] = text;
  throw new Error('down');
};
const deps = (synthesizers) => ({
  synthesizers,
  usage: { recordTtsUsage() {}, recordFallback() {} },
  log() {},
  hedgeMs: 5
});
const cfg = { ttsProvider: 'fish', ttsAutoFallback: true, fishApiKey: 'f', minimaxApiKey: 'm' };
const line = '[sigh] Em <whisper>nhớ anh</whisper> lắm';

test.beforeEach(() => tts._resetTtsState());

test('gửi Fish thì còn thẻ', async () => {
  const seen = {};
  await tts.synthesizeSpeech(line, cfg, null, {
    deps: deps({ fish: ok('fish', seen), minimax: ok('minimax', seen), vieneu: ok('vieneu', seen) })
  });
  assert.equal(seen.fish, line);
});

test('chuyển sang MiniMax hoặc VieNeu thì không còn thẻ', async () => {
  const seen = {};
  await tts.synthesizeSpeech(line, cfg, null, {
    deps: deps({ fish: fail(seen, 'fish'), minimax: fail(seen, 'minimax'), vieneu: ok('vieneu', seen) })
  });
  assert.equal(seen.fish, line);
  assert.equal(seen.minimax, 'Em nhớ anh lắm');
  assert.equal(seen.vieneu, 'Em nhớ anh lắm');
});

test('câu chỉ toàn thẻ thì MiniMax/VieNeu không đọc gì', async () => {
  const seen = {};
  const res = await tts.synthesizeSpeech('[laughing]', { ...cfg, fishApiKey: '' }, null, {
    deps: deps({ fish: ok('fish', seen), minimax: ok('minimax', seen), vieneu: ok('vieneu', seen) })
  });
  assert.equal(res.ok, false);
  assert.equal(seen.minimax, undefined);
  assert.equal(seen.vieneu, undefined);
});
