const memoryStore = require('./memoryStore.cjs');
const moodService = require('./moodService.cjs');
const contextAssembler = require('./contextAssembler.cjs');
const personaExpression = require('./personaExpression.cjs');
const characterStore = require('./characterStore.cjs');
const { recordRelationshipEvents } = require('./relationshipEvents.cjs');
const toolRegistry = require('./toolRegistry.cjs');
const telemetry = require('./telemetry.cjs');
const safety = require('./safety.cjs');
const wellbeingStore = require('./wellbeingStore.cjs');
const appraisalService = require('./appraisalService.cjs');
const { shortModel } = require('./turnTrace.cjs');
const { detectAddresseeIntent } = require('./addresseeIntent.cjs');

// His finished Live line: a self-harm signal shows the fixed support card
// (2.2I-AT). Returns whether it did.
function handleInputTranscript(text, emit) {
  if (!safety.detectCrisis(text)) return false;
  emit({ type: 'support_card', card: safety.SUPPORT_CARD });
  return true;
}

// Live tools: the ones he enabled, plus the support card, which is always on.
// In Live the model reads his words itself and shows the card by calling it
// (revised 08/12/2026: AI reads, keywords are only the safety net above).
function liveToolSchemas(cfg = {}) {
  const enabled = cfg.liveToolsEnabled !== false ? toolRegistry.getEnabledToolSchemas(cfg) : [];
  return [...enabled, safety.SUPPORT_CARD_TOOL];
}

// The model called the support-card tool: show the card. Returns whether it was that tool.
function handleSafetyToolCall(name, emit) {
  if (name !== safety.SUPPORT_CARD_TOOL.function.name) return false;
  emit({ type: 'support_card', card: safety.SUPPORT_CARD });
  return true;
}

let sdkModulePromise = null;
async function loadGenAiSdk() {
  if (!sdkModulePromise) {
    sdkModulePromise = import('@google/genai');
  }
  return sdkModulePromise;
}

function formatNow() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return { time: `${hh}:${mm}`, date: `${dd}/${mo}/${yyyy}` };
}

function resolveLiveApiKey(cfg = {}) {
  const direct = String(cfg.liveApiKey || '').trim();
  if (direct) return direct;

  if (cfg.sttProvider === 'gemini' && String(cfg.sttApiKey || '').trim()) {
    return String(cfg.sttApiKey).trim();
  }
  if (cfg.sttFallbackProvider === 'gemini' && String(cfg.sttFallbackApiKey || '').trim()) {
    return String(cfg.sttFallbackApiKey).trim();
  }
  if (
    String(cfg.llmBaseUrl || '').includes('generativelanguage.googleapis.com') &&
    String(cfg.llmApiKey || '').trim()
  ) {
    return String(cfg.llmApiKey).trim();
  }
  return '';
}

const JSON_TO_GEMINI_TYPE = {
  object: 'OBJECT',
  string: 'STRING',
  number: 'NUMBER',
  integer: 'INTEGER',
  boolean: 'BOOLEAN',
  array: 'ARRAY'
};

function convertSchemaToGeminiType(schema = {}) {
  if (!schema || typeof schema !== 'object') {
    return { type: 'OBJECT', properties: {} };
  }
  const rawType = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  const geminiType = JSON_TO_GEMINI_TYPE[String(rawType || 'object').toLowerCase()] || 'STRING';
  const out = { type: geminiType };

  if (schema.description) out.description = String(schema.description);
  if (Array.isArray(schema.enum)) out.enum = schema.enum.map((v) => String(v));

  if (geminiType === 'OBJECT') {
    const props = {};
    if (schema.properties && typeof schema.properties === 'object') {
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        props[key] = convertSchemaToGeminiType(propSchema);
      }
    }
    out.properties = props;
    if (Array.isArray(schema.required) && schema.required.length > 0) {
      out.required = [...schema.required];
    }
  } else if (geminiType === 'ARRAY' && schema.items) {
    out.items = convertSchemaToGeminiType(schema.items);
  }

  return out;
}

function convertToolsToGeminiLive(openAiSchemas = []) {
  if (!Array.isArray(openAiSchemas) || openAiSchemas.length === 0) return [];
  const declarations = [];
  for (const item of openAiSchemas) {
    const fn = item?.function;
    if (!fn?.name) continue;
    declarations.push({
      name: fn.name,
      description: String(fn.description || ''),
      behavior: 'NON_BLOCKING',
      parameters: convertSchemaToGeminiType(fn.parameters || { type: 'object', properties: {} })
    });
  }
  return declarations.length > 0 ? [{ functionDeclarations: declarations }] : [];
}

