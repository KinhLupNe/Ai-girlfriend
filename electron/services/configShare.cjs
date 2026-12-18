// Chia sẻ cấu hình (2.3i): đóng gói cấu hình + tính cách nhân vật thành một file JSON
// để đưa máy khác. Có API key. Không bao giờ có ký ức, chat, người thân, tâm trạng
// (chúng ở file khác trong data/, module này không đọc tới).
// Hàm thuần: không đọc/ghi file, để test được.

const FORMAT = 'yuiism-share';
// File xuất trước khi đổi tên dự án thành Yuiism (18/12/2026) vẫn nhập được.
const LEGACY_FORMATS = ['lym-share'];
const isShareFormat = (f) => f === FORMAT || LEGACY_FORMATS.includes(f);
const VERSION = 1;

// Khoá chỉ đúng trên máy người xuất: không đưa vào file, và khi nhập thì giữ của người nhận.
const MACHINE_KEYS = [
  'defaultVrmPath',
  'micDeviceId',
  'visionSourceId',
  'visionSourceName',
  'windowWidth',
  'windowHeight',
  'modelTransform',
  'activeCharacterId',
  'activeCharacterAvatar',
  'activeCharacterVoiceOverride',
  'operaBridgeToken',
  'operaBridgePort',
  'chatVisible',
  'barsCollapsed',
  // 2.3k: đường dẫn file động tác trên máy anh (file VRoid, bài nhảy không được phân phối lại).
  'motionSlots',
  // Thói quen riêng của người dùng máy này (rà soát 2.3i): không áp lên máy người nhận.
  'weatherCity',
  'micGlobalHotkey',
  'alwaysOnTop',
  'corner'
];

// Công tắc an toàn (rà soát 2.3i): file chia sẻ không được bật lệnh máy tính hay bỏ hỏi
// xác nhận trên máy người nhận. Không xuất, và khi nhập luôn giữ của người nhận.
const SAFETY_KEYS = [
  'toolsShellEnabled',
  'toolsShellConfirm',
  'toolsShellSafeGuard',
  'toolsOperaExtEnabled',
  'operaConfirmSendAndCall',
  'operaBlockedDomains'
];

const LOCAL_KEYS = [...MACHINE_KEYS, ...SAFETY_KEYS];

// Địa chỉ dịch vụ: khác mặc định thì nêu trong hộp xác nhận, vì mọi câu chat sẽ gửi tới đó.
const ENDPOINT_LABELS = [
  ['llmBaseUrl', 'Model chat'],
  ['llmFallbackBaseUrl', 'Model dự phòng'],
  ['sttBaseUrl', 'Nhận giọng nói'],
  ['sttFallbackBaseUrl', 'Nhận giọng nói dự phòng'],
  ['minimaxBaseUrl', 'MiniMax']
];

// Phòng hờ: tên trường dữ liệu cá nhân, không bao giờ đưa đi dù lỡ nằm trong cấu hình.
const PERSONAL_KEYS = ['memory', 'facts', 'episodes', 'insights', 'selfMemory', 'conversations', 'mood', 'people'];

// Trường hồ sơ nhân vật được đưa đi (tính cách và giọng). Không có id, đường dẫn, lịch sử.
const CHARACTER_KEYS = [
  'name',
  'badgePrefix',
  'avatar',
  'personality',
  'systemPrompt',
  'voiceOverride',
  'ttsProvider',
  'minimaxVoiceId',
  'minimaxVoiceName',
  'minimaxSpeed',
  'fishVoiceId',
  'fishVoiceName',
  'expressionOpenness',
  'expressionTeasing'
];

const KEY_LABELS = [
  ['llmApiKey', 'Gemini (chat)'],
  ['llmApiKeys', 'Danh sách key Gemini'],
  ['llmFallbackApiKey', 'Model dự phòng'],
  ['sttApiKey', 'Nhận giọng nói'],
  ['sttFallbackApiKey', 'Nhận giọng nói dự phòng'],
  ['minimaxApiKey', 'MiniMax'],
  ['fishApiKey', 'Fish Audio'],
  ['liveApiKey', 'Live']
];

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function withoutMachineKeys(cfg) {
  const out = {};
  for (const [k, v] of Object.entries(cfg || {})) {
    if (!LOCAL_KEYS.includes(k) && !PERSONAL_KEYS.includes(k)) out[k] = v;
  }
  return out;
}

function pickCharacter(profile) {
  if (!isPlainObject(profile)) return null;
  const out = {};
  for (const k of CHARACTER_KEYS) {
    if (profile[k] === undefined) continue;
    // Avatar là đường dẫn trên máy thì vô dụng ở máy khác; chỉ giữ ảnh nhúng.
    if (k === 'avatar' && !String(profile[k]).startsWith('data:')) continue;
    out[k] = profile[k];
  }
  return out;
}

function buildShareFile(config, characterProfile, now = Date.now()) {
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date(now).toISOString(),
    config: withoutMachineKeys(config),
    character: pickCharacter(characterProfile)
  };
}

// Nhận cả file chia sẻ mới lẫn config.json kiểu cũ (nút Xuất trước 2.3i).
function readShareConfig(file) {
  if (!isPlainObject(file)) throw new Error('Đây không phải file cấu hình Lym.');
  if (file.format === undefined) {
    // config.json cũ: có vài khoá quen thuộc thì nhận.
    if ('llmModel' in file || 'llmApiKey' in file || 'ttsProvider' in file) return file;
    throw new Error('Đây không phải file cấu hình Lym.');
  }
  if (!isShareFormat(file.format)) throw new Error('Đây không phải file cấu hình Lym.');
  if (file.version !== VERSION) {
    throw new Error(`File cấu hình phiên bản ${file.version}, bản app này chỉ đọc được phiên bản ${VERSION}.`);
  }
  if (!isPlainObject(file.config)) throw new Error('File cấu hình bị hỏng (thiếu phần cấu hình).');
  return file.config;
}

function applyShareFile(currentConfig, file) {
  const incoming = withoutMachineKeys(readShareConfig(file));
  const out = { ...withoutMachineKeys(currentConfig), ...incoming };
  for (const k of LOCAL_KEYS) {
    if (currentConfig && currentConfig[k] !== undefined) out[k] = currentConfig[k];
  }
  return out;
}

function characterFromShare(file) {
  if (!isPlainObject(file) || !isShareFormat(file.format)) return null;
  const c = pickCharacter(file.character);
  return c && c.name ? c : null;
}

function hasValue(v) {
  if (Array.isArray(v)) return v.some((x) => String(x || '').trim());
  return !!String(v || '').trim();
}

function summarizeShareFile(file, defaults = {}) {
  const cfg = readShareConfig(file);
  const character = characterFromShare(file);
  return {
    characterName: character ? character.name : '',
    chatModel: cfg.llmModel || '',
    keys: KEY_LABELS.filter(([k]) => hasValue(cfg[k])).map(([, label]) => label),
    endpoints: ENDPOINT_LABELS.filter(([k]) => hasValue(cfg[k]) && cfg[k] !== defaults[k]).map(
      ([k, label]) => `${label}: ${cfg[k]}`
    ),
    exportedAt: file.exportedAt || ''
  };
}

module.exports = {
  FORMAT,
  VERSION,
  MACHINE_KEYS,
  SAFETY_KEYS,
  PERSONAL_KEYS,
  CHARACTER_KEYS,
  buildShareFile,
  applyShareFile,
  characterFromShare,
  summarizeShareFile
};
