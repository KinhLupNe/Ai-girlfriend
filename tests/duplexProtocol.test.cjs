// 2.3h Live Duplex: phần giao thức thuần (không mạng). Mẫu sự kiện lấy từ phiên đo
// thật 18/12/2026 (docs/superpowers/specs/2026-12-18-duplex-mau-su-kien.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const dp = require('../electron/services/duplexProtocol.cjs');

test('cài đặt Duplex: mặc định giọng vi-vn-assistant-8, suy nghĩ low, 1 khung/giây, không công cụ', () => {
  assert.deepEqual(dp.duplexSettings({}), { voice: 'vi-vn-assistant-8', thinking: 'low', frameMs: 1000, tools: false });
  assert.deepEqual(dp.duplexSettings({ liveDuplexVoice: ' vi-vn-tutor-5 ', liveDuplexThinking: 'medium', liveDuplexFrameMs: 2000, liveDuplexTools: true }), {
    voice: 'vi-vn-tutor-5',
    thinking: 'medium',
    frameMs: 2000,
    tools: true
  });
  assert.equal(dp.duplexSettings({ liveDuplexThinking: 'minimal' }).thinking, 'low', 'minimal bị Google từ chối');
  assert.equal(dp.duplexSettings({ liveDuplexFrameMs: 300 }).frameMs, 1000, 'không nhanh hơn 1 khung/giây');
});

test('lịch sử dạng bước: user_input / model_output, bỏ dòng thẻ, tối đa 8', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `c${i}` }));
  rows.push({ role: 'user', content: '[memory:x]' });
  const steps = dp.historySteps(rows);
  assert.ok(steps.length <= 8);
  assert.deepEqual(steps.at(-1), { type: 'model_output', content: [{ type: 'text', text: 'c9' }] });
  assert.equal(steps.at(-2).type, 'user_input');
  assert.ok(!steps.some((s) => s.content[0].text.startsWith('[')));
  assert.deepEqual(dp.historySteps([]), []);
});

test('tham số tạo phiên: store false, speech_config dạng mảng, lịch sử im lặng, không công cụ khi cờ tắt', () => {
  const p = dp.buildDuplexCreateParams({
    cfg: {},
    systemInstruction: 'Em là Lym.',
    history: [{ role: 'user', content: 'anh thích phở bò' }],
    tools: [{ type: 'function', function: { name: 'youtube_action', description: 'nhạc', parameters: { type: 'object', properties: {} } } }]
  });
  assert.equal(p.model, 'gemini-live-duplex-1');
  assert.equal(p.store, false);
  assert.match(p.system_instruction, /^Em là Lym\./);
  assert.match(p.system_instruction, /LIVE DUPLEX/);
  assert.deepEqual(p.generation_config, { thinking_level: 'low', speech_config: [{ voice: 'vi-vn-assistant-8', language: 'vi-VN' }] });
  assert.equal(p.input_mode, 'silent');
  assert.equal(p.input[0].type, 'user_input');
  assert.equal(p.tools, undefined);
  const noHist = dp.buildDuplexCreateParams({ cfg: {}, systemInstruction: 'x', history: [] });
  assert.equal(noHist.input, undefined);
  assert.equal(noHist.input_mode, undefined);
  const withTools = dp.buildDuplexCreateParams({ cfg: { liveDuplexTools: true }, systemInstruction: 'x', tools: [{ type: 'function', function: { name: 'a', description: 'b', parameters: { type: 'object' } } }] });
  assert.deepEqual(withTools.tools, [{ type: 'function', name: 'a', description: 'b', parameters: { type: 'object' } }]);
});

test('luật Duplex dặn: không công cụ thì bảo anh dùng LIVE, không hứa "chờ em"', () => {
  assert.match(dp.DUPLEX_RULES, /LIVE/);
  assert.match(dp.DUPLEX_RULES, /không hứa/i);
  assert.match(dp.duplexRules({ tools: true }), /công cụ/);
});

