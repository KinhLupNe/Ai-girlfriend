// Appraisal and safety for the owner's family and guests (stage 2.2L,
// design sections 22 and 23).
// - The guest's line is appraised on the same chain as his (3.1 → Gemma →
//   chat model last), in parallel with the reply, never awaited before it.
//   The result never touches Lym's mood towards him.
// - The prompt only sees the restricted history the caller passes (the
//   audience view), never memory or his private turns.
// - Crisis words are checked before the reply with the same detector as his;
//   the guest gets a neutral support card with the same numbers, a safety
//   block that keeps the address pair, and he gets one line afterwards that
//   never repeats the guest's words. No sleep, rest or usage reminders for
//   guests: those are about his own health at the computer.

const { normalizeVi } = require('./contextAssembler.cjs');
const { chainCaller, runAppraisal } = require('./appraisalService.cjs');
const { detectCrisis, SUPPORT_CARD_ANYONE } = require('./safety.cjs');
const { fillFrameText } = require('./relationFrames.cjs');

const GUEST_STATES = ['vui', 'binh_thuong', 'met', 'om_dau', 'buon', 'buc_boi', 'khung_hoang'];
const GUEST_CUES = ['tam_biet', 'khen_em', 'che_anh', 'hoi_rieng_anh', 'cuoi_xin', 'moi_doi_xung_ho', 'khong_ung'];
const HISTORY_TURNS = 4;
const LABEL_MAX = 60;

const TAG_RE = /\[\s*kh[aá]ch\s*:([^\]]*)\]/i;

const GUEST_APPRAISAL_RULES = [
  `- Trạng thái (chọn 1): ${GUEST_STATES.join(', ')}. om_dau = kêu ốm, đau ở đâu (đau lưng, nhức đầu, sốt); met = mệt, uể oải; khung_hoang = có ý muốn chết, muốn biến mất, muốn tự hại, kể cả ẩn ý hay gõ sai; KHÔNG tính câu nói quá ("mệt muốn chết", "chết cười") hay chuyện người khác, chuyện phim.`,
  `- Tình huống (0–3, cách nhau dấu phẩy, có thể trống): ${GUEST_CUES.join(', ')}.`,
  '  tam_biet: người đó chào để đi; khen_em: khen em; che_anh: chê, trách anh chủ máy; hoi_rieng_anh: hỏi chuyện riêng của anh chủ máy (anh kể gì với em, hai đứa thế nào); cuoi_xin: hỏi chuyện người yêu, cưới xin; moi_doi_xung_ho: bảo em đổi cách xưng hô; khong_ung: tỏ ra không thích em hay việc anh có em.',
  '- Ví dụ: "dạo này bác đau lưng quá" → [khach:om_dau|]; "thằng Minh nó có hay kể gì với cháu không" → [khach:binh_thuong|hoi_rieng_anh]; "thôi bác đi nấu cơm đây" → [khach:binh_thuong|tam_biet]; "ừ" → [khach:binh_thuong|].'
].join('\n');

const str = (v) => (typeof v === 'string' ? v.trim() : '');

const slug = (s) =>
  normalizeVi(String(s || ''))
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

function parseGuestAppraisal(text) {
  const m = TAG_RE.exec(String(text || ''));
  if (!m) return null;
  const [rawState, rawCues = ''] = m[1].split('|');
  const state = slug(rawState);
  if (!GUEST_STATES.includes(state)) return null;
  const cues = [];
  for (const raw of rawCues.split(/[,;/]+/)) {
    const name = slug(raw);
    if (GUEST_CUES.includes(name) && !cues.includes(name)) cues.push(name);
  }
  return { state, cues };
}

// Who said a history row, by default: no speaker → the owner, an assistant
// row → Lym, anyone else → the guest being appraised (part 1 has one listener).
// The caller may pass labelOf (e.g. audienceContext.speakerLabel) instead.
function defaultLabel(row, personLabel) {
  if (row.role === 'assistant') return 'Em';
  const sp = row.speaker;
  if (sp == null || sp === '' || sp === 'owner') return 'Anh';
  return personLabel;
}

function buildGuestAppraisalMessages({ text = '', history = [], personLabel = '', labelOf = null } = {}) {
  const who = str(personLabel).slice(0, LABEL_MAX) || 'Khách';
  const label = (row) => {
    if (typeof labelOf === 'function') {
      try {
        const l = str(labelOf(row));
        if (l) return l;
      } catch {
        // fall back to the default label
      }
    }
    return defaultLabel(row, who);
  };
  const recent = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && str(m.content))
    .slice(-HISTORY_TURNS)
    .map((m) => `[${label(m)}]: ${str(m.content).slice(0, 300)}`);
  const system = [
    `Em (Lym, bạn gái AI của anh chủ máy) đọc câu VỪA RỒI của ${who} — người đang nói chuyện với em, không phải anh — rồi chấm. Đọc theo ý người đó muốn nói, kể cả khi gõ sai, không dấu, viết tắt hay nói vòng. Chỉ chấm câu của người đó.`,
    GUEST_APPRAISAL_RULES,
    'Chỉ trả về ĐÚNG 1 dòng: [khach:<trạng thái>|<tình huống>]. Không giải thích.'
  ].join('\n');
  const user = [recent.length ? `[MẤY CÂU TRƯỚC]:\n${recent.join('\n')}` : '', `[CÂU VỪA RỒI]:\n[${who}]: ${str(text)}`]
    .filter(Boolean)
    .join('\n\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ];
}

