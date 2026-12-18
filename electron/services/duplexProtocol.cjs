// 2.3h Live Duplex (Gemini Live Duplex 1, song công): phần giao thức thuần, không
// gọi mạng. Hình tham số và sự kiện lấy từ phiên đo thật 18/12/2026
// (docs/superpowers/specs/2026-12-18-duplex-mau-su-kien.md).

const DUPLEX_MODEL = 'gemini-live-duplex-1';
const DEFAULT_VOICE = 'vi-vn-assistant-8';
const THINKING_LEVELS = ['low', 'medium', 'high'];
const FRAME_MS = [1000, 2000];

function duplexSettings(cfg = {}) {
  const voice = String(cfg.liveDuplexVoice || '').trim() || DEFAULT_VOICE;
  const thinking = THINKING_LEVELS.includes(cfg.liveDuplexThinking) ? cfg.liveDuplexThinking : 'low';
  const frameMs = FRAME_MS.includes(Number(cfg.liveDuplexFrameMs)) ? Number(cfg.liveDuplexFrameMs) : 1000;
  return { voice, thinking, frameMs, tools: cfg.liveDuplexTools === true };
}

// Đo 18/12: Duplex qua WebSocket không gọi công cụ (bịa kết quả hoặc hứa rồi im),
// nên mặc định không khai báo công cụ và dặn Lym điều đó.
// Nhịp nói như người ngồi cạnh (sửa 18/12 sau khi anh thấy Lym tự bình luận liên tục,
// câu nào cũng nhắc đi ngủ, có lúc hỏi kiểu trợ lý).
const DUPLEX_COMMON = [
  '[CHẾ ĐỘ LIVE DUPLEX — vừa nghe, vừa xem, vừa nói]:',
  '- Em và anh nói chuyện bằng giọng nói liên tục, như ngồi cạnh nhau. Anh "ừ", "ờ" thì cứ nói tiếp; anh nói chen thật thì dừng lại nghe anh.',
  '- Nói ngắn, tự nhiên, mỗi lần 1–2 câu. Không độc thoại dài.',
  '- Phần lớn thời gian em chỉ ĐÁP khi anh nói. Anh im hay đang tập trung (chơi game, làm việc) thì em cũng im, ngồi xem cùng.',
  '- Tự lên tiếng khi anh không nói: hiếm thôi, cách nhau vài phút, mỗi lần một câu ngắn, và chỉ khi có chuyện thật sự đáng nói (anh vừa làm được gì giỏi, có gì bất ngờ, nguy hiểm). Không tả lại những gì đang hiện trên màn hình.',
  '- Màn hình: em chỉ liếc qua để hiểu anh đang làm gì. Anh hỏi thì nói về nó; không thì thôi.',
  '- Lời nhắc (đi ngủ, nghỉ ngơi, ăn uống, giữ sức khoẻ): trong cả phiên chỉ nói MỘT lần, và chỉ khi đúng là đã khuya theo [THỜI GIAN HIỆN TẠI]. Trời tối trong game không phải là khuya ngoài đời.',
  '- Không hỏi kiểu trợ lý ("anh có chuyện gì muốn kể không", "em có thể giúp gì"). Muốn hỏi thì hỏi cụ thể đúng chuyện đang nói.',
  '- Không nói hay đọc các thẻ dạng [emotion:...], [memory:...], [mood:...].'
];

const DUPLEX_RULES = [
  ...DUPLEX_COMMON,
  '- Ở chế độ này em KHÔNG làm được việc trên máy (mở nhạc, tìm web, nhắn tin, xem giờ chính xác). Anh nhờ thì nói thật là ở chế độ này em chưa làm được, anh bấm nút LIVE để em làm. Không hứa "chờ em", không bịa kết quả.'
].join('\n');

const DUPLEX_RULES_WITH_TOOLS = [
  ...DUPLEX_COMMON,
  '- Anh nhờ việc trên máy thì gọi công cụ; chưa có kết quả thì không bịa.'
].join('\n');

// Hai dòng điều chỉnh mềm theo tài liệu Google (Duplex): bớt "ừ à" đệm và bớt chen.
const DUPLEX_STEERING = ['Model backchannel frequency: LOW', 'Model interruption frequency: LOW'].join('\n');

function duplexRules({ tools = false } = {}) {
  return `${tools ? DUPLEX_RULES_WITH_TOOLS : DUPLEX_RULES}\n\n${DUPLEX_STEERING}`;
}

// 8 tin gần nhất → bước user_input / model_output (lịch sử dạng bước, nạp im lặng).
// Dùng lại liveContextTurns của Live: bỏ dòng thẻ, ghi nhãn câu của khách (2.2L).
function historySteps(recentMessages, speakerName = null) {
  const { liveContextTurns } = require('./liveService.cjs');
  return liveContextTurns(recentMessages, speakerName).map((t) => ({
    type: t.role === 'model' ? 'model_output' : 'user_input',
    content: [{ type: 'text', text: String(t.parts?.[0]?.text || '') }]
  }));
}

