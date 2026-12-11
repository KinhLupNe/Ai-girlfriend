// 11/12/2026: thẻ chỉ đạo giọng cho Fish. Live: theo tâm trạng lúc đọc. Standard: model viết [giọng: …] từng câu.
const test = require('node:test');
const assert = require('node:assert/strict');

const { moodVoiceTag, withMoodVoiceTag } = require('../electron/services/voiceDirection.cjs');
const { parseStreamingCompleteText } = require('../electron/services/llmService.cjs');
const { assembleChatContext } = require('../electron/services/contextAssembler.cjs');

test('Live: thẻ theo tâm trạng lúc đọc', () => {
  assert.equal(moodVoiceTag({ relation: { state: 'sulking' }, pleasure: 0.5 }, 14), '[hờn dỗi, giọng hơi cáu]');
  assert.equal(moodVoiceTag({ relation: { state: 'hurt' } }, 14), '[tủi thân, giọng nhỏ]');
  assert.equal(moodVoiceTag({ pleasure: -0.5, energy: 0.7 }, 14), '[bực bội, giọng gắt nhẹ]');
  assert.equal(moodVoiceTag({ pleasure: -0.4, energy: 0.3 }, 14), '[buồn, giọng trầm]');
  assert.equal(moodVoiceTag({ pleasure: 0.1, energy: 0.5 }, 23), '[giọng nhỏ, hơi buồn ngủ, dịu dàng]');
  assert.equal(moodVoiceTag({ pleasure: 0.5, energy: 0.7 }, 14), '[vui vẻ, hào hứng]');
  assert.equal(moodVoiceTag({ pleasure: 0.3, energy: 0.5 }, 14), '[ấm áp, vui vẻ]');
  assert.equal(moodVoiceTag({ pleasure: 0.1, energy: 0.5 }, 14), '[tự nhiên, thân mật]');
  assert.equal(moodVoiceTag(null, 14), '[tự nhiên, thân mật]');
});

test('Live: câu đã có thẻ thì không gắn thêm', () => {
  assert.equal(withMoodVoiceTag('Anh về rồi hả', { pleasure: 0.5, energy: 0.7 }, 14), '[vui vẻ, hào hứng] Anh về rồi hả');
  assert.equal(withMoodVoiceTag('[sigh] thôi được', { pleasure: 0.5, energy: 0.7 }, 14), '[sigh] thôi được');
});

test('Standard: bộ cắt câu giữ thẻ [giọng: …] cho giọng đọc, giấu khỏi chữ hiện', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const spoken = [];
  const c = new SentenceChunker({ onSentence: (s) => spoken.push(s) });
  const raw = '[emotion:shy] [giọng: ngại, nói nhỏ] Anh khen gì vậy chứ.\n[giọng: vui, cười khúc khích] Nhưng em thích lắm đó nha!';
  for (const ch of raw.match(/.{1,5}/gs)) c.push(ch);
  c.finish();
  assert.equal(c.getVisibleText().includes('giọng:'), false);
  assert.equal(c.getVisibleText().includes('['), false);
  assert.match(c.getVisibleText(), /Anh khen gì vậy chứ\.\s*\n?\s*Nhưng em thích lắm đó nha!/);
  assert.ok(spoken.some((s) => s.includes('[ngại, nói nhỏ]') && s.includes('Anh khen gì vậy chứ')));
  assert.ok(spoken.some((s) => s.includes('[vui, cười khúc khích]') && s.includes('Nhưng em thích lắm')));
  assert.equal(spoken.some((s) => s.includes('giọng:')), false);
});

test('Standard: câu lưu vào lịch sử không còn thẻ giọng', () => {
  const r = parseStreamingCompleteText('[emotion:sad] [giọng: buồn, nghẹn] Anh đi thật hả…\n[giọng: cố cười] Ừ, em hiểu mà.');
  assert.equal(r.emotion, 'sad');
  assert.equal(r.reply.includes('giọng:'), false);
  assert.match(r.reply, /Anh đi thật hả…\s*\n\s*Ừ, em hiểu mà\./);
});

test('Standard: chỉ dặn model viết thẻ giọng khi đọc bằng Fish', () => {
  const base = { memory: {}, nowInfo: { time: '15:00', date: '2026-12-11' } };
  const fish = assembleChatContext({ ...base, cfg: { personality: 'sweet', ttsProvider: 'fish' } }).systemInstruction;
  const mm = assembleChatContext({ ...base, cfg: { personality: 'sweet', ttsProvider: 'minimax' } }).systemInstruction;
  assert.match(fish, /\[giọng:/);
  assert.equal(/\[giọng:/.test(mm), false);
});

test('Standard: chỉ đạo đặt giữa câu, tiếng cười, thì thầm: giấu khỏi chữ hiện, giữ cho giọng đọc', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const spoken = [];
  const c = new SentenceChunker({ onSentence: (s) => spoken.push(s) });
  const raw = '[emotion:shy] Em có dỗi gì đâu nè, [giọng: thở dài khẽ] [giọng: nhỏ nhẹ, lo lắng] chỉ là lo anh thức khuya thôi mà.\n[giọng: ngại ngùng] <whisper>Em nhớ anh lắm đó.</whisper> [giọng: cười khúc khích] Thật đó!';
  for (const ch of raw.match(/.{1,4}/gs)) c.push(ch);
  c.finish();
  const vis = c.getVisibleText();
  assert.equal(/\[|<\/?whisper>|giọng:/.test(vis), false);
  assert.match(vis, /Em có dỗi gì đâu nè, chỉ là lo anh thức khuya thôi mà\./);
  assert.match(vis, /Em nhớ anh lắm đó\./);
  const all = spoken.join(' ');
  assert.match(all, /\[thở dài khẽ\] \[nhỏ nhẹ, lo lắng\] chỉ là/);
  assert.match(all, /<whisper>Em nhớ anh lắm đó\.<\/whisper>/);
  assert.match(all, /\[cười khúc khích\]/);
});

test('Standard: cặp thì thầm bị cắt ngang hai câu thì mỗi câu vẫn đóng mở đủ', async () => {
  const { SentenceChunker } = await import('../src/voice/sentenceChunker.js');
  const spoken = [];
  const c = new SentenceChunker({ onSentence: (s) => spoken.push(s) });
  c.push('[emotion:shy] <whisper>Em nhớ anh lắm đó anh à. Thật luôn đó nha.</whisper>');
  c.finish();
  for (const s of spoken) {
    assert.equal((s.match(/<whisper>/g) || []).length, (s.match(/<\/whisper>/g) || []).length, s);
  }
  assert.ok(spoken.length >= 2);
});

test('Standard: lịch sử không còn thẻ thì thầm, giữ chữ bên trong', () => {
  const r = parseStreamingCompleteText('[emotion:shy] [giọng: ngại] <whisper>Em nhớ anh.</whisper> <stress>Thật</stress> đó.');
  assert.equal(r.reply, 'Em nhớ anh. Thật đó.');
});

test('Standard: lời dặn có ví dụ diễn xuất (chỉ đạo giữa câu, tiếng thật, thì thầm)', () => {
  const sys = assembleChatContext({ memory: {}, nowInfo: { time: '15:00', date: '2026-12-11' }, cfg: { ttsProvider: 'fish' } }).systemInstruction;
  assert.match(sys, /<whisper>/);
  assert.match(sys, /giữa câu/);
});
