const { PERSONALITY_PROMPTS } = require('./configStore.cjs');
const memoryStore = require('./memoryStore.cjs');
const characterStore = require('./characterStore.cjs');
const contextAssembler = require('./contextAssembler.cjs');
const personaExpression = require('./personaExpression.cjs');
const { recordRelationshipEvents } = require('./relationshipEvents.cjs');
const wellbeingStore = require('./wellbeingStore.cjs');
const moodService = require('./moodService.cjs');
const screenService = require('./screenService.cjs');
const { runWithRetryAndFallback, runHedged, isUserAborted, createStallWatchdog } = require('./resilience.cjs');

// When a fallback model exists, each model gets this long to start answering
// before we give up on it: the primary switches to the fallback, the fallback
// gets one quick second try (measured p50 ≈ 3s on Gemini Flash Lite).
const FIRST_CHUNK_MS = 8000;
// The fallback model sometimes hangs on Google's side. If it has not started
// answering after this long, send one more identical request alongside it and
// use whichever answers first (costs one extra request, only on slow turns).
const FALLBACK_HEDGE_MS = 3000;
const { defaultRouter, buildHttpError, requestTuning } = require('./modelRouter.cjs');
const telemetry = require('./telemetry.cjs');
const usageTracker = require('./usageTracker.cjs');
const toolRegistry = require('./toolRegistry.cjs');
const userAppraisal = require('./userAppraisal.cjs');
const proactiveService = require('./proactiveService.cjs');
const reflectionService = require('./reflectionService.cjs');
const appraisalService = require('./appraisalService.cjs');
const { splitReplyMessages } = require('./replyMessages.cjs');
const { contextSections, describeModelOutcome, shortModel, shortError, attemptLine, toolActionOf } = require('./turnTrace.cjs');
const { TOOL_FAMILIES } = require('./decisionService.cjs');
const toolLog = require('./toolLog.cjs');
const { buildAudienceView } = require('./audienceGate.cjs');
const audienceContext = require('./audienceContext.cjs');
const replyGuard = require('./replyGuard.cjs');

// The end of a chat turn does not wait for the parallel appraisal: Lym's last
// sentence is spoken only when the turn ends, so any wait delays her voice
// (he chose this 09/12/2026). Done already → used now; not yet → main applies it late.
const APPRAISAL_WAIT_MS = 0;

let weatherCache = { text: '', fetchedAt: 0, city: '' };

function formatNow() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    full: now.toLocaleString('vi-VN', { hour12: false })
  };
}

const WEATHER_TTL_MS = 30 * 60 * 1000;
const WEATHER_FAIL_RETRY_MS = 5 * 60 * 1000;
const WEATHER_WAIT_FIRST_MS = 1200;
let weatherInflight = null;
let weatherFailedAt = 0;
let weatherFailedCity = null;

/**
 * Không bao giờ để thời tiết làm chậm lượt chat:
 * - Còn cache hợp lệ: trả ngay.
 * - Có cache cũ (hết hạn): trả cache cũ ngay, làm mới chạy nền.
 * - Chưa có gì: chờ tối đa 1.2s, quá thì trả '' và để lượt sau dùng.
 * - Lỗi mạng: ghi nhớ 5 phút, không thử lại mỗi lượt (trước đây chờ 4s mỗi lượt).
 */
async function fetchWeatherSummary(city) {
  const normalizedCity = (city || '').trim();
  const now = Date.now();
  const sameCity = weatherCache.city === normalizedCity;
  if (weatherCache.text && sameCity && now - weatherCache.fetchedAt < WEATHER_TTL_MS) {
    return weatherCache.text;
  }
  if (weatherFailedCity === normalizedCity && now - weatherFailedAt < WEATHER_FAIL_RETRY_MS) {
    return sameCity ? weatherCache.text : '';
  }

  if (!weatherInflight || weatherInflight.city !== normalizedCity) {
    const promise = fetchWeatherFromNetwork(normalizedCity).then((text) => {
      if (text) {
        weatherCache = { text, fetchedAt: Date.now(), city: normalizedCity };
        weatherFailedCity = null;
      } else {
        weatherFailedAt = Date.now();
        weatherFailedCity = normalizedCity;
      }
      return text;
    });
    weatherInflight = { city: normalizedCity, promise };
    promise.finally(() => {
      if (weatherInflight?.promise === promise) weatherInflight = null;
    });
  }

  if (weatherCache.text && sameCity) {
    return weatherCache.text;
  }
  return await Promise.race([
    weatherInflight.promise,
    new Promise((resolve) => setTimeout(() => resolve(''), WEATHER_WAIT_FIRST_MS))
  ]);
}

async function fetchWeatherFromNetwork(normalizedCity) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const url = `https://wttr.in/${encodeURIComponent(normalizedCity)}?format=j1`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'lym-companion/1.0' }
    });
    clearTimeout(timer);
    if (!res.ok) return '';

    const data = await res.json();
    const cur = data?.current_condition?.[0];
    const area = data?.nearest_area?.[0];
    if (!cur) return '';

    const areaName = area?.areaName?.[0]?.value || normalizedCity || 'khu vực hiện tại';
    const tempC = cur.temp_C;
    const feelsC = cur.FeelsLikeC;
    const desc = cur.weatherDesc?.[0]?.value || '';
    const humidity = cur.humidity;
    return `${areaName}: ${tempC}°C (cảm giác ${feelsC}°C), ${desc}, độ ẩm ${humidity}%`;
  } catch {
    return '';
  }
}

function buildStreamingSystemInstruction(cfg, memory, weatherText, sceneSummary) {
  const nowInfo = formatNow();
  const name = cfg.characterName || 'Lym';
  const basePrompt = (
    cfg.systemPrompt ||
    PERSONALITY_PROMPTS[cfg.personality] ||
    PERSONALITY_PROMPTS.tsundere
  ).replace(/\{\{NAME\}\}/g, name);

  const factsBlock =
    memory.shareLongTermMemory === false
      ? '(Đoạn chat này đang tắt chia sẻ trí nhớ dài hạn)'
      : memory.facts.length > 0
        ? memory.facts.map((f, idx) => `${idx + 1}. [${f.date}] ${f.text}`).join('\n')
        : '(Chưa có ghi nhớ dài hạn nào)';

  const sceneBlock = sceneSummary
    ? `\n[BỐI CẢNH MÀN HÌNH GẦN NHẤT]: ${sceneSummary}`
    : '';

  return [
    basePrompt,
    '',
    `[THỜI GIAN HIỆN TẠI]: ${nowInfo.full} (${nowInfo.date} ${nowInfo.time})`,
    weatherText
      ? `[THỜI TIẾT BÊN NGOÀI]: ${weatherText}`
      : '[THỜI TIẾT BÊN NGOÀI]: (Không có dữ liệu)',
    `[TRÍ NHỚ DÀI HẠN VỀ ANH]:\n${factsBlock}${sceneBlock}`,
    '',
    '[ĐỊNH DẠNG STREAMING BẮT BUỘC]:',
    '- Khi có lịch sử trò chuyện kèm mốc giờ trước đó, hãy liên kết tự nhiên với hiện tại.',
    '- Dòng đầu tiên BẮT BUỘC mở đầu bằng đúng 1 tag cảm xúc theo mẫu [emotion:tsundere] (chọn 1 trong các giá trị: tsundere, teasing, excited, happy, angry, sad, shy, neutral).',
    '- Ngay sau tag là câu trả lời bằng tiếng Việt, như nhắn tin: thường chỉ 1 tin, 1–2 câu ngắn. Nói ít mà đúng ý: không kể lể, không nhắc lại điều anh vừa nói, không giải thích thêm khi anh không hỏi. Chỉ khi anh kể chuyện dài, hỏi chuyện của em hay rủ tán gẫu mới 2 tin; 3 tin rất hiếm. Mỗi tin một dòng. Không dùng markdown, gạch đầu dòng, emoji hay dấu ngoặc vuông khác.',
    '- Nếu phát hiện sự kiện/sở thích mới đáng nhớ về anh, thêm đúng 1 dòng cuối: [memory:tóm tắt ngắn 1 câu]. Nếu không có gì mới thì bỏ qua dòng [memory:...].'
  ].join('\n');
}

// A tool call the model wrote out as text, e.g. [vrm_action emotion="happy" gesture="nod"]
// or [vrm_action emotion="shy"/]. Plain brackets like [2] or [Mướp] are left alone.
const PSEUDO_TOOL_TAG_RE = /\[[a-z][a-z0-9_]*(?:\s+[a-z_]+\s*=[^\]]*|\s*\/)\]|\[[a-z][a-z0-9]*_[a-z0-9_]*\s*[:{(][^\]]*\]/gi;

// 11/12/2026: Lym viết lệnh công cụ thành chữ thay vì gọi thật. Trả về nhóm công cụ
// (youtube, web, message) để bắt làm lại bằng công cụ thật; không phải lệnh thì ''.
function pseudoToolFamily(text) {
  const m = String(text || '').match(/\[([a-z][a-z0-9]*_[a-z0-9_]*)(?:\s*[:{(]|\s+[a-z_]+\s*=)[^\]]*\]/i);
  if (!m) return '';
  const name = m[1].toLowerCase();
  for (const [family, tools] of Object.entries(TOOL_FAMILIES)) {
    if (tools.includes(name)) return family;
  }
  return '';
}
// finish_reason values that mean the model ended its answer on purpose.
const COMPLETE_FINISH_REASONS = new Set(['stop', 'tool_calls', 'function_call', 'end_turn']);

// Lym speaks first (stage 2.2I): the history line and what the model gets.
// payload = { isGreeting: true, proactive: { topics } } (not his turn).
function proactiveTurnInput(payload = {}, time = '') {
  if (!payload?.isGreeting || !payload.proactive) return null;
  const topics = Array.isArray(payload.proactive.topics) ? payload.proactive.topics : [];
  return {
    savedUserText: '(Em chủ động bắt chuyện)',
    userContent: `[${time}] ${proactiveService.buildProactiveBlock(topics, payload.proactive.mode || 'normal', {
      followUpIndex: Number(payload.proactive.followUpIndex) || 1
    })}`
  };
}

function isSilentReply(text) {
  return /^\s*(\[silent\])?\s*$/i.test(String(text || ''));
}

// A proactive line is dropped before it is saved when main says it may no
// longer be said (2.2L: someone else started listening). A failing check drops it.
function proactiveDropped(proactiveInput, stillValid) {
  if (!proactiveInput || typeof stillValid !== 'function') return false;
  try {
    return !stillValid();
  } catch {
    return true;
  }
}

// A screen comment is dropped the same way: not said, not asked, not saved.
function mutedScreenDecision(decision, stillValid) {
  const speaks = Boolean((decision?.should_speak || decision?.need_ask) && decision?.reply);
  if (!speaks || !proactiveDropped(true, stillValid)) return decision;
  return { ...decision, should_speak: false, need_ask: false, reply: '', dropped: true };
}

// A proactive turn that says nothing real stays silent: never the stand-in
// "Hử? Em nghe đây…" out of nowhere (found in the real-model check, 08/12).
function proactiveShouldStaySilent(parsed) {
  return Boolean(parsed?.empty) || /\[silent\]/i.test(String(parsed?.reply || ''));
}

// Tools for this turn. Lym starting a conversation herself never uses tools:
// she must not open music or a web page nobody asked for (review 2.2I).
function turnToolSchemas(payload = {}, cfg = {}, opts = {}) {
  // A guest is listening (2.2L): no tool at all, she never acts on the machine.
  if (opts?.restricted) return [];
  if (payload?.isGreeting && payload.proactive) return [];
  // No gesture tool in chat (anh chọn 09/12/2026): the model called it on its own
  // and each call cost a whole extra round; the app moves her from the emotion tag.
  return toolRegistry.getEnabledToolSchemas(cfg).filter((t) => t?.function?.name !== 'vrm_action');
}

// The labels his prompt puts on guests' rows (contextAssembler.labelGuestRows), if the
// model copies them at the start of a line: "[em nói với mẹ anh]: …", "[lúc có X] X: …".
const GUEST_LABEL_RE = /^[ \t]*\[(?:em nói với|lúc có)[^\]\n]*\][ \t]*(?:[^:\n[\]]{0,40}:)?[ \t]*/gimu;

function parseStreamingCompleteText(rawText) {
  let text = String(rawText || '').trim();
  let emotion = 'neutral';
  let newMemory = '';
  let moodSignal = null;
  // AI appraisal of his line (userAppraisal.cjs): read, then removed.
  const appraisal = userAppraisal.parseAppraisal(text);
  text = userAppraisal.stripAppraisal(text);

  const emoMatch =
    text.match(/^\s*\[emotion:([a-zA-Z_-]+)\]\s*/i) ||
    text.match(/^\s*\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]\s*/i);
  if (emoMatch) {
    emotion = emoMatch[1].toLowerCase();
    text = text.slice(emoMatch[0].length);
  }

  const moodMatch = text.match(/\[mood:([^\]]+)\]/i);
  if (moodMatch) {
    moodSignal = moodService.parseMoodTag(moodMatch[1]);
    text = text.replace(moodMatch[0], '');
  }

  const memMatch = text.match(/\[memory:([^\]]+)\]/i);
  if (memMatch) {
    newMemory = memMatch[1].trim();
    text = text.replace(memMatch[0], '');
  }

  // Strip any stray bracket tags
  text = text
    .replace(GUEST_LABEL_RE, '')
    .replace(/\[(?:emotion|memory|mood):[^\]]*\]/gi, '')
    .replace(/\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]/gi, '')
    .replace(PSEUDO_TOOL_TAG_RE, '')
    // Chỉ đạo giọng cho Fish (11/12/2026): không lưu vào lịch sử, không hiện.
    .replace(/\[\s*giọng\s*:[^\]]*\]/giu, '')
    .replace(/<\/?[a-z][a-z-]{1,30}>/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.!?…])/g, '$1')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .trim();

  return {
    // Stand-in when the model wrote nothing (possibly its safety filter): gentle,
    // never "Hử? … nói lại xem nào", which sounded dismissive after a sad line.
    reply: text || 'Em đây, em vẫn đang nghe anh. Anh kể thêm cho em nghe nhé.',
    // The model wrote nothing but tags (the reply above is only a stand-in).
    empty: !text,
    emotion,
    newMemory,
    moodSignal,
    appraisal
  };
}