// Công cụ dạng OpenAI ({ type, function: { name, description, parameters } }) → dạng Interactions.
function toDuplexTools(openAiSchemas = []) {
  return (Array.isArray(openAiSchemas) ? openAiSchemas : [])
    .map((s) => s?.function || s)
    .filter((f) => f && f.name)
    .map((f) => ({
      type: 'function',
      name: String(f.name),
      description: String(f.description || ''),
      parameters: f.parameters || { type: 'object', properties: {} }
    }));
}

function buildDuplexCreateParams({ cfg = {}, systemInstruction = '', history = [], speakerName = null, tools = [] } = {}) {
  const s = duplexSettings(cfg);
  const params = {
    model: DUPLEX_MODEL,
    store: false,
    system_instruction: `${String(systemInstruction || '').trim()}\n\n${duplexRules({ tools: s.tools })}`,
    generation_config: {
      thinking_level: s.thinking,
      // Dạng phẳng { voice, language } bị từ chối (đo 18/12): phải là mảng.
      speech_config: [{ voice: s.voice, language: 'vi-VN' }]
    }
  };
  const steps = historySteps(history, speakerName);
  if (steps.length) {
    params.input = steps;
    params.input_mode = 'silent';
  }
  if (s.tools) {
    const declared = toDuplexTools(tools);
    if (declared.length) params.tools = declared;
  }
  return params;
}

// Đọc sự kiện server → sự kiện nội bộ. Nguồn của chữ (anh hay Lym) chỉ có ở
// output.transcript.start, nên nhớ theo transcript_id.
function createEventReader() {
  const sources = new Map();
  const mimes = new Map();

  function read(evt) {
    if (!evt || typeof evt !== 'object') return [];
    if (Array.isArray(evt.events)) return evt.events.flatMap(read);
    switch (evt.event_type) {
      case 'interaction.connected':
        return [{ type: 'connected' }];
      case 'output.audio.start':
        if (evt.stream_id) mimes.set(evt.stream_id, evt.mime_type || 'audio/pcm;rate=24000');
        return [];
      case 'output.audio.append':
        if (typeof evt.data !== 'string' || !evt.data) return [];
        return [{ type: 'audio', base64: evt.data, mimeType: mimes.get(evt.stream_id) || evt.mime_type || 'audio/pcm;rate=24000' }];
      case 'output.transcript.start':
        if (evt.transcript_id) sources.set(evt.transcript_id, evt.source === 'model' ? 'model' : 'user');
        return [];
      case 'output.transcript.delta': {
        if (typeof evt.text !== 'string' || !evt.text) return [];
        const id = evt.transcript_id || '';
        return [{ type: 'transcript', id, source: sources.get(id) || 'user', text: evt.text, final: evt.transcription_type !== 'interim' }];
      }
      case 'output.transcript.stop': {
        const id = evt.transcript_id || '';
        const source = sources.get(id) || 'user';
        sources.delete(id);
        return [{ type: 'transcript_end', id, source }];
      }
      case 'interaction.status_update': {
        const out = [];
        if (evt.status === 'in_progress') out.push({ type: 'speaking', on: true });
        else if (evt.status === 'idle') out.push({ type: 'speaking', on: false });
        else if (evt.status === 'failed') out.push({ type: 'error', code: 'failed', message: 'Phiên Duplex báo lỗi (failed)' });
        if (evt.usage) out.push({ type: 'usage', usage: evt.usage });
        return out;
      }
      case 'interaction.requires_reconnection':
        return [{ type: 'reconnect' }];
      case 'interaction.completed':
      case 'interaction.cancelled':
      case 'interaction.canceled':
        return [{ type: 'done', usage: evt.usage || null }];
      case 'error':
        return [{ type: 'error', code: evt.error?.code ?? null, message: String(evt.error?.message || 'Lỗi Duplex') }];
      case 'function_call':
        return [{ type: 'tool_call', callId: evt.call_id || '', name: evt.name || '', args: evt.arguments || {} }];
      case 'step.start':
        if (evt.step?.type === 'function_call') {
          return [{ type: 'tool_call', callId: evt.step.id || '', name: evt.step.name || '', args: evt.step.arguments || {} }];
        }
        return [];
      default:
        // step.* báo lại ảnh đã nhận và các sự kiện chưa biết: bỏ qua.
        return [];
    }
  }

  return { read };
}

const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const join = (a, b) => `${String(a || '').trim()} ${String(b || '').trim()}`.trim();

