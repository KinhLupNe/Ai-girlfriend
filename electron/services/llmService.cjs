const { PERSONALITY_PROMPTS } = require('./configStore.cjs');
const memoryStore = require('./memoryStore.cjs');
const screenService = require('./screenService.cjs');

let weatherCache = { text: '', fetchedAt: 0, city: '' };

function formatNow() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    full: now.toLocaleString('vi-VN', { hour12: false })
  };
}

async function fetchWeatherSummary(city) {
  const normalizedCity = (city || '').trim();
  const now = Date.now();
  if (
    weatherCache.text &&
    weatherCache.city === normalizedCity &&
    now - weatherCache.fetchedAt < 30 * 60 * 1000
  ) {
    return weatherCache.text;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const url = `https://wttr.in/${encodeURIComponent(normalizedCity)}?format=j1`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'lym-companion/1.0' }
    });
    clearTimeout(timer);
    if (!res.ok) return '';

    const data = await res.json();
    const cur = data?.current_condition?.[0];
    const area = data?.nearest_area?.[0];
    if (!cur) return '';

    const areaName = area?.areaName?.[0]?.value || normalizedCity || 'khu vực hiện tại';
    const tempC = cur.temp_C;
    const feelsC = cur.FeelsLikeC;
    const desc = cur.weatherDesc?.[0]?.value || '';
    const humidity = cur.humidity;
    const summary = `${areaName}: ${tempC}°C (cảm giác ${feelsC}°C), ${desc}, độ ẩm ${humidity}%`;
    weatherCache = { text: summary, fetchedAt: now, city: normalizedCity };
    return summary;
  } catch {
    return '';
  }
}

function buildStreamingSystemInstruction(cfg, memory, weatherText, sceneSummary) {
  const nowInfo = formatNow();
  const name = cfg.characterName || 'Lym';
  const basePrompt = (
    cfg.systemPrompt ||
    PERSONALITY_PROMPTS[cfg.personality] ||
    PERSONALITY_PROMPTS.tsundere
  ).replace(/\{\{NAME\}\}/g, name);

  const factsBlock =
    memory.facts.length > 0
      ? memory.facts.map((f, idx) => `${idx + 1}. [${f.date}] ${f.text}`).join('\n')
      : '(Chưa có ghi nhớ dài hạn nào)';

  const sceneBlock = sceneSummary
    ? `\n[BỐI CẢNH MÀN HÌNH GẦN NHẤT]: ${sceneSummary}`
    : '';

  return [
    basePrompt,
    '',
    `[THỜI GIAN HIỆN TẠI]: ${nowInfo.full} (${nowInfo.date} ${nowInfo.time})`,
    weatherText
      ? `[THỜI TIẾT BÊN NGOÀI]: ${weatherText}`
      : '[THỜI TIẾT BÊN NGOÀI]: (Không có dữ liệu)',
    `[TRÍ NHỚ DÀI HẠN VỀ ANH]:\n${factsBlock}${sceneBlock}`,
    '',
    '[ĐỊNH DẠNG STREAMING BẮT BUỘC]:',
    '- Khi có lịch sử trò chuyện kèm mốc giờ trước đó, hãy liên kết tự nhiên với hiện tại.',
    '- Dòng đầu tiên BẮT BUỘC mở đầu bằng đúng 1 tag cảm xúc theo mẫu [emotion:tsundere] (chọn 1 trong các giá trị: tsundere, teasing, excited, happy, angry, sad, shy, neutral).',
    '- Ngay sau tag là câu trả lời tự nhiên bằng tiếng Việt (1-3 câu ngắn gọn để đọc TTS mượt). Không dùng markdown, gạch đầu dòng, emoji hay dấu ngoặc vuông khác.',
    '- Nếu phát hiện sự kiện/sở thích mới đáng nhớ về anh, thêm đúng 1 dòng cuối: [memory:tóm tắt ngắn 1 câu]. Nếu không có gì mới thì bỏ qua dòng [memory:...].'
  ].join('\n');
}

