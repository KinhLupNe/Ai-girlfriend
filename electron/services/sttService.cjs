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
  const timer = setTimeout(() => controller.abort(), 20000);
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
                text: `Transcribe the spoken audio accurately in ${langHint}. Return ONLY the exact transcribed words with no quotes, markdown, or extra explanation. If there is only noise or silence with no clear speech, reply exactly [SILENCE].`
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
      return { ok: false, error: `Gemini STT HTTP ${res.status}: ${errText.slice(0, 200)}` };
    }

    const json = await res.json();
    const rawText = json?.choices?.[0]?.message?.content || '';
    const text = filterHallucination(rawText);
    return {
      ok: true,
      text,
      rawText,
      latencyMs: Date.now() - startedAt
    };
  } catch (err) {
    if (externalSignal?.aborted || err.name === 'AbortError') {
      return { ok: false, aborted: true, error: 'Aborted' };
    }
    return { ok: false, error: err.message };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
  }
}

async function transcribeWav(wavBytes, cfg, externalSignal) {
  if (cfg.sttProvider === 'webspeech') {
    return { ok: false, error: 'Đang chọn Web Speech API (chạy trên trình duyệt).' };
  }

  const buffer = Buffer.isBuffer(wavBytes) ? wavBytes : Buffer.from(wavBytes);
  if (buffer.length < 1024) {
    return { ok: true, text: '' };
  }

  if (cfg.sttProvider === 'gemini') {
    return transcribeWithGemini(buffer, cfg, externalSignal);
  }

  const apiKey = (cfg.sttApiKey || '').trim();
  const isCustomLocal =
    cfg.sttProvider === 'custom' &&
    /localhost|127\.0\.0\.1/i.test(cfg.sttBaseUrl || '');

  if (!apiKey && !isCustomLocal) {
    return { ok: false, error: 'Chưa nhập STT API Key (Groq / OpenAI).' };
  }

  const endpoint = getSttEndpoint(cfg);
  const model = (cfg.sttModel || 'whisper-large-v3-turbo').trim();
  const language = (cfg.sttLanguage || 'vi').trim();

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', model);
  if (language) {
    form.append('language', language);
  }
  form.append('response_format', 'json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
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
      return { ok: false, error: `STT HTTP ${res.status}: ${errText.slice(0, 200)}` };
    }

    const json = await res.json();
    const rawText = json?.text || '';
    const text = filterHallucination(rawText);
    return {
      ok: true,
      text,
      rawText,
      latencyMs: Date.now() - startedAt
    };
  } catch (err) {
    if (externalSignal?.aborted || err.name === 'AbortError') {
      return { ok: false, aborted: true, error: 'Aborted' };
    }
    return { ok: false, error: err.message };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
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

module.exports = {
  filterHallucination,
  getSttEndpoint,
  transcribeWav,
  testSttConnection
};
