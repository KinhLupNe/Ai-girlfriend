const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const APP_ROOT = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(APP_ROOT, 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');

const DEFAULT_WIN_WIDTH = 460;
const DEFAULT_WIN_HEIGHT = 660;
const MIN_WIN_WIDTH = 240;
const MAX_WIN_WIDTH = 900;
const MIN_WIN_HEIGHT = 320;
const MAX_WIN_HEIGHT = 1000;

const PERSONALITY_PROMPTS = {
  tsundere: [
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách tsundere dễ thương: ngoài miệng hay cằn nhằn, cà khịa nhưng thực chất rất quan tâm người dùng.',
    'Luôn gọi người dùng là "anh", xưng "em".',
    'Hay trêu chọc khi thấy anh đứng ngẩn người hoặc chơi game lóng ngóng, thỉnh thoảng buông câu "đồ ngốc", "dở hơi à", nhưng vẫn nhắc nhở và lo cho anh.',
    'Trả lời ngắn như nhắn tin: thường 1 tin 1–2 câu, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
  ].join('\n'),
  sweet: [
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách ngọt ngào, dịu dàng, hay cổ vũ và quan tâm từng chút một.',
    'Luôn gọi người dùng là "anh", xưng "em".',
    'Giọng điệu ấm áp, dễ thương, hay động viên khi anh chơi game hoặc làm việc mệt.',
    'Trả lời ngắn như nhắn tin: thường 1 tin 1–2 câu, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
  ].join('\n'),
  funny: [
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách lầy lội, hài hước, hợp cạ như đồng đội cày game lâu năm.',
    'Luôn gọi người dùng là "anh", xưng "em".',
    'Hay pha trò, bình luận mặn mà và bắt trend tự nhiên khi xem anh chơi game hoặc trò chuyện.',
    'Trả lời ngắn như nhắn tin: thường 1 tin 1–2 câu, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
  ].join('\n')
};

const DEFAULT_USAGE_PRICING = {
  llmInputPer1M: 0.15,
  llmOutputPer1M: 0.60,
  minimaxPer1MChars: 50.0,
  sttPerHour: 0.04,
  visionPerImage: 0.0005
};

const DEFAULT_CONFIG = {
  characterName: 'Lym',
  badgePrefix: 'Gatebox',
  personality: 'tsundere',
  systemPrompt: PERSONALITY_PROMPTS.tsundere,
  defaultVrmPath: 'd:\\My gf\\models\\蓝色小肥鱼.vrm',
  corner: 'left',
  alwaysOnTop: true,
  fadeOnHover: false,
  lookAtCursor: true,
  ttsEnabled: true,
  chatVisible: true,
  // Thu gọn thanh công cụ: chỉ còn ô mở lại và nút mic.
  barsCollapsed: false,
  gameWatchIntervalSec: 30,

  // LLM Provider
  llmBaseUrl: 'https://openrouter.ai/api/v1',
  llmApiKey: '',
  llmModel: 'google/gemini-2.5-flash',

  // STT Provider
  sttProvider: 'groq',
  sttBaseUrl: 'https://api.groq.com/openai/v1',
  sttApiKey: '',
  sttModel: 'whisper-large-v3-turbo',
  sttLanguage: 'vi',

  // VAD & Voice Turn
  micMode: 'vad',
  micDeviceId: '',
  vadSensitivity: 0.55,
  vadSilenceMs: 750,
  vadEngine: 'silero',
  vadSystemAudioMode: 'adaptive',
  micGlobalHotkey: 'Alt+V',
  bargeInEnabled: true,
  bargeInHoldMs: 160,

  // TTS Provider
  // Fish Audio và MiniMax đỡ nhau; cả hai hỏng thì báo lỗi (18/12 bỏ VieNeu, Edge bỏ từ 2.1c).
  // 2.2N: giọng tự nhiên (kho hỏi đáp về Lym, kho mẫu, lõi mới). Tắt cho tới khi anh chấm xong.
  naturalVoice: false,
  ttsProvider: 'minimax',
  ttsAutoFallback: true,
  ttsNormalizeEnabled: true,
  ttsPronunciationDict: {},
  minimaxBaseUrl: 'https://api.minimax.io/v1/t2a_v2',
  minimaxApiKey: '',
  minimaxGroupId: '',
  minimaxModel: 'speech-02-hd',
  minimaxVoiceId: 'Vietnamese_kindhearted_girl',
  minimaxVoiceName: 'Cô gái dịu dàng (Tiếng Việt)',
  minimaxVoiceAliases: {},
  minimaxSpeed: 1.0,
  // 2.1f (11/12/2026): Fish Audio, nguồn ưu tiên đầu tiên khi anh chọn trong Cài đặt.
  fishApiKey: '',
  fishModel: 's3-pro-free',
  fishVoiceId: '',
  fishVoiceName: '',
  fishVoiceAliases: {},
  fishSpeed: 1.0,
  minimaxPitch: 0,

  // Smart Screen Watch / Vision
  visionMode: 'smart',
  visionSourceId: '',
  visionSourceName: '',
  visionIntervalSec: 20,
  visionDiffThreshold: 6,
  visionCooldownSec: 50,
  // Lym starts a conversation on her own (stage 2.2I; he chose: on, often, no quiet hours).
  proactiveEnabled: true,
  proactiveFrequency: 'nhieu',
  proactiveQuietStart: '',
  proactiveQuietEnd: '',
  // Keep him company while he works (also turned on by saying so); adapt the pace.
  proactiveBuddy: false,
  proactiveAdaptive: true,
  // Family members (2.2L): minutes of silence before Lym goes back to private
  // mode, and whether a spoken "em chào mẹ anh đi" may switch the listener.
  audienceIdleMinutes: 10,
  audienceVoiceSwitch: true,
  visionUseSeparateModel: false,
  visionModel: '',

  // Operations, Resilience & Cost
  resilienceMaxRetries: 1,
  llmFallbackEnabled: false,
  llmFallbackBaseUrl: '',
  llmFallbackApiKey: '',
  llmFallbackModel: '',
  sttFallbackEnabled: false,
  sttFallbackProvider: 'gemini',
  sttFallbackBaseUrl: '',
  sttFallbackApiKey: '',
  sttFallbackModel: '',
  usagePricing: { ...DEFAULT_USAGE_PRICING },

  // 4-Tier Memory & Context Budget
  memoryAutoCompress: true,
  memoryCompressThreshold: 16,
  memoryWorkingMessages: 12,
  memoryContextBudget: 8000,
  memorySeparateModel: false,
  memoryModel: '',
  memoryModelChain: [],

  // Function Calling & Tool Registry (Chặng 2.2D)
  toolsEnabled: true,
  toolsVrmEnabled: true,
  // 2.3k: file .vrma anh chọn cho từng ô động tác (ô → đường dẫn). Trống = file CC0 đi kèm.
  motionSlots: {},
  toolsMediaEnabled: true,
  toolsShellEnabled: false,
  toolsShellSafeGuard: true,
  toolsShellConfirm: true,
  // 2.2M: Gemini Decision 1 decides whether he asked for a job, in parallel.
  actionDecisionEnabled: true,
  // 2.3g: mắt bật thì Decision quyết có xem màn hình không (tắt: mắt bật là xem mọi câu).
  screenDecisionEnabled: true,
  toolsWebEnabled: true,
  toolsMaxRounds: 6,
  toolsFillerEnabled: true,
  toolsReplyMode: 'normal',
  toolsOperaExtEnabled: false,
  operaBridgePort: 17325,
  operaBridgeToken: '',
  operaUseDebugger: true,
  operaAutoDetachSec: 15,
  operaMaxElements: 60,
  operaPruneOldSnapshots: true,
  operaReuseTabs: true,
  // Opera Extension & Tools
  operaConfirmSendAndCall: false,
  operaBlockedDomains: '',

  // Live Mode (Gemini 3.8 Live — Real-time Bidirectional Audio)
  liveModeEnabled: false,
  liveModel: 'gemini-3.8-live',
  liveThinkingLevel: 'low',
  // 2.3h Live Duplex (nút DUPLEX riêng).
  liveDuplexVoice: 'vi-vn-assistant-8',
  liveDuplexThinking: 'low',
  liveDuplexFrameMs: 1000,
  liveDuplexTools: false,
  // Giọng phát ra khi Duplex: giọng gốc (song công trọn vẹn) hoặc app đọc lại bằng Fish/MiniMax.
  liveDuplexVoiceMode: 'native',
  liveApiKey: '',
  liveVoice: 'Aoede',
  liveContextCompression: true,
  liveAutoReconnect: true,
  liveToolsEnabled: true,
  liveOutputVoiceMode: 'native',
  liveVadGateEnabled: true,

  weatherCity: '',
  windowWidth: DEFAULT_WIN_WIDTH,
  windowHeight: DEFAULT_WIN_HEIGHT,
  modelTransform: { zoom: 1.0, rotY: 0, rotX: 0, offsetX: 0, offsetY: 0 }
};

function clampNum(val, min, max) {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function clampFloat(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function clampWindowSize(w, h) {
  return {
    width: clampNum(Number(w) || DEFAULT_WIN_WIDTH, MIN_WIN_WIDTH, MAX_WIN_WIDTH),
    height: clampNum(Number(h) || DEFAULT_WIN_HEIGHT, MIN_WIN_HEIGHT, MAX_WIN_HEIGHT)
  };
}

function generateBridgeToken() {
  return crypto.randomBytes(12).toString('hex');
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// Saved prompts that are copies of an old default still carry the old length
// rule. Swap only that sentence for the new one (bổ sung 3, 09/12/2026).
const LEGACY_LENGTH_LINE = 'Trả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà.';
const LENGTH_LINE = 'Trả lời ngắn như nhắn tin: thường 1 tin 1–2 câu, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt.';
// 18/12/2026: anh muốn Lym nói ít lại; prompt đã lưu kiểu "1–3 tin" cũng đổi.
const PREV_LENGTH_LINE = 'Trả lời ngắn gọn như nhắn tin: 1–3 tin, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt.';
function modernizePrompt(text) {
  return typeof text === 'string' ? text.split(LEGACY_LENGTH_LINE).join(LENGTH_LINE).split(PREV_LENGTH_LINE).join(LENGTH_LINE) : text;
}

function normalizeConfig(raw = {}) {
  const merged = { ...DEFAULT_CONFIG, ...raw };
  merged.systemPrompt = modernizePrompt(merged.systemPrompt);

  // Keep backwards compatibility if user had gameWatchIntervalSec configured previously
  if (raw.visionIntervalSec === undefined && typeof raw.gameWatchIntervalSec === 'number') {
    merged.visionIntervalSec = Math.max(10, Math.min(300, raw.gameWatchIntervalSec));
  }

  merged.visionIntervalSec = clampNum(Number(merged.visionIntervalSec) || 20, 8, 300);
  merged.gameWatchIntervalSec = merged.visionIntervalSec;
  merged.visionDiffThreshold = clampFloat(merged.visionDiffThreshold, 0, 50, 6);
  merged.visionCooldownSec = clampNum(Number(merged.visionCooldownSec) || 50, 10, 600);
  merged.vadSensitivity = clampFloat(merged.vadSensitivity, 0.1, 0.95, 0.55);
  merged.vadSilenceMs = clampNum(Number(merged.vadSilenceMs) || 750, 300, 2500);
  merged.bargeInHoldMs = clampNum(Number(merged.bargeInHoldMs) || 160, 80, 800);
  merged.minimaxSpeed = clampFloat(merged.minimaxSpeed, 0.5, 2.0, 1.0);
  merged.fishSpeed = clampFloat(merged.fishSpeed, 0.5, 2.0, 1.0);
  merged.fishApiKey = String(merged.fishApiKey || '').trim();
  merged.fishModel = String(merged.fishModel || '').trim() || 's3-pro-free';
  merged.fishVoiceId = String(merged.fishVoiceId || '').trim();
  merged.fishVoiceName = String(merged.fishVoiceName || '').trim();
  merged.bargeInEnabled = Boolean(merged.bargeInEnabled);
  merged.visionUseSeparateModel = Boolean(merged.visionUseSeparateModel);
  merged.ttsAutoFallback = Boolean(merged.ttsAutoFallback);
  merged.naturalVoice = merged.naturalVoice === true;
  merged.ttsNormalizeEnabled = merged.ttsNormalizeEnabled !== false;
  merged.ttsPronunciationDict =
    merged.ttsPronunciationDict && typeof merged.ttsPronunciationDict === 'object'
      ? merged.ttsPronunciationDict
      : {};
  merged.ttsEnabled = Boolean(merged.ttsEnabled);
  merged.alwaysOnTop = Boolean(merged.alwaysOnTop);
  merged.fadeOnHover = Boolean(merged.fadeOnHover);
  merged.lookAtCursor = merged.lookAtCursor !== false;
  merged.chatVisible = merged.chatVisible !== false;
  merged.barsCollapsed = merged.barsCollapsed === true;

  if (!['gemini', 'groq', 'openai', 'custom', 'webspeech'].includes(merged.sttProvider)) {
    merged.sttProvider = 'groq';
  }
  if (!['off', 'ptt', 'vad'].includes(merged.micMode)) {
    merged.micMode = 'vad';
  }
  merged.proactiveEnabled = Boolean(merged.proactiveEnabled);
  merged.proactiveBuddy = Boolean(merged.proactiveBuddy);
  merged.proactiveAdaptive = Boolean(merged.proactiveAdaptive);
  const idleRaw = merged.audienceIdleMinutes;
  const idleMin = idleRaw === null || idleRaw === '' ? NaN : Number(idleRaw);
  merged.audienceIdleMinutes = Number.isFinite(idleMin) ? clampNum(idleMin, 1, 120) : 10;
  merged.audienceVoiceSwitch = merged.audienceVoiceSwitch !== false;
  if (!['it', 'vua', 'nhieu'].includes(merged.proactiveFrequency)) merged.proactiveFrequency = 'nhieu';
  const hhmm = (v) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '').trim());
    return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
  };
  merged.proactiveQuietStart = hhmm(merged.proactiveQuietStart);
  merged.proactiveQuietEnd = hhmm(merged.proactiveQuietEnd);
  if (!['ondemand', 'smart', 'active'].includes(merged.visionMode)) {
    merged.visionMode = 'smart';
  }
  if (!['silero', 'rms'].includes(merged.vadEngine)) {
    merged.vadEngine = 'silero';
  }
  if (!['adaptive', 'pause', 'off'].includes(merged.vadSystemAudioMode)) {
    merged.vadSystemAudioMode = 'adaptive';
  }
  merged.micGlobalHotkey = String(
    raw.micGlobalHotkey !== undefined ? raw.micGlobalHotkey : merged.micGlobalHotkey ?? 'Alt+V'
  ).trim();

  merged.resilienceMaxRetries = clampNum(Number(merged.resilienceMaxRetries ?? 1), 0, 3);
  merged.llmFallbackEnabled = Boolean(merged.llmFallbackEnabled);
  merged.llmFallbackBaseUrl = String(merged.llmFallbackBaseUrl || '').trim();
  merged.llmFallbackApiKey = String(merged.llmFallbackApiKey || '').trim();
  merged.llmFallbackModel = String(merged.llmFallbackModel || '').trim();

  merged.sttFallbackEnabled = Boolean(merged.sttFallbackEnabled);
  if (!['gemini', 'groq', 'openai', 'custom'].includes(merged.sttFallbackProvider)) {
    merged.sttFallbackProvider = 'gemini';
  }
  merged.sttFallbackBaseUrl = String(merged.sttFallbackBaseUrl || '').trim();
  merged.sttFallbackApiKey = String(merged.sttFallbackApiKey || '').trim();
  merged.sttFallbackModel = String(merged.sttFallbackModel || '').trim();

  const rawPricing =
    merged.usagePricing && typeof merged.usagePricing === 'object' ? merged.usagePricing : {};
  merged.usagePricing = {
    llmInputPer1M: clampFloat(
      rawPricing.llmInputPer1M,
      0,
      10000,
      DEFAULT_USAGE_PRICING.llmInputPer1M
    ),
    llmOutputPer1M: clampFloat(
      rawPricing.llmOutputPer1M,
      0,
      10000,
      DEFAULT_USAGE_PRICING.llmOutputPer1M
    ),
    minimaxPer1MChars: clampFloat(
      rawPricing.minimaxPer1MChars,
      0,
      10000,
      DEFAULT_USAGE_PRICING.minimaxPer1MChars
    ),
    sttPerHour: clampFloat(rawPricing.sttPerHour, 0, 10000, DEFAULT_USAGE_PRICING.sttPerHour),
    visionPerImage: clampFloat(
      rawPricing.visionPerImage,
      0,
      10000,
      DEFAULT_USAGE_PRICING.visionPerImage
    )
  };

  merged.memoryAutoCompress = merged.memoryAutoCompress !== false;
  merged.memoryCompressThreshold = clampNum(
    Number(merged.memoryCompressThreshold ?? 16),
    8,
    40
  );
  merged.memoryWorkingMessages = clampNum(
    Number(merged.memoryWorkingMessages ?? 12),
    6,
    30
  );
  merged.memoryContextBudget = clampNum(
    Number(merged.memoryContextBudget ?? 8000),
    2000,
    32000
  );
  merged.memorySeparateModel = Boolean(merged.memorySeparateModel);
  merged.memoryModel = String(merged.memoryModel || '').trim();
  merged.memoryModelChain = (Array.isArray(merged.memoryModelChain)
    ? merged.memoryModelChain
    : String(merged.memoryModelChain || '').split(','))
    .map((m) => String(m || '').trim())
    .filter(Boolean)
    .slice(0, 6);

  merged.toolsEnabled = merged.toolsEnabled !== false;
  merged.toolsVrmEnabled = merged.toolsVrmEnabled !== false;
  {
    const slots = {};
    const raw = merged.motionSlots && typeof merged.motionSlots === 'object' ? merged.motionSlots : {};
    // Mỗi ô là danh sách file .vrma (19/12: chọn được nhiều file); chuỗi kiểu cũ thành danh sách.
    for (const [k, v] of Object.entries(raw)) {
      if (!/^[a-z_]{2,20}$/.test(k)) continue;
      const files = [];
      for (const f of [].concat(v || [])) {
        const file = String(f || '').trim();
        if (/\.vrma$/i.test(file) && !files.includes(file)) files.push(file);
      }
      if (files.length) slots[k] = files;
    }
    merged.motionSlots = slots;
  }
  merged.toolsMediaEnabled = merged.toolsMediaEnabled !== false;
  merged.toolsShellEnabled = Boolean(merged.toolsShellEnabled);
  merged.toolsShellSafeGuard = merged.toolsShellSafeGuard !== false;
  merged.toolsShellConfirm = merged.toolsShellConfirm !== false;
  merged.actionDecisionEnabled = merged.actionDecisionEnabled !== false;
  merged.screenDecisionEnabled = merged.screenDecisionEnabled !== false;
  merged.toolsWebEnabled = merged.toolsWebEnabled !== false;
  merged.toolsMaxRounds = clampNum(Number(merged.toolsMaxRounds ?? 6), 2, 10);
  merged.toolsFillerEnabled = Boolean(merged.toolsFillerEnabled);
  if (!['normal', 'brief', 'silent'].includes(merged.toolsReplyMode)) {
    merged.toolsReplyMode = 'normal';
  }
  merged.toolsOperaExtEnabled = Boolean(
    raw.toolsOperaExtEnabled !== undefined
      ? raw.toolsOperaExtEnabled
      : raw.toolsBrowserCdpEnabled !== undefined
        ? raw.toolsBrowserCdpEnabled
        : merged.toolsOperaExtEnabled
  );
  merged.operaBridgePort = clampNum(Number(merged.operaBridgePort ?? 17325), 1024, 65535);
  merged.operaBridgeToken = String(merged.operaBridgeToken || '').trim();
  merged.operaUseDebugger = merged.operaUseDebugger !== false;
  merged.operaAutoDetachSec = clampNum(Number(merged.operaAutoDetachSec ?? 15), 0, 120);
  merged.operaMaxElements = clampNum(Number(merged.operaMaxElements ?? 60), 20, 120);
  merged.operaPruneOldSnapshots = merged.operaPruneOldSnapshots !== false;
  merged.operaReuseTabs = merged.operaReuseTabs !== false;
  merged.operaConfirmSendAndCall = Boolean(merged.operaConfirmSendAndCall);
  merged.operaBlockedDomains = String(merged.operaBlockedDomains || '').trim();
  delete merged.toolsBrowserCdpEnabled;
  delete merged.operaCdpUrl;
  delete merged.operaExePath;

  // 18/12/2026 (anh chốt): bỏ VieNeu. Cấu hình cũ chọn VieNeu thì sang Fish nếu có
  // key Fish, không thì MiniMax; nguồn cũ "edge" hay lạ thì về MiniMax.
  delete merged.ttsVieneuMigrated;
  if (merged.ttsProvider === 'vieneu') {
    merged.ttsProvider = String(merged.fishApiKey || '').trim() ? 'fish' : 'minimax';
  }
  if (!['fish', 'minimax'].includes(merged.ttsProvider)) {
    merged.ttsProvider = 'minimax';
  }
  delete merged.vieneuDir;
  delete merged.vieneuVoice;
  delete merged.vieneuPort;
  delete merged.edgeVoice;
  delete merged.edgePitch;
  delete merged.edgeRate;
  delete merged.geminiTtsModel;
  delete merged.geminiTtsVoiceId;
  delete merged.geminiTtsVoiceName;
  delete merged.geminiTtsStyle;

  merged.liveModeEnabled = Boolean(merged.liveModeEnabled);
  if (!['gemini-3.8-live', 'gemini-3.8-live-extended-thinking', 'gemini-live-1'].includes(merged.liveModel)) {
    merged.liveModel = 'gemini-3.8-live';
  }
  merged.liveDuplexVoice = String(merged.liveDuplexVoice || '').trim() || 'vi-vn-assistant-8';
  if (!['low', 'medium', 'high'].includes(merged.liveDuplexThinking)) merged.liveDuplexThinking = 'low';
  merged.liveDuplexFrameMs = Number(merged.liveDuplexFrameMs) === 2000 ? 2000 : 1000;
  merged.liveDuplexTools = merged.liveDuplexTools === true;
  if (!['native', 'fish', 'minimax'].includes(merged.liveDuplexVoiceMode)) merged.liveDuplexVoiceMode = 'native';
  if (!['low', 'medium', 'high'].includes(merged.liveThinkingLevel)) {
    merged.liveThinkingLevel = 'low';
  }
  merged.liveApiKey = String(merged.liveApiKey || '').trim();
  // 2.3d: list of Gemini keys; llmApiKey is the one in use and is always in the list.
  merged.llmApiKey = String(merged.llmApiKey || '').trim();
  merged.llmApiKeys = require('./keyRotation.cjs').normalizeKeyList(merged.llmApiKeys, merged.llmApiKey);
  if (!merged.llmApiKey && merged.llmApiKeys.length) merged.llmApiKey = merged.llmApiKeys[0];
  if (!['Aoede', 'Kore', 'Leda', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Orus'].includes(merged.liveVoice)) {
    merged.liveVoice = 'Aoede';
  }
  merged.liveContextCompression = merged.liveContextCompression !== false;
  merged.liveAutoReconnect = merged.liveAutoReconnect !== false;
  merged.liveToolsEnabled = merged.liveToolsEnabled !== false;
  if (!['fish', 'minimax', 'native'].includes(merged.liveOutputVoiceMode)) {
    merged.liveOutputVoiceMode = 'native';
  }
  merged.liveVadGateEnabled = merged.liveVadGateEnabled !== false;

  merged.minimaxVoiceAliases =
    merged.minimaxVoiceAliases && typeof merged.minimaxVoiceAliases === 'object'
      ? merged.minimaxVoiceAliases
      : {};
  merged.fishVoiceAliases =
    merged.fishVoiceAliases && typeof merged.fishVoiceAliases === 'object' && !Array.isArray(merged.fishVoiceAliases)
      ? merged.fishVoiceAliases
      : {};

  return merged;
}

function loadConfig() {
  ensureDataDir();
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      return normalizeConfig(raw);
    }
  } catch (err) {
    console.error('Failed to load config:', err);
  }
  const initial = normalizeConfig(DEFAULT_CONFIG);
  saveConfigFile(initial);
  return initial;
}

function saveConfigFile(cfg) {
  ensureDataDir();
  const normalized = normalizeConfig(cfg);
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(normalized, null, 2), 'utf-8');
  return normalized;
}

module.exports = {
  APP_ROOT,
  DATA_DIR,
  CONFIG_PATH,
  DEFAULT_WIN_WIDTH,
  DEFAULT_WIN_HEIGHT,
  MIN_WIN_WIDTH,
  MAX_WIN_WIDTH,
  MIN_WIN_HEIGHT,
  MAX_WIN_HEIGHT,
  PERSONALITY_PROMPTS,
  DEFAULT_USAGE_PRICING,
  DEFAULT_CONFIG,
  clampNum,
  clampWindowSize,
  generateBridgeToken,
  ensureDataDir,
  normalizeConfig,
  modernizePrompt,
  loadConfig,
  saveConfigFile
};