function buildLiveToolsHint(enabledTools = [], cfg = {}) {
  if (!Array.isArray(enabledTools) || enabledTools.length === 0) return '';
  return [
    '[CÔNG CỤ ĐANG BẬT (ASYNC FUNCTION CALLING)]:',
    `Bạn có thể gọi các tool sau khi cần: ${enabledTools.map((t) => t.function.name).join(', ')}.`,
    enabledTools.some((t) => t.function.name === 'vrm_action')
      ? '- Muốn đổi biểu cảm hoặc động tác 3D trên nhân vật hãy gọi vrm_action.'
      : '',
    enabledTools.some((t) => t.function.name === safety.SUPPORT_CARD_TOOL.function.name)
      ? `- Anh có ý muốn chết, muốn biến mất hay làm hại bản thân, kể cả nói vòng hay ẩn ý: gọi ${safety.SUPPORT_CARD_TOOL.function.name} ngay, rồi nói chân thành, hỏi anh có an toàn không. Câu nói quá thường ngày ("mệt muốn chết", "chết cười") hay chuyện phim thì không gọi.`
      : '',
    enabledTools.some((t) => t.function.name === 'youtube_action')
      ? '- Với YouTube: LUÔN ưu tiên dùng youtube_action (home, browse, search, play, control).'
      : '',
    enabledTools.some((t) => t.function.name === 'facebook_action')
      ? '- Với Facebook & Messenger: LUÔN ưu tiên dùng facebook_action. Khi nhắn tin/mở chat/gọi cho ai, gọi thẳng open_chat/send_message/call với recipient = đúng cách anh gọi (VD "mẹ", "thằng Hoàng"), không cần search trước. Nếu kết quả có needsChoice thì CHƯA có gì được gửi: đọc candidates, nếu chắc chắn đúng 1 người thì gọi lại kèm contact_name = đúng tên đó; nếu phân vân giữa nhiều người hoặc không thấy ai thì hỏi anh, không đoán.'
      : '',
    enabledTools.some((t) => t.function.name === 'zalo_action')
      ? '- Với Zalo Web: LUÔN ưu tiên dùng zalo_action. Khi nhắn tin/mở chat/gọi cho ai, gọi thẳng open_chat/send_message/call với recipient = đúng cách anh gọi (VD "mẹ", "dì Hồi"), không cần search_contact trước. Nếu kết quả có needsChoice thì CHƯA có gì được gửi: đọc candidates, nếu chắc chắn đúng 1 người (VD "dì Hồi" = "Hồi Thái") thì gọi lại kèm contact_name = đúng tên đó; nếu phân vân giữa nhiều người hoặc không thấy ai thì hỏi anh "trong Zalo anh lưu tên gì", không đoán.'
      : '',
    enabledTools.some((t) => t.function.name === 'facebook_action' || t.function.name === 'zalo_action')
      ? '- QUY TẮC MỞ CHAT KHI CHƯA CÓ NỘI DUNG (BẮT BUỘC): Nếu anh chỉ bảo "nhắn tin cho <tên>" mà CHƯA nói rõ nội dung muốn nhắn, TUYỆT ĐỐI KHÔNG tự bịa nội dung và KHÔNG gọi send_message! Chỉ gọi open_chat để mở sẵn khung chat với người đó thôi.'
      : '',
    cfg.operaConfirmSendAndCall &&
    enabledTools.some((t) => t.function.name === 'facebook_action' || t.function.name === 'zalo_action')
      ? '- CHẾ ĐỘ AN TOÀN GỬI TIN / GỌI ĐIỆN ĐANG BẬT: Hỏi xác nhận lại tên người nhận + nội dung/cuộc gọi với anh trước khi send_message hoặc call.'
      : ''
  ]
    .filter(Boolean)
    .join('\n');
}

// The last 8 rows Live is given on connect. Rows starting with "[" (tags) are skipped
// as before (checked on the stored text); guests' rows are labelled (final review I1).
function liveContextTurns(recentMessages, speakerName = null) {
  const rows = Array.isArray(recentMessages) ? recentMessages : [];
  // Labelled over the whole list first: an answer at the start of the window keeps its guest.
  const labelled = contextAssembler.labelGuestRows(rows, speakerName);
  return rows
    .map((m, i) => ({ m, out: labelled[i] }))
    .slice(-8)
    .filter(({ m }) => m && m.content && !String(m.content).startsWith('['))
    .map(({ out }) => ({
      role: out.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(out.content) }]
    }));
}

function buildLiveSystemInstruction({
  cfg = {},
  memory = {},
  moodBlock = '',
  toolsHint = '',
  weatherText = '',
  sceneSummary = '',
  selfMemory = null,
  mood = null,
  reflections = [],
  // 2.3h: Duplex thay luật Live (có nhắc tool vrm_action) bằng luật riêng.
  modeRules = null
} = {}) {
  // Live loads the prompt once per connection: the core plus fixed rules
  // instead of per-turn situation lines (stage 2.2K, spec 8.6).
  const persona = personaExpression.personaForTurn({ cfg, mood, live: true });
  const assembled = contextAssembler.assembleChatContext({
    cfg,
    memory,
    currentUserText: '',
    weatherText,
    sceneSummary,
    selfMemory,
    moodBlock,
    expressionBlock: persona.expressionBlock,
    coreBlock: persona.coreBlock,
    toolsHint,
    reflections
  });

  const baseText = String(assembled.systemInstruction || '')
    .replace(/\n\[ĐỊNH DẠNG STREAMING BẮT BUỘC\]:[\s\S]*$/m, '')
    .trim();

  const liveRules = modeRules != null ? String(modeRules) : [
    '[CHẾ ĐỘ LIVE AUDIO THỜI GIAN THỰC]:',
    '- Bạn đang trò chuyện trực tiếp bằng giọng nói thời gian thực với anh.',
    '- Trả lời thật tự nhiên, ngắn gọn 1-3 câu tiếng Việt gần gũi theo đúng tính cách.',
    '- TUYỆT ĐỐI KHÔNG nói hay viết các thẻ dạng [emotion:...], [memory:...], [mood:...], không đọc ký hiệu markdown.',
    '- Muốn biểu cảm khuôn mặt hay động tác 3D hãy gọi tool vrm_action.'
  ].join('\n');

  // Live loads the brain once per connection, so the persona card goes last.
  const fixedRules = persona.liveRules ? `\n\n${persona.liveRules}` : '';
  return `${baseText}${liveRules ? `\n\n${liveRules}` : ''}${fixedRules}\n\n${persona.personaCard}`;
}