function parseVisionGatekeeperJson(rawText, mode = 'smart') {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const tryParse = (str) => {
    const obj = JSON.parse(str);
    if (!obj || typeof obj !== 'object') return null;
    return {
      should_speak: Boolean(obj.should_speak),
      need_ask: Boolean(obj.need_ask),
      urgency: ['none', 'low', 'normal', 'high'].includes(obj.urgency) ? obj.urgency : 'normal',
      scene_summary: typeof obj.scene_summary === 'string' ? obj.scene_summary.trim() : '',
      emotion: typeof obj.emotion === 'string' ? obj.emotion.trim().toLowerCase() : 'neutral',
      reply: typeof obj.reply === 'string' ? obj.reply.trim() : ''
    };
  };

  try {
    const parsed = tryParse(cleaned);
    if (parsed) return parsed;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = tryParse(cleaned.slice(start, end + 1));
        if (parsed) return parsed;
      } catch {
        // fallback below
      }
    }
  }

  // Regex recovery for truncated JSON
  const replyMatch = cleaned.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)(?:"|$)/i);
  if (replyMatch && replyMatch[1].trim()) {
    const recoveredReply = replyMatch[1]
      .replace(/\\n/g, ' ')
      .replace(/\\"/g, '"')
      .trim();
    const speakMatch = cleaned.match(/"should_speak"\s*:\s*(true|false)/i);
    const askMatch = cleaned.match(/"need_ask"\s*:\s*(true|false)/i);
    const emoMatch = cleaned.match(/"emotion"\s*:\s*"([a-zA-Z_-]+)"/i);
    const sceneMatch = cleaned.match(/"scene_summary"\s*:\s*"((?:\\.|[^"\\])*)"/i);
    const shouldSpeak = speakMatch
      ? speakMatch[1].toLowerCase() === 'true'
      : mode === 'active';
    const needAsk = askMatch ? askMatch[1].toLowerCase() === 'true' : false;
    return {
      should_speak: shouldSpeak || needAsk,
      need_ask: needAsk,
      urgency: 'normal',
      scene_summary: sceneMatch ? sceneMatch[1].trim() : '',
      emotion: emoMatch ? emoMatch[1].toLowerCase() : 'neutral',
      reply: recoveredReply
    };
  }

  // Active mode plain-text fallback
  if (mode === 'active' && cleaned && !cleaned.includes('{') && cleaned.length >= 6) {
    return {
      should_speak: true,
      need_ask: false,
      urgency: 'normal',
      scene_summary: '',
      emotion: 'teasing',
      reply: cleaned
    };
  }

  return {
    should_speak: false,
    need_ask: false,
    urgency: 'none',
    scene_summary: '',
    emotion: 'neutral',
    reply: ''
  };
}

function buildRequestHeaders(baseUrl, apiKey) {
  const headers = {
    Authorization: `Bearer ${apiKey.trim()}`,
    'Content-Type': 'application/json'
  };
  if (baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://localhost/lym-companion';
    headers['X-Title'] = 'Lym Companion';
  }
  return headers;
}

function linkSignal(controller, externalSignal) {
  if (!externalSignal) return () => {};
  if (externalSignal.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  externalSignal.addEventListener('abort', onAbort, { once: true });
  return () => externalSignal.removeEventListener('abort', onAbort);
}

function resolveLlmFallbackTarget(cfg, primaryBaseUrl, primaryModel) {
  if (!cfg.llmFallbackEnabled) return null;
  const fbBaseUrl = ((cfg.llmFallbackBaseUrl || '').trim() || primaryBaseUrl).replace(/\/+$/, '');
  const fbModel = (cfg.llmFallbackModel || '').trim() || primaryModel;
  const fbApiKey = (cfg.llmFallbackApiKey || cfg.llmApiKey || '').trim();
  if (!fbApiKey) return null;
  if (fbBaseUrl === primaryBaseUrl && fbModel === primaryModel) return null;
  return {
    baseUrl: fbBaseUrl,
    apiKey: fbApiKey,
    model: fbModel,
    label: fbModel
  };
}

const MAX_TOOL_ROUNDS = 2;
const ACTION_TOOLS = new Set([
  'opera_browser',
  'youtube_action',
  'facebook_action',
  'zalo_action',
  'media_control',
  'run_powershell',
  'web_search',
  'read_webpage'
]);

// Câu đệm đọc ngay khi tool chậm bắt đầu. fillerVi có thể là chuỗi hoặc mảng (chọn ngẫu nhiên);
// các action nhanh trong meta.fastActions (VD: YouTube control) thì không cần câu đệm.
function pickToolFiller(meta = {}, rawArgs) {
  if (Array.isArray(meta.fastActions) && meta.fastActions.length > 0) {
    let action = '';
    try {
      const args = typeof rawArgs === 'string' ? JSON.parse(rawArgs || '{}') : rawArgs || {};
      action = String(args?.action || '').trim().toLowerCase();
    } catch {
      action = '';
    }
    if (action && meta.fastActions.includes(action)) return '';
  }
  const options = (Array.isArray(meta.fillerVi) ? meta.fillerVi : [meta.fillerVi]).filter(Boolean);
  if (options.length === 0) return '';
  return options[Math.floor(Math.random() * options.length)];
}

function mergeExtraContent(existing, incoming) {
  if (!incoming || typeof incoming !== 'object') return existing || null;
  const base = existing && typeof existing === 'object' ? { ...existing } : {};
  for (const [k, v] of Object.entries(incoming)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      base[k] &&
      typeof base[k] === 'object' &&
      !Array.isArray(base[k])
    ) {
      base[k] = mergeExtraContent(base[k], v);
    } else {
      base[k] = v;
    }
  }
  return base;
}

async function runSingleLlmStreamRequest({
  target,
  messages,
  tools = [],
  signal,
  startedAt,
  onDelta,
  firstChunkTimeoutMs = 0,
  onStarted = null,
  // 'required' when Decision 1 saw him ask for a job (2.2M).
  toolChoice = null,
  // Called with the tool name as soon as a tool call starts streaming (2.2M).
  onToolCall = null
}) {
  const endpoint = `${target.baseUrl}/chat/completions`;
  let started = false;
  const markStarted = () => {
    if (started) return;
    started = true;
    onStarted?.();
  };
  const requestBody = {
    model: target.model,
    stream: true,
    messages,
    max_tokens: 450,
    ...requestTuning(target.model, target.baseUrl)
  };
  if (Array.isArray(tools) && tools.length > 0) {
    requestBody.tools = tools;
    requestBody.tool_choice = toolChoice || 'auto';
  }
  if (
    !target.baseUrl.includes('generativelanguage.googleapis.com') &&
    !/gemini-(3|4)/i.test(target.model)
  ) {
    requestBody.temperature = 0.85;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  const unlink = linkSignal(controller, signal);
  // Fast-fail watchdog: only until the model starts answering. Once text has been
  // shown we cannot switch models anymore, so the 45s cap applies from there.
  const watchdog =
    firstChunkTimeoutMs > 0
      ? createStallWatchdog({ controller, firstChunkMs: firstChunkTimeoutMs, idleMs: firstChunkTimeoutMs })
      : null;

  let content = '';
  let usage = null;
  let firstTokenMs = null;
  let assistantExtraContent = null;
  let finishReason = null;
  let sawDone = false;
  const assistantReasoningDetails = [];
  const toolCallMap = new Map();

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: buildRequestHeaders(target.baseUrl, target.apiKey),
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const err = buildHttpError('LLM', response.status, errText, 240);
      throw err;
    }

    if (!response.body) {
      const data = await response.json();
      const msg = data?.choices?.[0]?.message || {};
      content = typeof msg.content === 'string' ? msg.content : '';
      if (msg.extra_content) {
        assistantExtraContent = mergeExtraContent(assistantExtraContent, msg.extra_content);
      }
      if (Array.isArray(msg.reasoning_details)) {
        assistantReasoningDetails.push(...msg.reasoning_details);
      }
      if (Array.isArray(msg.tool_calls)) {
        msg.tool_calls.forEach((tc, idx) => {
          const entry = {
            id: tc?.id || `call_${idx}_${Date.now()}`,
            type: 'function',
            function: {
              name: tc?.function?.name || '',
              arguments:
                typeof tc?.function?.arguments === 'string'
                  ? tc.function.arguments
                  : JSON.stringify(tc?.function?.arguments || {})
            }
          };
          if (tc?.extra_content) {
            entry.extra_content = mergeExtraContent(null, tc.extra_content);
          }
          if (tc?.thought_signature) {
            entry.thought_signature = tc.thought_signature;
          }
          toolCallMap.set(idx, entry);
        });
      }
      if (data?.usage) usage = data.usage;
      finishReason = data?.choices?.[0]?.finish_reason ? String(data.choices[0].finish_reason).toLowerCase() : null;
      sawDone = true;
      firstTokenMs = Date.now() - startedAt;
      markStarted();
      if (content && onDelta) {
        onDelta(content);
      }
    } else {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let sseBuffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        if (!started && /"(content|tool_calls)"\s*:\s*("[^"]|\[)/.test(sseBuffer)) {
          watchdog?.stop();
          markStarted();
        } else if (!started) {
          watchdog?.touch();
        }

        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();
          if (dataStr === '[DONE]') {
            sawDone = true;
            continue;
          }

          try {
            const chunkJson = JSON.parse(dataStr);
            const chunkFinish = chunkJson?.choices?.[0]?.finish_reason;
            if (chunkFinish) finishReason = String(chunkFinish).toLowerCase();
            if (chunkJson?.usage) {
              usage = chunkJson.usage;
            }
            const choiceDelta = chunkJson?.choices?.[0]?.delta;
            if (choiceDelta?.extra_content) {
              assistantExtraContent = mergeExtraContent(
                assistantExtraContent,
                choiceDelta.extra_content
              );
            }
            if (Array.isArray(choiceDelta?.reasoning_details)) {
              assistantReasoningDetails.push(...choiceDelta.reasoning_details);
            }
            const deltaText = choiceDelta?.content;
            if (typeof deltaText === 'string' && deltaText.length > 0) {
              if (firstTokenMs === null) {
                firstTokenMs = Date.now() - startedAt;
              }
              content += deltaText;
              if (onDelta) onDelta(deltaText);
            }
            const rawToolCalls = choiceDelta?.tool_calls;
            if (Array.isArray(rawToolCalls)) {
              for (let i = 0; i < rawToolCalls.length; i += 1) {
                const tc = rawToolCalls[i];
                let idx;
                if (Number.isInteger(tc?.index)) {
                  idx = tc.index;
                } else if (tc?.id) {
                  const existingPair = Array.from(toolCallMap.entries()).find(
                    ([, e]) => e.id === tc.id
                  );
                  idx = existingPair ? existingPair[0] : toolCallMap.size;
                } else {
                  idx = i;
                }
                if (!toolCallMap.has(idx)) {
                  toolCallMap.set(idx, {
                    id: tc?.id || `call_${idx}_${Date.now()}`,
                    type: 'function',
                    function: { name: '', arguments: '' }
                  });
                }
                const entry = toolCallMap.get(idx);
                if (tc?.id) entry.id = tc.id;
                if (tc?.function?.name) {
                  entry.function.name += tc.function.name;
                  try {
                    onToolCall?.(entry.function.name);
                  } catch {
                    // only a hint
                  }
                }
                if (typeof tc?.function?.arguments === 'string') {
                  entry.function.arguments += tc.function.arguments;
                }
                if (tc?.extra_content) {
                  entry.extra_content = mergeExtraContent(entry.extra_content, tc.extra_content);
                }
                if (tc?.thought_signature) {
                  entry.thought_signature = tc.thought_signature;
                }
              }
            }
          } catch {
            // ignore malformed partial SSE JSON
          }
        }
      }
    }

    const toolCalls = Array.from(toolCallMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, entry]) => entry)
      .filter((tc) => tc.function?.name);

    return {
      content,
      toolCalls,
      extraContent: assistantExtraContent,
      reasoningDetails: assistantReasoningDetails,
      usage,
      firstTokenMs,
      finishReason,
      // false when the model stopped on purpose for a bad reason (length,
      // content filter...) or the stream simply ended without a finish signal.
      complete: finishReason ? COMPLETE_FINISH_REASONS.has(finishReason) : sawDone
    };
  } catch (err) {
    if (watchdog?.stalled && !isUserAborted(signal)) {
      const stalledErr = new Error(
        `LLM ${target.model} không phản hồi sau ${Math.round(firstChunkTimeoutMs / 1000)}s`
      );
      stalledErr.name = 'AbortError';
      stalledErr.stalled = true;
      throw stalledErr;
    }
    throw err;
  } finally {
    watchdog?.stop();
    clearTimeout(timer);
    unlink();
  }
}

