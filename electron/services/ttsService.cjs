const { normalizeForTts } = require('./ttsNormalizer.cjs');
const telemetry = require('./telemetry.cjs');
const usageTracker = require('./usageTracker.cjs');
const vieneuService = require('./vieneuService.cjs');

// MiniMax báo hết tiền/quota thì lần nào gọi cũng hỏng: tạm bỏ qua một lúc để
// mỗi câu không phải chờ thêm một request thất bại trước khi sang VieNeu.
const MINIMAX_BILLING_PAUSE_MS = 10 * 60 * 1000;
const MINIMAX_BILLING_ERROR_RE = /insufficient|credit|balance|quota|top-?up|余额|欠费/i;
let minimaxPausedUntil = 0;
let minimaxPausedKey = '';

function isMinimaxPaused(apiKey) {
  return Date.now() < minimaxPausedUntil && minimaxPausedKey === apiKey;
}

function pauseMinimaxIfBilling(err, apiKey) {
  if (!MINIMAX_BILLING_ERROR_RE.test(String(err?.message || err || ''))) return false;
  minimaxPausedUntil = Date.now() + MINIMAX_BILLING_PAUSE_MS;
  minimaxPausedKey = apiKey;
  telemetry.recordEvent(
    'tts',
    'MiniMax hết credit/quota: tạm bỏ qua MiniMax 10 phút, đọc thẳng bằng VieNeu',
    'warn'
  );
  return true;
}

