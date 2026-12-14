const fs = require('fs');
const path = require('path');
const { DATA_DIR, DEFAULT_USAGE_PRICING } = require('./configStore.cjs');

const MAX_HISTORY_DAYS = 90;

const BUCKET_KEYS = [
  'llmCalls',
  'llmInputTokens',
  'llmOutputTokens',
  'sttCalls',
  'sttAudioSec',
  'ttsCalls',
  'ttsMinimaxChars',
  'ttsEdgeChars',
  'ttsFishBytes',
  'ttsFishUsd',
  'visionCalls',
  'fallbackCount'
];

function emptyBucket() {
  return {
    llmCalls: 0,
    llmInputTokens: 0,
    llmOutputTokens: 0,
    sttCalls: 0,
    sttAudioSec: 0,
    ttsCalls: 0,
    ttsMinimaxChars: 0,
    ttsEdgeChars: 0,
    ttsFishBytes: 0,
    ttsFishUsd: 0,
    visionCalls: 0,
    fallbackCount: 0
  };
}

function localDateKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localMonthKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function estimateTokens(text) {
  if (!text) return 0;
  const len = String(text).trim().length;
  if (len === 0) return 0;
  return Math.max(1, Math.ceil(len / 3.5));
}

function estimateMessagesTokens(messages = []) {
  if (!Array.isArray(messages)) return 0;
  let total = 0;
  for (const msg of messages) {
    if (!msg) continue;
    total += 4;
    const content = msg.content;
    if (typeof content === 'string') {
      total += estimateTokens(content);
    } else if (Array.isArray(content)) {
      for (const part of content) {
        if (!part || typeof part !== 'object') continue;
        if (part.type === 'text' && part.text) {
          total += estimateTokens(part.text);
        } else if (part.type === 'image_url') {
          total += 258;
        }
      }
    }
  }
  return total;
}

function addIntoBucket(target, src = {}) {
  for (const k of BUCKET_KEYS) {
    const v = Number(src[k]);
    if (Number.isFinite(v) && v > 0) {
      target[k] = (target[k] || 0) + v;
    }
  }
  return target;
}

// 2.1f: giá Fish Audio (USD / 1 triệu byte UTF-8) theo trang giá Fish ngày 11/12/2026.
// Mỗi câu tính tiền ngay lúc ghi (ttsFishUsd) vì một ngày có thể dùng nhiều model.
const FISH_PRICES = { 's3-pro-free': 0, 's3-pro': 15, 's2.1-pro': 15, 's2-pro': 15, s1: 15, 'drama-3': 50 };

function fishPricePer1MBytes(model) {
  const m = String(model || '').trim() || 's3-pro-free';
  return Object.prototype.hasOwnProperty.call(FISH_PRICES, m) ? FISH_PRICES[m] : 15;
}

function computeCostUsd(bucket = {}, pricing = DEFAULT_USAGE_PRICING) {
  const p = { ...DEFAULT_USAGE_PRICING, ...(pricing || {}) };
  const cost =
    ((Number(bucket.llmInputTokens) || 0) / 1_000_000) * (Number(p.llmInputPer1M) || 0) +
    ((Number(bucket.llmOutputTokens) || 0) / 1_000_000) * (Number(p.llmOutputPer1M) || 0) +
    ((Number(bucket.ttsMinimaxChars) || 0) / 1_000_000) * (Number(p.minimaxPer1MChars) || 0) +
    (Number(bucket.ttsFishUsd) || 0) +
    ((Number(bucket.sttAudioSec) || 0) / 3600) * (Number(p.sttPerHour) || 0) +
    (Number(bucket.visionCalls) || 0) * (Number(p.visionPerImage) || 0);
  return Math.round(cost * 1_000_000) / 1_000_000;
}