// A round with only the gesture tool and text already written: the reply is
// done, no need to ask the model again (saves a whole model call, 09/12/2026).
function canSkipFollowUpRound(toolCalls = [], content = '') {
  const calls = Array.isArray(toolCalls) ? toolCalls : [];
  if (!calls.length || !calls.every((c) => c?.function?.name === 'vrm_action')) return false;
  return String(content || '').replace(/\[[^\]]*\]/g, '').trim().length > 0;
}

// 2.2M (ý số 8): what the turn does once Decision 1 has read his line.
//   restart_forced     he asks for a job, nothing said or called yet: cancel, resend forcing the tool
//   extra_forced_round he asks, the round ended without a tool call: one more round forcing it
//   block_tools        he asks nothing but the model calls a tool (PowerShell has its own confirm box)
//   none               anything else, including no decision (off, failed, late)
function actionGate({ decision, emittedText = false, toolCalls = [], roundDone = false, lastText = '' } = {}) {
  if (!decision) return 'none';
  // A gesture is not a job (rà soát 2.2M).
  const names = (Array.isArray(toolCalls) ? toolCalls : [])
    .map((c) => c?.function?.name)
    .filter((n) => n && n !== 'vrm_action');
  if (decision.asks) {
    const family = TOOL_FAMILIES[decision.family] || [];
    if (names.some((n) => family.includes(n))) return 'none';
    if (roundDone) {
      // She is asking him back to be sure ("anh muốn nghe bài gì?"): let him answer.
      if (/\?\s*$/.test(String(lastText || '').trim())) return 'none';
      return 'extra_forced_round';
    }
    if (names.length) return 'none';
    return emittedText ? 'none' : 'restart_forced';
  }
  return names.some((n) => n !== 'run_powershell') ? 'block_tools' : 'none';
}