function linkAbortSignal(controller, externalSignal) {
  if (!externalSignal) return () => {};
  if (externalSignal.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  externalSignal.addEventListener('abort', onAbort, { once: true });
  return () => externalSignal.removeEventListener('abort', onAbort);
}

async function synthesizeMiniMax(text, cfg, externalSignal) {
  const apiKey = (cfg.minimaxApiKey || '').trim();
  if (!apiKey) {
    throw new Error('Chưa nhập MiniMax API Key.');
  }

  let endpoint = (cfg.minimaxBaseUrl || 'https://api.minimax.io/v1/t2a_v2').trim();
  const groupId = (cfg.minimaxGroupId || '').trim();
  if (groupId && !endpoint.includes('GroupId=')) {
    endpoint += (endpoint.includes('?') ? '&' : '?') + `GroupId=${encodeURIComponent(groupId)}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const unlink = linkAbortSignal(controller, externalSignal);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: (cfg.minimaxModel || 'speech-02-hd').trim(),
        text,
        stream: false,
        voice_setting: {
          voice_id: (cfg.minimaxVoiceId || 'Vietnamese_kindhearted_girl').trim(),
          speed: Number(cfg.minimaxSpeed) || 1.0,
          vol: 1.0,
          pitch: Number(cfg.minimaxPitch) || 0
        },
        audio_setting: {
          sample_rate: 32000,
          bitrate: 128000,
          format: 'mp3',
          channel: 1
        },
        output_format: 'hex'
      })
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`MiniMax HTTP ${response.status}: ${errText.slice(0, 200)}`);
    }

    const json = await response.json();
    const hexAudio = json?.data?.audio;
    if (!hexAudio) {
      const msg = json?.base_resp?.status_msg || 'MiniMax không trả về audio';
      throw new Error(msg);
    }

    const buffer = Buffer.from(hexAudio, 'hex');
    minimaxPausedUntil = 0;
    return {
      ok: true,
      mime: 'audio/mpeg',
      base64: buffer.toString('base64'),
      provider: 'minimax'
    };
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

const PROVIDER_NAMES = { vieneu: 'VieNeu', minimax: 'MiniMax' };

function normalizeTtsProvider(provider) {
  return provider === 'minimax' ? 'minimax' : 'vieneu';
}

// Thứ tự nguồn giọng thử lần lượt. VieNeu chạy trên máy nên luôn dùng được làm
// dự phòng; MiniMax chỉ khi có key và chưa bị tạm bỏ vì hết tiền.
function planTtsChain(provider, cfg = {}, { minimaxPaused = false } = {}) {
  const main = normalizeTtsProvider(provider);
  const minimaxUsable = Boolean(String(cfg.minimaxApiKey || '').trim()) && !minimaxPaused;
  const fallback = Boolean(cfg.ttsAutoFallback);
  if (main === 'minimax') {
    if (minimaxUsable) return fallback ? ['minimax', 'vieneu'] : ['minimax'];
    if (!String(cfg.minimaxApiKey || '').trim()) return ['vieneu']; // chưa nhập key: dùng VieNeu
    return fallback ? ['vieneu'] : [];
  }
  return fallback && minimaxUsable ? ['vieneu', 'minimax'] : ['vieneu'];
}

const SYNTHESIZERS = {
  vieneu: (text, cfg, signal) => vieneuService.synthesize(text, cfg, signal),
  minimax: (text, cfg, signal) => synthesizeMiniMax(text, cfg, signal)
};

async function synthesizeSpeech(text, cfg, externalSignal, options = {}) {
  const rawText = String(text || '').trim();
  if (!rawText) return { ok: false, error: 'Empty text' };

  const cleanText = normalizeForTts(rawText, cfg);
  if (!cleanText) return { ok: false, error: 'Empty text' };

  if (externalSignal?.aborted) {
    return { ok: false, aborted: true, error: 'Aborted' };
  }

  const provider = normalizeTtsProvider(options.providerOverride || cfg.ttsProvider);
  const minimaxKey = (cfg.minimaxApiKey || '').trim();
  const chain = planTtsChain(provider, cfg, {
    minimaxPaused: Boolean(minimaxKey) && isMinimaxPaused(minimaxKey)
  });
  if (!chain.length) {
    return { ok: false, error: 'MiniMax đang tạm bỏ qua vì hết credit/quota' };
  }

  // Test truyền nguồn giả để không gọi mạng, không ghi vào data/.
  const synthesizers = options.deps?.synthesizers || SYNTHESIZERS;
  const usage = options.deps?.usage || usageTracker;
  const log = options.deps?.log || ((msg) => telemetry.recordEvent('tts', msg, 'warn'));

  const errors = [];
  for (let i = 0; i < chain.length; i += 1) {
    const name = chain[i];
    try {
      const res = await synthesizers[name](cleanText, cfg, externalSignal);
      if (res?.ok) {
        usage.recordTtsUsage({ provider: name, chars: cleanText.length });
      }
      // Chỉ là dự phòng khi nguồn đứng trước vừa lỗi thật. Nguồn chính bị bỏ qua
      // từ đầu (chưa có key, đang tạm bỏ vì hết tiền) thì không báo mỗi câu.
      if (i === 0) return res;
      usage.recordFallback();
      return {
        ...res,
        usedFallback: true,
        fallbackFrom: PROVIDER_NAMES[chain[i - 1]],
        fallbackTo: PROVIDER_NAMES[name]
      };
    } catch (err) {
      // Chỉ dừng hẳn khi lượt bị huỷ từ ngoài (anh nói chen). MiniMax tự hết hạn
      // 20 giây cũng ném AbortError, lúc đó vẫn phải thử nguồn sau.
      if (externalSignal?.aborted) {
        return { ok: false, aborted: true, error: 'Aborted' };
      }
      if (name === 'minimax') pauseMinimaxIfBilling(err, minimaxKey);
      const message = err?.name === 'AbortError' ? 'quá thời gian chờ' : err?.message || String(err);
      errors.push(`${PROVIDER_NAMES[name]}: ${message}`);
      const next = chain[i + 1];
      if (next) {
        log(`${PROVIDER_NAMES[name]} lỗi (${message}), tự chuyển dự phòng sang ${PROVIDER_NAMES[next]}`);
      }
    }
  }
  return { ok: false, error: errors.join(' | ') };
}

async function testVoice(text, cfg) {
  const provider = normalizeTtsProvider(cfg.ttsProvider);
  return SYNTHESIZERS[provider](text, cfg);
}

async function fetchMinimaxVoices(payload = {}, aliases = {}) {
  const apiKey = (payload.apiKey || '').trim();
  if (!apiKey) return { ok: false, error: 'Hãy nhập MiniMax API Key trước để tải giọng nói.' };

  const rawBase = (payload.baseUrl || 'https://api.minimax.io/v1/t2a_v2').trim();
  let endpoint = rawBase.includes('/t2a_v2')
    ? rawBase.replace(/\/t2a_v2.*$/i, '/get_voice')
    : 'https://api.minimax.io/v1/get_voice';

  const groupId = (payload.groupId || '').trim();
  if (groupId && !endpoint.includes('GroupId=')) {
    endpoint += (endpoint.includes('?') ? '&' : '?') + `GroupId=${encodeURIComponent(groupId)}`;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ voice_type: 'all' })
    });
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${txt.slice(0, 140)}` };
    }

    const json = await res.json();
    if (json?.base_resp?.status_code && json.base_resp.status_code !== 0) {
      return { ok: false, error: json.base_resp.status_msg || 'MiniMax API trả về lỗi.' };
    }

    const normalizeVoice = (v, defaultTag, isUserVoice, userIdx = 0) => {
      const id = (v?.voice_id || '').trim();
      if (!id) return null;
      const apiName = String(v?.voice_name || v?.name || v?.display_name || '').trim();
      const createdTime = String(v?.created_time || '').trim();
      const fallbackName = isUserVoice
        ? `Giọng Clone #${userIdx + 1}${createdTime ? ` (${createdTime})` : ''}`
        : id;
      const name = aliases[id] || apiName || fallbackName;
      const descRaw = Array.isArray(v?.description)
        ? v.description.join(' ')
        : v?.description || '';
      const desc =
        String(descRaw).trim() || (createdTime && isUserVoice ? `Tạo ngày ${createdTime}` : '');
      const isVi =
        /vietnamese|tiếng việt/i.test(id) ||
        /vietnamese|tiếng việt/i.test(name) ||
        /vietnamese|tiếng việt/i.test(desc);

      return {
        id,
        name,
        desc,
        tag: isUserVoice ? 'Của bạn' : isVi ? 'Tiếng Việt' : defaultTag || '',
        recommended: isUserVoice || isVi,
        _rank: isUserVoice ? 0 : isVi ? 1 : 2
      };
    };

    const rawCloned = Array.isArray(json?.voice_cloning) ? json.voice_cloning : [];
    const rawGenerated = Array.isArray(json?.voice_generation) ? json.voice_generation : [];
    const cloned = rawCloned
      .map((v, idx) => normalizeVoice(v, 'Của bạn', true, idx))
      .filter(Boolean);
    const generated = rawGenerated
      .map((v, idx) => normalizeVoice(v, 'Của bạn', true, rawCloned.length + idx))
      .filter(Boolean);
    const system = (Array.isArray(json?.system_voice) ? json.system_voice : [])
      .map((v) => normalizeVoice(v, '', false))
      .filter(Boolean);

    const merged = [...cloned, ...generated, ...system];
    merged.sort((a, b) => a._rank - b._rank);

    const seen = new Set();
    const voices = [];
    for (const item of merged) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      delete item._rank;
      voices.push(item);
    }

    return { ok: true, voices };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  synthesizeMiniMax,
  synthesizeSpeech,
  planTtsChain,
  normalizeTtsProvider,
  testVoice,
  fetchMinimaxVoices
};