test('đọc sự kiện theo mẫu thật: tiếng, chữ (nguồn nhớ theo transcript_id), nói/xong, usage, kết thúc', () => {
  const r = dp.createEventReader();
  assert.deepEqual(r.read({ event_type: 'interaction.connected' }), [{ type: 'connected' }]);
  assert.deepEqual(r.read({ event_type: 'output.audio.start', stream_id: 'out_0', mime_type: 'audio/pcm;rate=24000' }), []);
  assert.deepEqual(r.read({ event_type: 'output.audio.append', data: 'AAAA', stream_id: 'out_0' }), [{ type: 'audio', base64: 'AAAA', mimeType: 'audio/pcm;rate=24000' }]);
  assert.deepEqual(r.read({ event_type: 'output.transcript.start', transcript_id: 'tr_1', source: 'model', stream_id: 'out_0' }), []);
  assert.deepEqual(r.read({ event_type: 'output.transcript.delta', transcript_id: 'tr_1', text: ' Chào', transcription_type: 'final' }), [
    { type: 'transcript', id: 'tr_1', source: 'model', text: ' Chào', final: true }
  ]);
  assert.deepEqual(r.read({ event_type: 'output.transcript.delta', transcript_id: 'tr_9', text: 'x', transcription_type: 'interim' }), [
    { type: 'transcript', id: 'tr_9', source: 'user', text: 'x', final: false }
  ]);
  assert.deepEqual(r.read({ event_type: 'output.transcript.stop', transcript_id: 'tr_1' }), [{ type: 'transcript_end', id: 'tr_1', source: 'model' }]);
  assert.deepEqual(r.read({ event_type: 'interaction.status_update', status: 'in_progress', interaction_id: 'i' }), [{ type: 'speaking', on: true }]);
  assert.deepEqual(r.read({ event_type: 'interaction.status_update', status: 'idle', usage: { total_audio_seconds: 15 } }), [
    { type: 'speaking', on: false },
    { type: 'usage', usage: { total_audio_seconds: 15 } }
  ]);
  assert.deepEqual(r.read({ event_type: 'interaction.status_update', status: 'failed' })[0].type, 'error');
  assert.deepEqual(r.read({ event_type: 'interaction.requires_reconnection' }), [{ type: 'reconnect' }]);
  assert.deepEqual(r.read({ event_type: 'interaction.completed', usage: { total_audio_seconds: 22 } }), [{ type: 'done', usage: { total_audio_seconds: 22 } }]);
  assert.deepEqual(r.read({ event_type: 'error', error: { code: 429, message: 'quota' } }), [{ type: 'error', code: 429, message: 'quota' }]);
  assert.deepEqual(r.read({ event_type: 'step.delta', index: 0, delta: { type: 'image', data: 'x' } }), [], 'ảnh Google báo lại thì bỏ');
  assert.deepEqual(r.read({ event_type: 'function_call', call_id: 'c1', name: 'xem_gio', arguments: { a: 1 } }), [{ type: 'tool_call', callId: 'c1', name: 'xem_gio', args: { a: 1 } }]);
  assert.deepEqual(r.read({ event_type: 'step.start', step: { type: 'function_call', id: 'c2', name: 'n', arguments: {} } }), [{ type: 'tool_call', callId: 'c2', name: 'n', args: {} }]);
  assert.deepEqual(r.read(null), []);
});

// ---- gom lời thoại thành lượt để lưu ----

function feed(a, source, text, { id = `${source}-${text}` } = {}) {
  return [...a.onTranscript({ id, source, text, final: true }), ...a.onTranscriptEnd({ id, source })];
}

test('gom lượt: anh nói rồi Lym đáp, Lym nói xong (idle) thì chốt một cặp', () => {
  const a = dp.createTurnAssembler({ now: () => 100000 });
  assert.deepEqual(feed(a, 'user', ' Em ơi bây giờ mấy giờ rồi'), []);
  a.onTranscript({ id: 'm1', source: 'model', text: ' Dạ', final: true });
  a.onTranscript({ id: 'm1', source: 'model', text: ' hai giờ rồi anh.', final: true });
  assert.equal(a.current().modelText, 'Dạ hai giờ rồi anh.');
  const turns = a.onSpeaking(false);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].userText, 'Em ơi bây giờ mấy giờ rồi');
  assert.equal(turns[0].modelText, 'Dạ hai giờ rồi anh.');
  assert.equal(turns[0].appraise, true);
  assert.deepEqual(a.onSpeaking(false), [], 'không chốt hai lần');
});

