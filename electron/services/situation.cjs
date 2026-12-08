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

// On diacritic text padded with spaces. "chị gái", "cô giáo", "bé con" are not
// a girl he went out with.
const GIRL_OUTING_RE =
  / (?:đi|gặp|hẹn|ăn) (?:.{0,30} )?với (?:bé(?! con )|chị(?! gái | ruột )|cô(?! giáo | ruột )|bạn gái|đồng nghiệp nữ) /;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "Mèo lại ngốc rồi": her name (or em, mèo) then at most one word, then the tease.
function teasingRe(name) {
  const targets = ['em', 'mèo', name].filter(Boolean).map(escapeRe).join('|');
  return new RegExp(` (?:${targets}) (?:\\S+ )?(?:ngốc|ngố|hâm|dở hơi|đần) `);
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
  if (isLateNight(nowTs)) add('thuc_khuya');
  if (newSession) {
    const promiseText = overduePromise(selfItems, nowTs);
    if (promiseText) add('quen_hua', promiseText);
    if ((Number(mood?.absenceHours) || 0) >= LONG_ABSENCE_HOURS) add('vang_lau');
  }
  if (isGreeting) return found;

  // Matched WITH diacritics: without them "thấy" reads as "thầy", "mạng" as
  // "mắng", "bận" as "bạn", "Ngọc" as "ngốc". A line typed without accents is
  // simply not matched (narrow on purpose).
  const norm = rm.normalizeWithDiacritics(userText);
  if (!norm) return found;
  const padded = ` ${norm} `;
  const has = (p) => padded.includes(` ${p} `);
  const name = rm.normalizeWithDiacritics(characterName);
  const aboutHer = has('em') || has('mèo') || (name && has(name));

  const met = anyOf(has, ['mệt quá', 'mệt rã rời', 'kiệt sức', 'mệt mỏi', 'đuối sức', 'mệt lắm', 'mệt rồi']);
  // "buồn ngủ", "buồn cười" are not sadness.
  const sad = has('buồn') && !anyOf(has, ['buồn ngủ', 'buồn cười', 'buồn tè', 'buồn nôn', 'buồn đi']);
  const buonIm = sad && words(norm).length <= 4 && !has('vì') && !has('tại');
  const tuChe = anyOf(has, ['mình vô dụng', 'anh vô dụng', 'anh kém quá', 'anh dở quá', 'anh chẳng làm được gì', 'anh thất bại']);
  const girlOuting = GIRL_OUTING_RE.test(padded);

  if (met) add('met');
  if (buonIm) add('buon_im');
  if ((sad || rm.detectDistress(userText)) && !buonIm && !met && !tuChe) add('buon');
  if (tuChe) add('tu_che');
  if (
    anyOf(has, ['sếp', 'thầy', 'cô giáo', 'khách', 'khách hàng', 'trưởng phòng', 'quản lý']) &&
    anyOf(has, ['chê', 'mắng', 'phê bình', 'quát', 'la anh', 'la mắng'])
  ) {
    add('bi_che');
  }
  if (flags?.userSnapped) add('gat');
  if (
    has('anh') &&
    anyOf(has, ['nộp xong', 'xong dự án', 'làm xong việc', 'đậu rồi', 'thắng rồi', 'được khen', 'tăng lương', 'lên lương', 'qua môn', 'được thưởng'])
  ) {
    add('khoe');
  }
  if (
    (aboutHer && anyOf(has, ['dễ thương', 'đáng yêu', 'xinh quá', 'xinh ghê', 'xinh thế', 'cute', 'giỏi quá', 'giỏi ghê', 'giỏi thế'])) ||
    has('cảm ơn em')
  ) {
    add('khen_em');
  }
  if (!flags?.userSnapped && !has('con mèo') && teasingRe(name).test(padded)) add('treu_em');
  if (anyOf(has, ['em nghĩ sao', 'theo em', 'em chọn', 'chọn giúp', 'chọn hộ']) || (has('nên') && has('hay'))) {
    add('hoi_y_kien');
  }
  if (
    anyOf(has, ['tới sáng', 'đến sáng', 'thâu đêm', 'xuyên đêm', 'tới tận sáng']) ||
    (has('mua') && anyOf(has, ['đắt quá', 'đắt tiền', 'hơi đắt', 'đắt lắm', 'đắt vậy', 'đắt thế']))
  ) {
    add('phan_doi');
  }
  if (girlOuting) add('co_gai_khac');
  if (
    !girlOuting &&
    anyOf(has, ['nhậu', 'cà phê', 'café', 'đi chơi', 'đi ăn', 'karaoke']) &&
    anyOf(has, ['bạn', 'bạn bè', 'hội', 'anh em', 'gia đình', 'bố mẹ', 'đồng nghiệp'])
  ) {
    add('di_choi_ban');
  }
  if (anyOf(has, ['chỉ là ai', 'chỉ là máy', 'chỉ là bot', 'chỉ là con ai', 'em là ai thôi'])) add('chi_la_ai');
  // Making up is not detected here: while she is upset no line is inserted at
  // all, and the mood block already carries the "anh vừa xin lỗi" line.
  if (anyOf(has, ['kể về em', 'em thích gì', 'em đang làm gì', 'em làm gì đấy', 'em làm gì thế'])) add('hoi_ve_em');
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