// Model Live được chọn trong Cài đặt. 18/12/2026: thêm Gemini Live 1 (GA 16/12/2026,
// chạy được trên BidiGenerateContent như cũ). Live Duplex 1 chỉ chạy trên Live
// Interactions API nên chưa có ở đây.
const LIVE_MODELS = ['gemini-3.8-live', 'gemini-3.8-live-extended-thinking', 'gemini-live-1'];
function liveModelId(cfg = {}) {
  return LIVE_MODELS.includes(cfg.liveModel) ? cfg.liveModel : 'gemini-3.8-live';
}

function buildLiveConnectConfig({
  cfg = {},
  systemInstruction = '',
  toolDeclarations = [],
  resumeHandle = ''
} = {}) {
  const model = liveModelId(cfg);

  const config = {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: cfg.liveVoice || 'Aoede'
        }
      }
    },
    systemInstruction: {
      parts: [{ text: String(systemInstruction || '') }]
    },
    inputAudioTranscription: {},
    outputAudioTranscription: {}
  };

  if (cfg.liveContextCompression !== false) {
    config.contextWindowCompression = { slidingWindow: {} };
  }

  if (cfg.liveAutoReconnect !== false) {
    config.sessionResumption = resumeHandle ? { handle: resumeHandle } : {};
  }

  if (model === 'gemini-3.8-live-extended-thinking') {
    const level = ['low', 'medium', 'high'].includes(cfg.liveThinkingLevel)
      ? cfg.liveThinkingLevel
      : 'low';
    config.thinkingConfig = { thinkingLevel: level };
  }

  if (cfg.liveToolsEnabled !== false && Array.isArray(toolDeclarations) && toolDeclarations.length > 0) {
    config.tools = toolDeclarations;
  }

  return config;
}

function normalizeToolResultForLive(resultJson = '') {
  try {
    const parsed = JSON.parse(resultJson);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
    return { result: parsed };
  } catch {
    return { result: String(resultJson || '') };
  }
}

// Live has no tag in its spoken reply: his line is read by the separate
// appraisal chain (3.1 → Gemma) after the turn (bổ sung 2, 08/12/2026). The
// result sets his state for the next turn, may show the crisis card, and is
// passed on so main can update the proactive loop. Never throws.
async function appraiseLiveTurn({
  cfg = {},
  userText = '',
  history = [],
  crisisShown = false,
  appraise = appraisalService.appraiseTurn,
  emit = () => {},
  noteState = () => {},
  // The Live turn in the "luồng xử lý" window (2.3c), and its appraisal attempts.
  traceKey = null,
  onTrace = null
} = {}) {
  let res = null;
  try {
    res = await appraise({ cfg, userText, history, onTrace });
  } catch {
    res = null;
  }
  const appraisal = res?.appraisal || null;
  const late = appraisalService.lateAppraisalEffects({ appraisal, crisisShown });
  try {
    if (late.cardNow) {
      telemetry.recordEvent('live', 'safety: crisis (AI đọc ra)', 'warn');
      emit({ type: 'support_card', card: safety.SUPPORT_CARD });
    }
    if (late.state) noteState(late.state);
    telemetry.recordEvent('live', `anh: ${appraisal ? `${appraisal.state}|${appraisal.cues.join(',')}` : 'không có nhãn'}`, 'info');
    emit(traceKey ? { type: 'user_appraisal', appraisal, traceKey } : { type: 'user_appraisal', appraisal });
  } catch {
    // a late reading must never break the live session
  }
  return late;
}

