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
  'bi_che',
  // Stage 2.2I addendum: how he wants Lym's proactive talk to go.
  'hen_sau',
  'dung_nhan',
  'ru_noi_chuyen',
  'ngoi_cung'
];
const MAX_LATER_MINUTES = 720;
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

// The rules for reading his line, used by the separate appraisal chain
// (appraisalService.cjs, stage 2.2I addendum 2). Clearer than the in-reply
// version: a real-model check read "chán quá em nói chuyện với anh đi" as only
// "buồn" and missed the invitation.
const APPRAISAL_RULES = [
  `- Trạng thái (chọn 1): ${STATES.join(', ')}. khung_hoang = có ý muốn chết, muốn biến mất, muốn tự hại, kể cả ẩn ý hay gõ sai; KHÔNG tính câu nói quá ("mệt muốn chết", "chết cười") hay chuyện người khác, chuyện phim.`,
  `- Tình huống (0–3, cách nhau dấu phẩy, có thể trống): ${CUES.join(', ')}.`,
  '  gat: anh cáu, gắt với em; xuc_pham: anh chửi, hạ thấp em; am_ap: anh nói ngọt, yêu thương; khen_em, treu_em: anh khen, trêu em; khoe: anh khoe việc mình làm được; tu_che: anh tự chê mình; bi_che: anh bị người khác chê, mắng.',
  '  hen_sau: anh đang bận, hẹn nói sau (rõ bao lâu thì hen_sau=120 là số phút; rõ giờ thì hen_sau=21:00); dung_nhan: anh bảo hôm nay đừng tự nhắn nữa; tam_biet: anh chào để đi.',
  '  ru_noi_chuyen: anh rủ em nói chuyện, bảo em kể gì đi, muốn tán gẫu — kể cả khi kèm "chán quá", "buồn quá" (khi đó trạng thái có thể là buon nhưng vẫn PHẢI có ru_noi_chuyen); ngoi_cung: anh muốn em ngồi cùng, nói chuyện phiếm lúc anh làm việc.',
  '- Ví dụ: "chán quá em nói chuyện với anh đi" → [anh:buon|ru_noi_chuyen]; "anh họp đây, tối nay 9h nói chuyện nhé" → [anh:binh_thuong|tam_biet,hen_sau=21:00]; "sếp mắng anh cả buổi" → [anh:buon|bi_che]; "ừ" → [anh:binh_thuong|].'
].join('\n');

// Kept short (08/12/2026: about half the earlier length) — it rides on every turn.
const APPRAISAL_INSTRUCTION = [
  '- Cuối câu trả lời BẮT BUỘC có 1 tag ẩn em chấm câu vừa rồi của anh: [anh:<trạng thái>|<tình huống>]. Đọc theo ý, kể cả khi anh gõ sai, không dấu, nói vòng.',
  `- Trạng thái (1): ${STATES.join(', ')}. khung_hoang = có ý muốn chết, muốn biến mất, tự hại, kể cả ẩn ý hay gõ sai; không tính nói quá ("mệt muốn chết", "chết cười") hay chuyện người khác, chuyện phim.`,
  `- Tình huống (0–3, phẩy, có thể trống): ${CUES.join(', ')}. gat: cáu với em; xuc_pham: chửi em; am_ap: nói ngọt; tu_che/bi_che: tự chê/bị chê; hen_sau: bận, hẹn nói sau (hen_sau=120 là số phút, hen_sau=21:00 là giờ); dung_nhan: bảo đừng tự nhắn nữa; ru_noi_chuyen: rủ tán gẫu; ngoi_cung: muốn em ngồi cùng lúc làm việc.`,
  '- VD: [anh:buon|bi_che], [anh:vui|].'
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
  const cues = [];
  const params = {};
  for (const raw of rawCues.split(/[,;/]+/)) {
    // "hen_sau=120" (minutes) or "hen_sau=21:00" (clock time); the model may also write "hen_sau:120".
    const pm = /^\s*([^=:]+?)\s*[=:]\s*(.+?)\s*$/.exec(raw);
    const name = slug(pm ? pm[1] : raw);
    if (!CUES.includes(name) || cues.includes(name)) continue;
    cues.push(name);
    if (name === 'hen_sau' && pm) {
      const v = pm[2];
      const clock = /^(\d{1,2})[:h](\d{2})$/i.exec(v);
      if (clock && Number(clock[1]) < 24 && Number(clock[2]) < 60) params.hen_sau = { at: `${clock[1].padStart(2, '0')}:${clock[2]}` };
      else if (/^\d+$/.test(v) && Number(v) > 0) params.hen_sau = { minutes: Math.min(MAX_LATER_MINUTES, Number(v)) };
    }
  }
  return Object.keys(params).length ? { state, cues, params } : { state, cues };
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
  APPRAISAL_RULES,
  DOWN_STATES,
  CUES,
  APPRAISAL_INSTRUCTION,
  parseAppraisal,
  stripAppraisal,
  signalsOf
};
