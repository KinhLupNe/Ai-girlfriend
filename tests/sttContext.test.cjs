// 10/12/2026: anh nói "có chứ, anh nhớ em chứ", bộ nhận giọng ra "…anh nhớ em chú".
// Cách 1: gửi kèm câu Lym vừa nói làm câu gợi ý cho bộ nhận giọng.
// Cách 2: báo model chat câu này nói qua mic, có thể nhận sai vài chữ.
const test = require('node:test');
const assert = require('node:assert/strict');

const stt = require('../electron/services/sttService.cjs');
const llm = require('../electron/services/llmService.cjs');

test('câu gợi ý: lấy câu Lym vừa nói, bỏ thẻ và emoji, lấy phần cuối (câu hỏi)', () => {
  assert.equal(stt.buildSttContext('[emotion:happy] Anh có nhớ em không 🥺'), 'Anh có nhớ em không');
  assert.equal(stt.buildSttContext(''), '');
  assert.ok(stt.buildSttContext('a '.repeat(300)).length <= 200);
  const long = 'Chắc là không nhớ đâu chứ gì, lúc nào chẳng mải mê với đống code. '.repeat(4) + 'Thế rốt cuộc là có nhớ em thật không hay lại trêu đấy hả?';
  assert.match(stt.buildSttContext(long), /có nhớ em thật không hay lại trêu đấy hả\?$/);
});

test('Whisper/Groq: gửi câu gợi ý qua trường prompt', async () => {
  const orig = global.fetch;
  let sent = null;
  global.fetch = async (url, opts) => {
    sent = opts.body;
    return new Response(JSON.stringify({ text: 'có chứ anh nhớ em chứ' }));
  };
  try {
    const res = await stt.transcribeWav(
      Buffer.alloc(44 + 32000),
      { sttProvider: 'groq', sttApiKey: 'k', sttLanguage: 'vi', sttContextText: 'Anh có nhớ em không' },
      null
    );
    assert.equal(res.ok, true);
  } finally {
    global.fetch = orig;
  }
  assert.ok(sent instanceof FormData);
  assert.equal(sent.get('prompt'), 'Anh có nhớ em không');
});

test('không có câu gợi ý thì không gửi trường prompt', async () => {
  const orig = global.fetch;
  let sent = null;
  global.fetch = async (url, opts) => {
    sent = opts.body;
    return new Response(JSON.stringify({ text: 'xin chào' }));
  };
  try {
    await stt.transcribeWav(Buffer.alloc(44 + 32000), { sttProvider: 'groq', sttApiKey: 'k' }, null);
  } finally {
    global.fetch = orig;
  }
  assert.equal(sent.get('prompt'), null);
});

test('bộ nhận giọng chỉ chép lại câu gợi ý (lúc im lặng) thì coi như không nói gì', async () => {
  const orig = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({ text: 'Anh có nhớ em không' }));
  try {
    const res = await stt.transcribeWav(
      Buffer.alloc(44 + 32000),
      { sttProvider: 'groq', sttApiKey: 'k', sttContextText: 'Anh có nhớ em không' },
      null
    );
    assert.equal((res.text || '').trim(), '');
  } finally {
    global.fetch = orig;
  }
});

test('câu nói qua mic được báo cho model chat; câu gõ thì không', () => {
  const voice = llm.userLineContent({ time: '21:05', text: 'có chú anh nhớ em chú', inputSource: 'voice' });
  assert.match(voice, /^\[21:05\] /);
  assert.match(voice, /nói qua mic/);
  assert.match(voice, /máy nghe nhầm/);
  assert.match(voice, /không nhắc hay đùa về chữ đó/);
  assert.match(voice, /cố ý/);
  assert.doesNotMatch(voice, /đừng nhắc/);
  assert.match(voice, /có chú anh nhớ em chú$/);
  assert.equal(llm.userLineContent({ time: '21:05', text: 'anh nhớ em', inputSource: 'typed' }), '[21:05] anh nhớ em');
  assert.equal(llm.userLineContent({ time: '21:05', text: 'anh nhớ em' }), '[21:05] anh nhớ em');
});
