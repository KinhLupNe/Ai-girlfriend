const { runWithRetryAndFallback, isUserAborted } = require('./resilience.cjs');
const telemetry = require('./telemetry.cjs');
const usageTracker = require('./usageTracker.cjs');

const SILENCE_HALLUCINATIONS = [
  /^cảm ơn(?: các bạn)? đã (?:xem|theo dõi|lắng nghe)/i,
  /^hãy (?:like|subscribe|đăng ký)/i,
  /^subtitles by/i,
  /^amara\.org/i,
  /^thank you for watching/i,
  /^thanks for watching/i,
  /^please subscribe/i,
  /^you$/i,
  /^\[silence\]$/i,
  /^\.+$/
];

function filterHallucination(text) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return '';

  // Strip isolated punctuation / filler noise
  const alphaNum = cleaned.replace(/[\s.,!?;:~…\-–—'"()[\]]+/g, '');
  if (alphaNum.length < 2) return '';

  for (const re of SILENCE_HALLUCINATIONS) {
    if (re.test(cleaned)) {
      return '';
    }
  }
  return cleaned;
}

// 10/12/2026: câu Lym vừa nói làm câu gợi ý cho bộ nhận giọng ("anh có nhớ em không"
// giúp nghe đúng "có chứ" thay vì "có chú"). Bỏ thẻ, emoji; lấy 200 ký tự cuối.
function buildSttContext(text) {
  return String(text || '')
    .replace(/\[[a-z_]+:[^\]]*\]/gi, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Câu hỏi của Lym thường nằm ở cuối: lấy phần cuối.
    .slice(-200)
    .trim();
}

// Lúc im lặng, Whisper hay chép lại nguyên câu gợi ý: coi như không nói gì.
function dropEchoedContext(text, context) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[\s.,!?;:…"'~-]+/g, ' ').trim();
  const t = norm(text);
  return t && context && t === norm(context) ? '' : text;
}

function getSttEndpoint(cfg) {
  let baseUrl = (cfg.sttBaseUrl || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    if (cfg.sttProvider === 'openai') baseUrl = 'https://api.openai.com/v1';
    else baseUrl = 'https://api.groq.com/openai/v1';
  }
  if (baseUrl.endsWith('/audio/transcriptions')) return baseUrl;
  return `${baseUrl}/audio/transcriptions`;
}

function getGeminiSttConfig(cfg) {
  const apiKey = (cfg.sttApiKey || cfg.llmApiKey || '').trim();
  const baseUrl = (
    cfg.sttBaseUrl || 'https://generativelanguage.googleapis.com/v1beta/openai'
  )
    .trim()
    .replace(/\/+$/, '');
  const sttModel = (cfg.sttModel || '').trim();
  const model =
    sttModel && /gemini/i.test(sttModel)
      ? sttModel
      : /gemini/i.test(cfg.llmModel || '')
        ? cfg.llmModel.trim()
        : 'gemini-2.5-flash';
  return { apiKey, baseUrl, model };
}

function estimateWavDurationSec(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length <= 44) return 0.1;
  try {
    if (
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WAVE'
    ) {
      const byteRate = buffer.readUInt32LE(28);
      if (byteRate > 0) {
        return Math.max(0.1, (buffer.length - 44) / byteRate);
      }
    }
  } catch {
    // ignore malformed wav header
  }
  return Math.max(0.1, (buffer.length - 44) / 32000);
}

