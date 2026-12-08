// LLM caller for background memory jobs (fact extraction, consolidation).
// Walks a chain of models that never includes the chat model, so memory work
// does not eat the chat's free-tier quota. Gemma gets its system prompt folded
// into the first user message.

const { defaultRouter, buildHttpError, normalizeModel, requestTuning } = require('./modelRouter.cjs');

// Gemma 4 always "thinks" first (it cannot be switched off on this API) and the
// thought text counts against max_tokens, so give it room and strip it after.
const GEMMA_MIN_MAX_TOKENS = 2500;

function stripThoughts(text) {
  return String(text || '')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/^[\s\S]*<\/thought>/i, '')
    .trim();
}
const usageTracker = require('./usageTracker.cjs');

// 3.1 Flash Lite first: with thinking off it answers in ~1–2s. Gemma (14.4K/day free)
// is the backup; on 08/12/2026 both Gemma models were often 503 or slow.
const DEFAULT_MEMORY_CHAIN = ['gemini-3.1-flash-lite', 'gemma-4-26b-a4b-it', 'gemma-4-31b-it'];
const MEMORY_INPUT_TOKEN_BUDGET = 6000;
const MEMORY_TIMEOUT_MS = 30000;

function isGeminiEndpoint(baseUrl) {
  return String(baseUrl || '').includes('generativelanguage.googleapis.com');
}

function cleanModel(m) {
  return String(m || '').trim();
}

function resolveMemoryChain(cfg = {}) {
  const chatModel = cleanModel(cfg.llmModel);
  const userChain = Array.isArray(cfg.memoryModelChain)
    ? cfg.memoryModelChain.map(cleanModel).filter(Boolean)
    : [];
  let chain;
  if (userChain.length > 0) {
    chain = userChain;
  } else if (isGeminiEndpoint(cfg.llmBaseUrl)) {
    chain = DEFAULT_MEMORY_CHAIN.slice();
  } else {
    // Non-Gemini providers: the Gemma/Gemini defaults do not exist there.
    chain = [chatModel];
  }
  if (cfg.memorySeparateModel && cleanModel(cfg.memoryModel)) {
    chain = [cleanModel(cfg.memoryModel), ...chain];
  }
  // Compare without "models/" / "google/" prefixes so the chat model is always recognised.
  const dedupe = (list) => {
    const seen = new Set();
    const res = [];
    for (const m of list) {
      const key = normalizeModel(m);
      if (!m || seen.has(key)) continue;
      seen.add(key);
      res.push(m);
    }
    return res;
  };
  const chatKey = normalizeModel(chatModel);
  const out = dedupe(chain);
  const withoutChat = out.filter((m) => normalizeModel(m) !== chatKey);
  const gemini = isGeminiEndpoint(cfg.llmBaseUrl);
  if (withoutChat.length > 0 && (userChain.length > 0 || gemini)) return withoutChat;
  if (gemini) {
    // A user chain made only of the chat model would leave nothing to call.
    return DEFAULT_MEMORY_CHAIN.filter((m) => normalizeModel(m) !== chatKey);
  }
  return out;
}

