// "Quyết việc trước khi nói" (2.2M, khối K8, ý số 8 của kiến trúc): Gemini
// Decision 1 answers two closed questions about his last line, in parallel
// with her reply: does he ask her to do a job on the computer, and which kind.
// Measured 09/12/2026 on real prompts: right 10/10 (model alone 7/10), ~0.5 s.
// Never throws: off, no key, slow or failing → null, and the turn runs as before.
const { isOwnerOnlyRow } = require('./characterStore.cjs');

const DECISIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/decisions';
const DECISION_MODEL = 'gemini-decision-1';
const ASK_THRESHOLD = 0.5;
const HISTORY_TURNS = 4;

const TOOL_FAMILIES = {
  youtube: ['youtube_action', 'media_control'],
  web: ['web_search', 'read_webpage', 'opera_browser'],
  message: ['facebook_action', 'zalo_action']
};

const ACTION_QUESTIONS = {
  asks_action: {
    type: 'noul',
    instructions:
      'Trong câu cuối của anh, anh có nhờ Lym làm một việc trên máy (bật/đổi/dừng nhạc, mở video hay trang web, tìm trên mạng, nhắn tin, gọi điện) hoặc đồng ý rõ với việc Lym vừa rủ làm không? Chỉ hỏi han, kể chuyện, hỏi giờ thì là không.'
  },
  which_tool: {
    type: 'choice',
    instructions: 'Việc anh nhờ là việc gì?',
    criteria: {
      none: 'Không nhờ làm việc gì.',
      youtube: 'Bật, đổi, dừng nhạc hoặc video, YouTube.',
      web: 'Tìm hoặc đọc thông tin trên mạng, mở trang web.',
      message: 'Nhắn tin hoặc gọi cho ai đó qua Facebook hay Zalo.'
    }
  }
};

// 2.3g: mắt bật thì hỏi thêm "câu này có nói về thứ trên màn hình không".
// Ngưỡng thấp: lưỡng lự thì xem (anh chốt 18/12/2026).
const SCREEN_THRESHOLD = 0.35;
const SCREEN_QUESTION = {
  type: 'noul',
  instructions:
    'Câu cuối của anh có đang nói về, hỏi về, hay nhờ Lym nhận xét một thứ anh đang xem trên màn hình máy tính (ảnh, video, bài viết, trang web, game, tin nhắn, đoạn code, lỗi…) không? Tâm sự, kể chuyện, hỏi han Lym, trò chuyện vui thì là không. Câu có "này/kia/đó" trỏ vào một thứ chưa được nói tới trong các câu trước thường là có.'
};

// 2.3k: anh có bảo Lym làm một động tác biểu diễn không (nhảy, xoay, khoe đồ…).
const PERFORM_MIN_CONFIDENCE = 0.6;
const PERFORM_QUESTION = {
  type: 'choice',
  instructions:
    'Trong câu cuối, anh có bảo rõ Lym làm một động tác bằng cả người ngay bây giờ không? Chỉ kể chuyện, hỏi han, hay nhắc tới việc nhảy múa của người khác thì là none.',
  criteria: {
    none: 'Không bảo Lym làm động tác nào.',
    nhay: 'Bảo Lym nhảy, múa một bài.',
    xoay: 'Bảo Lym xoay một vòng.',
    khoe_do: 'Bảo Lym khoe bộ đồ, cho anh xem quần áo.',
    tap: 'Rủ Lym tập thể dục, vận động cùng anh.',
    xin_loi: 'Bảo Lym quỳ xuống xin lỗi (đùa).'
  }
};

function parsePerformDecision(answers) {
  const a = answers && answers.perform;
  if (!a) return null;
  const choice = String(a.choice || 'none');
  if (choice === 'none' || !Object.hasOwn(PERFORM_QUESTION.criteria, choice)) return null;
  if (!(Number(a.confidence) >= PERFORM_MIN_CONFIDENCE)) return null;
  return choice;
}

function parseScreenDecision(answers) {
  if (!answers || typeof answers !== 'object') return null;
  const p = Number(answers.about_screen?.noul);
  if (!Number.isFinite(p)) return null;
  return { p: Math.round(p * 100) / 100, look: p >= SCREEN_THRESHOLD };
}

