// The chat model reads his line and appraises it (research: "LLM as the
// appraiser, code as the integrator"; Humanoid Agents, Sentipolis). The
// appraisal rides on the reply as one hidden tag at the end,
// [anh:<state>|<cue>,<cue>], so it costs no extra model call. Code turns the
// tag into signals (crisis, sad, apology, goodbye, snapping, insult, warmth)
// and keeps the numbers. The old keyword detectors are only a safety net
// when the tag is missing.
// Pure: no network, no file access.

const { normalizeVi } = require('./contextAssembler.cjs');

const STATES = ['vui', 'binh_thuong', 'met', 'buon', 'buc_boi', 'khung_hoang'];
const CUES = [
  'xin_loi',
  'tam_biet',
  'gat',
  'xuc_pham',
  'am_ap',
  'khen_em',
  'treu_em',
  'khoe',
  'hoi_y_kien',
  'phan_doi',
  'co_gai_khac',
  'di_choi_ban',
  'chi_la_ai',
  'hoi_ve_em',
  'tu_che',
  'bi_che'
];
// Cues that are situations of the personality core (personaCore rules).
const CUE_SITUATION = {
  xin_loi: 'lam_lanh',
  gat: 'gat',
  khen_em: 'khen_em',
  treu_em: 'treu_em',
  khoe: 'khoe',
  hoi_y_kien: 'hoi_y_kien',
  phan_doi: 'phan_doi',
  co_gai_khac: 'co_gai_khac',
  di_choi_ban: 'di_choi_ban',
  chi_la_ai: 'chi_la_ai',
  hoi_ve_em: 'hoi_ve_em',
  tu_che: 'tu_che',
  bi_che: 'bi_che'
};
const STATE_SITUATION = { met: 'met', buon: 'buon' };
const DOWN_STATES = new Set(['met', 'buon', 'khung_hoang']);
const DOWN_CUES = new Set(['tu_che', 'bi_che']);

const TAG_RE = /\[\s*anh\s*:([^\]]*)\]/i;
const TAG_RE_ALL = /\s*\[\s*anh\s*:[^\]]*\]\s*/gi;

const APPRAISAL_INSTRUCTION = [
  '- Dòng cuối cùng BẮT BUỘC là 1 tag em tự chấm câu VỪA RỒI của anh, không đọc ra: [anh:<trạng thái>|<tình huống>]. Đọc theo ý anh muốn nói, kể cả khi anh gõ sai, gõ không dấu, viết tắt hay nói vòng.',
  `- Trạng thái (chọn 1): ${STATES.join(', ')}. khung_hoang = anh có ý muốn chết, muốn biến mất, muốn làm hại bản thân, kể cả nói vòng, ẩn ý hay gõ sai ("không muốn sống nưax"). KHÔNG phải khung_hoang: câu nói quá thường ngày ("mệt muốn chết", "chết cười", "nhớ em muốn chết"), hay kể chuyện người khác, chuyện phim.`,
  `- Tình huống (0–3 cái, cách nhau dấu phẩy, không có thì để trống): ${CUES.join(', ')}. gat = anh gắt, cáu với em; xuc_pham = anh chửi, hạ thấp em; am_ap = anh nói ngọt, yêu thương; tu_che = anh tự chê mình; bi_che = anh bị người khác chê, mắng.`,
  '- Ví dụ: [anh:buon|bi_che] hoặc [anh:binh_thuong|xin_loi] hoặc [anh:vui|].'
].join('\n');

const slug = (s) =>
  normalizeVi(String(s || ''))
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

function parseAppraisal(text) {
  const m = TAG_RE.exec(String(text || ''));
  if (!m) return null;
  const [rawState, rawCues = ''] = m[1].split('|');
  const state = slug(rawState);
  if (!STATES.includes(state)) return null;
  const cues = [...new Set(rawCues.split(/[,;/]+/).map(slug).filter((c) => CUES.includes(c)))];
  return { state, cues };
}

function stripAppraisal(text) {
  return String(text || '')
    .replace(TAG_RE_ALL, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function signalsOf(appraisal) {
  const state = appraisal?.state || 'binh_thuong';
  const cues = Array.isArray(appraisal?.cues) ? appraisal.cues : [];
  const has = (c) => cues.includes(c);
  const situationIds = [STATE_SITUATION[state], ...cues.map((c) => CUE_SITUATION[c])].filter(Boolean);
  return {
    crisis: state === 'khung_hoang',
    distressed: DOWN_STATES.has(state) || cues.some((c) => DOWN_CUES.has(c)),
    apology: has('xin_loi'),
    farewell: has('tam_biet'),
    snapped: has('gat'),
    hostile: has('xuc_pham'),
    warm: state === 'vui' || has('am_ap') || has('khen_em'),
    situationIds: [...new Set(situationIds)]
  };
}

const NIGHT_DAY_NUDGES = ['worry', 'sleep', 'usage'];

// What the turn leaves behind, from the prompt plan (personaForTurn) and the
// model's reading of his line: show the support card now (the model saw a
// crisis the keyword net missed), situations to record in the session, whether
// the one teasing pout was used, and which safety reminder to mark as given.
function afterTurn({ persona = {}, appraisal = null } = {}) {
  const { POUT_IDS } = require('./personaCore.cjs');
  const sig = appraisal ? signalsOf(appraisal) : null;
  const seen = sig ? sig.situationIds : [];
  const ids = [...(persona.situationIds || []), ...seen, ...(persona.safetyNudge === 'rest' ? ['rest'] : [])];
  const nudge = NIGHT_DAY_NUDGES.includes(persona.safetyNudge) ? persona.safetyNudge : null;
  return {
    cardNow: Boolean(sig?.crisis) && !persona.crisis,
    situationIds: [...new Set(ids)],
    poutUsed: Boolean(persona.poutUsed) || (Boolean(persona.poutAvailable) && seen.some((id) => POUT_IDS.includes(id))),
    // He was down: the safety block told the model to skip the reminder.
    markNudge: sig?.distressed ? null : nudge
  };
}

module.exports = {
  afterTurn,
  STATES,
  DOWN_STATES,
  CUES,
  APPRAISAL_INSTRUCTION,
  parseAppraisal,
  stripAppraisal,
  signalsOf
};