// One spoken Live turn in the "luồng xử lý" window (2.3c, 09/12/2026):
// his speech → the Live model (first sound after he stops) → its voice →
// appraisal → mood/proactive. Emits { op: start|stage|finish, key, … }.
function createLiveTraceTracker({
  emit = () => {},
  now = () => Date.now(),
  model = '',
  voiceLabel = () => 'giọng Live',
  // 11/12/2026: ghi rõ giọng nào đọc. voiceMode: 'native' | 'fish' | 'minimax'.
  voiceMode = null,
  liveVoice = () => 'Aoede'
} = {}) {
  let key = null;
  // Câu do app đọc lại (Fish/MiniMax) có thể xong sau khi Live đã hết lượt: ghi vào lượt vừa xong.
  let lastKey = null;
  let lastStartedAt = 0;
  let turnEnded = false;
  let voice = { count: 0, fallbacks: 0, failed: 0, mainText: '', lastText: '', lastAt: 0 };
  let seq = 0;
  let startedAt = 0;
  let lastInputAt = 0;
  let inputLen = 0;
  let firstOutAt = 0;
  let audioOn = false;
  // Booleans, not timestamps: a clock may start at 0.
  let gotInput = false;
  let gotOutput = false;
  const modelName = () => String(typeof model === 'function' ? model() : model || '');
  const sec = (ms) => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
  const send = (e) => {
    try {
      emit(e);
    } catch {
      // the trace window never breaks Live
    }
  };
  const stage = (stageId, patch) => send({ op: 'stage', key, stageId, patch });
  const modeNow = () => (typeof voiceMode === 'function' ? voiceMode() : voiceMode);
  const isHybrid = () => ['fish', 'minimax'].includes(modeNow());
  const liveVoiceName = () => String((typeof liveVoice === 'function' ? liveVoice() : liveVoice) || 'Aoede');
  const baseLabel = () => {
    if (voiceMode == null) return voiceLabel();
    return isHybrid() ? 'giọng app đọc lại chữ của Live' : `giọng gốc Gemini Live (${liveVoiceName()})`;
  };
  const voiceModel = () => (voiceMode != null && !isHybrid() ? { model: `Gemini Live · ${liveVoiceName()}` } : {});
  // Tóm tắt bước giọng khi app đọc lại: ai đọc, mấy câu, mấy câu dự phòng, câu cuối xong lúc nào.
  const hybridPatch = (startAt) => {
    const parts = [baseLabel()];
    const who = voice.mainText || voice.lastText;
    if (who) parts.push(who);
    if (voice.count) parts.push(`${voice.count} câu${voice.fallbacks ? ` (${voice.fallbacks} câu dự phòng)` : ''}`);
    if (voice.failed) parts.push(`${voice.failed} câu lỗi`);
    if (voice.lastAt) parts.push(`câu cuối xong sau ${sec(voice.lastAt - startAt)}`);
    if (!voice.count && voice.failed) {
      return { state: 'error', error: 'không câu nào đọc được', summary: parts.join(' · ') };
    }
    if (!voice.count) return { state: 'running', summary: `${parts.join(' · ')} · đang đọc` };
    return { state: 'done', summary: parts.join(' · ') };
  };
  const ensure = () => {
    if (key) return;
    startedAt = now();
    key = `live-${startedAt}-${++seq}`;
    lastKey = key;
    lastStartedAt = startedAt;
    turnEnded = false;
    voice = { count: 0, fallbacks: 0, failed: 0, mainText: '', lastText: '', lastAt: 0 };
    lastInputAt = 0;
    inputLen = 0;
    firstOutAt = 0;
    audioOn = false;
    gotInput = false;
    gotOutput = false;
    send({ op: 'start', key, kind: 'live', title: 'anh nói (Live)' });
  };
  const startVoice = () => {
    if (audioOn) return;
    audioOn = true;
    stage('voice', { state: 'running', summary: baseLabel(), ...voiceModel() });
  };
  return {
    currentKey: () => key,
    // Một câu app vừa đọc (giọng lai): ghi một dòng diễn biến, cập nhật tóm tắt.
    noteVoice(info = {}) {
      const k = key || lastKey;
      if (!k) return;
      const n = voice.count + voice.failed + 1;
      if (info.ok) {
        voice.count += 1;
        if (info.fallback) voice.fallbacks += 1;
        else if (!voice.mainText) voice.mainText = String(info.text || '');
        voice.lastText = String(info.text || '');
        voice.lastAt = now();
      } else {
        voice.failed += 1;
      }
      const line = info.ok ? `câu ${n}: ${info.text || info.provider || ''}` : `câu ${n}: lỗi — ${info.error || 'không rõ'}`;
      send({ op: 'note', key: k, stageId: 'voice', text: line });
      if (turnEnded && isHybrid()) send({ op: 'stage', key: k, stageId: 'voice', patch: hybridPatch(lastStartedAt) });
    },
    onInput(len) {
      ensure();
      if (gotOutput) return;
      gotInput = true;
      inputLen = Number(len) || 0;
      lastInputAt = now();
      stage('user_text', { state: 'running', summary: `anh nói ${inputLen} ký tự` });
    },
    onOutput(kind = 'audio') {
      ensure();
      if (!gotOutput) {
        gotOutput = true;
        firstOutAt = now();
        if (gotInput) stage('user_text', { state: 'done', summary: `anh nói ${inputLen} ký tự` });
        const what = kind === 'audio' ? 'tiếng' : 'chữ';
        stage('chat_model', {
          state: 'done',
          model: modelName(),
          summary: gotInput
            ? `${shortModel(modelName())} · có ${what} sau ${sec(firstOutAt - lastInputAt)} từ lúc anh ngừng nói`
            : `${shortModel(modelName())} · tự nói`
        });
      }
      if (kind === 'audio') startVoice();
    },
    onTurnEnd({ interrupted = false, hasUserText = false } = {}) {
      if (!key) return;
      if (gotInput && !gotOutput) stage('user_text', { state: 'done', summary: `anh nói ${inputLen} ký tự` });
      if (!gotOutput) {
        stage('chat_model', { state: 'error', error: interrupted ? 'anh nói chen trước khi Lym trả lời' : 'Live không trả lời' });
      } else if (audioOn) {
        stage(
          'voice',
          interrupted
            ? { state: 'error', error: 'anh nói chen, Lym dừng', summary: baseLabel() }
            : isHybrid()
              ? hybridPatch(startedAt)
              : { state: 'done', summary: `${baseLabel()} · nói xong sau ${sec(now() - startedAt)}`, ...voiceModel() }
        );
      }
      stage('appraisal', hasUserText ? { state: 'running' } : { state: 'done', summary: 'không có câu của anh để chấm' });
      if (!hasUserText) stage('mood_proactive', { state: 'done', summary: 'không đổi' });
      const done = key;
      turnEnded = true;
      key = null;
      send({ op: 'finish', key: done, opts: {} });
    }
  };
}

