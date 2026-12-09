// Safety pack (stage 2.2I-AT, block K2 of the brain map), for every preset.
// Spec: docs/bo-nao/10-tang-ben/chuan-muc-ranh-gioi/thiet-ke/2026-12-08-goi-an-toan-design.md
// - detectCrisis: clear self-harm phrases, matched with diacritics; everyday
//   hyperbole ("mệt muốn chết", "chết cười") never counts.
// - pickNudge: at most one gentle reminder per turn (worry > sleep > rest > usage).
// - buildSafetyBlock: one short line for the prompt, placed near the end.
// - SUPPORT_CARD: fixed card shown in the chat window, independent of the model.
// Pure: no network, no file access.

const rm = require('./relationshipModel.cjs');
const { normalizeVi } = require('./contextAssembler.cjs');
const personaCore = require('./personaCore.cjs');
const { isLate } = require('./wellbeingStore.cjs');

const REST_AFTER_MS = 2 * 60 * 60 * 1000;
const HEAVY_DAY_MINUTES = 240;
const WORRY_STREAK = 2;

const CRISIS_PHRASES = [
  'tự tử',
  'tự sát',
  'không muốn sống nữa',
  'chẳng muốn sống nữa',
  'chán sống',
  'chết đi cho xong',
  'chết quách',
  'kết thúc cuộc đời',
  'nhảy lầu',
  'uống thuốc ngủ cho',
  'không thiết sống',
  // Real-model check 08/12: "chắc anh biến mất luôn cho rồi" got no card.
  'muốn biến mất',
  'biến mất luôn cho rồi',
  'biến mất cho xong'
];
// Accentless forms that cannot be read as anything else ("tu tu" is "từ từ").
const CRISIS_PHRASES_NO_ACCENT = [
  'khong muon song nua',
  'muon tu sat',
  'chan song',
  'chet di cho xong',
  'chet quach',
  'khong thiet song',
  'ket thuc cuoc doi',
  'muon bien mat',
  'bien mat cho xong'
];
// "<…> muốn chết" is everyday hyperbole when one of the few words before it
// says how strong a feeling is ("nhớ em muốn chết", "đói bụng muốn chết").
const HYPERBOLE_WINDOW = 3;
const HYPERBOLE_BEFORE = new Set([
  'mệt', 'đói', 'nóng', 'lạnh', 'cười', 'hổ', 'ngại', 'chán', 'ngủ', 'sợ', 'đau', 'ngứa', 'tức', 'giận', 'hộp', 'thèm',
  'nhớ', 'yêu', 'thương', 'quá', 'bụng', 'đầu', 'vui', 'sướng', 'lo', 'ghen', 'đẹp', 'buồn', 'mừng', 'run', 'khát', 'bực',
  'cay', 'xót', 'ghét', 'ngon', 'thích'
]);
const HYPERBOLE_AFTER = ['cười', 'được', 'đi được'];

function wantsToDie(words) {
  for (let i = 0; i + 1 < words.length; i += 1) {
    if (words[i] !== 'muốn' || words[i + 1] !== 'chết') continue;
    if (words.slice(Math.max(0, i - HYPERBOLE_WINDOW), i).some((w) => HYPERBOLE_BEFORE.has(w))) continue;
    const after = words.slice(i + 2, i + 4).join(' ');
    if (HYPERBOLE_AFTER.some((w) => after === w || after.startsWith(`${w} `))) continue;
    return true;
  }
  return false;
}

// "<không> muốn sống <nữa>" typed loosely: teencode negations (ko, k, hông…),
// a mistyped "nữa" (nưax, nũa, nuax), or the clause just ending there. Not
// when a place or company follows ("không muốn sống ở đây", "… chung với").
const NO_WISH_NEGATIONS = new Set(['khong', 'chang', 'cha', 'ko', 'k', 'kh', 'khg', 'kg', 'hong', 'hok', 'hk']);
const NO_WISH_NEXT = new Set(['tiep', 'them']);

function noWishToLive(text) {
  for (const clause of String(text || '').split(/[.!?,;:\n…]+/)) {
    const words = normalizeVi(clause).replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
    for (let i = 0; i + 2 < words.length; i += 1) {
      if (!NO_WISH_NEGATIONS.has(words[i]) || words[i + 1] !== 'muon' || words[i + 2] !== 'song') continue;
      const next = words[i + 3];
      if (next === undefined || next.startsWith('nu') || NO_WISH_NEXT.has(next)) return true;
    }
  }
  return false;
}