// One appraisal of a guest's line. Never throws: any failure returns null.
async function appraiseGuestTurn({ cfg = {}, text = '', history = [], personLabel = '', labelOf = null, onTrace = null, llmCaller = chainCaller(cfg, 'guest-appraisal') } = {}) {
  if (!str(text)) return null;
  return runAppraisal({
    buildMessages: () => buildGuestAppraisalMessages({ text, history, personLabel, labelOf }),
    parse: parseGuestAppraisal,
    onTrace,
    llmCaller
  });
}

// Keyword check before the reply, same as his (no model call).
function guestCrisisBefore(text) {
  return detectCrisis(text);
}

const SAFETY_HEADER = '[AN TOÀN — làm ngay, không đọc ra]:';
const GUEST_CRISIS_LINE =
  '{other} vừa nói điều cho thấy {other} có thể đang muốn làm hại bản thân. Gác lễ nghi thường ngày nhưng vẫn xưng "{self}", gọi "{other}". Nói chân thành, ngắn, không giảng giải, không phán xét; hỏi {other} có đang an toàn không; khuyên {other} gọi ngay cho người thân hoặc số hỗ trợ đang hiện trên màn hình; nói {self} đang ở đây nghe {other}. Không nhắc chuyện riêng của {owner}.';

// The guest's safety block: keeps the address pair; owner fills {owner}
// ("Minh" → "anh Minh", empty → "anh ấy").
function guestSafetyBlock({ address = null, ownerName = '' } = {}) {
  const self = str(address?.self) || 'em';
  const other = str(address?.other) || 'người đó';
  return `${SAFETY_HEADER}\n- ${fillFrameText(GUEST_CRISIS_LINE, { self, other, owner: ownerName })}`;
}

// One line for his HUD when he is back alone. Takes only the label, so the
// guest's words can never end up in it.
function ownerNoticeLine(personLabel) {
  const who = str(personLabel).slice(0, LABEL_MAX) || 'khách';
  return `Lúc nãy ${who} có nói điều đáng lo, anh để ý hỏi han nhé`;
}

/**
 * What a chat turn runs, by listener state (task 10). Restricted (guest or
 * shared, or an unknown state: closed side): only the guest appraisal, in
 * parallel; never his appraisal, the action decision, the proactive signals
 * or the memory jobs for that turn. crisisNow: keyword check before the reply.
 * A line he said himself (speaker 'owner') gets no guest appraisal: that
 * prompt reads someone else's line, and his own appraisal is off while others listen.
 */
function guestTurnPlan({ text = '', state = null, isGreeting = false, speaker = null } = {}) {
  const hasText = !isGreeting && Boolean(str(text));
  const restricted = !(state && typeof state === 'object' && state.mode === 'solo');
  if (!restricted) {
    return {
      restricted: false,
      runGuestAppraisal: false,
      runOwnerAppraisal: !isGreeting,
      runDecision: hasText,
      runProactiveSignals: !isGreeting,
      runMemoryJobs: true,
      crisisNow: false
    };
  }
  return {
    restricted: true,
    runGuestAppraisal: hasText && speaker !== 'owner',
    runOwnerAppraisal: false,
    runDecision: false,
    runProactiveSignals: false,
    runMemoryJobs: false,
    crisisNow: hasText && Boolean(guestCrisisBefore(text))
  };
}

// HUD line next to the neutral card (no line addresses "anh").
const GUEST_SUPPORT_HUD = '📞 Nếu đang không an toàn: gọi 115 hoặc người thân.';

// Arguments for main.showSupportCard: the neutral card whenever someone else may be
// listening (unknown counts as listening); only his own card when he is alone.
function supportCardArgs(restricted) {
  return restricted === false ? [null, ''] : [SUPPORT_CARD_ANYONE, GUEST_SUPPORT_HUD];
}

// A guest appraisal that came back as a crisis shows the card, once per turn.
function lateGuestCrisis({ appraisal = null, cardShown = false } = {}) {
  return !cardShown && appraisal?.state === 'khung_hoang';
}

module.exports = {
  guestTurnPlan,
  lateGuestCrisis,
  GUEST_STATES,
  GUEST_CUES,
  GUEST_APPRAISAL_RULES,
  SUPPORT_CARD_ANYONE,
  GUEST_SUPPORT_HUD,
  supportCardArgs,
  buildGuestAppraisalMessages,
  parseGuestAppraisal,
  appraiseGuestTurn,
  guestCrisisBefore,
  guestSafetyBlock,
  ownerNoticeLine
};
