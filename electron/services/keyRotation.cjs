// Đổi key tự động (2.3d, anh duyệt 09/12/2026): a list of Gemini keys. When
// the key in use runs out (429) or is bad (401/403), switch to the next one,
// write it into the settings as the key in use, and keep it until it fails in
// turn. Overload (503), timeouts and network errors never switch: another key
// would not help. Free-tier quota is per Google project, so only keys from
// different projects add requests. Logs show only the last 4 characters.
const { classifyLlmError } = require('./llmErrors.cjs');

const ALL_FAILED_WINDOW_MS = 10 * 60 * 1000;

function shouldRotate(message) {
  const kind = classifyLlmError(String(message || ''));
  return kind === 'quota' || kind === 'auth';
}

function maskKey(key) {
  const k = String(key || '');
  return k ? `…${k.slice(-4)}` : '(trống)';
}

function normalizeKeyList(list, active = '') {
  const seen = new Set();
  const out = [];
  const a = String(active || '').trim();
  const items = (Array.isArray(list) ? list : String(list || '').split(/\r?\n/)).map((k) => String(k || '').trim()).filter(Boolean);
  if (a && !items.includes(a)) out.push(a), seen.add(a);
  for (const k of items) {
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

// "Đang dùng key số 2/3 (…ab12)" for Settings.
function activeKeyLabel(cfg = {}) {
  const list = normalizeKeyList(cfg.llmApiKeys, cfg.llmApiKey);
  const i = list.indexOf(String(cfg.llmApiKey || '').trim());
  return i < 0 ? 'Chưa có key' : `Đang dùng key số ${i + 1}/${list.length} (${maskKey(list[i])})`;
}

function createKeyRotator({ loadConfig, saveConfig, now = () => Date.now(), resetRouter = () => {}, onRotated = () => {}, windowMs = ALL_FAILED_WINDOW_MS } = {}) {
  const failedAt = new Map();

  function rotate({ failedKey, reason = '' } = {}) {
    try {
      const cfg = loadConfig() || {};
      const active = String(cfg.llmApiKey || '').trim();
      const list = normalizeKeyList(cfg.llmApiKeys, active);
      if (list.length < 2) return { rotated: false, reason: 'single' };
      // Another request already switched away from this key.
      if (!failedKey || String(failedKey).trim() !== active) return { rotated: false, reason: 'not_active' };
      const t = now();
      failedAt.set(active, t);
      const fresh = (k) => !(failedAt.has(k) && t - failedAt.get(k) <= windowMs);
      const start = list.indexOf(active);
      let next = null;
      for (let step = 1; step < list.length; step += 1) {
        const k = list[(start + step) % list.length];
        if (fresh(k)) {
          next = k;
          break;
        }
      }
      if (!next) return { rotated: false, reason: 'all_failed' };
      saveConfig({ ...cfg, llmApiKey: next, llmApiKeys: list });
      try {
        resetRouter();
      } catch {
        // counters are only a hint
      }
      const index = list.indexOf(next) + 1;
      // Classify the whole message: Google puts "API key not valid" far into a 400 body.
      const kind = classifyLlmError(reason);
      const why = kind === 'quota' ? 'hết lượt (429)' : kind === 'auth' ? 'key sai hoặc bị khoá' : 'lỗi';
      const event = { from: maskKey(active), to: maskKey(next), index, total: list.length, kind, why, reason: String(reason || '').slice(0, 80) };
      try {
        onRotated(event);
      } catch {
        // a closed window must not stop the switch
      }
      return { rotated: true, index, to: maskKey(next) };
    } catch {
      return { rotated: false, reason: 'error' };
    }
  }

  // Called from where a model call failed, with the key that call used.
  function noteKeyError(message, usedKey) {
    if (!shouldRotate(message)) return { rotated: false, reason: 'not_key_error' };
    return rotate({ failedKey: usedKey, reason: message });
  }

  return { rotate, noteKeyError };
}

// The app's shared rotator; main sets the listener and the router reset.
let listener = () => {};
let routerReset = () => {};
let shared = null;
function defaultRotator() {
  if (!shared) {
    const configStore = require('./configStore.cjs');
    shared = createKeyRotator({
      loadConfig: () => configStore.loadConfig(),
      saveConfig: (cfg) => configStore.saveConfigFile(cfg),
      resetRouter: () => routerReset(),
      onRotated: (e) => listener(e)
    });
  }
  return shared;
}

function setRotationHooks({ onRotated, resetRouter } = {}) {
  if (typeof onRotated === 'function') listener = onRotated;
  if (typeof resetRouter === 'function') routerReset = resetRouter;
}

// For the model call sites: never throws.
function noteKeyError(message, usedKey) {
  try {
    return defaultRotator().noteKeyError(message, usedKey);
  } catch {
    return { rotated: false, reason: 'error' };
  }
}

module.exports = {
  ALL_FAILED_WINDOW_MS,
  shouldRotate,
  maskKey,
  normalizeKeyList,
  activeKeyLabel,
  createKeyRotator,
  setRotationHooks,
  noteKeyError
};