function parseStreamingCompleteText(rawText) {
  let text = String(rawText || '').trim();
  let emotion = 'neutral';
  let newMemory = '';

  const emoMatch =
    text.match(/^\s*\[emotion:([a-zA-Z_-]+)\]\s*/i) ||
    text.match(/^\s*\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]\s*/i);
  if (emoMatch) {
    emotion = emoMatch[1].toLowerCase();
    text = text.slice(emoMatch[0].length);
  }

  const memMatch = text.match(/\s*\[memory:([^\]]+)\]\s*$/i);
  if (memMatch) {
    newMemory = memMatch[1].trim();
    text = text.slice(0, memMatch.index).trim();
  }

  // Strip any stray bracket tags
  text = text
    .replace(/\[(?:emotion|memory):[^\]]*\]/gi, '')
    .replace(/\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]/gi, '')
    .trim();

  return {
    reply: text || 'Hử? Em nghe đây, anh nói lại xem nào.',
    emotion,
    newMemory
  };
}

function parseVisionGatekeeperJson(rawText, mode = 'smart') {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const tryParse = (str) => {
    const obj = JSON.parse(str);
    if (!obj || typeof obj !== 'object') return null;
    return {
      should_speak: Boolean(obj.should_speak),
      need_ask: Boolean(obj.need_ask),
      urgency: ['none', 'low', 'normal', 'high'].includes(obj.urgency) ? obj.urgency : 'normal',
      scene_summary: typeof obj.scene_summary === 'string' ? obj.scene_summary.trim() : '',
      emotion: typeof obj.emotion === 'string' ? obj.emotion.trim().toLowerCase() : 'neutral',
      reply: typeof obj.reply === 'string' ? obj.reply.trim() : ''
    };
  };

  try {
    const parsed = tryParse(cleaned);
    if (parsed) return parsed;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = tryParse(cleaned.slice(start, end + 1));
        if (parsed) return parsed;
      } catch {
        // fallback below
      }
    }
  }

  // Regex recovery for truncated JSON
  const replyMatch = cleaned.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)(?:"|$)/i);
  if (replyMatch && replyMatch[1].trim()) {
    const recoveredReply = replyMatch[1]
      .replace(/\\n/g, ' ')
      .replace(/\\"/g, '"')
      .trim();
    const speakMatch = cleaned.match(/"should_speak"\s*:\s*(true|false)/i);
    const askMatch = cleaned.match(/"need_ask"\s*:\s*(true|false)/i);
    const emoMatch = cleaned.match(/"emotion"\s*:\s*"([a-zA-Z_-]+)"/i);
    const sceneMatch = cleaned.match(/"scene_summary"\s*:\s*"((?:\\.|[^"\\])*)"/i);
    const shouldSpeak = speakMatch
      ? speakMatch[1].toLowerCase() === 'true'
      : mode === 'active';
    const needAsk = askMatch ? askMatch[1].toLowerCase() === 'true' : false;
    return {
      should_speak: shouldSpeak || needAsk,
      need_ask: needAsk,
      urgency: 'normal',
      scene_summary: sceneMatch ? sceneMatch[1].trim() : '',
      emotion: emoMatch ? emoMatch[1].toLowerCase() : 'neutral',
      reply: recoveredReply
    };
  }

  // Active mode plain-text fallback
  if (mode === 'active' && cleaned && !cleaned.includes('{') && cleaned.length >= 6) {
    return {
      should_speak: true,
      need_ask: false,
      urgency: 'normal',
      scene_summary: '',
      emotion: 'teasing',
      reply: cleaned
    };
  }

  return {
    should_speak: false,
    need_ask: false,
    urgency: 'none',
    scene_summary: '',
    emotion: 'neutral',
    reply: ''
  };
}