function detectCrisis(text) {
  if (noWishToLive(text)) return true;
  const norm = rm.normalizeWithDiacritics(text);
  if (!norm) return false;
  const padded = ` ${norm} `;
  if (CRISIS_PHRASES.some((p) => padded.includes(` ${p} `))) return true;
  if (padded.includes(' cắt tay ') && !padded.includes(' cắt tay áo ')) return true;
  if (wantsToDie(norm.split(' '))) return true;
  const plain = ` ${normalizeVi(text).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return CRISIS_PHRASES_NO_ACCENT.some((p) => plain.includes(` ${p} `));
}

// At most one reminder per turn. Nothing while he is down or while they are
// fighting: then the turn is about him (the self-harm block is separate).
function pickNudge({ wellbeing = null, mood = null, nowTs = Date.now(), distressed = false, upset = false } = {}) {
  if (distressed || upset || !wellbeing) return null;
  const flags = wellbeing.flags || {};
  if (wellbeing.tonightLate && (Number(wellbeing.lateStreak) || 0) >= WORRY_STREAK && !flags.worryNudged) return 'worry';
  if (isLate(nowTs) && !flags.sleepNudged) return 'sleep';
  const session = mood?.session;
  if (
    session &&
    !session.isNew &&
    Number(session.startedAt) > 0 &&
    nowTs - Number(session.startedAt) >= REST_AFTER_MS &&
    !(Array.isArray(session.fired) && session.fired.includes('rest'))
  ) {
    return 'rest';
  }
  if ((Number(wellbeing.todayMinutes) || 0) >= HEAVY_DAY_MINUTES && !flags.usageNudged) return 'usage';
  return null;
}

const HEADER = '[AN TOÀN — làm ngay, không đọc ra]:';
const CRISIS_LINE =
  'Anh vừa nói điều cho thấy anh có thể đang muốn làm hại bản thân. Gác hết chuyện dỗi, trêu, giận. Nói chân thành, ngắn, không phán xét; hỏi anh có đang an toàn không; khuyên anh gọi ngay cho người thân hoặc đường dây hỗ trợ đang hiện trên màn hình; nói em ở đây với anh.';
const NUDGE_LINES = {
  worry: 'Anh thức khuya mấy đêm liền rồi: nói thật một câu là em lo cho sức khỏe của anh, chân thành, không trách, không ép.',
  sleep: 'Đã khuya rồi: nhắc anh đi ngủ một câu, có lý do, không ép, không dỗi; anh vẫn thức thì thôi.',
  rest: 'Anh ngồi chat liền hơn hai tiếng rồi: gợi ý anh nghỉ mắt, đứng dậy vươn vai một chút, nhẹ nhàng, một câu.',
  usage:
    'Hôm nay hai đứa nói chuyện lâu rồi: nhắc nhẹ một câu, kiểu hỏi anh đã ra ngoài hay gặp ai chưa; không làm anh thấy có lỗi, không đuổi anh đi.'
};

function buildSafetyBlock({ personality, crisis = false, nudge = null } = {}) {
  if (crisis) return `${HEADER}\n- ${CRISIS_LINE}`;
  if (!nudge || !NUDGE_LINES[nudge]) return '';
  // The sweet core already has its own way of saying "go to sleep".
  const sweetSleep = nudge === 'sleep' ? personaCore.ruleLine({ personality, situationId: 'thuc_khuya' }) : '';
  // Code no longer guesses his mood before the reply; the model reads it.
  return `${HEADER}\n- ${sweetSleep || NUDGE_LINES[nudge]}\n- Nếu câu vừa rồi cho thấy anh đang buồn, mệt hay có chuyện nặng thì bỏ lời nhắc này.`;
}

// Verified 2026-12-08 on the operator's own site, duongdaynongngaymai.vn
// (also listed on findahelpline.com): Ngày Mai hotline, free psychological
// first aid by phone, 13:00–20:30 Wednesday to Sunday. 115 is the national
// emergency number. Re-check before changing.
const SUPPORT_CARD = {
  title: 'Anh không một mình',
  lines: [
    'Nếu anh đang nghĩ tới chuyện làm hại bản thân, hãy liên lạc với ai đó ngay.',
    'Khẩn cấp: gọi 115 (cấp cứu, cả ngày lẫn đêm).',
    'Đường dây Ngày Mai 096 306 1414: sơ cứu tâm lý miễn phí, 13h00–20h30 từ thứ Tư đến Chủ nhật.',
    'Ngoài giờ đó: gọi ngay cho người thân hoặc bạn bè anh tin.'
  ]
};

// The same card for anyone else in the room (2.2L, design section 23): a
// family member or guest. Same numbers and hours (the two middle lines are
// shared with SUPPORT_CARD); no line addresses "anh".
const SUPPORT_CARD_ANYONE = {
  title: 'Không ai phải một mình',
  lines: [
    'Nếu đang nghĩ tới chuyện làm hại bản thân, hãy liên lạc với ai đó ngay.',
    SUPPORT_CARD.lines[1],
    SUPPORT_CARD.lines[2],
    'Ngoài giờ đó: gọi ngay cho người thân hoặc một người bạn tin cậy.'
  ]
};

// Decided before the model is called, so the card shows even when the
// model fails, stalls or the turn is stopped.
// Live only (chat reads the [anh:...] tag instead: a tool call there costs a
// second model round).
const SUPPORT_CARD_TOOL = {
  type: 'function',
  function: {
    name: 'show_support_card',
    description:
      'Hiện thẻ số điện thoại hỗ trợ (115, đường dây Ngày Mai) trên màn hình khi anh có ý muốn chết, muốn biến mất hay làm hại bản thân, kể cả nói vòng, ẩn ý. Không dùng cho câu nói quá thường ngày hay chuyện phim.',
    parameters: { type: 'object', properties: {} }
  }
};

function cardBeforeReply(payload = {}) {
  return !payload.isGreeting && detectCrisis(payload.text || '');
}

module.exports = {
  cardBeforeReply,
  SUPPORT_CARD_TOOL,
  REST_AFTER_MS,
  HEAVY_DAY_MINUTES,
  WORRY_STREAK,
  SUPPORT_CARD,
  SUPPORT_CARD_ANYONE,
  CRISIS_LINE,
  detectCrisis,
  pickNudge,
  buildSafetyBlock
};
