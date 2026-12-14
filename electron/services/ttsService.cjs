const { normalizeForTts, stripFishTags } = require('./ttsNormalizer.cjs');
const telemetry = require('./telemetry.cjs');
const usageTracker = require('./usageTracker.cjs');
const vieneuService = require('./vieneuService.cjs');

// MiniMax báo hết tiền/quota thì lần nào gọi cũng hỏng: tạm bỏ qua một lúc để
// mỗi câu không phải chờ thêm một request thất bại trước khi sang VieNeu.
const MINIMAX_BILLING_PAUSE_MS = 10 * 60 * 1000;
const MINIMAX_BILLING_ERROR_RE = /insufficient|credit|balance|quota|top-?up|余额|欠费/i;
// 09/12/2026 (anh chốt): MiniMax là giọng chính; hỏng hay chậm thì sang VieNeu
// ngay cho mượt. Hỏng hoặc chậm một lần thì nghỉ MiniMax 1 phút, các câu sau
// đọc thẳng VieNeu, không câu nào phải chờ MiniMax hỏng lại.
const MINIMAX_DOWN_PAUSE_MS = 60 * 1000;
// Chờ MiniMax tối đa ngần này; quá thì đọc song song bằng VieNeu, bên nào xong trước thắng.
const MINIMAX_HEDGE_MS = 2500;
const MINIMAX_HEDGE_MAX_MS = 5000;
// Có VieNeu đỡ thì chờ MiniMax tối đa 12 giây; không có dự phòng thì 20 giây như cũ.
const MINIMAX_HEDGED_TIMEOUT_MS = 12000;
const MINIMAX_TIMEOUT_MS = 20000;
let minimaxSlowStreak = 0;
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
    'MiniMax hết credit/quota: tạm bỏ qua MiniMax 10 phút, đọc thẳng bằng VieNeu',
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
  minimaxSlowStreak = 0;
  fishPausedUntil = 0;
  fishPausedKey = '';
}

// ---- Fish Audio (2.1f, 11/12/2026): giọng chính, rồi MiniMax, rồi VieNeu ----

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
    // Bị huỷ vì VieNeu đã đọc thay thì không xoá lần nghỉ vừa đặt.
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

const PROVIDER_NAMES = { fish: 'Fish Audio', vieneu: 'VieNeu', minimax: 'MiniMax' };
// 11/12/2026 (anh chốt): thứ tự ưu tiên Fish Audio → MiniMax → VieNeu trên máy.
const PROVIDER_PRIORITY = ['fish', 'minimax', 'vieneu'];

// Nguồn lạ (kể cả "edge" cũ) về MiniMax như trước.
function normalizeTtsProvider(provider) {
  return provider === 'vieneu' || provider === 'fish' ? provider : 'minimax';
}

// Thứ tự nguồn giọng thử lần lượt: nguồn chính đứng đầu, còn lại theo thứ tự ưu tiên.
// VieNeu chạy trên máy nên luôn dùng được; Fish và MiniMax chỉ khi có key và chưa
// bị tạm nghỉ (hết tiền, vừa hỏng hay chậm). Nguồn chính chưa nhập key thì coi như
// chưa chọn: nguồn kế làm chính.
function planTtsChain(provider, cfg = {}, { minimaxPaused = false, fishPaused = false } = {}) {
  const main = normalizeTtsProvider(provider);
  const configured = {
    fish: Boolean(String(cfg.fishApiKey || '').trim()),
    minimax: Boolean(String(cfg.minimaxApiKey || '').trim()),
    vieneu: true
  };
  const paused = { fish: fishPaused, minimax: minimaxPaused, vieneu: false };
  const usable = (p) => configured[p] && !paused[p];
  const fallback = Boolean(cfg.ttsAutoFallback);
  // MiniMax chính: giữ cặp MiniMax/VieNeu chạy đua như 2.1c (VieNeu đọc song song khi
  // MiniMax chậm), Fish chỉ đỡ cuối cùng khi cả hai cùng hỏng.
  const order =
    main === 'minimax'
      ? ['minimax', 'vieneu', 'fish']
      : [main, ...PROVIDER_PRIORITY.filter((p) => p !== main)];
  if (!configured[main]) {
    const rest = order.slice(1).filter(usable);
    return fallback ? rest : rest.slice(0, 1);
  }
  if (!fallback) return usable(main) ? [main] : [];
  return order.filter(usable);
}

