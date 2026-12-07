const { MsEdgeTTS, OUTPUT_FORMAT, ProsodyOptions } = require('msedge-tts');
const { normalizeForTts } = require('./ttsNormalizer.cjs');
const telemetry = require('./telemetry.cjs');
const usageTracker = require('./usageTracker.cjs');

// MiniMax báo hết tiền/quota thì lần nào gọi cũng hỏng: tạm bỏ qua một lúc để
// mỗi câu không phải chờ thêm một request thất bại trước khi sang Edge TTS.
const MINIMAX_BILLING_PAUSE_MS = 10 * 60 * 1000;
const MINIMAX_BILLING_ERROR_RE = /insufficient|credit|balance|quota|top-?up|余额|欠费/i;
let minimaxPausedUntil = 0;
let minimaxPausedKey = '';

// Endpoint Edge miễn phí hay đóng stream (hoặc trả rất chậm) khi SSML có chỉnh
// pitch/rate, còn giọng gốc thì ổn định ~1s. Hỏng một lần là tạm dùng giọng gốc.
const EDGE_PROSODY_PAUSE_MS = 30 * 60 * 1000;
const EDGE_PROSODY_SLOW_MS = 3500;
let edgeProsodyPausedUntil = 0;

function isMinimaxPaused(apiKey) {
  return Date.now() < minimaxPausedUntil && minimaxPausedKey === apiKey;
}

function pauseMinimaxIfBilling(err, apiKey) {
  if (!MINIMAX_BILLING_ERROR_RE.test(String(err?.message || err || ''))) return false;
  minimaxPausedUntil = Date.now() + MINIMAX_BILLING_PAUSE_MS;
  minimaxPausedKey = apiKey;
  telemetry.recordEvent(
    'tts',
    'MiniMax hết credit/quota: tạm bỏ qua MiniMax 10 phút, đọc thẳng bằng Edge TTS',
    'warn'
  );
  return true;
}

function pauseEdgeProsody(reason) {
  const alreadyPaused = Date.now() < edgeProsodyPausedUntil;
  edgeProsodyPausedUntil = Date.now() + EDGE_PROSODY_PAUSE_MS;
  if (!alreadyPaused) {
    telemetry.recordEvent(
      'tts',
      `Edge TTS không ổn định khi chỉnh cao độ/tốc độ giọng (${reason}): tạm dùng giọng gốc 30 phút`,
      'warn'
    );
  }
}