async function transcribeWithGemini(buffer, cfg, externalSignal) {
  const { apiKey, baseUrl, model } = getGeminiSttConfig(cfg);
  if (!apiKey) {
    return {
      ok: false,
      error: 'Chưa có Gemini API Key (nhập ở mục LLM hoặc STT).'
    };
  }

  const language = (cfg.sttLanguage || 'vi').trim();
  const langHint =
    language === 'vi'
      ? 'Vietnamese'
      : language === 'en'
        ? 'English'
        : language || 'the spoken language';

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 10000);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      return { ok: false, aborted: true, error: 'Aborted' };
    }
    externalSignal.addEventListener('abort', onAbort, { once: true });
  }

  const startedAt = Date.now();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        max_tokens: 256,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Transcribe the spoken audio accurately in ${langHint}. Return ONLY the exact transcribed words with no quotes, markdown, or extra explanation. If there is only noise or silence with no clear speech, reply exactly [SILENCE].${cfg.sttContextText ? ` Context (do not transcribe it): the speaker is answering this line: "${cfg.sttContextText}". Use it only to pick the right words for unclear sounds.` : ''}`
              },
              {
                type: 'input_audio',
                input_audio: {
                  data: buffer.toString('base64'),
                  format: 'wav'
                }
              }
            ]
          }
        ]
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const err = new Error(`Gemini STT HTTP ${res.status}: ${errText.slice(0, 200)}`);
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    const rawText = json?.choices?.[0]?.message?.content || '';
    const text = dropEchoedContext(filterHallucination(rawText), cfg.sttContextText);
    return {
      ok: true,
      text,
      rawText,
      latencyMs: Date.now() - startedAt
    };
  } catch (err) {
    if (timedOut && !(externalSignal && externalSignal.aborted)) {
      const te = new Error('STT timeout sau 10s (máy chủ phản hồi chậm)');
      te.isTimeout = true;
      throw te;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
  }
}

async function transcribeSingleTarget(buffer, targetCfg, externalSignal) {
  if (targetCfg.sttProvider === 'gemini') {
    return transcribeWithGemini(buffer, targetCfg, externalSignal);
  }

  const apiKey = (targetCfg.sttApiKey || '').trim();
  const isCustomLocal =
    targetCfg.sttProvider === 'custom' &&
    /localhost|127\.0\.0\.1/i.test(targetCfg.sttBaseUrl || '');

  if (!apiKey && !isCustomLocal) {
    throw new Error('Chưa nhập STT API Key (Groq / OpenAI).');
  }

  const endpoint = getSttEndpoint(targetCfg);
  const model = (targetCfg.sttModel || 'whisper-large-v3-turbo').trim();
  const language = (targetCfg.sttLanguage || 'vi').trim();

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', model);
  if (language) {
    form.append('language', language);
  }
  if (targetCfg.sttContextText) {
    form.append('prompt', targetCfg.sttContextText);
  }
  form.append('temperature', '0');
  form.append('response_format', 'json');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 10000);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    }
    externalSignal.addEventListener('abort', onAbort, { once: true });
  }

  const startedAt = Date.now();
  try {
    const headers = {};
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: form
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const err = new Error(`STT HTTP ${res.status}: ${errText.slice(0, 200)}`);
      err.status = res.status;
      throw err;
    }

    const json = await res.json();
    const rawText = json?.text || '';
    const text = dropEchoedContext(filterHallucination(rawText), targetCfg.sttContextText);
    return {
      ok: true,
      text,
      rawText,
      latencyMs: Date.now() - startedAt
    };
  } catch (err) {
    if (timedOut && !(externalSignal && externalSignal.aborted)) {
      const te = new Error('STT timeout sau 10s (máy chủ phản hồi chậm)');
      te.isTimeout = true;
      throw te;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
  }
}

function resolveSttFallbackTarget(cfg) {
  if (!cfg.sttFallbackEnabled) {
    const canAutoGemini =
      cfg.sttProvider !== 'gemini' &&
      Boolean((cfg.llmApiKey || '').trim()) &&
      (/generativelanguage\.googleapis\.com/i.test(cfg.llmBaseUrl || '') ||
        /gemini/i.test(cfg.llmModel || ''));
    if (!canAutoGemini) return null;

    const gCfg = getGeminiSttConfig({ ...cfg, sttApiKey: '', sttBaseUrl: '', sttModel: '' });
    if (!gCfg.apiKey) return null;
    return {
      label: `gemini (${gCfg.model})`,
      cfg: {
        ...cfg,
        sttProvider: 'gemini',
        sttBaseUrl: gCfg.baseUrl,
        sttApiKey: gCfg.apiKey,
        sttModel: gCfg.model
      }
    };
  }
  const fbProvider = cfg.sttFallbackProvider || 'gemini';
  const defaultModel =
    fbProvider === 'gemini'
      ? /gemini/i.test(cfg.llmModel || '')
        ? cfg.llmModel.trim()
        : 'gemini-2.5-flash'
      : fbProvider === 'openai'
        ? 'whisper-1'
        : 'whisper-large-v3-turbo';
  const fbModel = (cfg.sttFallbackModel || '').trim() || defaultModel;
  const fbBaseUrl = (cfg.sttFallbackBaseUrl || '').trim();
  const fbApiKey = (cfg.sttFallbackApiKey || '').trim();

  if (fbProvider === 'gemini') {
    if (!fbApiKey && !(cfg.llmApiKey || '').trim()) return null;
  } else if (fbProvider === 'custom' && /localhost|127\.0\.0\.1/i.test(fbBaseUrl)) {
    // local custom whisper does not require an API key
  } else if (!fbApiKey) {
    return null;
  }

  const sameAsPrimary =
    fbProvider === cfg.sttProvider &&
    fbBaseUrl === (cfg.sttBaseUrl || '').trim() &&
    fbModel === (cfg.sttModel || '').trim();
  if (sameAsPrimary) return null;

  return {
    label: `${fbProvider} (${fbModel})`,
    cfg: {
      ...cfg,
      sttProvider: fbProvider,
      sttBaseUrl: fbBaseUrl,
      sttApiKey: fbApiKey,
      sttModel: fbModel
    }
  };
}

async function transcribeWav(wavBytes, cfg, externalSignal) {
  if (cfg.sttProvider === 'webspeech') {
    return { ok: false, error: 'Đang chọn Web Speech API (chạy trên trình duyệt).' };
  }

  const buffer = Buffer.isBuffer(wavBytes) ? wavBytes : Buffer.from(wavBytes);
  if (buffer.length < 1024) {
    return { ok: true, text: '' };
  }

  const primaryTarget = {
    label: `${cfg.sttProvider || 'groq'} (${(cfg.sttModel || 'default').trim()})`,
    cfg
  };
  const fallbackTarget = resolveSttFallbackTarget(cfg);

  try {
    const outcome = await runWithRetryAndFallback({
      moduleName: 'stt',
      primaryTarget,
      fallbackTarget,
      maxRetries: cfg.resilienceMaxRetries ?? 1,
      signal: externalSignal,
      onEvent: (evt) => {
        if (evt.type === 'retry') {
          telemetry.recordEvent(
            'stt',
            `Thử lại STT lần ${evt.attempt}/${evt.maxRetries}: ${evt.error}`,
            'warn'
          );
        } else if (evt.type === 'fallback') {
          telemetry.recordEvent(
            'stt',
            `Chuyển dự phòng STT: ${evt.from} → ${evt.to} (${evt.error})`,
            'warn'
          );
          usageTracker.recordFallback();
        }
      },
      // Dự phòng cũng nhận câu gợi ý.
      execute: (target) =>
        transcribeSingleTarget(buffer, { ...target.cfg, sttContextText: cfg.sttContextText || '' }, externalSignal)
    });

    usageTracker.recordSttUsage({ audioSec: estimateWavDurationSec(buffer) });
    return {
      ...outcome.value,
      usedFallback: outcome.usedFallback,
      fallbackFrom: outcome.fallbackFrom || '',
      fallbackTo: outcome.fallbackTo || ''
    };
  } catch (err) {
    if (isUserAborted(externalSignal) || (err.name === 'AbortError' && externalSignal?.aborted)) {
      return { ok: false, aborted: true, error: 'Aborted' };
    }
    return { ok: false, error: err.message };
  }
}

async function testSttConnection(cfg = {}) {
  if (cfg.sttProvider === 'webspeech') {
    return { ok: true, message: 'Web Speech API không cần kiểm tra khóa API.' };
  }

  if (cfg.sttProvider === 'gemini') {
    const { apiKey, baseUrl, model } = getGeminiSttConfig(cfg);
    if (!apiKey) {
      return { ok: false, error: 'Chưa có Gemini API Key (nhập ở mục LLM hoặc STT).' };
    }
    const startedAt = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Trả lời đúng 1 chữ: OK' }],
          max_tokens: 12
        })
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return { ok: false, error: `Gemini STT HTTP ${res.status}: ${errText.slice(0, 160)}` };
      }
      return {
        ok: true,
        message: `Kết nối Gemini STT OK (${model}, ${Date.now() - startedAt}ms)`
      };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  const baseUrl = (cfg.sttBaseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = (cfg.sttApiKey || '').trim();
  const isLocal = cfg.sttProvider === 'custom' && /localhost|127\.0\.0\.1/i.test(baseUrl);
  if (!baseUrl) return { ok: false, error: 'Thiếu STT Base URL.' };
  if (!apiKey && !isLocal) return { ok: false, error: 'Chưa nhập STT API Key.' };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      signal: controller.signal,
      headers
    });
    clearTimeout(timer);

    if (res.ok) {
      return { ok: true, message: `Kết nối STT OK (${cfg.sttProvider})` };
    }
    if (isLocal && res.status === 404) {
      return { ok: true, message: 'Server Whisper local đang phản hồi.' };
    }
    const errText = await res.text().catch(() => '');
    return { ok: false, error: `HTTP ${res.status}: ${errText.slice(0, 140)}` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function testSttFallbackConnection(cfg = {}) {
  const fbProvider = cfg.sttFallbackProvider || 'gemini';
  const defaultBaseUrl =
    fbProvider === 'gemini'
      ? 'https://generativelanguage.googleapis.com/v1beta/openai/'
      : fbProvider === 'openai'
        ? 'https://api.openai.com/v1'
        : fbProvider === 'groq'
          ? 'https://api.groq.com/openai/v1'
          : '';
  return testSttConnection({
    ...cfg,
    sttProvider: fbProvider,
    sttBaseUrl: (cfg.sttFallbackBaseUrl || '').trim() || defaultBaseUrl,
    sttApiKey: (cfg.sttFallbackApiKey || '').trim(),
    sttModel: (cfg.sttFallbackModel || '').trim()
  });
}

module.exports = {
  buildSttContext,
  filterHallucination,
  getSttEndpoint,
  estimateWavDurationSec,
  transcribeWav,
  testSttConnection,
  testSttFallbackConnection
};