// Gom lời thoại song công thành lượt để lưu (thiết kế Q5, sửa 18/12/2026):
// - chỉ dùng bản chốt (final);
// - MỘT CÂU TRỌN VẸN của Lym (một mẩu chữ transcript_id của Lym, từ lúc mở tới lúc
//   đóng) là một lượt. Trước đây chốt theo lúc đoán anh chen ngang nên câu của Lym bị
//   cắt đôi trong lịch sử;
// - lời anh nói TRƯỚC khi Lym bắt đầu câu (kể cả khi Google chốt chữ trễ) thuộc lượt đó;
// - lời anh nói TRONG LÚC Lym đang nói: dưới 3 từ ("ừ", "ờ") bỏ; từ 3 từ sang lượt sau;
// - chấm câu chỉ khi câu của anh từ 4 từ, tối đa 1 lần mỗi 20 giây.
function createTurnAssembler({ now = () => Date.now(), minUserWords = 3, appraiseMinWords = 4, appraiseGapMs = 20000 } = {}) {
  let userText = ''; // lời anh đã xong, chờ câu tới của Lym
  let turnUser = ''; // lời anh thuộc câu Lym đang nói
  let modelText = ''; // câu Lym đang nói
  let lastAppraiseAt = -Infinity;
  const userSegs = new Map(); // đoạn lời anh đang nói: id → chữ chưa xếp vào đâu
  const segAfterModel = new Map(); // đoạn bắt đầu lúc Lym đang nói?
  const claimed = new Set(); // đoạn đã xếp (một phần) vào câu Lym đang nói

  const activeUser = () => Array.from(userSegs.values()).join(' ').trim();

  function close() {
    const turn = { userText: turnUser.trim(), modelText: modelText.trim(), appraise: false };
    turnUser = '';
    modelText = '';
    claimed.clear();
    if (words(turn.userText) >= appraiseMinWords && now() - lastAppraiseAt >= appraiseGapMs) {
      turn.appraise = true;
      lastAppraiseAt = now();
    }
    return turn;
  }

  // Lym bắt đầu một câu: lời anh đã xong và các đoạn anh đang nói dở (bắt đầu trước) thuộc câu này.
  function startModelUtterance() {
    turnUser = userText;
    userText = '';
    for (const [id, text] of userSegs) {
      if (segAfterModel.get(id)) continue;
      turnUser = join(turnUser, text);
      userSegs.set(id, '');
      claimed.add(id);
    }
  }

  return {
    onTranscript({ id = '', source = 'user', text = '', final = true } = {}) {
      if (!final || !text) return [];
      if (source === 'model') {
        if (!modelText) startModelUtterance();
        modelText = join(modelText, text);
      } else {
        if (!userSegs.has(id)) segAfterModel.set(id, Boolean(modelText));
        userSegs.set(id, join(userSegs.get(id), text));
      }
      return [];
    },
    onTranscriptEnd({ id = '', source = 'user' } = {}) {
      if (source === 'model') return modelText ? [close()] : [];
      const seg = String(userSegs.get(id) || '').trim();
      const afterModel = segAfterModel.get(id) === true;
      const wasClaimed = claimed.has(id);
      userSegs.delete(id);
      segAfterModel.delete(id);
      claimed.delete(id);
      if (!seg) return [];
      // Phần còn lại của đoạn đã xếp vào câu Lym đang nói.
      if (wasClaimed && modelText) {
        turnUser = join(turnUser, seg);
        return [];
      }
      // "ừ", "ờ" lúc Lym đang nói: bỏ.
      if (afterModel && words(seg) < minUserWords) return [];
      userText = join(userText, seg);
      return [];
    },
    // Dự phòng: Lym nói xong (idle) mà chưa thấy mẩu chữ đóng.
    onSpeaking(on) {
      if (on || !modelText) return [];
      return [close()];
    },
    current() {
      return { userText: modelText ? turnUser.trim() : join(userText, activeUser()), modelText: modelText.trim() };
    },
    flush() {
      const out = [];
      if (modelText) {
        for (const id of claimed) turnUser = join(turnUser, userSegs.get(id));
        for (const id of claimed) userSegs.delete(id);
        out.push(close());
      }
      userText = join(userText, activeUser());
      userSegs.clear();
      segAfterModel.clear();
      if (words(userText) >= minUserWords) {
        turnUser = userText;
        userText = '';
        out.push(close());
      }
      userText = '';
      return out;
    }
  };
}

module.exports = {
  DUPLEX_MODEL,
  DEFAULT_VOICE,
  THINKING_LEVELS,
  FRAME_MS,
  DUPLEX_RULES,
  duplexSettings,
  duplexRules,
  historySteps,
  toDuplexTools,
  buildDuplexCreateParams,
  createEventReader,
  createTurnAssembler
};
