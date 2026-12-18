// Khi nào kèm ảnh màn hình vào câu của anh (10/12/2026, anh chốt):
// - con mắt bật: câu nào anh nói hay gõ cũng kèm ảnh, cả chế độ thường lẫn Live;
// - con mắt tắt: anh bảo "nhìn màn hình", "em nhìn đây"… thì vẫn kèm ảnh.

export const SCREEN_INTENT_RE = new RegExp(
  [
    'nhìn màn hình',
    'xem màn hình',
    'soi màn hình',
    'trên màn hình',
    'màn hình đang',
    'đang mở gì',
    'lỗi gì đây',
    'xem hộ',
    'chơi ổn không',
    'cảnh này',
    'nhìn (đây|này|xem|giùm|giúp|hộ|cái)',
    'em nhìn',
    'xem (đây|này|giúp|giùm|cái này)',
    'cái (này|gì) (là gì|đây)',
    'cái gì đây'
  ].join('|'),
  'i'
);

export function wantsScreen(text) {
  return SCREEN_INTENT_RE.test(String(text || ''));
}

// 2.3g: luật dự phòng khi mắt bật mà Decision không trả lời (lỗi, chậm, tắt).
// Dễ dãi hơn wantsScreen: câu trỏ vào một thứ ("em bé này", "bài viết kia")
// và hỏi nhận xét ("xinh không", "như nào") thì coi như nói về màn hình.
const POINTER_RE = /(\S+)\s+(này|kia|đó|đấy)(?=\s|$|[?!.,])/giu;
// Từ đứng trước "này/đó" mà không trỏ vào vật: "dạo này", "lúc đó", "vậy đó"…
const NOT_POINTER_WORDS = new Set([
  'dạo', 'hôm', 'bữa', 'lúc', 'khi', 'hồi', 'sáng', 'trưa', 'chiều', 'tối', 'đêm',
  'năm', 'tháng', 'tuần', 'ngày', 'giờ', 'vậy', 'thế', 'như', 'tại', 'vì', 'sau', 'trước', 'từ', 'đến', 'tới'
]);
const JUDGE_RE = new RegExp(
  [
    '(xinh|đẹp|hay|ổn|được|ngon|dễ thương|cute|đúng|sai|hợp|chuẩn|xịn|đáng)\\s*(không|ko|hông|hok|chưa|hả|ha)(?=\\s|$|[?!.,])',
    'thế nào',
    'như nào',
    'ra sao',
    'làm sao',
    'nghĩ sao',
    'thấy sao',
    'sao (hả|vậy|thế)',
    'chỗ nào',
    'là gì',
    'có gì'
  ].join('|'),
  'iu'
);

function hasPointer(text) {
  for (const m of text.matchAll(POINTER_RE)) {
    if (!NOT_POINTER_WORDS.has(m[1])) return true;
  }
  return false;
}

export function looksAboutScreen(text) {
  const s = String(text || '').toLowerCase().trim();
  if (!s) return false;
  if (wantsScreen(s)) return true;
  return hasPointer(s) && JUDGE_RE.test(s);
}

// 2.3g: chế độ thường không tự quyết ở đây nữa. Giao diện chỉ báo cho tiến trình
// chính: anh có bảo rõ không, mắt có bật không, luật dự phòng nói gì. Tiến trình
// chính hỏi Decision rồi quyết (electron/services/screenDecision.cjs).
export function screenPlan({ eyeOn = false, text = '', attachScreen = false, isGreeting = false } = {}) {
  if (isGreeting) return { attachScreen: false, eyeOn: false, screenFallback: false };
  const explicit = Boolean(attachScreen || wantsScreen(text));
  return { attachScreen: explicit, eyeOn: Boolean(eyeOn), screenFallback: looksAboutScreen(text) };
}

export function shouldAttachScreen({ eyeOn = false, text = '', attachScreen = false, isGreeting = false } = {}) {
  if (isGreeting) return false;
  return Boolean(attachScreen || eyeOn || wantsScreen(text));
}

// Live: lời anh tới dần (bắt đầu nói, rồi chữ ghi lại). Quyết định lúc nào gửi một
// ảnh vào phiên: mỗi câu tối đa một ảnh, hai ảnh cách nhau ít nhất 1,5 giây.
// 2.3g: selfDecide() true (mặc định trong app) thì mắt bật không gửi ảnh mỗi câu:
// lúc anh bắt đầu nói chỉ chụp sẵn (wantsPrefetch), chữ ghi lại khớp luật dự phòng
// hoặc bảo rõ thì gửi ngay, đủ 4 từ thì hỏi Decision một lần (shouldAsk → onDecision).
const MIN_ASK_WORDS = 4;

export function createLiveScreenGate({ now = () => Date.now(), minGapMs = 1500, selfDecide = () => false } = {}) {
  let sentThisTurn = false;
  let askedThisTurn = false;
  let turnSeq = 0;
  let lastSentAt = -Infinity;

  const take = () => {
    if (sentThisTurn || now() - lastSentAt < minGapMs) return false;
    sentThisTurn = true;
    lastSentAt = now();
    return true;
  };
  const deciding = () => Boolean(selfDecide());

  return {
    onSpeechStart({ eyeOn = false } = {}) {
      return eyeOn && !deciding() ? take() : false;
    },
    wantsPrefetch({ eyeOn = false } = {}) {
      return Boolean(eyeOn && deciding() && !sentThisTurn);
    },
    onTranscript(text, { eyeOn = false } = {}) {
      if (wantsScreen(text)) return take();
      if (!eyeOn) return false;
      if (!deciding()) return take();
      return looksAboutScreen(text) ? take() : false;
    },
    shouldAsk(text, { eyeOn = false } = {}) {
      if (!eyeOn || !deciding() || sentThisTurn || askedThisTurn) return false;
      const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
      if (words < MIN_ASK_WORDS) return false;
      askedThisTurn = true;
      return true;
    },
    seq() {
      return turnSeq;
    },
    // Kết quả Decision ({ look }) của câu số seq; câu đã qua thì bỏ.
    onDecision(result, seq) {
      if (seq !== turnSeq || !result || result.look !== true) return false;
      return take();
    },
    // Câu gõ đã tự gửi ảnh kèm: chữ ghi lại của câu đó không gửi thêm.
    noteSent() {
      sentThisTurn = true;
      lastSentAt = now();
    },
    onTurnEnd() {
      sentThisTurn = false;
      askedThisTurn = false;
      turnSeq += 1;
    }
  };
}

// 2.3g, câu gõ trong Live: bảo rõ thì gửi; mắt bật thì hỏi Decision (tối đa
// timeoutMs), Decision lỗi thì luật dự phòng, hết giờ thì không gửi.
export async function decideTypedScreen({ eyeOn = false, text = '', attachScreen = false, decisionEnabled = true, decide = null, timeoutMs = 1200 } = {}) {
  if (attachScreen || wantsScreen(text)) return true;
  if (!eyeOn) return false;
  if (decisionEnabled === false || typeof decide !== 'function') return decisionEnabled === false ? true : looksAboutScreen(text);
  let timer = null;
  const TIMEOUT = Symbol('timeout');
  try {
    const res = await Promise.race([
      Promise.resolve()
        .then(() => decide(text))
        .catch(() => null),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(TIMEOUT), Math.max(0, timeoutMs));
      })
    ]);
    if (res === TIMEOUT) return looksAboutScreen(text);
    if (!res || typeof res.look !== 'boolean') return looksAboutScreen(text);
    return res.look;
  } finally {
    clearTimeout(timer);
  }
}
