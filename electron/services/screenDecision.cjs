// 2.3g "Con mắt tự quyết" (anh chốt 18/12/2026): mắt bật thì Decision 1 đoán
// câu nào nói về thứ trên màn hình mới kèm ảnh; tâm sự, trò chuyện vui thì không.
// Mắt tắt như 2.3e: chỉ khi anh bảo rõ. Hàm thuần, không gọi mạng.

// Chờ Decision tối đa chừng này tính từ đầu lượt (thiết kế Q5).
const SCREEN_WAIT_MS = 1200;

// Tự quyết chạy được: đang bật và có key Gemini để hỏi Decision. Không có key
// (chat qua OpenRouter, chưa có key Live) thì mắt bật là xem mọi câu như 2.3e (rà soát 2.3g).
function screenDecisionUsable(cfg = {}) {
  if (cfg.screenDecisionEnabled === false) return false;
  return Boolean(require('./decisionService.cjs').geminiKeyOf(cfg));
}

function needsScreenDecision({ eyeOn = false, explicit = false, text = '', restricted = false, isGreeting = false, decisionEnabled = true } = {}) {
  return Boolean(eyeOn && !explicit && !restricted && !isGreeting && decisionEnabled !== false && String(text || '').trim());
}

// explicit: anh bảo rõ (cụm từ 2.3e hoặc nút màn hình). fallback: luật dự phòng
// rộng (looksAboutScreen, tính sẵn ở giao diện). decision: kết quả decideAction.
function resolveScreenAttach({ explicit = false, eyeOn = false, fallback = false, decision = null, decisionEnabled = true } = {}) {
  if (explicit) return { attach: true, reason: 'bao_ro' };
  if (!eyeOn) return { attach: false, reason: 'mat_tat' };
  if (decisionEnabled === false) return { attach: true, reason: 'moi_cau' };
  const screen = decision && decision.screen;
  if (screen && typeof screen.look === 'boolean') {
    return screen.look ? { attach: true, reason: 'decision_co' } : { attach: false, reason: 'decision_khong' };
  }
  return fallback ? { attach: true, reason: 'du_phong_co' } : { attach: false, reason: 'du_phong_khong' };
}

// Đợi một promise tối đa ms; hết giờ, lỗi hay không có thì null. Không bao giờ ném lỗi.
async function waitWithin(promise, ms) {
  if (!promise || typeof promise.then !== 'function') return null;
  let timer = null;
  try {
    return await Promise.race([
      promise.then((v) => (v === undefined ? null : v), () => null),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), Math.max(0, ms));
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const pct = (p) => Math.round((Number(p) || 0) * 100);
const secs = (ms) => `${((Number(ms) || 0) / 1000).toFixed(1)}s`;

function screenSummary(res = {}, decision = null) {
  const head = res.attach ? 'xem' : 'không xem';
  switch (res.reason) {
    case 'bao_ro':
      return `${head} · anh bảo rõ`;
    case 'moi_cau':
      return `${head} · tự quyết tắt hoặc không có key Gemini, mắt bật là xem mọi câu`;
    case 'decision_co':
      return `${head} · Decision: nói về màn hình ${pct(decision?.screen?.p)}% · ${secs(decision?.ms)}`;
    case 'decision_khong':
      return `${head} · Decision: không về màn hình (${pct(decision?.screen?.p)}%) · ${secs(decision?.ms)}`;
    case 'du_phong_co':
      return `${head} · Decision lỗi hoặc chậm, luật dự phòng: câu trỏ vào một thứ`;
    case 'du_phong_khong':
      return `${head} · Decision lỗi hoặc chậm, luật dự phòng: không`;
    default:
      return `${head} · mắt tắt`;
  }
}

// Lượt chat thường: quyết có chụp ảnh không, ngay trước lúc chụp (llmService).
// Chỉ chờ Decision phần thời gian còn lại của SCREEN_WAIT_MS tính từ đầu lượt.
async function decideScreenForTurn({ payload = {}, cfg = {}, screenDecisionPromise = null, startedAt = null, now = () => Date.now() } = {}) {
  const explicit = Boolean(payload.attachScreen);
  const eyeOn = Boolean(payload.eyeOn);
  const decisionEnabled = screenDecisionUsable(cfg);
  let decision = null;
  if (!explicit && eyeOn && decisionEnabled && screenDecisionPromise) {
    const t0 = Number.isFinite(startedAt) ? startedAt : now();
    decision = await waitWithin(screenDecisionPromise, SCREEN_WAIT_MS - (now() - t0));
  }
  const res = resolveScreenAttach({ explicit, eyeOn, fallback: Boolean(payload.screenFallback), decision, decisionEnabled });
  return { ...res, decision };
}

module.exports = { SCREEN_WAIT_MS, screenDecisionUsable, needsScreenDecision, resolveScreenAttach, waitWithin, screenSummary, decideScreenForTurn };