function isNeutralProsodyValue(value) {
  const v = String(value || '').trim();
  return !v || /^[+-]?0+(\.0+)?(hz|%|st)?$/i.test(v) || /^1(\.0+)?$/.test(v);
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

function escapeXmlForSsml(text = '') {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function synthesizeEdgeOnce(text, voice, prosody, externalSignal) {
  if (externalSignal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const tts = new MsEdgeTTS({ connectionTimeoutMs: 10000, synthesisTimeoutMs: 15000 });
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

  const safeText = escapeXmlForSsml(text);
  const { audioStream } = prosody ? tts.toStream(safeText, prosody) : tts.toStream(safeText);

  const buffer = await new Promise((resolve, reject) => {
    const chunks = [];
    const timeout = setTimeout(() => {
      reject(new Error('Edge TTS timeout'));
    }, 12000);

    const onAbort = () => {
      clearTimeout(timeout);
      reject(new DOMException('Aborted', 'AbortError'));
    };

    if (externalSignal) {
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }

    audioStream.on('data', (chunk) => chunks.push(chunk));
    audioStream.on('end', () => {
      clearTimeout(timeout);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
      const out = Buffer.concat(chunks);
      if (out.length === 0) {
        reject(new Error('Edge TTS returned empty audio'));
        return;
      }
      resolve(out);
    });
    audioStream.on('error', (err) => {
      clearTimeout(timeout);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
      reject(err);
    });
  }).finally(() => {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  });

  return buffer;
}

async function synthesizeEdgeTts(text, cfg, externalSignal) {
  const voice = (cfg.edgeVoice || 'vi-VN-HoaiMyNeural').trim();
  const pitch = String(cfg.edgePitch ?? '+8Hz').trim();
  const rate = String(cfg.edgeRate ?? '+5%').trim();
  let prosody;
  if (!isNeutralProsodyValue(pitch) || !isNeutralProsodyValue(rate)) {
    prosody = new ProsodyOptions();
    if (pitch) prosody.pitch = pitch;
    if (rate) prosody.rate = rate;
  }

  // Lượt thử: chỉnh giọng (nếu có và chưa bị tạm tắt) -> giọng gốc -> giọng gốc.
  const attempts = [];
  if (prosody && Date.now() >= edgeProsodyPausedUntil) attempts.push(prosody);
  while (attempts.length < 3) attempts.push(undefined);

  let lastErr = null;

  for (let i = 0; i < attempts.length; i += 1) {
    if (externalSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const useProsody = attempts[i];
    const startedAt = Date.now();
    try {
      const buffer = await synthesizeEdgeOnce(text, voice, useProsody, externalSignal);
      if (useProsody && Date.now() - startedAt > EDGE_PROSODY_SLOW_MS) {
        pauseEdgeProsody(`chậm ${Date.now() - startedAt}ms`);
      }
      return {
        ok: true,
        mime: 'audio/mpeg',
        base64: buffer.toString('base64'),
        provider: 'edge'
      };
    } catch (err) {
      if (externalSignal?.aborted || err?.name === 'AbortError') {
        throw err;
      }
      lastErr = err;
      if (useProsody) {
        // Lỗi do chỉnh giọng: chuyển ngay sang giọng gốc, không chờ.
        pauseEdgeProsody(err?.message || String(err));
        continue;
      }
      if (i < attempts.length - 1) {
        telemetry.recordEvent(
          'tts',
          `Edge TTS thử lại lần ${i + 1}/${attempts.length}: ${err?.message || err}`,
          'warn'
        );
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 300);
          if (externalSignal) {
            externalSignal.addEventListener(
              'abort',
              () => {
                clearTimeout(timer);
                resolve();
              },
              { once: true }
            );
          }
        });
      }
    }
  }

  throw lastErr || new Error('Edge TTS failed');
}

async function synthesizeSpeech(text, cfg, externalSignal, options = {}) {
  const rawText = String(text || '').trim();
  if (!rawText) return { ok: false, error: 'Empty text' };

  const cleanText = normalizeForTts(rawText, cfg);
  if (!cleanText) return { ok: false, error: 'Empty text' };

  if (externalSignal?.aborted) {
    return { ok: false, aborted: true, error: 'Aborted' };
  }

  const effectiveProvider = options.providerOverride || cfg.ttsProvider || 'minimax';

  const minimaxKey = (cfg.minimaxApiKey || '').trim();
  if (effectiveProvider === 'minimax' && minimaxKey) {
    let err = null;
    if (isMinimaxPaused(minimaxKey)) {
      err = new Error('MiniMax đang tạm bỏ qua vì hết credit/quota');
    } else {
      try {
        const mmRes = await synthesizeMiniMax(cleanText, cfg, externalSignal);
        if (mmRes?.ok) {
          usageTracker.recordTtsUsage({ provider: 'minimax', chars: cleanText.length });
        }
        return mmRes;
      } catch (mmErr) {
        if (externalSignal?.aborted || mmErr.name === 'AbortError') {
          return { ok: false, aborted: true, error: 'Aborted' };
        }
        err = mmErr;
        if (!pauseMinimaxIfBilling(mmErr, minimaxKey) && cfg.ttsAutoFallback) {
          telemetry.recordEvent(
            'tts',
            `MiniMax lỗi (${mmErr.message}), tự chuyển dự phòng sang Edge TTS`,
            'warn'
          );
        }
      }
    }
    if (!cfg.ttsAutoFallback) {
      return { ok: false, error: err.message };
    }
    usageTracker.recordFallback();
    try {
      const edgeFallback = await synthesizeEdgeTts(cleanText, cfg, externalSignal);
      if (edgeFallback?.ok) {
        usageTracker.recordTtsUsage({ provider: 'edge', chars: cleanText.length });
      }
      return {
        ...edgeFallback,
        usedFallback: true,
        fallbackFrom: 'MiniMax',
        fallbackTo: 'Edge TTS'
      };
    } catch (fbErr) {
      if (externalSignal?.aborted || fbErr.name === 'AbortError') {
        return { ok: false, aborted: true, error: 'Aborted' };
      }
      return { ok: false, error: `${err.message} | Edge TTS fallback lỗi: ${fbErr.message}` };
    }
  }

  try {
    const edgeRes = await synthesizeEdgeTts(cleanText, cfg, externalSignal);
    if (edgeRes?.ok) {
      usageTracker.recordTtsUsage({ provider: 'edge', chars: cleanText.length });
    }
    return edgeRes;
  } catch (err) {
    if (externalSignal?.aborted || err.name === 'AbortError') {
      return { ok: false, aborted: true, error: 'Aborted' };
    }
    return { ok: false, error: err.message };
  }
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
  synthesizeEdgeTts,
  synthesizeSpeech,
  fetchMinimaxVoices
};