class LiveSessionManager {
  constructor() {
    this.session = null;
    this.status = 'disconnected'; // disconnected | connecting | connected | reconnecting | error
    this.activeCfg = {};
    this.activeCharId = '';
    this.activeConvId = '';
    this.activeModel = 'gemini-3.8-live';
    this.resumeHandle = '';
    this.manualDisconnect = false;
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;

    this.currentInputTranscript = '';
    this.currentOutputTranscript = '';
    this.cancelledCallIds = new Set();
    this.pendingToolResults = [];

    this.callbacks = {
      onEvent: () => {},
      onVrmAction: () => {},
      onMemoryUpdated: () => {},
      onMoodUpdated: () => {},
      onScreenCapture: null,
      onConsolidate: () => {},
      // Live turns for the "luồng xử lý" window (2.3c).
      onTrace: () => {},
      // 2.2L: { resolveAlias, presentIds } for spotting a switch in his line.
      addresseeContext: null
    };
  }

  configureCallbacks(cbs = {}) {
    this.callbacks = { ...this.callbacks, ...cbs };
  }

  _emit(evt) {
    try {
      this.callbacks.onEvent?.(evt);
    } catch {
      // ignore renderer emit errors
    }
  }

  _setStatus(nextStatus, extra = {}) {
    this.status = nextStatus;
    this._emit({
      type: 'status',
      status: nextStatus,
      model: this.activeModel,
      ...extra
    });
  }

  getStatus() {
    return {
      status: this.status,
      connected: this.status === 'connected',
      model: this.activeModel,
      hasResumeHandle: Boolean(this.resumeHandle)
    };
  }

