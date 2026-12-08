// What is going on in this turn (stage 2.2K, block K6 of the brain map).
// Spec: docs/bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md
// section 8.4. Code, not the model, picks the situation; the model only sees
// one or two "Lúc này…, em thường…" lines. Patterns are narrow on purpose:
// a missed situation costs nothing, a wrong one inserts an odd hint.
// Pure: no network, no file access.

const { normalizeVi } = require('./contextAssembler.cjs');
const rm = require('./relationshipModel.cjs');
const core = require('./personaCore.cjs');

const PRIORITY = [
  'met',
  'buon_im',
  'buon',
  'tu_che',
  'bi_che',
  'gat',
  'lam_lanh',
  'quen_hua',
  'vang_lau',
  'khoe',
  'khen_em',
  'treu_em',
  'hoi_y_kien',
  'phan_doi',
  'thuc_khuya',
  'co_gai_khac',
  'di_choi_ban',
  'chi_la_ai',
  'hoi_ve_em'
];
const ONCE_PER_SESSION = ['thuc_khuya', 'quen_hua', 'vang_lau', 'phan_doi'];
const DOWN_IDS = ['met', 'buon_im', 'buon', 'tu_che', 'bi_che'];
const TEASING_IDS = ['khoe', 'khen_em', 'treu_em'];
const MAX_LINES = 2;
const LONG_ABSENCE_HOURS = 48;
const PROMISE_OVERDUE_MAX_DAYS = 7;

const words = (norm) => norm.split(' ').filter(Boolean);
const anyOf = (has, list) => list.some((p) => has(p));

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

function isLateNight(nowTs) {
  const d = new Date(nowTs);
  const minutes = d.getHours() * 60 + d.getMinutes();
  return minutes >= 23 * 60 + 30 || minutes < 5 * 60;
}

const GIRL_OUTING_RE = /\b(?:di|gap|hen|an)\b.{0,30}\bvoi (?:be|chi|co|em gai|ban gai|dong nghiep nu)\b/;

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
  if (isLateNight(nowTs)) add('thuc_khuya');
  if (newSession) {
    const promiseText = overduePromise(selfItems, nowTs);
    if (promiseText) add('quen_hua', promiseText);
    if ((Number(mood?.absenceHours) || 0) >= LONG_ABSENCE_HOURS) add('vang_lau');
  }
  if (isGreeting) return found;

  const norm = normalizeLine(userText);
  if (!norm) return found;
  const padded = ` ${norm} `;
  const has = (p) => padded.includes(` ${p} `);
  const name = normalizeLine(characterName);
  const aboutHer = has('em') || has('meo') || (name && has(name));

  const met = anyOf(has, ['met qua', 'met ra roi', 'kiet suc', 'met moi', 'duoi suc']);
  const buonIm = has('buon') && words(norm).length <= 4 && !has('vi') && !has('tai');
  const tuChe = anyOf(has, ['minh vo dung', 'anh vo dung', 'anh kem qua', 'anh do qua', 'anh chang lam duoc gi', 'anh that bai']);
  const girlOuting = GIRL_OUTING_RE.test(norm);

  if (met) add('met');
  if (buonIm) add('buon_im');
  if ((rm.detectDistress(userText) || has('buon')) && !buonIm && !met && !tuChe) add('buon');
  if (tuChe) add('tu_che');
  if (
    anyOf(has, ['sep', 'thay', 'co giao', 'khach', 'truong phong', 'quan ly']) &&
    anyOf(has, ['che', 'mang', 'phe binh', 'quat'])
  ) {
    add('bi_che');
  }
  if (flags?.userSnapped) add('gat');
  if (has('anh') && anyOf(has, ['xong roi', 'dau roi', 'thang roi', 'duoc khen', 'tang luong', 'nop xong', 'qua mon'])) {
    add('khoe');
  }
  if ((aboutHer && anyOf(has, ['gioi', 'de thuong', 'dang yeu', 'xinh', 'cute'])) || has('cam on em')) add('khen_em');
  if (
    aboutHer &&
    !flags?.userSnapped &&
    anyOf(has, ['ngoc roi', 'ngoc qua', 'ngoc the', 'ngoc a', 'do ngoc', 'ngoc nghech', 'hoi ngoc', 'lai ngoc', 'ngo ngan', 'do hoi', 'lu dan'])
  ) {
    add('treu_em');
  }
  if (anyOf(has, ['em nghi sao', 'theo em', 'em chon', 'chon giup']) || (has('nen') && has('hay'))) add('hoi_y_kien');
  if (
    anyOf(has, ['toi sang', 'thau dem', 'xuyen dem']) ||
    (has('mua') && anyOf(has, ['dat qua', 'dat tien', 'dat vay', 'dat lam', 'hoi dat']))
  ) {
    add('phan_doi');
  }
  if (girlOuting) add('co_gai_khac');
  if (
    !girlOuting &&
    anyOf(has, ['nhau', 'ca phe', 'di choi', 'di an']) &&
    anyOf(has, ['ban', 'hoi', 'anh em', 'gia dinh', 'bo me'])
  ) {
    add('di_choi_ban');
  }
  if (anyOf(has, ['chi la ai', 'chi la may', 'chi la bot', 'em la ai thoi'])) add('chi_la_ai');
  if (rm.detectApology(userText)) add('lam_lanh');
  if (anyOf(has, ['ke ve em', 'em thich gi', 'em dang lam gi', 'em lam gi day', 'em lam gi the'])) add('hoi_ve_em');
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

module.exports = {
  PRIORITY,
  ONCE_PER_SESSION,
  detectSituations,
  selectSituations,
  buildSituationBlock
};