async function streamChatTurn({
  turnId,
  payload = {},
  cfg,
  signal,
  onDelta,
  onToolEvent,
  onVrmAction,
  // His line read by the separate chain (appraisalService.appraiseTurn), started by main.
  appraisalPromise = null,
  // Turn trace for the "luồng xử lý" window (2.3c): { stage(stageId, patch) }.
  trace = null,
  // 2.2M: Decision 1's reading of his line, started by main in parallel.
  actionDecisionPromise = null,
  // 2.3g: mắt bật thì Decision quyết có xem màn hình không; báo giao diện khi kèm ảnh.
  screenDecisionPromise = null,
  onScreenAttached = null,
  // 2.2L: who is listening (audienceState State). Missing or 'solo' → the path below.
  audience = null,
  peopleStore = null,
  // { crisis, block }: the guest safety block built by main (guestCare).
  guestSafety = null,
  // Who said this line: 'owner' | personId | 'guest' (main's guess).
  speaker = null,
  // Tests only: fake stores and model for the restricted path.
  audienceDeps = null,
  // 2.2L: proactive turns only; false right before saving → the line is dropped.
  proactiveStillValid = null,
  // 2.2L: personId → the name he uses, to label guests' rows in his prompt (I1).
  speakerName = null
}) {
  if (audience && typeof audience === 'object' && audience.mode !== 'solo') {
    return streamAudienceTurn(
      { turnId, payload, cfg, signal, onDelta, trace, audience, guestSafety, speaker },
      audienceDeps || defaultAudienceDeps({ peopleStore })
    );
  }
  const tr = (stageId, patch) => {
    try {
      trace?.stage(stageId, patch);
    } catch {
      // the trace window never breaks a turn
    }
  };
  // One line per attempt in the chat model's timeline (anh muốn 09/12/2026).
  const noteModel = (evt) => {
    try {
      trace?.note?.('chat_model', attemptLine(evt));
    } catch {
      // trace only
    }
  };
  // 2.2M: the decision arrives while the reply is already running (undefined = not yet).
  let actionDecision = actionDecisionPromise && typeof actionDecisionPromise.then === 'function' ? undefined : null;
  let onActionDecision = null;
  if (actionDecision === undefined) {
    actionDecisionPromise.then(
      (d) => {
        actionDecision = d || null;
        try {
          onActionDecision?.();
        } catch {
          // never break the turn
        }
      },
      () => {
        actionDecision = null;
      }
    );
  }
  const waitActionDecision = async (ms) => {
    if (actionDecision !== undefined) return actionDecision;
    let timer = null;
    await Promise.race([
      actionDecisionPromise.then(() => {}, () => {}),
      new Promise((r) => {
        timer = setTimeout(r, ms);
      })
    ]);
    clearTimeout(timer);
    return actionDecision === undefined ? null : actionDecision;
  };
  tr('context', { state: 'running' });
  const memory = memoryStore.loadMemory();
  const targetCharId = memory.characterId;
  const targetConvId = memory.conversationId;
  const nowInfo = formatNow();
  const badgePrefix = cfg.badgePrefix || 'Gatebox';

  if (!cfg.llmApiKey || !cfg.llmApiKey.trim()) {
    tr('context', { state: 'error', error: 'chưa nhập API key' });
    const noKeyReply = `Hừ, anh chưa nhập LLM API Key đâu nhé đồ ngốc! Bấm nút cài đặt ⚙️ để dán key vào cho em đi.`;
    return {
      reply: noKeyReply,
      emotion: cfg.personality || 'tsundere',
      badge: `${badgePrefix} · ${cfg.personality || 'tsundere'}`,
      newMemory: '',
      noKey: true
    };
  }

  const enabledTools = turnToolSchemas(payload, cfg);
  const maxRounds = Math.max(2, Math.min(10, Math.round(Number(cfg.toolsMaxRounds ?? 6))));
  const replyMode = ['normal', 'brief', 'silent'].includes(cfg.toolsReplyMode)
    ? cfg.toolsReplyMode
    : 'normal';
  const replyModeHint =
    replyMode === 'silent'
      ? '- CHẾ ĐỘ IM LẶNG KHI SAI VIỆC: Sau khi dùng công cụ hành động (youtube_action, facebook_action, zalo_action, opera_browser, media_control, run_powershell, web_search, read_webpage) thành công, CHỈ trả đúng "[emotion:neutral] [SILENT]" và KHÔNG nói thêm gì. (Chỉ trả lời bình thường nếu gặp lỗi cần báo anh hoặc nếu chỉ trò chuyện/dùng vrm_action).'
      : replyMode === 'brief'
        ? '- CHẾ ĐỘ NGẮN GỌN KHI SAI VIỆC: Sau khi hoàn tất công cụ sai việc, chỉ xác nhận cực ngắn 1 câu (3–8 từ tiếng Việt, VD: "Dạ xong rồi nha anh!" hoặc "Em mở rồi đó."), không giải thích dài dòng.'
        : '- Sau khi gọi tool xong, LUÔN trả lời lại anh bằng tiếng Việt tự nhiên kèm tag [emotion:...] ở đầu.';

  const toolsHint =
    enabledTools.length > 0
      ? [
          '[CÔNG CỤ ĐANG BẬT (FUNCTION CALLING)]:',
          `Bạn có thể gọi các tool sau khi cần: ${enabledTools.map((t) => t.function.name).join(', ')}.`,
          enabledTools.some((t) => t.function.name === 'vrm_action')
            ? '- Có thể gọi vrm_action để đổi biểu cảm/động tác 3D khớp tâm trạng.'
            : '',
          enabledTools.some((t) => t.function.name === 'run_powershell')
            ? '- Khi anh nhờ kiểm tra máy/file/script mới dùng run_powershell (chạy ngầm); nếu Safe Guard chặn thì nói thật cho anh.'
            : '',
          enabledTools.some((t) => t.function.name === 'youtube_action')
            ? '- Khi anh nhờ việc YouTube thì dùng youtube_action (home về trang chủ, browse mở nhạc/nổi bật/chủ đề, search/play tìm & phát ngay trên đúng 1 tab, control điều khiển player).'
            : '',
          enabledTools.some((t) => t.function.name === 'facebook_action')
            ? '- Với Facebook & Messenger: LUÔN ưu tiên dùng facebook_action. Khi nhắn tin/mở chat/gọi cho ai, gọi thẳng open_chat/send_message/call với recipient = đúng cách anh gọi (VD "mẹ", "thằng Hoàng"), không cần search trước. Nếu kết quả có needsChoice thì CHƯA có gì được gửi: đọc candidates, nếu chắc chắn đúng 1 người thì gọi lại kèm contact_name = đúng tên đó; nếu phân vân giữa nhiều người hoặc không thấy ai thì hỏi anh, không đoán.'
            : '',
          enabledTools.some((t) => t.function.name === 'zalo_action')
            ? '- Với Zalo Web: LUÔN ưu tiên dùng zalo_action. Khi nhắn tin/mở chat/gọi cho ai, gọi thẳng open_chat/send_message/call với recipient = đúng cách anh gọi (VD "mẹ", "dì Hồi"), không cần search_contact trước. Nếu kết quả có needsChoice thì CHƯA có gì được gửi: đọc candidates, nếu chắc chắn đúng 1 người (VD "dì Hồi" = "Hồi Thái") thì gọi lại kèm contact_name = đúng tên đó; nếu phân vân giữa nhiều người hoặc không thấy ai thì hỏi anh "trong Zalo anh lưu tên gì", không đoán.'
            : '',
          enabledTools.some((t) => t.function.name === 'facebook_action' || t.function.name === 'zalo_action')
            ? '- QUY TẮC MỞ CHAT KHI CHƯA CÓ NỘI DUNG (BẮT BUỘC): Nếu anh chỉ bảo "nhắn tin cho <tên>" mà CHƯA nói rõ nội dung muốn nhắn, TUYỆT ĐỐI KHÔNG tự bịa nội dung (như "alo", "chào bạn", "ơi"...) và KHÔNG gọi send_message! Chỉ được gọi open_chat để click mở sẵn khung chat với người đó thôi.'
            : '',
          cfg.operaConfirmSendAndCall &&
          enabledTools.some((t) => t.function.name === 'facebook_action' || t.function.name === 'zalo_action')
            ? '- CHẾ ĐỘ AN TOÀN GỬI TIN / GỌI ĐIỆN ĐANG BẬT: Trước khi gọi send_message hoặc call trên Facebook/Zalo, hãy gọi open_chat trước (nếu cần) và HỎI XÁC NHẬN lại tên người nhận + nội dung/cuộc gọi với anh rồi mới thực hiện!'
            : '',
          enabledTools.some((t) => t.function.name === 'opera_browser')
            ? [
                '- Với các trang web khác trên Opera dùng opera_browser:',
                cfg.operaReuseTabs !== false
                  ? '  + Kiểm tra list_tabs trước để dùng lại tab đang mở nếu có.'
                  : '  + Có thể dùng list_tabs hoặc open_url khi cần mở trang mới.',
                '  + Trước khi click hoặc type, gọi snapshot_page lấy mã ref [e1, e2...].',
                '  + Nếu báo chưa kết nối Extension thì nhắc anh kiểm tra Extension Lym trên Opera.'
              ].join('\n')
            : '',
          replyModeHint
        ]
          .filter(Boolean)
          .join('\n')
      : '';

  const weatherText = await fetchWeatherSummary(cfg.weatherCity);
  const currentMood = moodService.getMood(targetCharId, cfg.personality);
  const turnNow = Date.now();
  const selfMemory = memoryStore.loadSelfMemoryForPrompt(targetCharId, payload.isGreeting ? '' : payload.text);
  // Read this turn's line now: the mood state only updates after the reply,
  // so "anh mệt quá", "anh xin lỗi" or a third snap must change this very prompt.
  const turnFlags = payload.isGreeting
    ? {}
    : moodService.turnFlags(payload.text || '', { mood: currentMood, nowTs: turnNow });
  // Proactive mode right now: "chat" when he invited a conversation (bổ sung 3).
  const pState = require('./proactiveStore.cjs').defaultStore().read();
  const pMode = payload.isGreeting ? '' : proactiveService.modeOf(pState, turnNow, cfg);
  const persona = personaExpression.personaForTurn({
    cfg,
    chatMode: pMode === 'chat',
    mood: currentMood,
    userText: payload.isGreeting ? '' : payload.text || '',
    isGreeting: Boolean(payload.isGreeting),
    nowTs: turnNow,
    selfItems: selfMemory?.items || [],
    flags: turnFlags,
    wellbeing: wellbeingStore.defaultStore().view(turnNow)
  });
  const assembled = contextAssembler.assembleChatContext({
    cfg,
    memory,
    currentUserText: payload.isGreeting ? '' : (payload.text || '').trim(),
    weatherText,
    sceneSummary: payload.sceneSummary || '',
    moodBlock: moodService.formatMoodPromptBlock(currentMood, turnFlags),
    expressionBlock: persona.expressionBlock,
    coreBlock: persona.coreBlock,
    toolsHint,
    nowInfo,
    selfMemory,
    // Insights he approved (stage 2.2I); pending ones never reach the prompt.
    reflections: reflectionService.approvedForPrompt(reflectionService.defaultStore().read(targetCharId)),
    speakerName
  });
  // Counts only: never the situation names or anything he said.
  telemetry.recordEvent(
    'llm',
    `persona: lõi ${usageTracker.estimateTokens(persona.coreBlock)} token, tình huống ${persona.situationIds.length}`,
    'info'
  );
  memoryStore.recordContextUsage(targetCharId, targetConvId, assembled.stats.usedIds);
  const systemInstruction = assembled.systemInstruction;
  const historyMessages = assembled.historyMessages;

  let userContent;
  let savedUserText = (payload.text || '').trim();
  let attachedScreen = false;
  // 2.3g: anh bảo rõ thì xem ngay; mắt bật thì theo Decision (hoặc luật dự phòng).
  const lookAtScreen = async () => {
    if (!payload.attachScreen && !payload.eyeOn) return false;
    const look = await require('./screenDecision.cjs').decideScreenForTurn({
      payload,
      cfg,
      screenDecisionPromise,
      startedAt: trace?.startedAt
    });
    // Rà soát 2.3g: lượt bị huỷ trong lúc chờ Decision thì không chụp, không báo.
    if (signal?.aborted) return false;
    if (payload.eyeOn) {
      const { screenSummary } = require('./screenDecision.cjs');
      tr('look_screen', { state: 'done', ...(look.decision ? { model: 'gemini-decision-1' } : {}), summary: screenSummary(look, look.decision) });
    }
    if (look.attach && look.reason !== 'bao_ro') {
      try {
        onScreenAttached?.();
      } catch {
        // only a UI hint
      }
    }
    return look.attach;
  };

  const proactiveInput = proactiveTurnInput(payload, nowInfo.time);
  if (proactiveInput) {
    // Lym starts the conversation herself (stage 2.2I); handled like the greeting.
    savedUserText = proactiveInput.savedUserText;
    userContent = proactiveInput.userContent;
  } else if (payload.isGreeting) {
    savedUserText = '(Anh vừa mở app lên gặp em)';
    userContent = `[${nowInfo.time}] Anh vừa mới bật app lên nhìn thấy em. Hãy chào anh một câu thật tự nhiên theo đúng tính cách (có thể nhắc tới giờ giấc hoặc thời tiết bên ngoài nếu hợp).`;
  } else if (await lookAtScreen()) {
    const shot = await screenService.captureOnce(cfg.visionSourceId);
    attachedScreen = true;
    const promptText = savedUserText || 'Nhìn màn hình này và nhận xét giúp anh đi.';
    savedUserText = `${promptText} [kèm ảnh màn hình]`;
    userContent = [
      {
        type: 'text',
        text: `[${nowInfo.time}] ${promptText} (Đây là ảnh chụp màn hình máy tính hiện tại của anh: ${shot.sourceName}).`
      },
      {
        type: 'image_url',
        image_url: { url: `data:image/jpeg;base64,${shot.base64}` }
      }
    ];
  } else {
    userContent = userLineContent({ time: nowInfo.time, text: savedUserText, inputSource: payload.inputSource });
  }

  // While he is chatting with her (or she keeps him company at work), a line
  // on how to reply (stage 2.2I addendum). Not on greeting/proactive turns.
  const situationBlock = [
    persona.situationBlock,
    payload.isGreeting ? '' : proactiveService.conversationHint(pMode, pState, turnNow)
  ]
    .filter(Boolean)
    .join('\n\n');
  const messages = contextAssembler.buildTurnMessages({
    systemInstruction,
    historyMessages,
    userContent,
    personaCard: persona.personaCard,
    situationBlock,
    safetyBlock: persona.safetyBlock
  });
  try {
    const sections = contextSections({
      systemInstruction,
      historyMessages,
      situationBlock,
      personaCard: persona.personaCard,
      safetyBlock: persona.safetyBlock,
      userContent
    });
    const total = sections.reduce((n, s) => n + s.tokens, 0);
    tr('context', { state: 'done', summary: `lời gửi model dài ~${total} token`, detail: { sections } });
  } catch {
    // trace only
  }

  const baseUrl = (cfg.llmBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const modelName = (cfg.llmModel || 'google/gemini-2.5-flash').trim();
  const primaryTarget = {
    baseUrl,
    apiKey: cfg.llmApiKey,
    model: modelName,
    label: modelName
  };
  const fallbackTarget = resolveLlmFallbackTarget(cfg, baseUrl, modelName);
  const modelEvents = [];
  tr('chat_model', { state: 'running', model: modelName, summary: shortModel(modelName) });
  noteModel({ type: 'call', model: modelName });

  const startedAt = Date.now();
  let firstTokenMs = null;
  let rawAccumulated = '';
  let emittedAnyDelta = false;
  let streamUsage = { prompt_tokens: 0, completion_tokens: 0 };
  const toolsUsed = [];
  const actionToolsUsed = [];
  let lastActionToolOk = true;

  const outcome = await runWithRetryAndFallback({
    moduleName: 'llm',
    primaryTarget,
    fallbackTarget,
    maxRetries: cfg.resilienceMaxRetries ?? 1,
    signal,
    router: defaultRouter,
    canRetry: () => !emittedAnyDelta && toolsUsed.length === 0,
    onEvent: (evt) => {
      modelEvents.push(evt);
      if (evt.type === 'fallback' || evt.type === 'retry') noteModel(evt);
      if (evt.type === 'fallback') {
        tr('chat_model', { summary: `${shortModel(evt.from)} ${shortError(evt.error)} → thử ${shortModel(evt.to)}` });
      } else if (evt.type === 'retry') {
        tr('chat_model', { summary: `${shortModel(evt.target?.model || evt.target?.label)} ${shortError(evt.error)} → thử lại` });
      }
      if (evt.type === 'retry') {
        telemetry.recordEvent(
          'llm',
          `Thử lại LLM lần ${evt.attempt}/${evt.maxRetries} (${evt.target?.label}): ${evt.error}`,
          'warn'
        );
      } else if (evt.type === 'fallback') {
        telemetry.recordEvent(
          'llm',
          `Chuyển dự phòng LLM: ${evt.from} → ${evt.to} (${evt.error})`,
          'warn'
        );
        usageTracker.recordFallback();
      }
    },
    execute: async (target) => {
      rawAccumulated = '';
      firstTokenMs = null;
      streamUsage = { prompt_tokens: 0, completion_tokens: 0 };
      toolsUsed.length = 0;
      actionToolsUsed.length = 0;
      lastActionToolOk = true;
      const convoMessages = [...messages];
      const toolResultSummaries = [];
      let allowTools = enabledTools.length > 0;

      // 2.2M gate state for this attempt (a fallback model starts over).
      let gateDone = false;
      let forceFamily = null;
      let blockTools = false;
      let noToolsNext = false;
      let inForcedExtra = false;
      let nudgeIndex = -1;
      let pseudoRetried = false;
      const familyTools = (fam) => enabledTools.filter((t) => (TOOL_FAMILIES[fam] || []).includes(t.function.name));
      let notedFirstText = false;
      const emitDelta = (delta) => {
        if (!notedFirstText) {
          notedFirstText = true;
          noteModel({ type: 'first_text', model: target.model });
        }
        if (replyMode === 'silent' && actionToolsUsed.length > 0 && lastActionToolOk) {
          return;
        }
        emittedAnyDelta = true;
        if (onDelta) onDelta(delta);
      };

      for (let round = 0; round <= maxRounds; round += 1) {
        let roundTools = allowTools && round < maxRounds ? enabledTools : [];
        let roundChoice = null;
        // Decision 1 already said he asks for a job: go straight to the right tool.
        if (round === 0 && !gateDone && allowTools && actionDecision && actionDecision.asks && familyTools(actionDecision.family).length) {
          forceFamily = actionDecision.family;
          gateDone = true;
          noteModel({ type: 'decision_force', family: actionDecision.family });
        }
        // After blocking a job he did not ask for, the next round gets no tools.
        if (noToolsNext) {
          roundTools = [];
          noToolsNext = false;
        }
        inForcedExtra = Boolean(forceFamily) && round > 0;
        if (forceFamily && allowTools) {
          const ft = familyTools(forceFamily);
          if (ft.length) {
            roundTools = ft;
            roundChoice = 'required';
          }
          forceFamily = null;
        }
        // Round 0 can be cancelled when the decision lands saying he asked for a job.
        const roundCtrl = new AbortController();
        const unlinkRound = linkSignal(roundCtrl, signal);
        let restartWanted = false;
        const roundSawTools = [];
        if (round === 0 && !gateDone && allowTools && !roundChoice) {
          onActionDecision = () => {
            if (gateDone) return;
            const g = actionGate({ decision: actionDecision, emittedText: emittedAnyDelta, toolCalls: roundSawTools.map((name) => ({ function: { name } })), roundDone: false });
            if (g === 'restart_forced' && familyTools(actionDecision.family).length) {
              gateDone = true;
              restartWanted = true;
              roundCtrl.abort();
            }
          };
        }
        let res;
        let forcedTextFallback = false;
        // Round 0 is counted by runWithRetryAndFallback; tool rounds are extra requests.
        if (round > 0) defaultRouter.record(target.model);
        const requestOnce = (extra = {}) =>
          runSingleLlmStreamRequest({
            target,
            messages: convoMessages,
            tools: roundTools,
            toolChoice: roundChoice,
            onToolCall: (name) => roundSawTools.push(name),
            signal: roundCtrl.signal,
            startedAt,
            onDelta: emitDelta,
            // Only the first round may fail fast: later rounds already showed
            // text or ran tools, so cutting them would repeat work.
            firstChunkTimeoutMs: fallbackTarget && round === 0 ? FIRST_CHUNK_MS : 0,
            ...extra
          });
        try {
          res =
            round === 0 && fallbackTarget && target === fallbackTarget
              ? await runHedged({
                  hedgeAfterMs: FALLBACK_HEDGE_MS,
                  signal: roundCtrl.signal,
                  onHedge: () => {
                    noteModel({ type: 'hedge', model: target.model, afterMs: FALLBACK_HEDGE_MS });
                    defaultRouter.record(target.model);
                    telemetry.recordEvent(
                      'llm',
                      `${target.model} chưa trả lời sau ${FALLBACK_HEDGE_MS / 1000}s: gửi thêm 1 yêu cầu song song`,
                      'info'
                    );
                  },
                  attempt: ({ signal: attemptSignal, onStarted, isWinner }) =>
                    requestOnce({
                      signal: attemptSignal,
                      onStarted,
                      onDelta: (delta) => {
                        if (isWinner()) emitDelta(delta);
                      }
                    })
                })
              : await requestOnce();
        } catch (err) {
          if (inForcedExtra && !signal?.aborted) {
            // The extra round forcing the tool failed: keep the reply already shown.
            noteModel({ type: 'text', text: `vòng bắt gọi lỗi (${shortError(err?.message)}) → giữ câu trả lời trước` });
            break;
          } else if (restartWanted && !signal?.aborted) {
            // Decision 1: he asked for a job and nothing was said yet. Resend forcing it.
            noteModel({ type: 'decision_restart', family: actionDecision.family });
            defaultRouter.record(target.model);
            const resend = (extra = {}) =>
              runSingleLlmStreamRequest({
                target,
                messages: convoMessages,
                tools: familyTools(actionDecision.family),
                toolChoice: 'required',
                signal,
                startedAt,
                onDelta: emitDelta,
                firstChunkTimeoutMs: fallbackTarget ? FIRST_CHUNK_MS : 0,
                ...extra
              });
            try {
              res = await resend();
            } catch (err2) {
              // Provider refuses tool_choice 'required': resend with the tools, model decides.
              if (err2?.status === 400 && !signal?.aborted) res = await resend({ toolChoice: 'auto' });
              else throw err2;
            }
          } else if (
            allowTools &&
            round === 0 &&
            !emittedAnyDelta &&
            err?.status === 400 &&
            /(tool|function)/i.test(String(err.message || ''))
          ) {
            telemetry.recordEvent(
              'llm',
              `Model ${target.model} từ chối tools (HTTP 400), tự chuyển sang chat không tool.`,
              'warn'
            );
            allowTools = false;
            res = await runSingleLlmStreamRequest({
              target,
              messages: convoMessages,
              tools: [],
              signal,
              startedAt,
              onDelta: emitDelta
            });
          } else if (
            round > 0 &&
            !emittedAnyDelta &&
            err?.status === 400 &&
            /thought_signature/i.test(String(err.message || ''))
          ) {
            telemetry.recordEvent(
              'llm',
              `Thiếu thought_signature ở lượt tool (round ${round}), chuyển sang tổng hợp kết quả không dùng tool_calls.`,
              'warn'
            );
            const summaryText = toolResultSummaries
              .map((item) => `- ${item.toolName}: ${item.resultJson}`)
              .join('\n');
            const fallbackMessages = [
              ...messages,
              {
                role: 'user',
                content: `[Kết quả công cụ đã chạy xong ở bước trước]:\n${summaryText}\nHãy dựa vào kết quả trên để trả lời trực tiếp cho anh bằng tiếng Việt tự nhiên (có tag [emotion:...] ở đầu).`
              }
            ];
            forcedTextFallback = true;
            res = await runSingleLlmStreamRequest({
              target,
              messages: fallbackMessages,
              tools: [],
              signal,
              startedAt,
              onDelta: emitDelta
            });
          } else {
            throw err;
          }
        } finally {
          onActionDecision = null;
          unlinkRound();
        }

        if (res.usage) {
          streamUsage.prompt_tokens += Number(res.usage.prompt_tokens || 0);
          streamUsage.completion_tokens += Number(res.usage.completion_tokens || 0);
        }
        if (firstTokenMs === null && res.firstTokenMs !== null) {
          firstTokenMs = res.firstTokenMs;
        }
        if (res.content) {
          rawAccumulated = rawAccumulated ? `${rawAccumulated}\n${res.content}` : res.content;
        }
        if (res.complete === false) {
          telemetry.recordEvent(
            'llm',
            `Câu trả lời của ${target.model} bị cắt giữa chừng (lý do: ${res.finishReason || 'luồng bị đứt, không có tín hiệu kết thúc'}, ${String(res.content || '').length} ký tự)`,
            'warn'
          );
        }

        // 2.2M: round 0 done. Wait briefly for the decision if it is still out.
        if (round === 0 && !gateDone && allowTools && enabledTools.length && !forcedTextFallback) {
          gateDone = true;
          // Short wait only: her text is already on screen; the last sentence is
          // spoken when the turn ends (rà soát 2.2M: 1.2 s was too long).
          const d = await waitActionDecision(600);
          const g = actionGate({ decision: d, emittedText: emittedAnyDelta, toolCalls: res.toolCalls || [], roundDone: true, lastText: res.content });
          if (g === 'extra_forced_round' && familyTools(d.family).length && round < maxRounds) {
            noteModel({ type: 'decision_extra', family: d.family });
            convoMessages.push({ role: 'assistant', content: res.content || '' });
            nudgeIndex = convoMessages.length;
            convoMessages.push({
              role: 'user',
              content: '(Nhắc của hệ thống: anh vừa nhờ em làm việc này. Gọi công cụ ngay bây giờ, không cần nói lại.)'
            });
            forceFamily = d.family;
            continue;
          }
          if (g === 'block_tools') {
            blockTools = true;
            noToolsNext = true;
          }
        }

        // 11/12/2026: Lym viết lệnh công cụ thành chữ ("[youtube_action:browse{…}]") mà
        // không gọi thật: một vòng bắt gọi đúng công cụ đó (chữ lệnh đã bị giấu).
        if (
          !pseudoRetried &&
          !forcedTextFallback &&
          allowTools &&
          !blockTools &&
          round < maxRounds &&
          (!res.toolCalls || res.toolCalls.length === 0)
        ) {
          const fam = pseudoToolFamily(res.content);
          if (fam && familyTools(fam).length) {
            pseudoRetried = true;
            noteModel({ type: 'decision_extra', family: fam });
            convoMessages.push({ role: 'assistant', content: String(res.content || '').replace(PSEUDO_TOOL_TAG_RE, '').trim() });
            nudgeIndex = convoMessages.length;
            convoMessages.push({
              role: 'user',
              content: '(Nhắc của hệ thống: em vừa viết lệnh công cụ ra chữ, lệnh đó chưa chạy. Gọi công cụ thật ngay bây giờ, không cần nói lại.)'
            });
            forceFamily = fam;
            continue;
          }
        }

        if (
          forcedTextFallback ||
          !res.toolCalls ||
          res.toolCalls.length === 0 ||
          !allowTools ||
          round >= maxRounds
        ) {
          break;
        }

        const assistantMsg = {
          role: 'assistant',
          content: res.content || null,
          tool_calls: res.toolCalls
        };
        if (res.extraContent) {
          assistantMsg.extra_content = res.extraContent;
        }
        if (Array.isArray(res.reasoningDetails) && res.reasoningDetails.length > 0) {
          assistantMsg.reasoning_details = res.reasoningDetails;
        }
        // The forced call came: drop the system nudge so later rounds do not repeat the job.
        if (nudgeIndex >= 0) {
          convoMessages.splice(nudgeIndex, 1);
          nudgeIndex = -1;
        }
        convoMessages.push(assistantMsg);

        for (let idx = 0; idx < res.toolCalls.length; idx += 1) {
          if (isUserAborted(signal)) {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            throw abortErr;
          }
          const tc = res.toolCalls[idx];
          const toolName = tc.function?.name || '';
          const meta = toolRegistry.getToolMeta(toolName) || {
            slow: false,
            label: toolName || 'tool',
            fillerVi: ''
          };
          if (blockTools && toolName !== 'run_powershell') {
            // He did not ask for this (Decision 1): do not run it, tell the model to just answer.
            noteModel({ type: 'decision_block', name: toolName });
            convoMessages.push({
              role: 'tool',
              tool_call_id: tc.id || `call_${round}_${idx}`,
              content: JSON.stringify({ ok: false, blocked: 'Anh không nhờ việc này. Đừng làm gì, chỉ trả lời anh bằng lời.' })
            });
            continue;
          }
          toolsUsed.push(toolName);
          const toolStartedAt = Date.now();
          noteModel({
            type: 'tool_start',
            name: toolName,
            action: toolActionOf(tc.function?.arguments),
            args: toolLog.summarizeToolArgs(tc.function?.arguments)
          });

          if (typeof onToolEvent === 'function') {
            onToolEvent({
              phase: 'start',
              turnId,
              toolName,
              label: meta.label,
              slow: Boolean(meta.slow),
              fillerText:
                cfg.toolsFillerEnabled !== false ? pickToolFiller(meta, tc.function?.arguments) : '',
              argsPreview: String(tc.function?.arguments || '').slice(0, 140)
            });
          }

          const resultJson = await toolRegistry.executeToolCall({
            name: toolName,
            rawArgs: tc.function?.arguments,
            cfg,
            context: { turnId, onVrmAction }
          });

          let toolOk = true;
          let parsedRes = null;
          try {
            parsedRes = JSON.parse(resultJson);
            if (parsedRes && parsedRes.ok === false) toolOk = false;
          } catch {
            toolOk = true;
          }

          noteModel({
            type: 'tool_end',
            name: toolName,
            ok: toolOk,
            ms: Date.now() - toolStartedAt,
            reason: toolLog.summarizeToolResult(parsedRes ?? resultJson)
          });
          if (ACTION_TOOLS.has(toolName)) {
            actionToolsUsed.push(toolName);
            lastActionToolOk = toolOk;
          }

          if (typeof onToolEvent === 'function') {
            onToolEvent({
              phase: 'end',
              turnId,
              toolName,
              label: meta.label,
              slow: Boolean(meta.slow),
              ok: toolOk
            });
          }

          if (
            cfg.operaPruneOldSnapshots !== false &&
            toolName === 'opera_browser' &&
            parsedRes?.action === 'snapshot_page' &&
            parsedRes?.ok !== false
          ) {
            for (let m = 0; m < convoMessages.length; m += 1) {
              const prevMsg = convoMessages[m];
              if (
                prevMsg.role === 'tool' &&
                typeof prevMsg.content === 'string' &&
                prevMsg.content.includes('"snapshot_page"') &&
                prevMsg.content.includes('"elements"')
              ) {
                prevMsg.content = JSON.stringify({
                  ok: true,
                  action: 'snapshot_page',
                  note: '[Đã rút gọn snapshot cũ vì đã có snapshot trang mới nhất bên dưới]'
                });
              }
            }
          }

          toolResultSummaries.push({
            toolName,
            resultJson: resultJson.slice(0, 1200)
          });

          convoMessages.push({
            role: 'tool',
            tool_call_id: tc.id || `call_${round}_${idx}`,
            content: resultJson
          });
        }
        // Only a gesture, and she already said her line: the reply is complete.
        if (canSkipFollowUpRound(res.toolCalls, res.content)) break;
      }

      return true;
    }
  });

  const inputTokens =
    Number(streamUsage?.prompt_tokens) || usageTracker.estimateMessagesTokens(messages);
  const outputTokens =
    Number(streamUsage?.completion_tokens) || usageTracker.estimateTokens(rawAccumulated);
  usageTracker.recordLlmUsage({
    inputTokens,
    outputTokens,
    visionImages: attachedScreen ? 1 : 0
  });

  const isSilentTurn =
    replyMode === 'silent' && actionToolsUsed.length > 0 && lastActionToolOk;
  try {
    const desc = describeModelOutcome(outcome, modelEvents);
    noteModel({ type: 'done', model: desc.model });
    // "sau" counts from when he sent the line (the trace start), like the voice step.
    const firstTextSince = Number.isFinite(firstTokenMs)
      ? (Number(trace?.startedAt) ? startedAt + firstTokenMs - Number(trace.startedAt) : firstTokenMs)
      : null;
    const firstWord = firstTextSince != null ? ` · chữ đầu hiện sau ${(firstTextSince / 1000).toFixed(1)}s` : '';
    const toolsNote = toolsUsed.length ? ` · dùng ${toolsUsed.length} công cụ` : '';
    tr('chat_model', { state: 'done', model: desc.model, summary: `${desc.summary}${firstWord}${toolsNote}`, detail: { raw: rawAccumulated } });
  } catch {
    // trace only
  }
  const parsed = parseStreamingCompleteText(rawAccumulated);
  if (proactiveDropped(proactiveInput, proactiveStillValid)) {
    tr('split', { state: 'done', summary: 'bỏ: có người khác đang nghe' });
    return { turnId, targetCharId, targetConvId, reply: '', silent: true, proactiveDropped: true, emotion: parsed.emotion };
  }
  // She chose not to bother him: nothing is saved, nothing changes.
  if (proactiveInput && proactiveShouldStaySilent(parsed)) {
    tr('split', { state: 'done', summary: 'Lym chọn im ([SILENT])' });
    return { turnId, targetCharId, targetConvId, reply: '', silent: true, proactiveSilent: true, emotion: parsed.emotion };
  }
  // 1–3 short messages, one per line (bổ sung 3): saved as one row, shown as bubbles.
  const replyMessages = isSilentTurn ? [] : splitReplyMessages(parsed.reply);
  const finalReplyText = replyMessages.join('\n');
  tr('split', { state: 'done', summary: isSilentTurn ? 'chỉ chạy công cụ, không nói gì' : `chia thành ${replyMessages.length} tin`, detail: { messages: replyMessages } });
  const savedAssistantContent = isSilentTurn
    ? `(Đã thực hiện: ${Array.from(new Set(actionToolsUsed)).join(', ')})`
    : finalReplyText;

  memoryStore.appendMessages(
    [
      {
        role: 'user',
        content: savedUserText,
        time: nowInfo.time,
        date: nowInfo.date
      },
      {
        role: 'assistant',
        content: savedAssistantContent,
        tools: toolsUsed.filter((t) => t !== 'vrm_action'),
        time: nowInfo.time,
        date: nowInfo.date
      }
    ],
    targetCharId,
    targetConvId
  );

  if (parsed.newMemory && memory.shareLongTermMemory !== false) {
    // Only a hint: the background extraction pass decides what really gets stored.
    // Restricted (guest) turns must not queue hints: hints carry no speaker (2.2L; Task 9 enforces it).
    characterStore.queueMemoryHint(targetCharId, targetConvId, parsed.newMemory);
  }

  // His line is read by a separate chain running in parallel (bổ sung 2,
  // 08/12/2026); that reading decides what this turn leaves behind. None on the greeting.
  const { appraisal, pending: appraisalPending } = await appraisalService.appraisalForTurn({
    isGreeting: Boolean(payload.isGreeting),
    parsedAppraisal: parsed.appraisal,
    appraisalPromise,
    waitMs: APPRAISAL_WAIT_MS
  });
  const after = userAppraisal.afterTurn({ persona, appraisal });
  const updatedMood = moodService.updateAfterTurn({
    charId: targetCharId,
    personality: cfg.personality,
    userText: payload.isGreeting ? '' : (payload.text || ''),
    assistantEmotion: parsed.emotion,
    llmMoodSignal: parsed.moodSignal,
    isGreeting: Boolean(payload.isGreeting),
    firstMetAt: characterStore.getCharacter(targetCharId, cfg)?.createdAt,
    situationIds: after.situationIds,
    poutUsed: after.poutUsed,
    // The piece of herself offered this turn: not offered again for 24 hours.
    snippetId: persona.snippetId || null,
    appraisal
  });
  // Safety pack (2.2I-AT): count his turn; remember which nudge was used.
  if (!payload.isGreeting) {
    const wb = wellbeingStore.defaultStore();
    wb.recordTurn(turnNow);
    if (after.markNudge) wb.markNudged(after.markNudge, turnNow);
  }
  if (persona.crisis) telemetry.recordEvent('llm', 'safety: crisis', 'warn');
  else if (after.cardNow) telemetry.recordEvent('llm', 'safety: crisis (AI đọc ra)', 'warn');
  else if (persona.safetyNudge) telemetry.recordEvent('llm', `safety: nudge ${persona.safetyNudge}`, 'info');
  if (!payload.isGreeting) {
    telemetry.recordEvent('llm', `anh: ${appraisal ? `${appraisal.state}|${appraisal.cues.join(',')}` : appraisalPending ? 'đang chấm' : 'không có nhãn'}`, 'info');
  }
  recordRelationshipEvents({
    charId: targetCharId,
    convId: targetConvId,
    events: updatedMood?.events,
    globalCfg: cfg
  });

  return {
    turnId,
    targetCharId,
    targetConvId,
    reply: finalReplyText,
    messages: replyMessages,
    silent: isSilentTurn,
    emotion: parsed.emotion,
    badge: `${badgePrefix} · ${parsed.emotion}`,
    newMemory: parsed.newMemory,
    mood: updatedMood,
    isFarewell: Boolean(updatedMood?.isFarewell),
    crisis: Boolean(persona.crisis) || after.cardNow,
    // The model saw a crisis the keyword net missed: main shows the card now.
    supportCardNow: after.cardNow,
    // The model's reading of his line, for the proactive loop (hẹn sau, rủ nói chuyện…).
    appraisal,
    // 2.3k: tình huống bộ não đọc ra, để giao diện chọn động tác (chỉ tên tình huống).
    situationIds: Array.isArray(after.situationIds) ? after.situationIds : [],
    // The chain had not answered yet: main applies its result when it lands.
    appraisalPending,
    toolsUsed,
    attachedScreen,
    firstTokenMs,
    totalLlmMs: Date.now() - startedAt,
    usedFallback: outcome.usedFallback,
    fallbackFrom: outcome.fallbackFrom || '',
    fallbackTo: outcome.fallbackTo || '',
    modelUsed: outcome.target.model
  };
}

// ---- 2.2L: a turn while someone else is listening (design 10.4, 10.5, 23) ----

// Gathers one whole reply, checks it, asks again at most `maxRegens` times with
// a note naming only the codes, and uses the frame's safe line when the last
// try still looks like a leak. A retry that fails keeps the previous answer
// (or the safe line if that one leaked); `isFatal` errors (user abort) rethrow.
async function runGuardedReply({
  generate,
  check,
  fixNote,
  safeReply,
  maxRegens = 1,
  isFatal = (err) => err?.name === 'AbortError' && !err?.stalled
} = {}) {
  // A check that throws or returns junk cannot vouch for the text: closed side (I3).
  const codesOf = (t) => {
    try {
      const c = check(t);
      return Array.isArray(c) ? c : ['leak_suspect'];
    } catch {
      return ['leak_suspect'];
    }
  };
  const seen = [];
  const note = (codes) => {
    for (const c of codes) if (!seen.includes(c)) seen.push(c);
  };
  let text = String((await generate(null)) ?? '');
  let codes = codesOf(text);
  note(codes);
  let regenerated = false;
  for (let i = 0; codes.length && i < Math.max(0, Number(maxRegens) || 0); i += 1) {
    let next;
    try {
      next = String((await generate(fixNote(codes))) ?? '');
    } catch (err) {
      if (isFatal(err)) throw err;
      break;
    }
    regenerated = true;
    text = next;
    codes = codesOf(text);
    note(codes);
  }
  const usedSafeLine = codes.includes('leak_suspect');
  // `codes`: everything seen across tries (telemetry); `finalCodes`: what is
  // still wrong in the text actually used ([] for the canned safe line).
  return {
    text: usedSafeLine ? String(safeReply() ?? '') : text,
    codes: seen,
    finalCodes: usedSafeLine ? [] : codes.slice(),
    regenerated,
    usedSafeLine
  };
}

// Real stores and model for streamAudienceTurn; tests pass fakes instead.
function defaultAudienceDeps({ peopleStore = null } = {}) {
  return {
    memoryStore,
    moodService,
    characterStore,
    peopleStore,
    telemetry,
    usageTracker,
    wellbeing: wellbeingStore.defaultStore(),
    fetchWeather: fetchWeatherSummary,
    reflections: (charId) => reflectionService.approvedForPrompt(reflectionService.defaultStore().read(charId)),
    router: defaultRouter,
    runSingleLlmStreamRequest,
    runWithRetryAndFallback,
    now: () => Date.now(),
    formatNow
  };
}

const capFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// Speaker id saved on the row: 'owner', a listed person present, else the
// primary guest or 'stranger' (an unsure guess never becomes the owner).
function audienceRowSpeaker(speaker, view, payload = {}) {
  const sp = typeof speaker === 'string' ? speaker.trim() : '';
  if (sp === 'owner') return 'owner';
  if (!sp && payload.inputSource === 'typed') return 'owner';
  const present = Array.isArray(view?.present) ? view.present : [];
  if (sp && !['guest', 'stranger', 'unknown'].includes(sp)) return present.includes(sp) ? sp : 'stranger';
  return view?.listener?.id || 'stranger';
}

// The retry gets the same prompt plus the fix note: never the bad reply, which
// may hold the blocked content.
function withFixNote(messages, note) {
  const out = messages.slice();
  const last = out[out.length - 1];
  if (!last || last.role !== 'user' || typeof last.content !== 'string') {
    out.push({ role: 'user', content: `(Nhắc của hệ thống, không đọc ra: ${note})` });
    return out;
  }
  out[out.length - 1] = { ...last, content: `${last.content}\n\n(Nhắc của hệ thống, không đọc ra: ${note})` };
  return out;
}

// Restricted turn (guest or shared): the owner's private memory goes through
// audienceGate, no tools, no partial deltas; the reply is checked by
// replyGuard before a single onDelta. The owner's mood, relationship and
// memory hints are left alone. `deps` makes it testable with a fake model.
async function streamAudienceTurn(
  { turnId, payload = {}, cfg = {}, signal, onDelta, trace = null, audience, guestSafety = null, speaker = null } = {},
  deps = defaultAudienceDeps()
) {
  const tr = (stageId, patch) => {
    try {
      trace?.stage(stageId, patch);
    } catch {
      // the trace window never breaks a turn
    }
  };
  tr('context', { state: 'running' });
  const memory = deps.memoryStore.loadMemory();
  const targetCharId = memory.characterId;
  const targetConvId = memory.conversationId;
  const nowInfo = deps.formatNow();
  const turnNow = deps.now();
  const badgePrefix = cfg.badgePrefix || 'Gatebox';
  const mode = audience?.mode === 'shared' ? 'shared' : 'guest';
  const rawPersonId = typeof audience?.personId === 'string' && audience.personId && audience.personId !== 'owner' && audience.personId !== 'stranger'
    ? audience.personId
    : null;
  const crisis = guestSafety?.crisis === true;
  const startedAt = deps.now();
  const result = (extra) => ({
    turnId,
    targetCharId,
    targetConvId,
    reply: '',
    messages: [],
    silent: false,
    emotion: 'neutral',
    badge: `${badgePrefix} · neutral`,
    newMemory: '',
    mood: null,
    isFarewell: false,
    crisis,
    supportCardNow: false,
    appraisal: null,
    appraisalPending: false,
    toolsUsed: [],
    attachedScreen: false,
    firstTokenMs: null,
    totalLlmMs: 0,
    usedFallback: false,
    fallbackFrom: '',
    fallbackTo: '',
    modelUsed: '',
    ...extra,
    audience: { mode, personId: rawPersonId, guardCodes: [], regenerated: false, usedSafeLine: false, ...(extra.audience || {}) }
  });

  const userText = String(payload.text || '').trim();
  // She never starts talking on her own while a guest listens (greeting, proactive).
  if (payload.isGreeting || payload.proactive || !userText) {
    tr('context', { state: 'done', summary: 'có người khác: Lym không tự nói' });
    return result({ silent: true });
  }
  if (!cfg.llmApiKey || !cfg.llmApiKey.trim()) {
    tr('context', { state: 'error', error: 'chưa nhập API key' });
    return result({ reply: 'Dạ em chưa nói được lúc này, cần nhập API key trong Cài đặt ạ.', noKey: true });
  }

  let people = null;
  try {
    people = deps.peopleStore?.load?.() || null;
  } catch {
    people = null; // unreadable list: every listener is a stranger (closed side)
  }
  people = people || { owner: { name: '', publicNotes: {} }, people: [], relations: [] };
  const ownerName = String(people.owner?.name || '');
  const mood = deps.moodService.getMood(targetCharId, cfg.personality);
  const selfMemory = deps.memoryStore.loadSelfMemoryForPrompt(targetCharId, userText);
  const view = buildAudienceView({
    audience,
    people,
    memory,
    selfMemory,
    reflections: deps.reflections(targetCharId),
    mood,
    sceneSummary: payload.sceneSummary || '',
    cfg,
    currentUserText: userText,
    charId: targetCharId
  });
  const weatherText = await deps.fetchWeather(cfg.weatherCity);
  const ctx = audienceContext.assembleAudienceContext({
    cfg,
    view,
    nowInfo,
    weatherText,
    currentUserText: userText,
    safetyBlock: crisis ? String(guestSafety.block || '') : '',
    ownerName
  });
  const rowSpeaker = audienceRowSpeaker(speaker, view, payload);
  const label = audienceContext.speakerLabel({ speaker: rowSpeaker }, { view, ownerName });
  // Screen attachments are ignored: the owner's screen is not shown to a guest.
  const messages = contextAssembler.buildTurnMessages({
    systemInstruction: ctx.systemInstruction,
    historyMessages: ctx.historyMessages,
    userContent: `[${nowInfo.time}] [${label}]: ${userText}`,
    personaCard: ctx.personaCard
  });
  const tools = turnToolSchemas(payload, cfg, { restricted: true });
  tr('context', {
    state: 'done',
    summary: `có người khác (${mode}) · lời gửi model dài ~${deps.usageTracker.estimateMessagesTokens(messages)} token · chặn ${view.blocked?.facts?.length || 0} fact`
  });

  // What the guard checks against (design 10.4).
  const listener = view.listener || { id: null, frame: 'stranger' };
  const guardFrame = mode === 'shared' ? 'partner' : audienceContext.guestFrameOf(listener);
  const guardAddress = mode === 'shared' ? { self: 'em', other: 'anh' } : audienceContext.addressOf(listener, guardFrame);
  const isFirstIntro = mode === 'guest' &&
    (listener.id ? !(Number(listener.state?.introducedAt) > 0) : !(Array.isArray(view.history) && view.history.length));
  const textOf = (x) => (typeof x?.text === 'string' ? x.text : '');
  const allowedText = [
    userText,
    view.ownerNotes,
    ...(view.facts?.aboutListener || []).map(textOf),
    ...(view.facts?.aboutOwner || []).map(textOf),
    ...(view.episodes || []).map((ep) => (typeof ep?.summary === 'string' ? ep.summary : '')),
    ...(view.selfItems || []).map(textOf),
    // Lines said in front of every listener this segment.
    ...(view.history || []).filter((m) => m?.role === 'user').map((m) => String(m.content || ''))
  ]
    .filter(Boolean)
    .join('\n');
  const blockedFacts = view.blocked?.facts || [];

  const baseUrl = (cfg.llmBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const modelName = (cfg.llmModel || 'google/gemini-2.5-flash').trim();
  const primaryTarget = { baseUrl, apiKey: cfg.llmApiKey, model: modelName, label: modelName };
  const fallbackTarget = resolveLlmFallbackTarget(cfg, baseUrl, modelName);
  tr('chat_model', { state: 'running', model: modelName, summary: shortModel(modelName) });

  let lastOutcome = null;
  let firstTokenMs = null;
  let lastParsed = null;
  let lastSilent = false;
  let calls = 0;
  const callModel = async (msgs) => {
    calls += 1;
    const outcome = await (deps.runWithRetryAndFallback || runWithRetryAndFallback)({
      moduleName: 'llm',
      primaryTarget,
      fallbackTarget,
      maxRetries: cfg.resilienceMaxRetries ?? 1,
      signal,
      router: deps.router,
      onEvent: (evt) => {
        if (evt.type === 'fallback') {
          deps.telemetry.recordEvent('llm', `Chuyển dự phòng LLM: ${evt.from} → ${evt.to} (${evt.error})`, 'warn');
          deps.usageTracker.recordFallback?.();
        }
      },
      execute: (target) =>
        deps.runSingleLlmStreamRequest({
          target,
          messages: msgs,
          tools,
          signal,
          startedAt,
          // Nothing reaches TTS before the guard has read the whole reply.
          onDelta: () => {},
          firstChunkTimeoutMs: fallbackTarget ? FIRST_CHUNK_MS : 0
        })
    });
    lastOutcome = outcome;
    const res = outcome?.value || {};
    if (firstTokenMs === null && Number.isFinite(res.firstTokenMs)) firstTokenMs = res.firstTokenMs;
    const content = String(res.content || '');
    deps.usageTracker.recordLlmUsage({
      inputTokens: Number(res.usage?.prompt_tokens) || deps.usageTracker.estimateMessagesTokens(msgs),
      outputTokens: Number(res.usage?.completion_tokens) || deps.usageTracker.estimateTokens(content),
      visionImages: 0
    });
    return content;
  };
  const generate = async (fix) => {
    const raw = await callModel(fix ? withFixNote(messages, fix) : messages);
    lastParsed = parseStreamingCompleteText(raw);
    // Same rule as Lym's own turns: [SILENT] or nothing real → she stays quiet.
    lastSilent = proactiveShouldStaySilent(lastParsed);
    return lastSilent ? '' : splitReplyMessages(lastParsed.reply).join('\n');
  };
  const guarded = await runGuardedReply({
    generate,
    check: (text) =>
      replyGuard.checkReply({
        reply: text,
        mode,
        person: listener,
        frame: guardFrame,
        address: guardAddress,
        blockedFacts,
        allowedText,
        isFirstIntro,
        crisis,
        stage: listener.state?.stage ?? 0
      }),
    fixNote: (codes) => replyGuard.fixNote(codes, guardAddress),
    safeReply: () => capFirst(replyGuard.safeReply(guardFrame, guardAddress)),
    maxRegens: 1,
    isFatal: (err) => isUserAborted(signal) || (err?.name === 'AbortError' && !err?.stalled)
  });

  const silent = !guarded.usedSafeLine && lastSilent;
  const finalReplyText = silent ? '' : guarded.text;
  const replyMessages = finalReplyText.split('\n').map((s) => s.trim()).filter(Boolean);
  const emotion = guarded.usedSafeLine ? 'neutral' : lastParsed?.emotion || 'neutral';
  try {
    tr('chat_model', {
      state: 'done',
      model: lastOutcome?.target?.model || modelName,
      summary: `${calls} lượt gọi · soát: ${guarded.codes.length ? guarded.codes.join(', ') : 'ổn'}${guarded.usedSafeLine ? ' · dùng câu an toàn' : ''}`
    });
    tr('split', { state: 'done', summary: silent ? 'Lym chọn im ([SILENT])' : `chia thành ${replyMessages.length} tin` });
  } catch {
    // trace only
  }
  if (!silent && onDelta) onDelta(`[emotion:${emotion}] ${replyMessages.join('\n')}`);

  // Rows carry who spoke and who was there (10.5). No memory hint is queued:
  // hints carry no speaker and would reach the owner's fact extraction.
  const present = Array.isArray(view.present) ? view.present.slice() : ['owner', 'stranger'];
  const rows = [{ role: 'user', content: userText, time: nowInfo.time, date: nowInfo.date, speaker: rowSpeaker, present }];
  if (!silent) {
    rows.push({ role: 'assistant', content: replyMessages.join('\n'), tools: [], time: nowInfo.time, date: nowInfo.date, present: present.slice() });
  }
  deps.memoryStore.appendMessages(rows, targetCharId, targetConvId);

  // Introduced only when the words she said really told them she is an AI:
  // not with the canned safe line, not when the kept reply still lacks it.
  const introduced = !silent && !guarded.usedSafeLine && !guarded.finalCodes.includes('no_ai_intro');
  if (introduced && mode === 'guest' && listener.id && isFirstIntro) {
    try {
      deps.peopleStore?.markIntroduced?.(listener.id, targetCharId);
    } catch {
      // the intro is asked again next time: harmless
    }
  }
  // Machine-use time still counts (safety pack); nothing else of his changes.
  try {
    deps.wellbeing?.recordTurn?.(turnNow);
  } catch {
    // never break the turn
  }
  // Codes and counts only: never a name or a line.
  deps.telemetry.recordEvent(
    'audience',
    `guard:${guarded.codes.length ? guarded.codes.join(',') : 'ok'} · ${mode}/${guardFrame} · sinh lại ${guarded.regenerated ? 1 : 0} · câu an toàn ${guarded.usedSafeLine ? 1 : 0} · im ${silent ? 1 : 0} · chặn ${blockedFacts.length} fact`,
    guarded.codes.length ? 'warn' : 'info'
  );
  if (crisis) deps.telemetry.recordEvent('audience', 'safety: crisis (khách)', 'warn');

  return result({
    reply: finalReplyText ? replyMessages.join('\n') : '',
    messages: replyMessages,
    silent,
    emotion,
    badge: `${badgePrefix} · ${emotion}`,
    firstTokenMs,
    totalLlmMs: deps.now() - startedAt,
    usedFallback: Boolean(lastOutcome?.usedFallback),
    fallbackFrom: lastOutcome?.fallbackFrom || '',
    fallbackTo: lastOutcome?.fallbackTo || '',
    modelUsed: lastOutcome?.target?.model || modelName,
    audience: {
      guardCodes: guarded.codes,
      regenerated: guarded.regenerated,
      usedSafeLine: guarded.usedSafeLine
    }
  });
}

// The last 6 rows for the screen-watch prompt; guests' rows labelled (final review I1).
function screenWatchHistory(recentMessages, speakerName = null) {
  const rows = Array.isArray(recentMessages) ? recentMessages : [];
  return contextAssembler.labelGuestRows(rows, speakerName)
    .slice(-6)
    .map((m) => ({
      role: m.role,
      content: m.role === 'user' ? `[${m.time}] ${m.content}` : m.content
    }));
}

// stillValid (2.2L): checked before the comment is saved; false drops it.
async function evaluateScreenWatch({ base64Img, sourceName, lastSceneSummary, mode, cfg, signal, stillValid = null, speakerName = null }) {
  const memory = memoryStore.loadMemory();
  const targetCharId = memory.characterId;
  const targetConvId = memory.conversationId;
  const nowInfo = formatNow();
  const name = cfg.characterName || 'Lym';
  const basePrompt = (
    cfg.systemPrompt ||
    PERSONALITY_PROMPTS[cfg.personality] ||
    PERSONALITY_PROMPTS.tsundere
  ).replace(/\{\{NAME\}\}/g, name);

  const modeHint =
    mode === 'active'
      ? 'Chế độ Cổ vũ Game năng nổ: hãy chủ động nhận xét, trêu chọc hoặc cổ vũ (should_speak=true) bằng 1-2 câu tiếng Việt ngắn gọn, tự nhiên về những gì đang diễn ra trên màn hình, trừ khi cảnh giống hệt lần trước chưa đổi gì.'
      : 'Chế độ Khi cần mới nói: chỉ lên tiếng (should_speak=true) hoặc hỏi (need_ask=true) khi thực sự có sự kiện đáng chú ý, lỗi rõ rệt, tình huống game gay cấn, hoặc cảnh mới hẳn đáng bình luận. Nếu anh vẫn đang đọc/gõ bình thường thì hãy giữ im lặng (should_speak=false).';

  const systemInstruction = [
    basePrompt,
    '',
    `[THỜI GIAN HIỆN TẠI]: ${nowInfo.full}`,
    lastSceneSummary ? `[CẢNH MÀN HÌNH LẦN TRƯỚC]: ${lastSceneSummary}` : '',
    `[CHẾ ĐỘ QUAN SÁT]: ${modeHint}`,
    '',
    '[QUY TẮC TRẢ VỀ JSON BẮT BUỘC]:',
    'Chỉ trả về đúng 1 JSON object hợp lệ (không bọc ```json) theo mẫu:',
    '{"should_speak":boolean,"need_ask":boolean,"urgency":"none|low|normal|high","scene_summary":"tóm tắt 1 câu ngắn cảnh đang thấy trên màn hình","emotion":"tsundere|teasing|excited|happy|angry|sad|shy|neutral","reply":"1-2 câu tiếng Việt tự nhiên nếu should_speak hoặc need_ask là true, ngược lại để chuỗi rỗng"}'
  ]
    .filter(Boolean)
    .join('\n');

  const recentSnippet = screenWatchHistory(memory.recentMessages, speakerName);

  const messages = [
    { role: 'system', content: systemInstruction },
    ...recentSnippet,
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `[${nowInfo.time}] Ảnh chụp màn hình hiện tại (${sourceName || 'Screen'}). Đánh giá xem em có nên lên tiếng lúc này không.`
        },
        {
          type: 'image_url',
          image_url: { url: `data:image/jpeg;base64,${base64Img}` }
        }
      ]
    }
  ];

  const baseUrl = (cfg.llmBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const modelName =
    cfg.visionUseSeparateModel && (cfg.visionModel || '').trim()
      ? cfg.visionModel.trim()
      : (cfg.llmModel || 'google/gemini-2.5-flash').trim();

  const primaryTarget = {
    baseUrl,
    apiKey: cfg.llmApiKey,
    model: modelName,
    label: modelName
  };
  const fallbackTarget = resolveLlmFallbackTarget(cfg, baseUrl, modelName);

  const outcome = await runWithRetryAndFallback({
    moduleName: 'vision',
    primaryTarget,
    fallbackTarget,
    maxRetries: cfg.resilienceMaxRetries ?? 1,
    signal,
    router: defaultRouter,
    onEvent: (evt) => {
      if (evt.type === 'retry') {
        telemetry.recordEvent(
          'vision',
          `Thử lại Vision lần ${evt.attempt}/${evt.maxRetries}: ${evt.error}`,
          'warn'
        );
      } else if (evt.type === 'fallback') {
        telemetry.recordEvent(
          'vision',
          `Chuyển dự phòng Vision: ${evt.from} → ${evt.to} (${evt.error})`,
          'warn'
        );
        usageTracker.recordFallback();
      }
    },
    execute: async (target) => {
      const endpoint = `${target.baseUrl}/chat/completions`;
      const requestBody = {
        model: target.model,
        messages,
        max_tokens: 512,
        ...requestTuning(target.model, target.baseUrl)
      };
      if (
        !target.baseUrl.includes('generativelanguage.googleapis.com') &&
        !/gemini-(3|4)/i.test(target.model)
      ) {
        requestBody.temperature = 0.7;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      const unlink = linkSignal(controller, signal);

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: buildRequestHeaders(target.baseUrl, target.apiKey),
          body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          const err = buildHttpError('Vision', response.status, errText, 200);
          throw err;
        }

        const data = await response.json();
        const rawContent = data?.choices?.[0]?.message?.content || '';
        return { rawContent, usage: data?.usage || null };
      } finally {
        clearTimeout(timer);
        unlink();
      }
    }
  });

  const { rawContent, usage } = outcome.value;
  usageTracker.recordLlmUsage({
    inputTokens: Number(usage?.prompt_tokens) || usageTracker.estimateMessagesTokens(messages),
    outputTokens: Number(usage?.completion_tokens) || usageTracker.estimateTokens(rawContent),
    visionImages: 1
  });

  const decision = mutedScreenDecision(parseVisionGatekeeperJson(rawContent, mode), stillValid);

  if ((decision.should_speak || decision.need_ask) && decision.reply) {
    memoryStore.appendMessages(
      [
        {
          role: 'user',
          content: `[Quan sát màn hình: ${decision.scene_summary || sourceName || 'Screen'}]`,
          time: nowInfo.time,
          date: nowInfo.date
        },
        {
          role: 'assistant',
          content: decision.reply,
          time: nowInfo.time,
          date: nowInfo.date
        }
      ],
      targetCharId,
      targetConvId
    );
  }

  return {
    ...decision,
    usedFallback: outcome.usedFallback,
    fallbackFrom: outcome.fallbackFrom || '',
    fallbackTo: outcome.fallbackTo || ''
  };
}