function buildDecisionInput({ history = [], userText = '' } = {}) {
  const recent = (Array.isArray(history) ? history : [])
    // Only his own lines (2.2L): a guest's words must not be read as his.
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim() && isOwnerOnlyRow(m))
    .slice(-HISTORY_TURNS)
    .map((m) => `${m.role === 'user' ? 'Anh' : 'Lym'}: ${String(m.content).trim().slice(0, 300)}`);
  return [...recent, `Anh (câu cuối): ${String(userText || '').trim()}`].join('\n');
}

function parseActionDecision(answers) {
  if (!answers || typeof answers !== 'object') return null;
  const p = Number(answers.asks_action?.noul);
  if (!Number.isFinite(p)) return null;
  const family = String(answers.which_tool?.choice || 'none');
  const asks = p >= ASK_THRESHOLD && family !== 'none' && Boolean(TOOL_FAMILIES[family]);
  return { asks, family: asks ? family : 'none', confidence: Math.round(Math.max(p, 1 - p) * 100) / 100 };
}

// The Gemini key: the chat key when chat runs on Gemini, else the Live key.
// Never send another provider's key to Google (rà soát 2.2M).
function geminiKeyOf(cfg = {}) {
  if (/generativelanguage\.googleapis\.com/i.test(String(cfg.llmBaseUrl || ''))) return String(cfg.llmApiKey || '').trim();
  return String(cfg.liveApiKey || '').trim();
}

function defaultRouter() {
  try {
    return require('./modelRouter.cjs').defaultRouter;
  } catch {
    return null;
  }
}

// askScreen (2.3g): hỏi thêm about_screen trong cùng lượt gọi. onlyScreen: chỉ hỏi
// màn hình (Live). Kết quả có actionAsked: phần việc chỉ dùng được khi true.
async function decideAction({ cfg = {}, history = [], userText = '', askScreen = false, onlyScreen = false, askPerform = false, fetchImpl = globalThis.fetch, timeoutMs = 3000, router = defaultRouter() } = {}) {
  const askAction = !onlyScreen && cfg.actionDecisionEnabled !== false;
  if (!askAction && !askScreen) return null;
  // 2.3k: câu hỏi biểu diễn chỉ đi kèm lượt gọi đã có, không tự mở thêm lượt gọi.
  const withPerform = askPerform && askAction;
  const questions = {
    ...(askAction ? ACTION_QUESTIONS : {}),
    ...(askScreen ? { about_screen: SCREEN_QUESTION } : {}),
    ...(withPerform ? { perform: PERFORM_QUESTION } : {})
  };
  const key = geminiKeyOf(cfg);
  if (!key || !String(userText || '').trim() || typeof fetchImpl !== 'function') return null;
  const t0 = Date.now();
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer = null;
  try {
    try {
      router?.record?.(DECISION_MODEL);
    } catch {
      // counting is only a hint
    }
    const call = fetchImpl(DECISIONS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ model: DECISION_MODEL, input: buildDecisionInput({ history, userText }), questions }),
      signal: ctrl?.signal
    });
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => {
        ctrl?.abort();
        resolve(null);
      }, Math.max(1, timeoutMs));
    });
    const res = await Promise.race([call, timeout]);
    // 2.3d: this key ran out or is bad → switch to the next key in the list.
    if (res && !res.ok && [401, 403, 429].includes(Number(res.status))) {
      require('./keyRotation.cjs').noteKeyError(`HTTP ${res.status}`, key);
    }
    if (!res || !res.ok) return null;
    const json = await Promise.race([res.json(), timeout]);
    const action = askAction ? parseActionDecision(json?.answers) : null;
    const screen = askScreen ? parseScreenDecision(json?.answers) : null;
    if (!action && !screen) return null;
    // 'none': Decision đã trả lời là không bảo; null: không có câu trả lời (dùng luật dự phòng).
    const perform = withPerform && json?.answers?.perform ? parsePerformDecision(json.answers) || 'none' : null;
    return { ...(action || {}), actionAsked: Boolean(action), screen, perform, ms: Date.now() - t0 };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  DECISION_MODEL,
  ASK_THRESHOLD,
  TOOL_FAMILIES,
  ACTION_QUESTIONS,
  SCREEN_THRESHOLD,
  SCREEN_QUESTION,
  PERFORM_QUESTION,
  parsePerformDecision,
  buildDecisionInput,
  parseActionDecision,
  parseScreenDecision,
  geminiKeyOf,
  decideAction
};