const SYNTHESIZERS = {
  fish: (text, cfg, signal, opts) => synthesizeFish(text, cfg, signal, opts),
  vieneu: (text, cfg, signal) => vieneuService.synthesize(text, cfg, signal),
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
    return { ok: false, error: `${PROVIDER_NAMES[provider]} đang tạm bỏ qua vì vừa lỗi hoặc hết credit` };
  }

  // Test truyền nguồn giả để không gọi mạng, không ghi vào data/.
  const synthesizers = options.deps?.synthesizers || SYNTHESIZERS;
  const usage = options.deps?.usage || usageTracker;
  const log = options.deps?.log || ((msg) => telemetry.recordEvent('tts', msg, 'warn'));
  // Fish đọc cả thẻ; MiniMax/VieNeu nhận câu đã xoá thẻ, câu chỉ toàn thẻ thì bỏ qua hai nguồn đó.
  const plainText = stripFishTags(cleanText);
  const textFor = (name) => (name === 'fish' ? cleanText : plainText);
  if (!plainText) {
    for (let i = chain.length - 1; i >= 0; i -= 1) if (chain[i] !== 'fish') chain.splice(i, 1);
    if (!chain.length) return { ok: false, error: 'Empty text' };
  }
  const hedgeMs = Number.isFinite(options.deps?.hedgeMs) ? options.deps.hedgeMs : hedgeDelayFor(plainText);
  const aborted = { ok: false, aborted: true, error: 'Aborted' };

  const errors = [];
  for (let i = 0; i < chain.length; i += 1) {
    const name = chain[i];
    const prev = i > 0 ? PROVIDER_NAMES[chain[i - 1]] : '';

    // MiniMax rồi VieNeu: chờ MiniMax một chút, quá thì đọc song song (2.1c).
    if (name === 'minimax' && chain[i + 1] === 'vieneu') {
      const res = await synthesizeHedged(plainText, cfg, externalSignal, {
        synthesizers,
        usage,
        log,
        minimaxKey,
        now,
        hedgeMs
      });
      if (res?.aborted) return res;
      if (!res?.ok) {
        // Cả MiniMax và VieNeu cùng hỏng: còn nguồn sau (Fish) thì thử tiếp.
        errors.push(res?.error || 'MiniMax và VieNeu không đọc được');
        const next = chain[i + 2];
        if (next) {
          log(`MiniMax và VieNeu cùng lỗi, tự chuyển dự phòng sang ${PROVIDER_NAMES[next]}`);
          i += 1; // bỏ qua VieNeu, vòng lặp tự cộng thêm 1
          continue;
        }
        return { ...res, error: errors.join(' | ') };
      }
      if (i === 0) return res;
      if (!res.usedFallback) usage.recordFallback();
      return {
        ...res,
        usedFallback: true,
        fallbackFrom: prev,
        fallbackTo: PROVIDER_NAMES[res.provider] || PROVIDER_NAMES.minimax,
        fallbackReason: [...errors, res.fallbackReason].filter(Boolean).join(' | ').slice(0, 200)
      };
    }

    try {
      // Còn nguồn đỡ phía sau thì không chờ lâu.
      const opts = {};
      if (name === 'fish') opts.timeoutMs = i + 1 < chain.length ? FISH_TIMEOUT_MS : MINIMAX_TIMEOUT_MS;
      if (name === 'minimax' && i + 1 < chain.length) opts.timeoutMs = MINIMAX_HEDGED_TIMEOUT_MS;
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

// Chờ MiniMax bao lâu trước khi đọc song song: câu dài thì MiniMax làm lâu hơn
// là chuyện thường, nên cho thêm thời gian (tối đa 5 giây).
function hedgeDelayFor(text) {
  const extra = Math.max(0, String(text || '').length - 40) * 25;
  return Math.min(MINIMAX_HEDGE_MAX_MS, MINIMAX_HEDGE_MS + extra);
}

// MiniMax trước; quá thời gian chờ mà chưa xong thì đọc song song bằng VieNeu,
// bên nào xong trước thắng, bên kia bị huỷ. MiniMax hỏng thì sang VieNeu ngay.
// Chậm một câu thì chỉ câu đó đọc VieNeu; chậm hai câu liền mới nghỉ MiniMax.
async function synthesizeHedged(text, cfg, externalSignal, { synthesizers, usage, log, minimaxKey, now, hedgeMs }) {
  const aborted = () => ({ ok: false, aborted: true, error: 'Aborted' });
  if (externalSignal?.aborted) return aborted();
  const mmCtrl = new AbortController();
  const vnCtrl = new AbortController();
  const unlinkMm = linkAbortSignal(mmCtrl, externalSignal);
  const unlinkVn = linkAbortSignal(vnCtrl, externalSignal);
  const errors = [];

  const settle = (p) =>
    Promise.resolve()
      .then(() => p())
      .then(
        (res) => ({ ok: Boolean(res?.ok), res }),
        (err) => ({ ok: false, err })
      );
  const errText = (r) => {
    if (r.err) return r.err.name === 'AbortError' ? 'quá thời gian chờ' : r.err.message || String(r.err);
    return r.res?.error || 'không có tiếng';
  };
  const asFallback = (res, reason = errors.join(' | ')) => {
    usage.recordFallback();
    return {
      ...res,
      usedFallback: true,
      fallbackFrom: PROVIDER_NAMES.minimax,
      fallbackTo: PROVIDER_NAMES.vieneu,
      fallbackReason: String(reason || '').slice(0, 200)
    };
  };
  const minimaxOk = (res) => {
    minimaxSlowStreak = 0;
    usage.recordTtsUsage({ provider: 'minimax', chars: text.length });
    return res;
  };
  // Lỗi thật của MiniMax (kể cả hết tiền) quyết định nghỉ bao lâu.
  const minimaxFailed = (r) => pauseMinimaxAfterFailure(r.err || new Error(errText(r)), minimaxKey, now());

  let timer = null;
  try {
    const mm = settle(() => synthesizers.minimax(text, cfg, mmCtrl.signal, { timeoutMs: MINIMAX_HEDGED_TIMEOUT_MS }));
    const hedge = new Promise((resolve) => {
      timer = setTimeout(() => resolve('hedge'), Math.max(0, hedgeMs));
    });
    const first = await Promise.race([mm, hedge]);

    if (first !== 'hedge') {
      clearTimeout(timer);
      if (first.ok) return minimaxOk(first.res);
      if (externalSignal?.aborted) return aborted();
      // MiniMax hỏng hẳn: sang VieNeu ngay.
      errors.push(`MiniMax: ${errText(first)}`);
      minimaxFailed(first);
      log(`MiniMax lỗi (${errText(first)}), tự chuyển dự phòng sang VieNeu`);
      const vn = await settle(() => synthesizers.vieneu(text, cfg, vnCtrl.signal));
      if (vn.ok) {
        usage.recordTtsUsage({ provider: 'vieneu', chars: text.length });
        return asFallback(vn.res);
      }
      if (externalSignal?.aborted) return aborted();
      errors.push(`VieNeu: ${errText(vn)}`);
      return { ok: false, error: errors.join(' | ') };
    }

    // MiniMax chậm: đọc song song bằng VieNeu.
    const vn = settle(() => synthesizers.vieneu(text, cfg, vnCtrl.signal));
    const tagged = [mm.then((r) => ({ who: 'minimax', ...r })), vn.then((r) => ({ who: 'vieneu', ...r }))];
    let winner = await Promise.race(tagged);
    if (!winner.ok) {
      errors.push(`${PROVIDER_NAMES[winner.who]}: ${errText(winner)}`);
      if (winner.who === 'minimax') minimaxFailed(winner);
      if (externalSignal?.aborted) return aborted();
      // Bên xong trước hỏng: chờ bên còn lại, nhưng anh nói chen thì dừng ngay.
      const other = winner.who === 'minimax' ? tagged[1] : tagged[0];
      const stop = new Promise((resolve) => {
        if (!externalSignal) return;
        externalSignal.addEventListener('abort', () => resolve('aborted'), { once: true });
      });
      const next = await Promise.race([other, stop]);
      if (next === 'aborted') return aborted();
      winner = next;
      if (!winner.ok) {
        errors.push(`${PROVIDER_NAMES[winner.who]}: ${errText(winner)}`);
        if (winner.who === 'minimax') minimaxFailed(winner);
      }
    }
    if (externalSignal?.aborted) return aborted();

    if (winner.ok && winner.who === 'minimax') {
      vnCtrl.abort();
      return minimaxOk(winner.res);
    }
    if (winner.ok) {
      mmCtrl.abort();
      // MiniMax có thể báo lỗi thật (hết tiền) ngay sau khi bị VieNeu vượt.
      mm.then((r) => {
        if (!r.ok && !(r.err?.name === 'AbortError')) minimaxFailed(r);
      });
      minimaxSlowStreak += 1;
      if (minimaxSlowStreak >= 2) {
        minimaxSlowStreak = 0;
        pauseMinimax(minimaxKey, MINIMAX_DOWN_PAUSE_MS, now());
        log('MiniMax chậm hai câu liền, tạm nghỉ MiniMax 1 phút, đọc bằng VieNeu');
      } else {
        log(`MiniMax chậm quá ${hedgeMs} ms, câu này đọc bằng VieNeu`);
      }
      usage.recordTtsUsage({ provider: 'vieneu', chars: text.length });
      return asFallback(winner.res, errors.length ? errors.join(' | ') : `MiniMax: chậm quá ${hedgeMs} ms`);
    }
    return { ok: false, error: errors.join(' | ') };
  } finally {
    clearTimeout(timer);
    unlinkMm();
    unlinkVn();
  }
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
  } else if (p === 'vieneu') {
    text = `VieNeu (trên máy) · giọng ${String(cfg.vieneuVoice || '').trim() || 'Trúc Ly'}`;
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
  hedgeDelayFor,
  _resetTtsState
};
