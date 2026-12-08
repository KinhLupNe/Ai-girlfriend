// Per-model request counters and cooldowns, saved to a small JSON file so a
// restart keeps today's counts and active cooldowns.
const fs = require('fs');
const path = require('path');

// Lets chat skip a model that is rate-limited/overloaded, and lets background
// jobs (memory) avoid eating the request budget the chat needs.

const DEFAULT_MODEL_LIMITS = {
  'gemini-3.5-flash-lite': { rpm: 15, rpd: 500 },
  'gemini-3.1-flash-lite': { rpm: 15, rpd: 500 },
  'gemma-4-31b-it': { rpm: 30, rpd: 14400 },
  'gemma-4-26b-a4b-it': { rpm: 30, rpd: 14400 },
  // Gemini Decisions API (2.2M): closed questions, ~0.5 s.
  'gemini-decision-1': { rpm: 200, rpd: 10000 }
};

const BACKGROUND_RPM_RESERVE = 3;
const COOLDOWN_RATE_MS = 60000;
const MINUTE_MS = 60000;
const PACIFIC_TZ = 'America/Los_Angeles';

const pacificFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: PACIFIC_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

function pacificParts(ms) {
  const parts = {};
  for (const p of pacificFormatter.formatToParts(new Date(ms))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return parts;
}

function pacificDayKey(ms) {
  const p = pacificParts(ms);
  return `${p.year}-${p.month}-${p.day}`;
}

// Next 00:00 in America/Los_Angeles (Gemini API daily quota reset), DST-aware.
function nextPacificMidnight(nowMs) {
  const p = pacificParts(nowMs);
  for (const offsetHours of [8, 7]) {
    const candidate = Date.UTC(p.year, p.month - 1, p.day + 1, offsetHours, 0, 0);
    const c = pacificParts(candidate);
    if (c.hour === 0 && c.minute === 0) return candidate;
  }
  return Date.UTC(p.year, p.month - 1, p.day + 1, 8, 0, 0);
}

function normalizeModel(model) {
  return String(model || '')
    .trim()
    .toLowerCase()
    .replace(/^models\//, '')
    .replace(/^google\//, '');
}

function errorStatus(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  if (status) return status;
  const m = String(err?.message || '').match(/HTTP\s+(\d{3})\b/i);
  return m ? Number(m[1]) : 0;
}

function isDailyQuotaMessage(message) {
  return /PerDay|per day|\bRPD\b/i.test(String(message || ''));
}

const MIN_RETRY_MS = 5 * 1000;
const MAX_RETRY_MS = 10 * MINUTE_MS;

// Gemini puts the daily-quota marker (quotaId ...PerDay...) and RetryInfo deep in
// the error body, past where log messages get cut. Classify on the full body,
// then keep the message short.
function buildHttpError(prefix, status, bodyText, maxLen = 240) {
  const full = String(bodyText || '');
  const err = new Error(`${prefix} HTTP ${status}: ${full.slice(0, maxLen)}`);
  err.status = status;
  err.dailyQuota = status === 429 && isDailyQuotaMessage(full);
  const m = full.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/) || full.match(/retry in (\d+(?:\.\d+)?)\s*s/i);
  if (m) err.retryAfterMs = Math.round(Number(m[1]) * 1000);
  return err;
}

const BACKGROUND_RPD_RESERVE_RATIO = 0.1;
// A model that hung until our timeout is probably overloaded: rest it briefly so
// the next background run does not wait on it again.
const TIMEOUT_COOLDOWN_MS = 2 * MINUTE_MS;

// Per-model request tweaks, measured on the Gemini OpenAI-compatible endpoint
// (08/12/2026): gemini-3.1-flash-lite with default thinking hung for 60s+, with
// reasoning_effort "none" it answered in ~1.3s with valid JSON.
const GEMINI_REQUEST_TUNING = {
  'gemini-3.1-flash-lite': { reasoning_effort: 'none' }
};

function requestTuning(model, baseUrl = '') {
  if (!/generativelanguage\.googleapis\.com/i.test(String(baseUrl || ''))) return {};
  return { ...(GEMINI_REQUEST_TUNING[normalizeModel(model)] || {}) };
}

const SAVE_DELAY_MS = 1500;

function loadState(storePath) {
  const state = new Map();
  if (!storePath) return state;
  try {
    const raw = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    for (const [model, s] of Object.entries(raw?.models || {})) {
      state.set(model, {
        recent: Array.isArray(s.recent) ? s.recent.filter(Number.isFinite) : [],
        dayKey: String(s.dayKey || ''),
        dayCount: Math.max(0, Number(s.dayCount) || 0),
        cooldownUntil: Math.max(0, Number(s.cooldownUntil) || 0)
      });
    }
  } catch {
    // missing or broken file: start fresh
  }
  return state;
}

function createModelRouter({ now = Date.now, limits = DEFAULT_MODEL_LIMITS, storePath = '' } = {}) {
  // model -> { recent: number[], dayKey, dayCount, cooldownUntil }
  const state = loadState(storePath);
  let saveTimer = null;

  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!storePath) return;
    try {
      fs.mkdirSync(path.dirname(storePath), { recursive: true });
      const tmp = `${storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ models: Object.fromEntries(state) }));
      fs.renameSync(tmp, storePath);
    } catch {
      // counters still work in RAM
    }
  }

  function scheduleSave() {
    if (!storePath || saveTimer) return;
    saveTimer = setTimeout(flush, SAVE_DELAY_MS);
    saveTimer.unref?.();
  }

  function entry(model) {
    const key = normalizeModel(model);
    let s = state.get(key);
    if (!s) {
      s = { recent: [], dayKey: '', dayCount: 0, cooldownUntil: 0 };
      state.set(key, s);
    }
    return s;
  }

  function limitFor(model) {
    return limits[normalizeModel(model)] || null;
  }

  function prune(s, t) {
    while (s.recent.length > 0 && t - s.recent[0] >= MINUTE_MS) s.recent.shift();
    const dk = pacificDayKey(t);
    if (s.dayKey !== dk) {
      s.dayKey = dk;
      s.dayCount = 0;
    }
  }

  function record(model) {
    const t = now();
    const s = entry(model);
    prune(s, t);
    s.recent.push(t);
    s.dayCount += 1;
    scheduleSave();
  }

  function usedInLastMinute(model) {
    const s = entry(model);
    prune(s, now());
    return s.recent.length;
  }

  function cooldownUntil(model) {
    return entry(model).cooldownUntil;
  }

  function isCoolingDown(model) {
    return cooldownUntil(model) > now();
  }

  function canUseForBackground(model) {
    if (isCoolingDown(model)) return false;
    const limit = limitFor(model);
    if (!limit) return true;
    const s = entry(model);
    prune(s, now());
    // Background work leaves the last 10% of the daily quota to chat.
    if (limit.rpd && s.dayCount >= Math.floor(limit.rpd * (1 - BACKGROUND_RPD_RESERVE_RATIO))) return false;
    return s.recent.length < limit.rpm - BACKGROUND_RPM_RESERVE;
  }

  function markFailure(model, err) {
    const status = errorStatus(err);
    if (status !== 429 && status !== 503) return;
    const t = now();
    const s = entry(model);
    prune(s, t);
    const limit = limitFor(model);
    const daily =
      status === 429 &&
      (Boolean(err?.dailyQuota) ||
        isDailyQuotaMessage(err?.message) ||
        Boolean(limit?.rpd && s.dayCount >= limit.rpd));
    const retryMs = Number(err?.retryAfterMs) > 0
      ? Math.min(MAX_RETRY_MS, Math.max(MIN_RETRY_MS, Number(err.retryAfterMs)))
      : COOLDOWN_RATE_MS;
    const until = daily ? nextPacificMidnight(t) : t + retryMs;
    s.cooldownUntil = Math.max(s.cooldownUntil, until);
    scheduleSave();
  }

  function markTimeout(model, ms = TIMEOUT_COOLDOWN_MS) {
    const s = entry(model);
    s.cooldownUntil = Math.max(s.cooldownUntil, now() + Math.max(0, Number(ms) || 0));
    scheduleSave();
  }

  // True when one more request right now would certainly be rejected: the
  // per-minute or per-day count we sent already reached the free-tier limit.
  function isSaturated(model) {
    const limit = limitFor(model);
    if (!limit) return false;
    const s = entry(model);
    prune(s, now());
    if (limit.rpd && s.dayCount >= limit.rpd) return true;
    return Boolean(limit.rpm) && s.recent.length >= limit.rpm;
  }

  // State of every known model (from the limits table plus any model used),
  // for the settings overview. Counts are since app start: not persisted.
  function snapshot() {
    const t = now();
    const models = new Set([...Object.keys(limits), ...state.keys()]);
    return [...models].map((model) => {
      const s = entry(model);
      prune(s, t);
      const limit = limitFor(model) || {};
      return {
        model,
        rpm: limit.rpm || 0,
        rpd: limit.rpd || 0,
        usedLastMinute: s.recent.length,
        usedToday: s.dayCount,
        coolingDown: s.cooldownUntil > t,
        cooldownUntil: s.cooldownUntil > t ? s.cooldownUntil : 0,
        saturated: isSaturated(model)
      };
    });
  }

  // The key changed (2.3d): counts and cooldowns belonged to the old key.
  function resetAll() {
    for (const s of state.values()) {
      s.recent = [];
      s.dayCount = 0;
      s.cooldownUntil = 0;
    }
    scheduleSave();
  }

  return {
    flush,
    snapshot,
    resetAll,
    record,
    usedInLastMinute,
    canUseForBackground,
    markFailure,
    markTimeout,
    isSaturated,
    isCoolingDown,
    cooldownUntil
  };
}

// The app's shared router persists to data/router-state.json; tests get a
// RAM-only one so they never touch real data.
const defaultRouter = createModelRouter({
  storePath: process.env.NODE_TEST_CONTEXT
    ? ''
    : path.join(require('./configStore.cjs').DATA_DIR, 'router-state.json')
});

module.exports = {
  DEFAULT_MODEL_LIMITS,
  BACKGROUND_RPM_RESERVE,
  COOLDOWN_RATE_MS,
  createModelRouter,
  requestTuning,
  buildHttpError,
  nextPacificMidnight,
  normalizeModel,
  errorStatus,
  defaultRouter
};
