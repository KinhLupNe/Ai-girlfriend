const { normalizeForTts, stripFishTags } = require('./ttsNormalizer.cjs');
const telemetry = require('./telemetry.cjs');
const usageTracker = require('./usageTracker.cjs');

// MiniMax báo hết tiền/quota thì lần nào gọi cũng hỏng: tạm bỏ qua một lúc để
// mỗi câu không phải chờ thêm một request thất bại trước khi sang nguồn kia.
const MINIMAX_BILLING_PAUSE_MS = 10 * 60 * 1000;
const MINIMAX_BILLING_ERROR_RE = /insufficient|credit|balance|quota|top-?up|余额|欠费/i;
// 18/12/2026 (anh chốt): bỏ VieNeu. Chỉ còn Fish Audio và MiniMax đỡ nhau;
// cả hai cùng không đọc được thì báo lỗi cho anh, không đọc bằng giọng khác.
// MiniMax hỏng thì nghỉ 1 phút khi còn Fish đỡ, câu sau đọc thẳng bằng Fish.
const MINIMAX_DOWN_PAUSE_MS = 60 * 1000;
// Còn Fish đỡ phía sau thì chờ MiniMax tối đa 12 giây; không có thì 20 giây.
const MINIMAX_SHORT_TIMEOUT_MS = 12000;
const MINIMAX_TIMEOUT_MS = 20000;
// Báo lỗi giọng lên màn hình tối đa một lần mỗi ngần này, để không hiện mỗi câu.
const TTS_ERROR_TOAST_GAP_MS = 20000;
let minimaxPausedUntil = 0;
let minimaxPausedKey = '';

function isMinimaxPaused(apiKey, now = Date.now()) {
  return now < minimaxPausedUntil && minimaxPausedKey === apiKey;
}

function pauseMinimax(apiKey, ms, now = Date.now()) {
  const until = now + ms;
  // Không rút ngắn một lần nghỉ dài hơn (hết tiền 10 phút) đang có.
  if (minimaxPausedKey === apiKey && minimaxPausedUntil > until) return;
  minimaxPausedUntil = until;
  minimaxPausedKey = apiKey;
}

function pauseMinimaxIfBilling(err, apiKey, now = Date.now()) {
  if (!MINIMAX_BILLING_ERROR_RE.test(String(err?.message || err || ''))) return false;
  pauseMinimax(apiKey, MINIMAX_BILLING_PAUSE_MS, now);
  telemetry.recordEvent(
    'tts',
    'MiniMax hết credit/quota: tạm bỏ qua MiniMax 10 phút',
    'warn'
  );
  return true;
}

// MiniMax hỏng (không phải hết tiền) hoặc chậm: nghỉ ngắn rồi thử lại.
function pauseMinimaxAfterFailure(err, apiKey, now = Date.now()) {
  if (!apiKey) return;
  if (pauseMinimaxIfBilling(err, apiKey, now)) return;
  pauseMinimax(apiKey, MINIMAX_DOWN_PAUSE_MS, now);
}

// Chỉ cho test: xoá trạng thái nghỉ của MiniMax giữa các bài.
function _resetTtsState() {
  minimaxPausedUntil = 0;
  minimaxPausedKey = '';
  fishPausedUntil = 0;
  fishPausedKey = '';
}

// ---- Fish Audio (2.1f, 11/12/2026): giọng chính, rồi MiniMax ----

const FISH_TTS_URL = 'https://api.fish.audio/v1/tts';
const FISH_DEFAULT_MODEL = 's3-pro-free';
// Một câu ngắn thường xong dưới 2 giây; quá 8 giây thì bỏ, chuyển nguồn kế.
const FISH_TIMEOUT_MS = 8000;
// Hết tiền (402) hay sai key (401, 403): gọi lại cũng hỏng, nghỉ lâu.
const FISH_HARD_PAUSE_MS = 30 * 60 * 1000;
// Quá đông (429), quá tải (503), chậm hay lỗi khác: nghỉ ngắn rồi thử lại.
const FISH_SOFT_PAUSE_MS = 60 * 1000;
let fishPausedUntil = 0;
let fishPausedKey = '';

function isFishPaused(apiKey, now = Date.now()) {
  return now < fishPausedUntil && fishPausedKey === apiKey;
}

