// 11/12/2026: cửa sổ luồng phải ghi rõ giọng nào đọc (nguồn, model, giọng, dự phòng), cả ở Live.
const test = require('node:test');
const assert = require('node:assert/strict');

const tts = require('../electron/services/ttsService.cjs');
const { createLiveTraceTracker } = require('../electron/services/liveService.cjs');

const cfg = {
  fishModel: 's3-pro-free',
  fishVoiceId: 'abc123',
  fishVoiceName: 'Lym clone',
  minimaxModel: 'speech-02-hd',
  minimaxVoiceId: 'Vietnamese_kindhearted_girl',
  minimaxVoiceName: 'Cô gái dịu dàng',
  vieneuVoice: 'Trúc Ly'
};

test('mô tả giọng: ghi nguồn, model, tên giọng', () => {
  assert.equal(tts.describeTtsResult({ ok: true, provider: 'fish' }, cfg), 'Fish Audio · s3-pro-free · giọng Lym clone');
  assert.equal(
    tts.describeTtsResult({ ok: true, provider: 'minimax' }, cfg),
    'MiniMax · speech-02-hd · giọng Cô gái dịu dàng'
  );
  assert.equal(tts.describeTtsResult({ ok: true, provider: 'vieneu' }, cfg), 'VieNeu (trên máy) · giọng Trúc Ly');
});

test('mô tả giọng: chưa đặt tên thì ghi mã giọng; Fish chưa chọn giọng thì ghi rõ', () => {
  assert.equal(
    tts.describeTtsResult({ ok: true, provider: 'fish' }, { fishModel: 'drama-3', fishVoiceId: 'abc123' }),
    'Fish Audio · drama-3 · giọng abc123'
  );
  assert.equal(
    tts.describeTtsResult({ ok: true, provider: 'fish' }, {}),
    'Fish Audio · s3-pro-free · giọng mặc định của Fish (chưa chọn giọng)'
  );
});

test('mô tả giọng: dự phòng thì ghi nguồn nào lỗi và vì sao', () => {
  const text = tts.describeTtsResult(
    { ok: true, provider: 'minimax', usedFallback: true, fallbackFrom: 'Fish Audio', fallbackReason: 'Fish Audio: Fish Audio HTTP 429: busy' },
    cfg
  );
  assert.match(text, /^MiniMax · speech-02-hd · giọng Cô gái dịu dàng/);
  assert.match(text, /dự phòng vì Fish Audio lỗi/);
  assert.match(text, /429/);
});

test('đọc dự phòng thì kết quả có lý do lỗi của nguồn trước', async () => {
  tts._resetTtsState();
  const res = await tts.synthesizeSpeech(
    'chào anh',
    { ttsProvider: 'fish', ttsAutoFallback: true, fishApiKey: 'f', minimaxApiKey: '' },
    null,
    {
      deps: {
        synthesizers: {
          fish: async () => {
            const e = new Error('Fish Audio HTTP 429: busy');
            e.status = 429;
            throw e;
          },
          vieneu: async () => ({ ok: true, base64: 'AA==', provider: 'vieneu' })
        },
        usage: { recordTtsUsage() {}, recordFallback() {} },
        log() {}
      }
    }
  );
  assert.equal(res.provider, 'vieneu');
  assert.match(res.fallbackReason, /429/);
});

function liveOps(voiceMode, liveVoice = 'Aoede') {
  let t = 0;
  const ops = [];
  const tr = createLiveTraceTracker({
    emit: (e) => ops.push(e),
    now: () => t,
    model: 'gemini-3.8-live',
    voiceMode: () => voiceMode,
    liveVoice: () => liveVoice
  });
  return { tr, ops, at: (ms) => (t = ms) };
}
const voiceStages = (ops) => ops.filter((o) => o.op === 'stage' && o.stageId === 'voice').map((o) => o.patch);
const notes = (ops) => ops.filter((o) => o.op === 'note' && o.stageId === 'voice').map((o) => o.text);

test('Live giọng gốc: ghi rõ là giọng gốc Gemini Live và tên giọng', () => {
  const { tr, ops, at } = liveOps('native', 'Aoede');
  tr.onInput(10);
  at(1000);
  tr.onOutput('audio');
  at(4000);
  tr.onTurnEnd({ hasUserText: true });
  const last = voiceStages(ops).at(-1);
  assert.equal(last.state, 'done');
  assert.match(last.summary, /giọng gốc Gemini Live \(Aoede\)/);
  assert.equal(last.model, 'Gemini Live · Aoede');
});

test('Live giọng Fish: ghi từng câu ai đọc, tóm tắt có nguồn, model, giọng, số câu, dự phòng', () => {
  const { tr, ops, at } = liveOps('fish');
  tr.onInput(10);
  at(1000);
  tr.onOutput('audio');
  at(2000);
  tr.noteVoice({ ok: true, text: 'Fish Audio · s3-pro-free · giọng Lym clone', provider: 'fish' });
  at(2500);
  tr.onTurnEnd({ hasUserText: true });
  // Live xong chữ trước khi app đọc xong: câu đọc sau vẫn ghi vào đúng lượt
  at(4000);
  tr.noteVoice({ ok: true, text: 'MiniMax · speech-02-hd · giọng Cô gái dịu dàng · dự phòng vì Fish Audio lỗi (HTTP 429)', provider: 'minimax', fallback: true });
  const n = notes(ops);
  assert.equal(n.length, 2);
  assert.match(n[0], /^câu 1: Fish Audio · s3-pro-free · giọng Lym clone/);
  assert.match(n[1], /^câu 2: MiniMax .* dự phòng vì Fish Audio lỗi/);
  const keys = new Set(ops.filter((o) => o.op === 'note' || o.op === 'stage').map((o) => o.key));
  assert.equal(keys.size, 1);
  const last = voiceStages(ops).at(-1);
  assert.equal(last.state, 'done');
  assert.match(last.summary, /giọng app đọc lại chữ của Live/);
  assert.match(last.summary, /Fish Audio · s3-pro-free · giọng Lym clone/);
  assert.match(last.summary, /2 câu \(1 câu dự phòng\)/);
  assert.match(last.summary, /câu cuối xong sau 4\.0s/);
});

test('Live giọng Fish: câu đọc lỗi hết thì ghi lỗi rõ ràng', () => {
  const { tr, ops, at } = liveOps('fish');
  tr.onOutput('audio');
  at(1000);
  tr.noteVoice({ ok: false, error: 'Fish Audio: HTTP 401 | VieNeu: không chạy' });
  tr.onTurnEnd({ hasUserText: false });
  assert.match(notes(ops)[0], /câu 1: lỗi — Fish Audio: HTTP 401/);
  const last = voiceStages(ops).at(-1);
  assert.equal(last.state, 'error');
  assert.match(last.error, /không câu nào đọc được/);
});

test('module Live có hàm noteVoice để main.cjs ghi câu app đọc lại', () => {
  const live = require('../electron/services/liveService.cjs');
  assert.equal(typeof live.noteVoice, 'function');
  assert.doesNotThrow(() => live.noteVoice({ ok: true, text: 'Fish Audio · s3-pro-free · giọng x' }));
});
