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

test('AI chấm câu: nhãn [anh:...] cuối câu được tách ra, không hiện, không đọc', () => {
  const out = parseStreamingCompleteText('[emotion:sad] Anh ơi, anh có đang an toàn không? [anh:khung_hoang|]');
  assert.equal(out.reply, 'Anh ơi, anh có đang an toàn không?');
  assert.deepEqual(out.appraisal, { state: 'khung_hoang', cues: [] });
  assert.equal(parseStreamingCompleteText('[emotion:happy] Vâng ạ.').appraisal, null);
});

test('AI chấm câu: bộ cắt câu ở giao diện không hiện, không đọc nhãn [anh:...]', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const said = [];
  const c = new SentenceChunker({ onSentence: (s) => said.push(s) });
  for (const piece of ['[emotion:happy] Em vui lắm khi anh kể đấy. ', '[an', 'h:vui|am_', 'ap]']) c.push(piece);
  c.finish();
  assert.equal(c.visibleText.includes('[anh'), false, c.visibleText);
  assert.equal(said.join(' ').includes('anh:'), false);
  const d = new SentenceChunker();
  d.push('[emotion:sad] Em ở đây. [anh:buon|]');
  d.finish();
  assert.equal(d.visibleText.trim(), 'Em ở đây.');
});

test('thử thật: model trả rỗng ở lượt chat thì câu thay thế ân cần, không phải "Hử? Em nghe đây, anh nói lại xem nào"', () => {
  const out = parseStreamingCompleteText('[emotion:sad] [anh:buon|]');
  assert.equal(out.empty, true);
  assert.doesNotMatch(out.reply, /Hử|nói lại xem nào/);
  assert.match(out.reply, /em đây|em vẫn đang nghe/i);
});