async function fetchLlmModels(payload = {}) {
  const baseUrl = (payload.baseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = (payload.apiKey || '').trim();
  if (!baseUrl) return { ok: false, error: 'Chưa có Base URL.' };
  if (!apiKey) return { ok: false, error: 'Hãy nhập API Key trước để tải danh sách model.' };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${txt.slice(0, 140)}` };
    }

    const json = await res.json();
    const rawList = Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.models)
        ? json.models
        : [];

    const models = rawList
      .map((m) => {
        const rawId = m.id || m.name || '';
        const cleanId = String(rawId).replace(/^models\//i, '').trim();
        if (!cleanId) return null;
        const displayName = m.displayName || m.name || cleanId;
        const desc = m.description ? String(m.description).slice(0, 90) : '';
        return {
          id: cleanId,
          name: String(displayName).replace(/^models\//i, ''),
          desc
        };
      })
      .filter(Boolean);

    return { ok: true, models };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function testLlmConnection(cfg = {}) {
  const baseUrl = (cfg.llmBaseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = (cfg.llmApiKey || '').trim();
  const model = (cfg.llmModel || '').trim();
  if (!baseUrl) return { ok: false, error: 'Chưa nhập LLM Base URL.' };
  if (!apiKey) return { ok: false, error: 'Chưa nhập LLM API Key.' };
  if (!model) return { ok: false, error: 'Chưa chọn tên Model.' };

  const startedAt = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: buildRequestHeaders(baseUrl, apiKey),
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Trả lời đúng 1 chữ: OK' }],
        max_tokens: 16,
        ...requestTuning(model, baseUrl)
      })
    });
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }
    const json = await res.json();
    const reply = json?.choices?.[0]?.message?.content || 'OK';
    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      message: `Kết nối thành công (${Date.now() - startedAt}ms): "${String(reply).trim().slice(0, 40)}"`
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function testLlmFallbackConnection(cfg = {}) {
  const fbModel = (cfg.llmFallbackModel || '').trim();
  const fbUrl = (cfg.llmFallbackBaseUrl || '').trim();
  if (!fbModel && !fbUrl) {
    return { ok: false, error: 'Chưa nhập Model hoặc Base URL dự phòng.' };
  }
  return testLlmConnection({
    llmBaseUrl: fbUrl || cfg.llmBaseUrl,
    llmApiKey: (cfg.llmFallbackApiKey || '').trim() || cfg.llmApiKey,
    llmModel: fbModel || cfg.llmModel
  });
}

// 10/12/2026: câu nói qua mic có thể bị nhận sai vài chữ ("chứ" thành "chú"):
// báo model hiểu theo ý. Chỉ trong lời gửi model; câu lưu vào lịch sử giữ nguyên.
function userLineContent({ time, text, inputSource } = {}) {
  const note = inputSource === 'voice' ? '(anh nói qua mic. Chữ nào lạc nghĩa so với câu trước là máy nghe nhầm: hiểu và trả lời theo ý đúng, không nhắc hay đùa về chữ đó. Kiểu nói ngọng cho vui như "hông", "iu" thì là anh cố ý: hiểu đúng ý, đùa theo cũng được) ' : '';
  return `[${time}] ${note}${text}`;
}

module.exports = {
  userLineContent,
  formatNow,
  fetchWeatherSummary,
  buildStreamingSystemInstruction,
  parseStreamingCompleteText,
  pseudoToolFamily,
  proactiveTurnInput,
  isSilentReply,
  proactiveShouldStaySilent,
  proactiveDropped,
  mutedScreenDecision,
  turnToolSchemas,
  parseVisionGatekeeperJson,
  streamChatTurn,
  streamAudienceTurn,
  runGuardedReply,
  canSkipFollowUpRound,
  actionGate,
  runSingleLlmStreamRequest,
  APPRAISAL_WAIT_MS,
  evaluateScreenWatch,
  screenWatchHistory,
  fetchLlmModels,
  testLlmConnection,
  testLlmFallbackConnection,
  runSingleLlmStreamRequest
};
