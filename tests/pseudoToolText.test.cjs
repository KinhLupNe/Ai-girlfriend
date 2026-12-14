// 11/12/2026: Lym viết lệnh công cụ thành chữ "[youtube_action:browse{…}]" thay vì gọi công cụ thật.
const test = require('node:test');
const assert = require('node:assert/strict');
const { pseudoToolFamily, parseStreamingCompleteText } = require('../electron/services/llmService.cjs');
const { assembleChatContext } = require('../electron/services/contextAssembler.cjs');

const leaked = '[youtube_action:browse{feed:music,topic:nhạc lofi chill}]';

test('nhận ra lệnh công cụ viết thành chữ, biết nó thuộc nhóm nào', () => {
  assert.equal(pseudoToolFamily(`${leaked} Em bật sẵn lofi chill rồi đấy.`), 'youtube');
  assert.equal(pseudoToolFamily('[web_search:query{q:thời tiết}] để em xem'), 'web');
  assert.equal(pseudoToolFamily('[zalo_action:send{to:mẹ}]'), 'message');
  assert.equal(pseudoToolFamily('[youtube_action action="play"]'), 'youtube');
});

test('chữ thường, thẻ giọng, thẻ cảm xúc không bị coi là lệnh công cụ', () => {
  assert.equal(pseudoToolFamily('[giọng: vui] Em bật nhạc cho anh nha.'), '');
  assert.equal(pseudoToolFamily('[emotion:happy] Dạ'), '');
  assert.equal(pseudoToolFamily('Mảng a[0] nha'), '');
  assert.equal(pseudoToolFamily(''), '');
});

test('lệnh viết thành chữ không lưu vào lịch sử', () => {
  const r = parseStreamingCompleteText(`[emotion:happy] ${leaked} Em bật sẵn lofi chill rồi đấy.`);
  assert.equal(r.reply, 'Em bật sẵn lofi chill rồi đấy.');
});

test('lệnh viết thành chữ không hiện, không bị đọc', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const spoken = [];
  const c = new SentenceChunker({ onSentence: (s) => spoken.push(s) });
  for (const ch of `[emotion:happy] ${leaked} Em bật sẵn lofi chill rồi đấy, nghe đi anh.`.match(/.{1,6}/gs)) c.push(ch);
  c.finish();
  assert.equal(c.getVisibleText(), 'Em bật sẵn lofi chill rồi đấy, nghe đi anh.');
  assert.equal(spoken.join(' ').includes('youtube_action'), false);
});

test('lời dặn Fish nói rõ: ngoặc vuông chỉ cho giọng, làm việc thì gọi công cụ thật', () => {
  const sys = assembleChatContext({ memory: {}, nowInfo: { time: '15:00', date: '2026-12-11' }, cfg: { ttsProvider: 'fish' } }).systemInstruction;
  assert.match(sys, /không bao giờ viết tên công cụ/);
  assert.equal(/ngoại lệ được phép/.test(sys), false);
});