test('gom lượt: "ừ", "ờ" lúc Lym đang nói không thành lượt riêng, không làm đứt lời Lym', () => {
  const a = dp.createTurnAssembler({ now: () => 0 });
  feed(a, 'user', ' Kể anh nghe chuyện vui đi');
  a.onTranscript({ id: 'm1', source: 'model', text: ' Hôm nay em', final: true });
  feed(a, 'user', ' ừ');
  a.onTranscript({ id: 'm1', source: 'model', text: ' đọc được một chuyện', final: true });
  const turns = a.onSpeaking(false);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].userText, 'Kể anh nghe chuyện vui đi');
  assert.equal(turns[0].modelText, 'Hôm nay em đọc được một chuyện');
});

test('gom lượt: Lym tự lên tiếng (không có câu của anh) thành lượt chỉ có lời Lym; bản nháp bị bỏ', () => {
  const a = dp.createTurnAssembler({ now: () => 0 });
  a.onTranscript({ id: 'u0', source: 'user', text: ' lung tung', final: false });
  a.onTranscript({ id: 'm1', source: 'model', text: ' Ơ anh đang xem phim hả?', final: true });
  const [t] = a.onSpeaking(false);
  assert.equal(t.userText, '');
  assert.equal(t.modelText, 'Ơ anh đang xem phim hả?');
  assert.equal(t.appraise, false);
});

test('gom lượt: câu ngắn dưới 4 từ không chấm câu; chấm tối đa 1 lần mỗi 20 giây', () => {
  let now = 0;
  const a = dp.createTurnAssembler({ now: () => now });
  const turn = (u, m) => {
    feed(a, 'user', u);
    a.onTranscript({ id: `m${now}`, source: 'model', text: m, final: true });
    return a.onSpeaking(false)[0];
  };
  assert.equal(turn(' Chào em', ' Chào anh').appraise, false);
  assert.equal(turn(' Hôm nay anh mệt quá em ạ', ' Thương anh').appraise, true);
  now = 5000;
  assert.equal(turn(' Sếp mắng anh cả buổi sáng luôn', ' Hứ sếp kỳ ghê').appraise, false, 'chưa đủ 20 giây');
  now = 26000;
  assert.equal(turn(' Mà thôi kệ đi ăn gì đây em', ' Ăn phở đi anh').appraise, true);
});

test('gom lượt: ngắt kết nối thì chốt phần còn dở; câu ngắn của anh không ai đáp thì bỏ', () => {
  const a = dp.createTurnAssembler({ now: () => 0 });
  feed(a, 'user', ' Chào');
  assert.deepEqual(a.flush(), [], 'một chữ, Lym chưa đáp: có thể là nhận nhầm tiếng câm');
  feed(a, 'user', ' Thôi anh đi ngủ đây em');
  const [t] = a.flush();
  assert.equal(t.userText, 'Thôi anh đi ngủ đây em');
  assert.equal(t.modelText, '');
});

test('chữ đang nói cho HUD: lời anh và lời Lym cộng dồn trong lượt', () => {
  const a = dp.createTurnAssembler({ now: () => 0 });
  a.onTranscript({ id: 'u1', source: 'user', text: ' Em', final: true });
  a.onTranscript({ id: 'u1', source: 'user', text: ' ơi', final: true });
  assert.equal(a.current().userText, 'Em ơi');
});

test('rà soát 8: câu của anh bắt đầu trước khi Lym nói, chốt chữ trễ sau khi Lym đã đáp, vẫn là câu mở lượt', () => {
  const a = dp.createTurnAssembler({ now: () => 0 });
  a.onTranscript({ id: 'u1', source: 'user', text: ' Hôm nay em làm gì', final: true });
  a.onTranscript({ id: 'm1', source: 'model', text: ' Em đọc sách anh ạ', final: true });
  assert.deepEqual(a.onTranscriptEnd({ id: 'u1', source: 'user' }), []);
  const [t] = a.onSpeaking(false);
  assert.equal(t.userText, 'Hôm nay em làm gì');
  assert.equal(t.modelText, 'Em đọc sách anh ạ');
});

test('bớt nói (18/12): lời dặn có hai dòng điều chỉnh theo tài liệu Google và "anh im thì em im"', () => {
  const p = dp.buildDuplexCreateParams({ cfg: {}, systemInstruction: 'x' });
  assert.match(p.system_instruction, /Model backchannel frequency: LOW/);
  assert.match(p.system_instruction, /Model interruption frequency: LOW/);
  assert.match(p.system_instruction, /anh im lặng thì em cũng im/i);
});