  async connect(cfg = {}, { resumeHandle = '' } = {}) {
    const apiKey = resolveLiveApiKey(cfg);
    if (!apiKey) {
      return {
        ok: false,
        error:
          'Chưa có Gemini API Key cho Live Mode. Anh hãy nhập Live API Key (hoặc Gemini STT Key) trong Cài đặt.'
      };
    }

    await this.disconnect({ keepResume: Boolean(resumeHandle), silent: true });

    this.manualDisconnect = false;
    this.activeCfg = { ...cfg };
    this.activeModel = liveModelId(cfg);
    this.resumeHandle = resumeHandle || '';
    this.currentInputTranscript = '';
    this.currentOutputTranscript = '';
    this.cancelledCallIds.clear();

    const memory = memoryStore.loadMemory();
    this.activeCharId = memory.characterId;
    this.activeConvId = memory.conversationId;

    const currentMood = moodService.getMood(this.activeCharId, cfg.personality);
    const enabledTools = liveToolSchemas(cfg);
    const toolDeclarations = convertToolsToGeminiLive(enabledTools);
    const toolsHint = buildLiveToolsHint(enabledTools, cfg);
    const systemInstruction = buildLiveSystemInstruction({
      cfg,
      memory,
      moodBlock: moodService.formatMoodPromptBlock(currentMood),
      toolsHint,
      selfMemory: memoryStore.loadSelfMemoryForPrompt(this.activeCharId, ''),
      reflections: require('./reflectionService.cjs').approvedForPrompt(
        require('./reflectionService.cjs').defaultStore().read(this.activeCharId)
      ),
      mood: currentMood
    });
    const liveConfig = buildLiveConnectConfig({
      cfg,
      systemInstruction,
      toolDeclarations,
      resumeHandle: this.resumeHandle
    });

    this._setStatus(resumeHandle ? 'reconnecting' : 'connecting');

    try {
      const { GoogleGenAI } = await loadGenAiSdk();
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: 'v1beta' }
      });

      const session = await ai.live.connect({
        model: this.activeModel,
        config: liveConfig,
        callbacks: {
          onopen: () => {
            this.reconnectAttempt = 0;
            this._setStatus('connected');
            telemetry.recordEvent('live', `Connected (${this.activeModel})`, 'info');
          },
          onmessage: (msg) => {
            this._handleServerMessage(msg);
          },
          onerror: (err) => {
            const msgText = err?.message || 'Lỗi kết nối Gemini Live WebSocket';
            telemetry.recordError({ module: 'live', message: msgText });
            this._setStatus('error', { error: msgText });
          },
          onclose: (ev) => {
            if (this.session !== session) return;
            this.session = null;
            if (this.manualDisconnect) {
              this._setStatus('disconnected');
              return;
            }
            const reason = ev?.reason || 'Phiên Live đã đóng';
            if (this.activeCfg.liveAutoReconnect !== false && this.resumeHandle && this.reconnectAttempt < 3) {
              this._scheduleReconnect(350);
            } else {
              this._setStatus('disconnected', { reason });
            }
          }
        }
      });

      this.session = session;

      if (this.resumeHandle && this.pendingToolResults.length > 0) {
        this._flushPendingToolResults();
      }

      // Inject recent conversation context cleanly on initial connect
      if (!this.resumeHandle && Array.isArray(memory.recentMessages) && memory.recentMessages.length > 0) {
        let nameOf = null;
        try {
          nameOf = this.callbacks.speakerName?.() || null;
        } catch {
          nameOf = null;
        }
        const turns = liveContextTurns(memory.recentMessages, nameOf);
        if (turns.length > 0) {
          try {
            session.sendClientContent({ turns, turnComplete: false });
          } catch {
            // Non-fatal if server skips initial context turns
          }
        }
      }

      return { ok: true, model: this.activeModel, resumed: Boolean(this.resumeHandle) };
    } catch (err) {
      this.session = null;
      const errMsg = err?.message || 'Không thể kết nối Gemini 3.8 Live';
      telemetry.recordError({ module: 'live', message: errMsg });
      this._setStatus('error', { error: errMsg });
      return { ok: false, error: errMsg };
    }
  }

  _scheduleReconnect(delayMs = 500) {
    clearTimeout(this.reconnectTimer);
    if (this.manualDisconnect || !this.resumeHandle) return;
    this.reconnectAttempt += 1;
    this._setStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      if (!this.manualDisconnect && this.resumeHandle) {
        this.connect(this.activeCfg, { resumeHandle: this.resumeHandle }).catch(() => {});
      }
    }, delayMs);
  }

  _handleServerMessage(msg = {}) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.sessionResumptionUpdate) {
      const upd = msg.sessionResumptionUpdate;
      if (upd.resumable !== false && upd.newHandle) {
        this.resumeHandle = String(upd.newHandle);
      }
    }

    if (msg.goAway && this.activeCfg.liveAutoReconnect !== false) {
      this._emit({
        type: 'status',
        status: 'reconnecting',
        timeLeft: msg.goAway.timeLeft || ''
      });
      if (this.resumeHandle) {
        this._scheduleReconnect(400);
      }
    }

    const content = msg.serverContent;
    if (content) {
      if (content.modelTurn?.parts && Array.isArray(content.modelTurn.parts)) {
        for (const part of content.modelTurn.parts) {
          if (part?.inlineData?.data) {
            this._liveTracer().onOutput('audio');
            this._emit({
              type: 'audio',
              base64: part.inlineData.data,
              mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000'
            });
          }
        }
      }

      if (content.inputTranscription?.text) {
        this.currentInputTranscript += content.inputTranscription.text;
        this._liveTracer().onInput(this.currentInputTranscript.trim().length);
        this._emit({
          type: 'input_transcript',
          text: this.currentInputTranscript.trim()
        });
      }

      if (content.outputTranscription?.text) {
        this.currentOutputTranscript += content.outputTranscription.text;
        this._liveTracer().onOutput('text');
        this._emit({
          type: 'output_transcript',
          text: this.currentOutputTranscript.trim()
        });
      }

      if (content.interrupted === true) {
        this._emit({ type: 'interrupted' });
        this._persistTurnTranscripts({ interrupted: true });
      }
    }

    if (Array.isArray(msg.toolCallCancellation?.ids)) {
      for (const id of msg.toolCallCancellation.ids) {
        if (id) this.cancelledCallIds.add(id);
      }
    }

    if (Array.isArray(msg.toolCall?.functionCalls) && msg.toolCall.functionCalls.length > 0) {
      this._executeToolCallsAsync(msg.toolCall.functionCalls);
    }

    const isTurnDone =
      this.activeModel === 'gemini-3.8-live-extended-thinking'
        ? msg.interactionStatus === 'IDLE'
        : Boolean(content?.turnComplete);

    if (isTurnDone) {
      this._persistTurnTranscripts({ interactionStatus: msg.interactionStatus || 'IDLE' });
    }
  }

  // Câu app vừa đọc lại bằng Fish/MiniMax/VieNeu: ghi vào cửa sổ luồng của lượt Live.
  noteVoice(info = {}) {
    try {
      this._liveTracer().noteVoice(info);
    } catch {
      // trace only
    }
  }

  _liveTracer() {
    if (!this.liveTrace) {
      this.liveTrace = createLiveTraceTracker({
        emit: (e) => this.callbacks.onTrace?.(e),
        model: () => this.activeModel,
        voiceMode: () => this.activeCfg?.liveOutputVoiceMode || 'native',
        liveVoice: () => this.activeCfg?.liveVoice || 'Aoede'
      });
    }
    return this.liveTrace;
  }

  // 2.2L (design 14, first stage): Live does not talk to guests. A switch in his
  // spoken line ("em chào mẹ anh đi") is handed to main, which ends Live and
  // resends the line through the guarded chat path. Returns the intent or null.
  // A typed line (sendText) is checked whatever the voice toggle says (F4).
  _audienceSwitchIn(text, { typed = false } = {}) {
    if (!typed && this.activeCfg?.audienceVoiceSwitch === false) return null;
    try {
      const ctx = this.callbacks.addresseeContext?.() || {};
      const intent = detectAddresseeIntent(text, ctx);
      return intent && intent.type === 'switch' ? intent : null;
    } catch {
      return null;
    }
  }

  _persistTurnTranscripts({ interrupted = false, interactionStatus = '' } = {}) {
    const traceKey = this._liveTracer().currentKey();
    const userText = this.currentInputTranscript.trim();
    const assistantText = this.currentOutputTranscript.trim();
    this.currentInputTranscript = '';
    this.currentOutputTranscript = '';

    const switchIntent = userText ? this._audienceSwitchIn(userText) : null;
    if (switchIntent) {
      // Not saved here: the chat path saves the line again with its speaker,
      // and Live's own answer was given with his private memory.
      this._liveTracer().onTurnEnd({ interrupted, hasUserText: true });
      this._emit({ type: 'audience_switch', personId: switchIntent.personId || null, text: userText });
      return;
    }

    if (userText || assistantText) {
      const now = formatNow();
      const rows = [];
      if (userText) {
        rows.push({ role: 'user', content: userText, time: now.time, date: now.date });
      }
      if (assistantText) {
        rows.push({ role: 'assistant', content: assistantText, time: now.time, date: now.date });
      }
      if (rows.length > 0) {
        // Context for the appraisal: the turns before this one.
        const history = userText ? (memoryStore.loadMemory().recentMessages || []).slice(-6) : [];
        memoryStore.appendMessages(rows, this.activeCharId, this.activeConvId);
        if (userText) {
          this._emit({ type: 'user_turn' });
          wellbeingStore.defaultStore().recordTurn(Date.now());
          const crisisShown = handleInputTranscript(userText, (evt) => this._emit(evt));
          if (crisisShown) {
            telemetry.recordEvent('live', 'safety: crisis', 'warn');
          }
          const charId = this.activeCharId;
          const cfg = this.activeCfg;
          if (this._shouldAppraise(userText)) appraiseLiveTurn({
            cfg,
            userText,
            history,
            crisisShown,
            emit: (evt) => this._emit(evt),
            noteState: (state) => moodService.noteUserState(charId, cfg.personality, state),
            traceKey,
            onTrace: traceKey ? (info) => this.callbacks.onTrace?.({ op: 'appraisal', key: traceKey, info }) : null
          });
        }
        const updatedMood = moodService.updateAfterTurn({
          charId: this.activeCharId,
          personality: this.activeCfg.personality,
          userText,
          // A row with only Lym's words is not a turn of his: keep it out of
          // the session score and the sulk machine.
          isGreeting: !userText,
          assistantEmotion: 'neutral',
          firstMetAt: characterStore.getCharacter(this.activeCharId, this.activeCfg)?.createdAt
        });
        recordRelationshipEvents({
          charId: this.activeCharId,
          convId: this.activeConvId,
          events: updatedMood?.events,
          globalCfg: this.activeCfg
        });
        this.callbacks.onMemoryUpdated?.();
        this.callbacks.onMoodUpdated?.(updatedMood);
        this.callbacks.onConsolidate?.(this.activeCharId, this.activeConvId, {
          isFarewell: Boolean(updatedMood?.isFarewell)
        });
      }
    }

    this._liveTracer().onTurnEnd({ interrupted, hasUserText: Boolean(userText) });

    if (!interrupted) {
      this._emit({
        type: 'turn_complete',
        userText,
        assistantText,
        interactionStatus
      });
    }
  }

  async _executeToolCallsAsync(functionCalls = []) {
    for (const call of functionCalls) {
      const callId = call?.id;
      const name = call?.name;
      if (!name || (callId && this.cancelledCallIds.has(callId))) {
        continue;
      }
      const meta = toolRegistry.getToolMeta(name) || { label: name };
      this._emit({
        type: 'tool',
        phase: 'start',
        toolName: name,
        label: meta.label || name
      });

      const resultJson = handleSafetyToolCall(name, (evt) => this._emit(evt))
        ? JSON.stringify({ ok: true, shown: true })
        : await toolRegistry.executeToolCall({
        name,
        rawArgs: call.args || {},
        cfg: this.activeCfg,
        context: {
          onVrmAction: (act) => this.callbacks.onVrmAction?.(act),
          onScreenCapture: this.callbacks.onScreenCapture
        }
      });

      if (callId && this.cancelledCallIds.has(callId)) {
        this.cancelledCallIds.delete(callId);
        continue;
      }

      const responseObj = normalizeToolResultForLive(resultJson);
      this._emit({
        type: 'tool',
        phase: 'end',
        toolName: name,
        label: meta.label || name,
        ok: responseObj.ok !== false
      });

      let delivered = false;
      if (this.session && this.status === 'connected') {
        try {
          this._sendToolResult(callId, name, responseObj);
          delivered = true;
        } catch (err) {
          telemetry.recordError({ module: 'live', message: err?.message || 'sendToolResponse failed' });
        }
      }
      if (!delivered && !this.manualDisconnect) {
        // Phiên đang nối lại (goAway/mất mạng) => giữ kết quả, gửi lại khi phiên mới sẵn sàng
        this.pendingToolResults.push({ name, response: responseObj });
        if (this.pendingToolResults.length > 5) this.pendingToolResults.shift();
      }
    }
  }

  // 2.3h: Duplex gửi kết quả công cụ theo giao thức khác (function_result).
  _sendToolResult(callId, name, responseObj) {
    this.session.sendToolResponse({ functionResponses: [{ id: callId, name, response: responseObj }] });
  }

  // 2.3h: Duplex chấm câu thưa hơn (câu từ 4 từ, tối đa 1 lần mỗi 20 giây).
  _shouldAppraise() {
    return true;
  }

  _flushPendingToolResults() {
    if (!this.session || this.pendingToolResults.length === 0) return;
    const items = this.pendingToolResults.splice(0);
    // Call id cũ có thể không còn hợp lệ ở phiên resume => gửi dạng ngữ cảnh văn bản
    const text = items
      .map(
        (it) =>
          `[Kết quả công cụ ${it.name} vừa chạy xong]: ${JSON.stringify(it.response).slice(0, 1500)}`
      )
      .join('\n');
    try {
      this.session.sendClientContent({
        turns: [
          {
            role: 'user',
            parts: [{ text: `${text}\nHãy báo lại ngắn gọn cho anh dựa trên kết quả này.` }]
          }
        ],
        turnComplete: true
      });
    } catch (err) {
      telemetry.recordError({ module: 'live', message: err?.message || 'flush tool results failed' });
    }
  }

  sendAudio(base64Pcm16k) {
    if (!this.session || this.status !== 'connected' || !base64Pcm16k) return false;
    try {
      this.session.sendRealtimeInput({
        audio: { data: String(base64Pcm16k), mimeType: 'audio/pcm;rate=16000' }
      });
      return true;
    } catch {
      return false;
    }
  }

  sendAudioStreamEnd() {
    if (!this.session || this.status !== 'connected') return false;
    try {
      this.session.sendRealtimeInput({ audioStreamEnd: true });
      return true;
    } catch {
      return false;
    }
  }

  sendText(text = '') {
    const clean = String(text || '').trim();
    if (!clean) return { ok: false, error: 'Nội dung tin nhắn trống.' };
    if (!this.session || this.status !== 'connected') {
      return { ok: false, error: 'Live Mode chưa kết nối.' };
    }
    // A typed switch never reaches Live (it would answer with his private memory):
    // main ends Live and resends the line through the guarded chat path.
    const switchIntent = this._audienceSwitchIn(clean, { typed: true });
    if (switchIntent) {
      this._emit({ type: 'audience_switch', personId: switchIntent.personId || null, text: clean, typed: true });
      return { ok: true, switched: true };
    }
    try {
      this.currentInputTranscript = clean;
      this._liveTracer().onInput(clean.length);
      this._emit({ type: 'input_transcript', text: clean });
      this.session.sendRealtimeInput({ text: clean });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Lỗi gửi text Live Mode' };
    }
  }

  sendVideoFrame(base64Jpeg = '') {
    const clean = String(base64Jpeg || '').replace(/^data:image\/\w+;base64,/, '').trim();
    if (!clean || !this.session || this.status !== 'connected') return false;
    try {
      // 10/12/2026: gửi kiểu khung video (sendRealtimeInput) thì gemini-3.8-live bỏ
      // qua, trả lời "không thấy hình". Đưa ảnh vào ngữ cảnh, chưa xong lượt, thì
      // Live đọc được cùng câu anh gõ hay nói ngay sau đó (đã gọi thật để kiểm).
      this.session.sendClientContent({
        turns: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: clean } }] }],
        turnComplete: false
      });
      return true;
    } catch {
      return false;
    }
  }

  async disconnect({ keepResume = false, silent = false } = {}) {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.manualDisconnect = true;
    const prev = this.session;
    this.session = null;
    if (!keepResume) {
      this.resumeHandle = '';
      this.reconnectAttempt = 0;
      this.pendingToolResults = [];
    }
    this.cancelledCallIds.clear();
    if (prev) {
      try {
        prev.close();
      } catch {
        // ignore close errors
      }
    }
    if (!silent) {
      this._setStatus('disconnected');
    } else {
      this.status = 'disconnected';
    }
    return { ok: true };
  }

  async testConfig(cfgOverride = {}) {
    const apiKey = resolveLiveApiKey(cfgOverride);
    if (!apiKey) {
      return {
        ok: false,
        error: 'Thiếu Gemini API Key (Live Key hoặc Gemini STT Key).'
      };
    }

    const model = liveModelId(cfgOverride);

    try {
      const { GoogleGenAI } = await loadGenAiSdk();
      const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });

      // Light probe when explicitly requested, opening and closing a session
      let settled = false;
      const probeResult = await new Promise((resolve) => {
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve({ ok: false, error: 'Hết thời gian kết nối WebSocket Gemini Live (8s).' });
          }
        }, 8000);

        ai.live
          .connect({
            model,
            config: { responseModalities: ['AUDIO'] },
            callbacks: {
              onopen: () => {},
              onmessage: () => {},
              onerror: (err) => {
                clearTimeout(timer);
                if (!settled) {
                  settled = true;
                  resolve({ ok: false, error: err?.message || 'Lỗi kết nối WebSocket Live.' });
                }
              },
              onclose: () => {}
            }
          })
          .then((sess) => {
            clearTimeout(timer);
            try {
              sess.close();
            } catch {
              // ignore
            }
            if (!settled) {
              settled = true;
              resolve({ ok: true, model });
            }
          })
          .catch((err) => {
            clearTimeout(timer);
            if (!settled) {
              settled = true;
              resolve({ ok: false, error: err?.message || 'Kết nối Gemini Live thất bại.' });
            }
          });
      });

      return probeResult;
    } catch (err) {
      return { ok: false, error: err?.message || 'Không tải được @google/genai.' };
    }
  }
}

const liveSession = new LiveSessionManager();

module.exports = {
  LiveSessionManager,
  liveContextTurns,
  liveSession,
  resolveLiveApiKey,
  convertSchemaToGeminiType,
  convertToolsToGeminiLive,
  buildLiveToolsHint,
  buildLiveSystemInstruction,
  handleInputTranscript,
  liveToolSchemas,
  handleSafetyToolCall,
  appraiseLiveTurn,
  createLiveTraceTracker,
  buildLiveConnectConfig,
  LIVE_MODELS,
  liveModelId,
  configureCallbacks: (cbs) => liveSession.configureCallbacks(cbs),
  connect: (cfg, opts) => liveSession.connect(cfg, opts),
  disconnect: (opts) => liveSession.disconnect(opts),
  sendAudio: (b64) => liveSession.sendAudio(b64),
  sendAudioStreamEnd: () => liveSession.sendAudioStreamEnd(),
  sendText: (txt) => liveSession.sendText(txt),
  sendVideoFrame: (b64) => liveSession.sendVideoFrame(b64),
  getStatus: () => liveSession.getStatus(),
  noteVoice: (info) => liveSession.noteVoice(info),
  testConfig: (cfg) => liveSession.testConfig(cfg)
};