function buildRequestHeaders(baseUrl, apiKey) {
  const headers = {
    Authorization: `Bearer ${apiKey.trim()}`,
    'Content-Type': 'application/json'
  };
  if (baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://localhost/lym-companion';
    headers['X-Title'] = 'Lym Companion';
  }
  return headers;
}

function linkSignal(controller, externalSignal) {
  if (!externalSignal) return () => {};
  if (externalSignal.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  externalSignal.addEventListener('abort', onAbort, { once: true });
  return () => externalSignal.removeEventListener('abort', onAbort);
}

async function streamChatTurn({ turnId, payload = {}, cfg, signal, onDelta }) {
  const memory = memoryStore.loadMemory();
  const nowInfo = formatNow();
  const badgePrefix = cfg.badgePrefix || 'Gatebox';

  if (!cfg.llmApiKey || !cfg.llmApiKey.trim()) {
    const noKeyReply = `Hừ, anh chưa nhập LLM API Key đâu nhé đồ ngốc! Bấm nút cài đặt ⚙️ để dán key vào cho em đi.`;
    return {
      reply: noKeyReply,
      emotion: cfg.personality || 'tsundere',
      badge: `${badgePrefix} · ${cfg.personality || 'tsundere'}`,
      newMemory: '',
      noKey: true
    };
  }

  const weatherText = await fetchWeatherSummary(cfg.weatherCity);
  const systemInstruction = buildStreamingSystemInstruction(
    cfg,
    memory,
    weatherText,
    payload.sceneSummary || ''
  );

  const historyMessages = memory.recentMessages.slice(-20).map((m) => ({
    role: m.role,
    content: m.role === 'user' ? `[${m.time}] ${m.content}` : m.content
  }));

  let userContent;
  let savedUserText = (payload.text || '').trim();
  let attachedScreen = false;

  if (payload.isGreeting) {
    savedUserText = '(Anh vừa mở app lên gặp em)';
    userContent = `[${nowInfo.time}] Anh vừa mới bật app lên nhìn thấy em. Hãy chào anh một câu thật tự nhiên theo đúng tính cách (có thể nhắc tới giờ giấc hoặc thời tiết bên ngoài nếu hợp).`;
  } else if (payload.attachScreen) {
    const shot = await screenService.captureOnce(cfg.visionSourceId);
    attachedScreen = true;
    const promptText = savedUserText || 'Nhìn màn hình này và nhận xét giúp anh đi.';
    savedUserText = `${promptText} [kèm ảnh màn hình]`;
    userContent = [
      {
        type: 'text',
        text: `[${nowInfo.time}] ${promptText} (Đây là ảnh chụp màn hình máy tính hiện tại của anh: ${shot.sourceName}).`
      },
      {
        type: 'image_url',
        image_url: { url: `data:image/jpeg;base64,${shot.base64}` }
      }
    ];
  } else {
    userContent = `[${nowInfo.time}] ${savedUserText}`;
  }

  const baseUrl = (cfg.llmBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/chat/completions`;
  const modelName = (cfg.llmModel || 'google/gemini-2.5-flash').trim();

  const requestBody = {
    model: modelName,
    stream: true,
    messages: [
      { role: 'system', content: systemInstruction },
      ...historyMessages,
      { role: 'user', content: userContent }
    ],
    max_tokens: 400
  };
  if (!baseUrl.includes('generativelanguage.googleapis.com') && !/gemini-(3|4)/i.test(modelName)) {
    requestBody.temperature = 0.85;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  const unlink = linkSignal(controller, signal);
  const startedAt = Date.now();
  let firstTokenMs = null;
  let rawAccumulated = '';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: buildRequestHeaders(baseUrl, cfg.llmApiKey),
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`LLM HTTP ${response.status}: ${errText.slice(0, 240)}`);
    }

    if (!response.body) {
      const data = await response.json();
      rawAccumulated = data?.choices?.[0]?.message?.content || '';
      firstTokenMs = Date.now() - startedAt;
      if (rawAccumulated && onDelta) onDelta(rawAccumulated);
    } else {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let sseBuffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();
          if (dataStr === '[DONE]') continue;

          try {
            const chunkJson = JSON.parse(dataStr);
            const delta = chunkJson?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta.length > 0) {
              if (firstTokenMs === null) {
                firstTokenMs = Date.now() - startedAt;
              }
              rawAccumulated += delta;
              if (onDelta) onDelta(delta);
            }
          } catch {
            // ignore malformed partial SSE JSON
          }
        }
      }
    }

    const parsed = parseStreamingCompleteText(rawAccumulated);

    memoryStore.appendMessages([
      {
        role: 'user',
        content: savedUserText,
        time: nowInfo.time,
        date: nowInfo.date
      },
      {
        role: 'assistant',
        content: parsed.reply,
        time: nowInfo.time,
        date: nowInfo.date
      }
    ]);

    if (parsed.newMemory) {
      memoryStore.addFact(parsed.newMemory, `${nowInfo.date} ${nowInfo.time}`);
    }

    return {
      turnId,
      reply: parsed.reply,
      emotion: parsed.emotion,
      badge: `${badgePrefix} · ${parsed.emotion}`,
      newMemory: parsed.newMemory,
      attachedScreen,
      firstTokenMs,
      totalLlmMs: Date.now() - startedAt
    };
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

async function evaluateScreenWatch({ base64Img, sourceName, lastSceneSummary, mode, cfg, signal }) {
  const memory = memoryStore.loadMemory();
  const nowInfo = formatNow();
  const name = cfg.characterName || 'Lym';
  const basePrompt = (
    cfg.systemPrompt ||
    PERSONALITY_PROMPTS[cfg.personality] ||
    PERSONALITY_PROMPTS.tsundere
  ).replace(/\{\{NAME\}\}/g, name);

  const modeHint =
    mode === 'active'
      ? 'Chế độ Cổ vũ Game năng nổ: hãy chủ động nhận xét, trêu chọc hoặc cổ vũ (should_speak=true) bằng 1-2 câu tiếng Việt ngắn gọn, tự nhiên về những gì đang diễn ra trên màn hình, trừ khi cảnh giống hệt lần trước chưa đổi gì.'
      : 'Chế độ Khi cần mới nói: chỉ lên tiếng (should_speak=true) hoặc hỏi (need_ask=true) khi thực sự có sự kiện đáng chú ý, lỗi rõ rệt, tình huống game gay cấn, hoặc cảnh mới hẳn đáng bình luận. Nếu anh vẫn đang đọc/gõ bình thường thì hãy giữ im lặng (should_speak=false).';

  const systemInstruction = [
    basePrompt,
    '',
    `[THỜI GIAN HIỆN TẠI]: ${nowInfo.full}`,
    lastSceneSummary ? `[CẢNH MÀN HÌNH LẦN TRƯỚC]: ${lastSceneSummary}` : '',
    `[CHẾ ĐỘ QUAN SÁT]: ${modeHint}`,
    '',
    '[QUY TẮC TRẢ VỀ JSON BẮT BUỘC]:',
    'Chỉ trả về đúng 1 JSON object hợp lệ (không bọc ```json) theo mẫu:',
    '{"should_speak":boolean,"need_ask":boolean,"urgency":"none|low|normal|high","scene_summary":"tóm tắt 1 câu ngắn cảnh đang thấy trên màn hình","emotion":"tsundere|teasing|excited|happy|angry|sad|shy|neutral","reply":"1-2 câu tiếng Việt tự nhiên nếu should_speak hoặc need_ask là true, ngược lại để chuỗi rỗng"}'
  ]
    .filter(Boolean)
    .join('\n');

  const recentSnippet = memory.recentMessages
    .slice(-6)
    .map((m) => ({
      role: m.role,
      content: m.role === 'user' ? `[${m.time}] ${m.content}` : m.content
    }));

  const baseUrl = (cfg.llmBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/chat/completions`;
  const modelName =
    cfg.visionUseSeparateModel && (cfg.visionModel || '').trim()
      ? cfg.visionModel.trim()
      : (cfg.llmModel || 'google/gemini-2.5-flash').trim();

  const requestBody = {
    model: modelName,
    messages: [
      { role: 'system', content: systemInstruction },
      ...recentSnippet,
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `[${nowInfo.time}] Ảnh chụp màn hình hiện tại (${sourceName || 'Screen'}). Đánh giá xem em có nên lên tiếng lúc này không.`
          },
          {
            type: 'image_url',
            image_url: { url: `data:image/jpeg;base64,${base64Img}` }
          }
        ]
      }
    ],
    max_tokens: 512
  };
  if (!baseUrl.includes('generativelanguage.googleapis.com') && !/gemini-(3|4)/i.test(modelName)) {
    requestBody.temperature = 0.7;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  const unlink = linkSignal(controller, signal);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: buildRequestHeaders(baseUrl, cfg.llmApiKey),
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Vision HTTP ${response.status}: ${errText.slice(0, 200)}`);
    }

    const data = await response.json();
    const rawContent = data?.choices?.[0]?.message?.content || '';
    const decision = parseVisionGatekeeperJson(rawContent, mode);

    if ((decision.should_speak || decision.need_ask) && decision.reply) {
      memoryStore.appendMessages([
        {
          role: 'user',
          content: `[Quan sát màn hình: ${decision.scene_summary || sourceName || 'Screen'}]`,
          time: nowInfo.time,
          date: nowInfo.date
        },
        {
          role: 'assistant',
          content: decision.reply,
          time: nowInfo.time,
          date: nowInfo.date
        }
      ]);
    }

    return decision;
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