function foldSystemForModel(model, messages) {
  if (!/^gemma/i.test(cleanModel(model).replace(/^models\//, ''))) return messages;
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => String(m.content || ''))
    .join('\n\n');
  const rest = messages.filter((m) => m.role !== 'system').map((m) => ({ ...m }));
  if (!systemText) return rest;
  const firstUser = rest.findIndex((m) => m.role === 'user');
  if (firstUser === -1) return [{ role: 'user', content: systemText }, ...rest];
  rest[firstUser] = { ...rest[firstUser], content: `${systemText}\n\n${rest[firstUser].content}` };
  return rest;
}

// The transcript is the tail of the last user message, after one of these
// headers. Everything before it (date, facts with ids, current self, summary)
// must survive trimming.
const TRANSCRIPT_HEADER = /^\[ĐOẠN (?:CHAT MỚI|HỘI THOẠI CẦN NÉN)\]:/;
const MAX_TRANSCRIPT_LINE_CHARS = 1500;

// Shorten very long chat lines, then drop the oldest transcript lines until the
// whole request fits the budget. Gemma free tier allows only 16K tokens/min.
function trimMessagesToBudget(messages, maxTokens = MEMORY_INPUT_TOKEN_BUDGET) {
  if (usageTracker.estimateMessagesTokens(messages) <= maxTokens) return messages;
  const out = messages.map((m) => ({ ...m }));
  let idx = -1;
  for (let i = out.length - 1; i >= 0; i -= 1) {
    if (out[i].role === 'user' && typeof out[i].content === 'string') {
      idx = i;
      break;
    }
  }
  if (idx === -1) return out;
  const allLines = out[idx].content.split('\n');
  const headerIdx = allLines.findIndex((l) => TRANSCRIPT_HEADER.test(l));
  const head = headerIdx === -1 ? [] : allLines.slice(0, headerIdx + 1);
  const lines = (headerIdx === -1 ? allLines : allLines.slice(headerIdx + 1)).map((l) =>
    l.length > MAX_TRANSCRIPT_LINE_CHARS ? `${l.slice(0, MAX_TRANSCRIPT_LINE_CHARS)}…` : l
  );
  const build = (drop) => [...head, ...lines.slice(drop)].join('\n');
  let lo = 0;
  let hi = Math.max(0, lines.length - 1);
  // Binary search for the smallest number of dropped transcript lines that fits.
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    out[idx].content = build(mid);
    if (usageTracker.estimateMessagesTokens(out) <= maxTokens) hi = mid;
    else lo = mid + 1;
  }
  out[idx].content = build(lo);
  return out;
}

function buildHeaders(baseUrl, apiKey) {
  const headers = {
    Authorization: `Bearer ${String(apiKey || '').trim()}`,
    'Content-Type': 'application/json'
  };
  if (baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://localhost/lym-companion';
    headers['X-Title'] = 'Lym Companion';
  }
  return headers;
}

async function callMemoryLlm({
  cfg = {},
  messages = [],
  maxTokens = 700,
  moduleName = 'memory',
  router = defaultRouter,
  fetchImpl = fetch,
  recordUsage = usageTracker.recordLlmUsage,
  timeoutMs = MEMORY_TIMEOUT_MS,
  // A chain of its own (e.g. reading his line, stage 2.2I); default: the memory chain.
  chain: chainOverride = null
} = {}) {
  const apiKey = String(cfg.llmApiKey || '').trim();
  if (!apiKey) return { ok: false, reason: 'no_api_key', errors: [] };

  const baseUrl = String(cfg.llmBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const chain = Array.isArray(chainOverride) && chainOverride.length > 0 ? chainOverride : resolveMemoryChain(cfg);
  const trimmed = trimMessagesToBudget(messages, MEMORY_INPUT_TOKEN_BUDGET);
  const errors = [];

  for (const model of chain) {
    if (router && !router.canUseForBackground(model)) {
      errors.push(`${model}: bỏ qua (đang nghỉ hoặc gần hết lượt/phút)`);
      continue;
    }
    const finalMessages = foldSystemForModel(model, trimmed);
    const isGemma = /^gemma/i.test(normalizeModel(model));
    const body = {
      model,
      messages: finalMessages,
      max_tokens: isGemma ? Math.max(maxTokens, GEMMA_MIN_MAX_TOKENS) : maxTokens,
      ...requestTuning(model, baseUrl)
    };
    if (!isGeminiEndpoint(baseUrl) && !/gemini-(3|4)/i.test(model)) {
      body.temperature = 0.3;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    router?.record(model);
    try {
      const res = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: buildHeaders(baseUrl, apiKey),
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const err = buildHttpError(`${moduleName} LLM`, res.status, txt, 600);
        throw err;
      }
      const json = await res.json();
      const rawContent = json?.choices?.[0]?.message?.content || '';
      const content = isGemma ? stripThoughts(rawContent) : rawContent;
      const u = json?.usage || null;
      try {
        recordUsage({
          inputTokens: Number(u?.prompt_tokens) || usageTracker.estimateMessagesTokens(finalMessages),
          outputTokens: Number(u?.completion_tokens) || usageTracker.estimateTokens(content),
          visionImages: 0
        });
      } catch {
        // usage accounting must never break memory work
      }
      return { ok: true, content, model, errors };
    } catch (err) {
      if (err?.name === 'AbortError') router?.markTimeout?.(model);
      else router?.markFailure(model, err);
      // 2.3d: this key ran out or is bad → switch to the next key in the list.
      if (err?.name !== 'AbortError') require('./keyRotation.cjs').noteKeyError(err?.message, apiKey);
      const reason = err?.name === 'AbortError' ? `timeout ${timeoutMs}ms` : err?.message || 'lỗi';
      errors.push(`${model}: ${String(reason).slice(0, 160)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, reason: 'models_busy', errors };
}

module.exports = {
  DEFAULT_MEMORY_CHAIN,
  MEMORY_INPUT_TOKEN_BUDGET,
  resolveMemoryChain,
  foldSystemForModel,
  trimMessagesToBudget,
  callMemoryLlm
};
