const test = require('node:test');
const assert = require('node:assert/strict');
const { parseStreamingCompleteText } = require('../electron/services/llmService.cjs');

test('bỏ lệnh công cụ model viết nhầm thành chữ khỏi câu trả lời cuối', () => {
  const out = parseStreamingCompleteText(
    '[emotion:happy] [vrm_action emotion="happy" gesture="nod" hold_seconds=3] Từ giờ em là Mèo của anh nhé. [vrm_action emotion="shy"/]'
  );
  assert.equal(out.reply, 'Từ giờ em là Mèo của anh nhé.');
  assert.equal(out.emotion, 'happy');
});

test('không đụng tới ngoặc vuông bình thường trong câu', () => {
  const out = parseStreamingCompleteText('[emotion:happy] Nhà mình có [2] bé mèo với [Mướp] nè.');
  assert.equal(out.reply, 'Nhà mình có [2] bé mèo với [Mướp] nè.');
});

test('khung chat và giọng đọc cũng bỏ lệnh công cụ giả', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const sentences = [];
  const chunker = new SentenceChunker({ onSentence: (s) => sentences.push(s) });
  for (const piece of ['[emotion:happy] [vrm_action emo', 'tion="happy" gesture="nod"] Từ giờ em là Mèo của anh nhé.']) {
    chunker.push(piece);
  }
  chunker.finish?.();
  chunker.flush?.();
  const shown = chunker.visibleText + sentences.join(' ');
  assert.ok(!/vrm_action/.test(shown), shown);
  assert.ok(/Mèo của anh/.test(shown));
});