async function fetchLlmModels(payload = {}) {
  const baseUrl = (payload.baseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = (payload.apiKey || '').trim();
  if (!baseUrl) return { ok: false, error: 'Chưa có Base URL.' };
  if (!apiKey) return { ok: false, error: 'Hãy nhập API Key trước để tải danh sách model.' };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${txt.slice(0, 140)}` };
    }

    const json = await res.json();
    const rawList = Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.models)
        ? json.models
        : [];

    const models = rawList
      .map((m) => {
        const rawId = m.id || m.name || '';
        const cleanId = String(rawId).replace(/^models\//i, '').trim();
        if (!cleanId) return null;
        const displayName = m.displayName || m.name || cleanId;
        const desc = m.description ? String(m.description).slice(0, 90) : '';
        return {
          id: cleanId,
          name: String(displayName).replace(/^models\//i, ''),
          desc
        };
      })
      .filter(Boolean);

    return { ok: true, models };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function testLlmConnection(cfg = {}) {
  const baseUrl = (cfg.llmBaseUrl || '').trim().replace(/\/+$/, '');
  const apiKey = (cfg.llmApiKey || '').trim();
  const model = (cfg.llmModel || '').trim();
  if (!baseUrl) return { ok: false, error: 'Chưa nhập LLM Base URL.' };
  if (!apiKey) return { ok: false, error: 'Chưa nhập LLM API Key.' };
  if (!model) return { ok: false, error: 'Chưa chọn tên Model.' };

  const startedAt = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: buildRequestHeaders(baseUrl, apiKey),
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Trả lời đúng 1 chữ: OK' }],
        max_tokens: 16
      })
    });
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }
    const json = await res.json();
    const reply = json?.choices?.[0]?.message?.content || 'OK';
    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      message: `Kết nối thành công (${Date.now() - startedAt}ms): "${String(reply).trim().slice(0, 40)}"`
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  formatNow,
  fetchWeatherSummary,
  buildStreamingSystemInstruction,
  parseStreamingCompleteText,
  parseVisionGatekeeperJson,
  streamChatTurn,
  evaluateScreenWatch,
  fetchLlmModels,
  testLlmConnection
};