function pauseFishAfterFailure(err, apiKey, now = Date.now()) {
  if (!apiKey) return;
  if (err?.name === 'AbortError' && err?.byCaller) return;
  const hard = [401, 402, 403].includes(Number(err?.status));
  const until = now + (hard ? FISH_HARD_PAUSE_MS : FISH_SOFT_PAUSE_MS);
  if (fishPausedKey === apiKey && fishPausedUntil > until) return;
  fishPausedUntil = until;
  fishPausedKey = apiKey;
  if (hard) {
    telemetry.recordEvent(
      'tts',
      `Fish Audio báo lỗi ${err.status} (hết tiền hoặc sai key): tạm bỏ qua Fish 30 phút`,
      'warn'
    );
  }
}

function hideSecret(text, secret) {
  const s = String(text || '');
  return secret ? s.split(secret).join('***') : s;
}

async function synthesizeFish(text, cfg, externalSignal, { timeoutMs = FISH_TIMEOUT_MS } = {}) {
  const apiKey = String(cfg.fishApiKey || '').trim();
  if (!apiKey) {
    throw new Error('Chưa nhập Fish Audio API Key.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const unlink = linkAbortSignal(controller, externalSignal);

  const body = {
    text,
    format: 'mp3',
    mp3_bitrate: 128,
    latency: 'balanced',
    normalize: true,
    prosody: { speed: Number(cfg.fishSpeed) || 1.0 }
  };
  const voiceId = String(cfg.fishVoiceId || '').trim();
  if (voiceId) body.reference_id = voiceId;

  try {
    const response = await fetch(FISH_TTS_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        model: String(cfg.fishModel || '').trim() || FISH_DEFAULT_MODEL
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const err = new Error(
        `Fish Audio HTTP ${response.status}: ${hideSecret(errText, apiKey).slice(0, 200)}`
      );
      err.status = response.status;
      throw err;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) throw new Error('Fish Audio không trả về audio');
    if (!controller.signal.aborted) fishPausedUntil = 0;
    return { ok: true, mime: 'audio/mpeg', base64: buffer.toString('base64'), provider: 'fish' };
  } catch (err) {
    if (err?.name === 'AbortError' && externalSignal?.aborted) err.byCaller = true;
    throw err;
  } finally {
    clearTimeout(timer);
    unlink();
  }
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

async function synthesizeMiniMax(text, cfg, externalSignal, { timeoutMs = MINIMAX_TIMEOUT_MS } = {}) {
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
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
    // Bị huỷ giữa chừng thì không xoá lần nghỉ vừa đặt.
    if (!controller.signal.aborted) minimaxPausedUntil = 0;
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

const PROVIDER_NAMES = { fish: 'Fish Audio', minimax: 'MiniMax' };
// 11/12/2026 (anh chốt) thứ tự Fish Audio → MiniMax; 18/12 bỏ VieNeu.
const PROVIDER_PRIORITY = ['fish', 'minimax'];

// Nguồn lạ (kể cả "edge", "vieneu" cũ) về MiniMax.
function normalizeTtsProvider(provider) {
  return provider === 'fish' ? 'fish' : 'minimax';
}

// Thứ tự nguồn giọng thử lần lượt: nguồn chính đứng đầu, nguồn kia đỡ nếu bật dự phòng.
// Chỉ dùng nguồn có key và chưa bị tạm nghỉ (hết tiền, vừa hỏng). Nguồn chính chưa
// nhập key thì coi như chưa chọn: nguồn kia làm chính.
function planTtsChain(provider, cfg = {}, { minimaxPaused = false, fishPaused = false } = {}) {
  const main = normalizeTtsProvider(provider);
  const configured = {
    fish: Boolean(String(cfg.fishApiKey || '').trim()),
    minimax: Boolean(String(cfg.minimaxApiKey || '').trim())
  };
  const paused = { fish: fishPaused, minimax: minimaxPaused };
  const usable = (p) => configured[p] && !paused[p];
  const fallback = Boolean(cfg.ttsAutoFallback);
  const order = [main, ...PROVIDER_PRIORITY.filter((p) => p !== main)];
  if (!configured[main]) return order.slice(1).filter(usable).slice(0, 1);
  if (!fallback) return usable(main) ? [main] : [];
  return order.filter(usable);
}

// Vì sao không có nguồn nào đọc được (chưa gọi mạng): chưa có key, hay đang tạm nghỉ.
function emptyChainError(cfg = {}) {
  const hasKey = Boolean(String(cfg.fishApiKey || '').trim() || String(cfg.minimaxApiKey || '').trim());
  if (!hasKey) return 'Chưa có key Fish Audio hay MiniMax (Cài đặt → Key và dịch vụ AI)';
  return 'Fish Audio và MiniMax đang tạm nghỉ vì vừa lỗi hoặc hết credit';
}

// Có nên hiện lỗi giọng lên màn hình lần này không (tối đa một lần mỗi 20 giây).
function createTtsErrorGate(gapMs = TTS_ERROR_TOAST_GAP_MS) {
  let lastAt = -Infinity;
  return (now = Date.now()) => {
    if (now - lastAt < gapMs) return false;
    lastAt = now;
    return true;
  };
}

const SYNTHESIZERS = {
  fish: (text, cfg, signal, opts) => synthesizeFish(text, cfg, signal, opts),
  minimax: (text, cfg, signal, opts) => synthesizeMiniMax(text, cfg, signal, opts)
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
  const fishKey = String(cfg.fishApiKey || '').trim();
  const now = options.deps?.now || Date.now;
  const chain = planTtsChain(provider, cfg, {
    minimaxPaused: Boolean(minimaxKey) && isMinimaxPaused(minimaxKey, now()),
    fishPaused: Boolean(fishKey) && isFishPaused(fishKey, now())
  });
  if (!chain.length) {
    return { ok: false, error: emptyChainError(cfg) };
  }

  // Test truyền nguồn giả để không gọi mạng, không ghi vào data/.
  const synthesizers = options.deps?.synthesizers || SYNTHESIZERS;
  const usage = options.deps?.usage || usageTracker;
  const log = options.deps?.log || ((msg) => telemetry.recordEvent('tts', msg, 'warn'));
  // Fish đọc cả thẻ; MiniMax nhận câu đã xoá thẻ, câu chỉ toàn thẻ thì bỏ qua MiniMax.
  const plainText = stripFishTags(cleanText);
  const textFor = (name) => (name === 'fish' ? cleanText : plainText);
  if (!plainText) {
    for (let i = chain.length - 1; i >= 0; i -= 1) if (chain[i] !== 'fish') chain.splice(i, 1);
    if (!chain.length) return { ok: false, error: 'Empty text' };
  }
  const aborted = { ok: false, aborted: true, error: 'Aborted' };

  const errors = [];
  for (let i = 0; i < chain.length; i += 1) {
    const name = chain[i];
    const prev = i > 0 ? PROVIDER_NAMES[chain[i - 1]] : '';

    try {
      // Còn nguồn đỡ phía sau thì không chờ lâu.
      const opts = {};
      if (name === 'fish') opts.timeoutMs = i + 1 < chain.length ? FISH_TIMEOUT_MS : MINIMAX_TIMEOUT_MS;
      if (name === 'minimax' && i + 1 < chain.length) opts.timeoutMs = MINIMAX_SHORT_TIMEOUT_MS;
      const res = await synthesizers[name](textFor(name), cfg, externalSignal, opts);
      if (res?.ok) {
        usage.recordTtsUsage({
          provider: name,
          chars: textFor(name).length,
          bytes: Buffer.byteLength(textFor(name), 'utf8'),
          model: name === 'fish' ? cfg.fishModel : undefined
        });
      }
      // Chỉ là dự phòng khi nguồn đứng trước vừa lỗi thật. Nguồn chính bị bỏ qua
      // từ đầu (chưa có key, đang tạm bỏ vì hết tiền) thì không báo mỗi câu.
      if (i === 0) return res;
      usage.recordFallback();
      return {
        ...res,
        usedFallback: true,
        fallbackFrom: prev,
        fallbackTo: PROVIDER_NAMES[name],
        fallbackReason: errors.join(' | ').slice(0, 200)
      };
    } catch (err) {
      // Chỉ dừng hẳn khi lượt bị huỷ từ ngoài (anh nói chen). Nguồn tự hết hạn
      // chờ cũng ném AbortError, lúc đó vẫn phải thử nguồn sau.
      if (externalSignal?.aborted) return aborted;
      // Không có nguồn đỡ thì chỉ nghỉ khi hết tiền/sai key; lỗi thoáng qua thì câu sau thử lại.
      if (name === 'minimax') {
        if (chain.length > 1) pauseMinimaxAfterFailure(err, minimaxKey, now());
        else pauseMinimaxIfBilling(err, minimaxKey, now());
      }
      if (name === 'fish' && (chain.length > 1 || [401, 402, 403].includes(Number(err?.status)))) {
        pauseFishAfterFailure(err, fishKey, now());
      }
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

// Danh sách giọng Fish (2.1f): giọng của anh (clone) đứng đầu, rồi giọng tiếng Việt
// công khai dùng nhiều nhất. Danh sách công khai lỗi thì vẫn trả giọng của anh.
async function fetchFishVoices(payload = {}, aliases = {}) {
  const apiKey = String(payload.apiKey || '').trim();
  if (!apiKey) return { ok: false, error: 'Hãy nhập Fish Audio API Key trước để tải giọng nói.' };

  const getList = async (query) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(`https://api.fish.audio/model?${query}`, {
        method: 'GET',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${apiKey}` }
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const err = new Error(`HTTP ${res.status}: ${hideSecret(txt, apiKey).slice(0, 140)}`);
        err.status = res.status;
        throw err;
      }
      const json = await res.json();
      return Array.isArray(json?.items) ? json.items : [];
    } finally {
      clearTimeout(timer);
    }
  };

  const toVoice = (v, mine) => {
    const id = String(v?._id || '').trim();
    if (!id) return null;
    const title = String(v?.title || '').trim();
    const name = aliases[id] || title || id;
    const notReady = v?.state && v.state !== 'trained';
    const langs = Array.isArray(v?.languages) ? v.languages.join(', ') : '';
    const descParts = [];
    if (notReady) descParts.push('Giọng đang tạo, chưa xong');
    if (String(v?.description || '').trim()) descParts.push(String(v.description).trim().slice(0, 80));
    else if (langs) descParts.push(`Ngôn ngữ: ${langs}`);
    return {
      id,
      name,
      desc: descParts.join(' · '),
      tag: mine ? 'Của bạn' : 'Tiếng Việt',
      recommended: mine
    };
  };

  let mineRaw;
  try {
    mineRaw = await getList('self=true&page_size=100&sort_by=created_at');
  } catch (err) {
    const msg = err?.name === 'AbortError' ? 'Fish Audio không trả lời (quá 12 giây)' : err.message;
    return { ok: false, error: msg };
  }
  let publicRaw = [];
  try {
    publicRaw = await getList('language=vi&page_size=30&sort_by=task_count');
  } catch {
    // giọng công khai chỉ để tham khảo; thiếu thì thôi
  }

  const seen = new Set();
  const voices = [];
  for (const item of [...mineRaw.map((v) => toVoice(v, true)), ...publicRaw.map((v) => toVoice(v, false))]) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    voices.push(item);
  }
  return { ok: true, voices };
}

// Dòng ghi trong cửa sổ luồng (11/12/2026, anh muốn rõ ràng): nguồn, model, giọng,
// và nếu là dự phòng thì nguồn nào lỗi, lỗi gì. Không có nội dung câu nói, không có key.
function shortTtsReason(reason) {
  const first = String(reason || '').split(' | ')[0] || '';
  const http = first.match(/HTTP \d{3}/);
  if (http) return http[0];
  return first.replace(/^[^:]{1,20}:\s*/, '').slice(0, 60);
}

function describeTtsResult(res = {}, cfg = {}) {
  const p = res?.provider;
  let text;
  if (p === 'fish') {
    const voice = String(cfg.fishVoiceName || cfg.fishVoiceId || '').trim();
    text = `Fish Audio · ${String(cfg.fishModel || '').trim() || FISH_DEFAULT_MODEL} · ${
      voice ? `giọng ${voice}` : 'giọng mặc định của Fish (chưa chọn giọng)'
    }`;
  } else if (p === 'minimax') {
    text = `MiniMax · ${String(cfg.minimaxModel || '').trim() || 'speech-02-hd'} · giọng ${
      String(cfg.minimaxVoiceName || cfg.minimaxVoiceId || '').trim() || 'Vietnamese_kindhearted_girl'
    }`;
  } else {
    text = String(p || 'không rõ nguồn');
  }
  if (res?.usedFallback) {
    const why = shortTtsReason(res.fallbackReason);
    text += ` · dự phòng vì ${res.fallbackFrom || 'nguồn chính'} lỗi${why ? ` (${why})` : ''}`;
  }
  return text;
}

module.exports = {
  describeTtsResult,
  fetchFishVoices,
  synthesizeFish,
  _fishPause: { isPaused: isFishPaused, afterFailure: pauseFishAfterFailure },
  synthesizeMiniMax,
  synthesizeSpeech,
  planTtsChain,
  normalizeTtsProvider,
  testVoice,
  fetchMinimaxVoices,
  emptyChainError,
  createTtsErrorGate,
  _resetTtsState
};
