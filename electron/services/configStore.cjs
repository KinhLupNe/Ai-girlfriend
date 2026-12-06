const path = require('path');
const fs = require('fs');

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
    'Trả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
  ].join('\n'),
  sweet: [
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách ngọt ngào, dịu dàng, hay cổ vũ và quan tâm từng chút một.',
    'Luôn gọi người dùng là "anh", xưng "em".',
    'Giọng điệu ấm áp, dễ thương, hay động viên khi anh chơi game hoặc làm việc mệt.',
    'Trả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
  ].join('\n'),
  funny: [
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách lầy lội, hài hước, hợp cạ như đồng đội cày game lâu năm.',
    'Luôn gọi người dùng là "anh", xưng "em".',
    'Hay pha trò, bình luận mặn mà và bắt trend tự nhiên khi xem anh chơi game hoặc trò chuyện.',
    'Trả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
  ].join('\n')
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
  bargeInEnabled: true,
  bargeInHoldMs: 160,

  // TTS Provider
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
  minimaxPitch: 0,
  edgeVoice: 'vi-VN-HoaiMyNeural',
  edgePitch: '+8Hz',
  edgeRate: '+5%',

  // Smart Screen Watch / Vision
  visionMode: 'smart',
  visionSourceId: '',
  visionSourceName: '',
  visionIntervalSec: 20,
  visionDiffThreshold: 6,
  visionCooldownSec: 50,
  visionUseSeparateModel: false,
  visionModel: '',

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

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function normalizeConfig(raw = {}) {
  const merged = { ...DEFAULT_CONFIG, ...raw };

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
  merged.bargeInEnabled = Boolean(merged.bargeInEnabled);
  merged.visionUseSeparateModel = Boolean(merged.visionUseSeparateModel);
  merged.ttsAutoFallback = Boolean(merged.ttsAutoFallback);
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

  if (!['gemini', 'groq', 'openai', 'custom', 'webspeech'].includes(merged.sttProvider)) {
    merged.sttProvider = 'groq';
  }
  if (!['off', 'ptt', 'vad'].includes(merged.micMode)) {
    merged.micMode = 'vad';
  }
  if (!['ondemand', 'smart', 'active'].includes(merged.visionMode)) {
    merged.visionMode = 'smart';
  }

  merged.minimaxVoiceAliases =
    merged.minimaxVoiceAliases && typeof merged.minimaxVoiceAliases === 'object'
      ? merged.minimaxVoiceAliases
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
  DEFAULT_CONFIG,
  clampNum,
  clampWindowSize,
  ensureDataDir,
  normalizeConfig,
  loadConfig,
  saveConfigFile
};
