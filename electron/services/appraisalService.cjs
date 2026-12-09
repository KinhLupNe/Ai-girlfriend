// Reading his line, on a model chain of its own (stage 2.2I, addendum 2, he
// decided 08/12/2026): the chat model (3.5) only talks; this chain (3.1, then
// Gemma) appraises his line in parallel with the chat turn and in Live after
// each turn. Research: "LLM as the appraiser, code as the integrator";
// Sentipolis warns small models get worse carrying many layers at once.
// The result is the same tag as before ([anh:state|cues]), parsed by
// userAppraisal.cjs.

const { callMemoryLlm } = require('./memoryLlm.cjs');
const { normalizeModel } = require('./modelRouter.cjs');
const userAppraisal = require('./userAppraisal.cjs');
const { isOwnerOnlyRow } = require('./characterStore.cjs');

const DEFAULT_APPRAISAL_CHAIN = ['gemini-3.1-flash-lite', 'gemma-4-26b-a4b-it', 'gemma-4-31b-it'];
const HISTORY_TURNS = 4;
const MAX_TOKENS = 60;
const TIMEOUT_MS = 20000;

function resolveAppraisalChain(cfg = {}) {
  const chatKey = normalizeModel(String(cfg.llmModel || ''));
  const base = Array.isArray(cfg.appraisalModelChain) && cfg.appraisalModelChain.length > 0 ? cfg.appraisalModelChain : DEFAULT_APPRAISAL_CHAIN;
  const seen = new Set();
  // The chat model is kept for talking (he decided), so it only stands last:
  // a separate call, used when the whole chain is busy (he agreed 09/12/2026).
  const chain = base
    .map((m) => String(m || '').trim())
    .filter((m) => m && normalizeModel(m) !== chatKey && !seen.has(normalizeModel(m)) && seen.add(normalizeModel(m)));
  const chatModel = String(cfg.llmModel || '').trim();
  return chatModel ? [...chain, chatModel] : chain;
}

function buildAppraisalMessages({ userText = '', history = [] } = {}) {
  const recent = (Array.isArray(history) ? history : [])
    // Only his own lines (2.2L): a guest's words must not be read as his.
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim() && isOwnerOnlyRow(m))
    .slice(-HISTORY_TURNS)
    .map((m) => `${m.role === 'user' ? 'Anh' : 'Em'}: ${String(m.content).trim().slice(0, 300)}`);
  const system = [
    'Em đọc câu VỪA RỒI của anh trong cuộc trò chuyện giữa anh và em (bạn gái AI tên Lym) rồi chấm. Đọc theo ý anh muốn nói, kể cả khi anh gõ sai, không dấu, viết tắt hay nói vòng.',
    userAppraisal.APPRAISAL_RULES,
    'Chỉ trả về ĐÚNG 1 dòng: [anh:<trạng thái>|<tình huống>]. Không giải thích.'
  ].join('\n');
  const user = [recent.length ? `[MẤY CÂU TRƯỚC]:\n${recent.join('\n')}` : '', `[CÂU VỪA RỒI CỦA ANH]: ${String(userText).trim()}`]
    .filter(Boolean)
    .join('\n\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ];
}

// The default caller: the appraisal chain (3.1 → Gemma → chat model last).
function chainCaller(cfg = {}, moduleName = 'appraisal') {
  return (args) => callMemoryLlm({ ...args, cfg, chain: resolveAppraisalChain(cfg), moduleName, maxTokens: MAX_TOKENS, timeoutMs: TIMEOUT_MS });
}

// One appraisal. Never throws: any failure returns null and the old keyword
// detectors stand in, as before.
async function appraiseTurn({
  cfg = {},
  userText = '',
  history = [],
  // For the trace window (2.3c): { model, errors, ms, appraisal }. Never breaks the result.
  onTrace = null,
  llmCaller = chainCaller(cfg, 'appraisal')
} = {}) {
  if (!String(userText || '').trim()) return null;
  return runAppraisal({
    buildMessages: () => buildAppraisalMessages({ userText, history }),
    parse: userAppraisal.parseAppraisal,
    onTrace,
    llmCaller
  });
}

// Shared by his appraisal and a guest's (guestCare.cjs, 2.2L): one call,
// parse the tag, report to the trace window. Never throws.
async function runAppraisal({ buildMessages, parse, onTrace = null, llmCaller }) {
  const startedAt = Date.now();
  const report = (info) => {
    try {
      if (typeof onTrace === 'function') onTrace({ ms: Date.now() - startedAt, ...info });
    } catch {
      // the trace window must never change the appraisal
    }
  };
  try {
    const res = await llmCaller({ messages: buildMessages() });
    const errors = Array.isArray(res?.errors) ? res.errors : [];
    if (!res || res.ok === false) {
      report({ model: '', errors, appraisal: null, raw: '' });
      return null;
    }
    const content = typeof res === 'string' ? res : res.content || '';
    const appraisal = parse(content);
    report({ model: res.model || '', errors, appraisal: appraisal || null, raw: content });
    return appraisal ? { appraisal, model: res.model || '' } : null;
  } catch (err) {
    report({ model: '', errors: [String(err?.message || err)], appraisal: null, raw: '' });
    return null;
  }
}

// Wait for an appraisal started in parallel, but never longer than ms: the
// chat reply is already out, the rest of the turn must not hang on it.
async function waitForAppraisal(promise, ms) {
  if (!promise || typeof promise.then !== 'function') return null;
  let timer = null;
  try {
    const res = await Promise.race([
      promise.then(
        (r) => r || null,
        () => null
      ),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), Math.max(0, Number(ms) || 0));
      })
    ]);
    return res?.appraisal || null;
  } finally {
    clearTimeout(timer);
  }
}

// The appraisal for one chat turn. A tag the chat model still wrote wins;
// otherwise the parallel chain, if it answers within waitMs. pending says the
// chain is still running: main applies its result when it lands.
async function appraisalForTurn({ isGreeting = false, parsedAppraisal = null, appraisalPromise = null, waitMs = 1500 } = {}) {
  if (isGreeting) return { appraisal: null, pending: false };
  if (parsedAppraisal) return { appraisal: parsedAppraisal, pending: false };
  if (!appraisalPromise || typeof appraisalPromise.then !== 'function') return { appraisal: null, pending: false };
  const TIMEOUT = Symbol('timeout');
  let timer = null;
  try {
    const res = await Promise.race([
      appraisalPromise.then((r) => r || null, () => null),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(TIMEOUT), Math.max(0, Number(waitMs) || 0));
      })
    ]);
    if (res === TIMEOUT) return { appraisal: null, pending: true };
    return { appraisal: res?.appraisal || null, pending: false };
  } finally {
    clearTimeout(timer);
  }
}

// What a late appraisal (landed after the turn was saved) still does: the
// crisis card if that turn showed none, and his state for the next turn.
function lateAppraisalEffects({ appraisal = null, crisisShown = false } = {}) {
  if (!appraisal) return { cardNow: false, state: '' };
  const sig = userAppraisal.signalsOf(appraisal);
  return { cardNow: Boolean(sig?.crisis) && !crisisShown, state: appraisal.state || '' };
}

module.exports = {
  DEFAULT_APPRAISAL_CHAIN,
  resolveAppraisalChain,
  buildAppraisalMessages,
  chainCaller,
  runAppraisal,
  appraiseTurn,
  waitForAppraisal,
  appraisalForTurn,
  lateAppraisalEffects
};