function createUsageTracker(storagePath = path.join(DATA_DIR, 'usage.json')) {
  let state = { days: {}, allTime: emptyBucket() };

  function load() {
    try {
      if (fs.existsSync(storagePath)) {
        const raw = JSON.parse(fs.readFileSync(storagePath, 'utf-8'));
        const days = {};
        if (raw?.days && typeof raw.days === 'object') {
          for (const [k, v] of Object.entries(raw.days)) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object') {
              days[k] = addIntoBucket(emptyBucket(), v);
            }
          }
        }
        state = {
          days,
          allTime: addIntoBucket(emptyBucket(), raw?.allTime || {})
        };
      }
    } catch {
      state = { days: {}, allTime: emptyBucket() };
    }
  }

  function pruneOldDays(nowTs = Date.now()) {
    const cutoffTs = nowTs - MAX_HISTORY_DAYS * 86400 * 1000;
    const cutoffKey = localDateKey(cutoffTs);
    for (const dayKey of Object.keys(state.days)) {
      if (dayKey < cutoffKey) {
        delete state.days[dayKey];
      }
    }
  }

  function save() {
    try {
      const dir = path.dirname(storagePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      pruneOldDays();
      const json = JSON.stringify(state, null, 2);
      const tmpPath = `${storagePath}.tmp`;
      try {
        fs.writeFileSync(tmpPath, json, 'utf-8');
        fs.renameSync(tmpPath, storagePath);
      } catch {
        fs.writeFileSync(storagePath, json, 'utf-8');
      }
    } catch {
      // ignore disk write errors
    }
  }

  load();

  function getTodayBucket() {
    const key = localDateKey();
    if (!state.days[key]) {
      state.days[key] = emptyBucket();
    }
    return state.days[key];
  }

  function bump(deltas = {}) {
    const day = getTodayBucket();
    for (const [k, rawVal] of Object.entries(deltas)) {
      if (!BUCKET_KEYS.includes(k)) continue;
      const val = Number(rawVal);
      if (!Number.isFinite(val) || val <= 0) continue;
      day[k] = (day[k] || 0) + val;
      state.allTime[k] = (state.allTime[k] || 0) + val;
    }
    save();
  }

  function recordLlmUsage({ inputTokens = 0, outputTokens = 0, visionImages = 0 } = {}) {
    bump({
      llmCalls: 1,
      llmInputTokens: Math.max(0, Math.round(Number(inputTokens) || 0)),
      llmOutputTokens: Math.max(0, Math.round(Number(outputTokens) || 0)),
      visionCalls: Math.max(0, Math.round(Number(visionImages) || 0))
    });
  }

  function recordSttUsage({ audioSec = 0 } = {}) {
    const secs = Math.max(0, Math.round((Number(audioSec) || 0) * 100) / 100);
    bump({
      sttCalls: 1,
      sttAudioSec: secs
    });
  }

  function recordTtsUsage({ provider = 'minimax', chars = 0, bytes = 0, model = '' } = {}) {
    const count = Math.max(0, Math.round(Number(chars) || 0));
    const fishBytes = provider === 'fish' ? Math.max(0, Math.round(Number(bytes) || 0)) : 0;
    bump({
      ttsCalls: 1,
      ttsMinimaxChars: provider === 'minimax' ? count : 0,
      ttsEdgeChars: provider === 'edge' ? count : 0,
      ttsFishBytes: fishBytes,
      ttsFishUsd: (fishBytes / 1_000_000) * fishPricePer1MBytes(model)
    });
  }

  function recordFallback() {
    bump({ fallbackCount: 1 });
  }

  function getSummary(cfg = {}) {
    const todayKey = localDateKey();
    const monthKey = localMonthKey();
    const pricing = { ...DEFAULT_USAGE_PRICING, ...(cfg?.usagePricing || {}) };

    const todayBucket = addIntoBucket(emptyBucket(), state.days[todayKey] || {});
    const monthBucket = emptyBucket();
    for (const [dayKey, dayData] of Object.entries(state.days)) {
      if (dayKey.startsWith(monthKey)) {
        addIntoBucket(monthBucket, dayData);
      }
    }
    const allTimeBucket = addIntoBucket(emptyBucket(), state.allTime);

    return {
      todayKey,
      monthKey,
      pricing,
      today: {
        ...todayBucket,
        sttAudioSec: Math.round(todayBucket.sttAudioSec * 10) / 10,
        estimatedUsd: computeCostUsd(todayBucket, pricing)
      },
      month: {
        ...monthBucket,
        sttAudioSec: Math.round(monthBucket.sttAudioSec * 10) / 10,
        estimatedUsd: computeCostUsd(monthBucket, pricing)
      },
      allTime: {
        ...allTimeBucket,
        sttAudioSec: Math.round(allTimeBucket.sttAudioSec * 10) / 10,
        estimatedUsd: computeCostUsd(allTimeBucket, pricing)
      }
    };
  }

  function reset() {
    state = { days: {}, allTime: emptyBucket() };
    save();
    return getSummary({});
  }

  return {
    recordLlmUsage,
    recordSttUsage,
    recordTtsUsage,
    recordFallback,
    getSummary,
    reset
  };
}

const defaultTracker = createUsageTracker(path.join(DATA_DIR, 'usage.json'));

module.exports = {
  ...defaultTracker,
  createUsageTracker,
  estimateTokens,
  estimateMessagesTokens,
  computeCostUsd,
  fishPricePer1MBytes,
  localDateKey,
  localMonthKey
};
