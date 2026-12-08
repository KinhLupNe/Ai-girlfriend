// What is going on in this turn (stage 2.2K, block K6 of the brain map).
// Spec: docs/bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md
// section 8.4, revised 08/12/2026: what HE said is read by the chat model, not
// by keywords (research: "LLM as the appraiser"). The model gets the core's
// reaction rules as one block and recognises the situation itself; it reports
// what it saw in the [anh:...] tag (userAppraisal.cjs). Code only picks the
// situations that do not come from his words: an overdue promise, a long
// absence.
// Pure: no network, no file access.

const { normalizeVi } = require('./contextAssembler.cjs');
const core = require('./personaCore.cjs');

const PRIORITY = [
  'met',
  'buon_im',
  'buon',
  'tu_che',
  'bi_che',
  'gat',
  'quen_hua',
  'vang_lau',
  'khoe',
  'khen_em',
  'treu_em',
  'hoi_y_kien',
  'phan_doi',
  'co_gai_khac',
  'di_choi_ban',
  'chi_la_ai',
  'hoi_ve_em'
];
// "Late at night, go to sleep" moved to the safety pack (stage 2.2I-AT): once
// per night, for every preset. The sweet wording still lives in personaCore.
const ONCE_PER_SESSION = ['quen_hua', 'vang_lau', 'phan_doi'];
const DOWN_IDS = ['met', 'buon_im', 'buon', 'tu_che', 'bi_che'];
const TEASING_IDS = ['khoe', 'khen_em', 'treu_em'];
const MAX_LINES = 2;
const LONG_ABSENCE_HOURS = 48;
const PROMISE_OVERDUE_MAX_DAYS = 7;

function normalizeLine(text) {
  return normalizeVi(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function localDayNumber(ts) {
  const d = new Date(ts);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}

function isoDayNumber(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : null;
}

// An active promise he made ("anh hứa / anh sẽ / anh hẹn"), whose date passed
// within the last week (plan decision Q5).
function overduePromise(selfItems, nowTs) {
  const today = localDayNumber(nowTs);
  for (const item of Array.isArray(selfItems) ? selfItems : []) {
    if (item?.kind !== 'promise' || item.status !== 'active') continue;
    const due = isoDayNumber(item.date);
    if (due === null) continue;
    const late = today - due;
    if (late < 1 || late > PROMISE_OVERDUE_MAX_DAYS) continue;
    const padded = ` ${normalizeLine(item.text)} `;
    if ([' anh hua ', ' anh se ', ' anh hen '].some((p) => padded.includes(p))) return String(item.text || '');
  }
  return '';
}

function detectSituations({
  userText = '',
  isGreeting = false,
  nowTs = Date.now(),
  mood = null,
  selfItems = [],
  flags = {},
  characterName = 'Lym'
} = {}) {
  const found = [];
  const add = (id, detail) => found.push(detail ? { id, detail } : { id });
  const newSession = Boolean(mood?.session?.isNew);

  // From time and state: also on the greeting turn when he opens the app.
  if (newSession) {
    const promiseText = overduePromise(selfItems, nowTs);
    if (promiseText) add('quen_hua', promiseText);
    if ((Number(mood?.absenceHours) || 0) >= LONG_ABSENCE_HOURS) add('vang_lau');
  }
  return found;
}

// Selection rules of spec 8.4: at most two lines, by priority; nothing while
// she is angry; no teasing or pouting when he is down; one teasing pout per
// session; once-per-session situations do not repeat.
function selectSituations({ matched = [], mood = null, flags = {} } = {}) {
  const none = { picked: [], poutUsed: false };
  const state = mood?.relation?.state;
  if (state === 'hurt' || state === 'sulking' || flags?.snapAnger) return none;

  const session = mood?.session || {};
  const fresh = Boolean(session.isNew);
  const fired = !fresh && Array.isArray(session.fired) ? session.fired : [];
  let pool = PRIORITY.map((id) => matched.find((m) => m?.id === id)).filter(Boolean);
  pool = pool.filter((m) => !(ONCE_PER_SESSION.includes(m.id) && fired.includes(m.id)));
  if (pool.some((m) => DOWN_IDS.includes(m.id))) {
    pool = pool.filter((m) => !TEASING_IDS.includes(m.id) && !core.POUT_IDS.includes(m.id));
  }

  let poutLeft = fresh || !session.poutUsed;
  let poutUsed = false;
  const picked = pool.slice(0, MAX_LINES).map((m) => {
    let pout = false;
    if (core.POUT_IDS.includes(m.id) && poutLeft) {
      pout = true;
      poutLeft = false;
      poutUsed = true;
    }
    return m.detail ? { id: m.id, pout, detail: m.detail } : { id: m.id, pout };
  });
  return { picked, poutUsed };
}

function buildSituationBlock({ personality, picked = [] } = {}) {
  if (!core.hasThickCore(personality)) return '';
  const lines = picked
    .map((p) => core.ruleLine({ personality, situationId: p.id, pout: p.pout, detail: p.detail || '' }))
    .filter(Boolean);
  if (!lines.length) return '';
  return ['[LÚC NÀY — làm theo tinh thần, không đọc ra, không nhắc lại]:', ...lines.map((l) => `- ${l}`)].join('\n');
}

// Situations the model recognises from his words (revised 08/12/2026).
const TEXT_RULE_IDS = [
  'buon',
  'buon_im',
  'met',
  'tu_che',
  'bi_che',
  'gat',
  'lam_lanh',
  'khoe',
  'khen_em',
  'treu_em',
  'hoi_y_kien',
  'phan_doi',
  'co_gai_khac',
  'di_choi_ban',
  'chi_la_ai',
  'hoi_ve_em'
];
// While she is upset only these still apply: he makes up, or he is down.
const UPSET_RULE_IDS = ['lam_lanh', 'buon', 'buon_im', 'met'];

function poutAvailable(mood) {
  const session = mood?.session || {};
  return Boolean(session.isNew) || !session.poutUsed;
}

function buildRulesBlock({ personality, mood = null, flags = {} } = {}) {
  if (!core.hasThickCore(personality)) return '';
  const state = mood?.relation?.state;
  const upset = state === 'hurt' || state === 'sulking' || Boolean(flags?.snapAnger);
  const session = mood?.session || {};
  const fired = !session.isNew && Array.isArray(session.fired) ? session.fired : [];
  const ids = (upset ? UPSET_RULE_IDS : TEXT_RULE_IDS).filter(
    (id) => !(ONCE_PER_SESSION.includes(id) && fired.includes(id))
  );
  return core.reactionRulesBlock({ personality, ids, pout: !upset && poutAvailable(mood) });
}

module.exports = {
  TEXT_RULE_IDS,
  poutAvailable,
  buildRulesBlock,
  PRIORITY,
  ONCE_PER_SESSION,
  detectSituations,
  selectSituations,
  buildSituationBlock
};
