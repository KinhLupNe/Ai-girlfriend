// Pure helpers for the "👪 Người thân" tab in Settings (stage 2.2L, design 13,
// 19.6, address table 20.2, fact labels 24.3). No DOM and no IPC here:
// settings.js draws the cards, these pick the words and the base edges.
//
// Why there is a small sibling check here instead of kinGraph.pathBetween:
// kinGraph.cjs is CommonJS in the main process and the renderer cannot import
// it. The edge builder only needs one graph answer: "are these two already
// siblings, and who is older?" (a single sibling step). existingSiblingStep
// gives it with kinGraph's own rules (confirmed edges only; a shared parent or
// a sibling_of edge; order from the edge, else birth years). Tests check it
// against kinGraph.pathBetween. Everything else (derived relations, suggested
// address) comes ready-made from `people:list` in main.

export const RELATION_CHOICES = [
  'mẹ', 'bố', 'ông', 'bà', 'vợ', 'chồng', 'anh', 'chị', 'em', 'con', 'cháu',
  'chú', 'bác', 'cô', 'dì', 'cậu', 'thím', 'mợ', 'dượng', 'bạn', 'đồng nghiệp'
];

const CHOICE_GENDER = {
  mẹ: 'f', bố: 'm', ông: 'm', bà: 'f', vợ: 'f', chồng: 'm', anh: 'm', chị: 'f',
  chú: 'm', cô: 'f', dì: 'f', cậu: 'm', thím: 'f', mợ: 'f', dượng: 'm'
};


const BASE = { source: 'owner_set', confidence: 'confirmed' };

export const AUDIENCE_OPTIONS = [
  { value: 'owner', text: 'Chỉ anh' },
  { value: 'family', text: 'Người nhà' },
  { value: 'anyone', text: 'Ai cũng được' }
];
const AUDIENCE_TEXT = Object.fromEntries(AUDIENCE_OPTIONS.map((o) => [o.value, o.text]));

export const FRAME_LABELS = {
  elder: 'Người lớn (bố mẹ, ông bà, cô chú…)',
  senior: 'Anh chị của anh',
  younger: 'Em của anh',
  friend: 'Bạn bè, đồng nghiệp',
  stranger: 'Người lạ'
};

export function choiceGender(choice) {
  return CHOICE_GENDER[choice] || '';
}

// ---- preview ----

function introText(template, ownerName) {
  const t = String(template || '').trim() || 'bạn gái ảo của anh {name}';
  const filled = ownerName
    ? t.replace(/\{name\}/g, ownerName)
    : t.replace(/anh \{name\}/g, 'anh ấy').replace(/\{name\}/g, 'anh ấy');
  return filled.replace(/[\s.!?]+$/, '');
}

// One sample line built from the frame and the address pair, no model call.
// `charId`: the active character; its stage (people[].states[charId].stage) picks
// the upgrade pair, the same source as the chat prompt (audienceContext.addressOf).
export function previewLine(person, ownerName, lymName = 'Lym', charId = '') {
  const addr = (person && person.address) || {};
  const states = person && person.states && typeof person.states === 'object' ? person.states : {};
  const stage = charId && Object.prototype.hasOwnProperty.call(states, charId) ? states[charId]?.stage : 0;
  const up = stage === 2 && addr.upgrade && addr.upgrade.self && addr.upgrade.other ? addr.upgrade : null;
  const self = (up ? up.self : addr.self) || 'em';
  const other = (up ? up.other : addr.other) || 'anh';
  const lym = String(lymName || '').trim() || 'Lym';
  const intro = introText(person?.consent?.introAs, String(ownerName || '').trim());
  switch (person?.frame) {
    case 'elder':
    case 'senior':
      return `Dạ, ${self} chào ${other} ạ, ${self} là ${lym}, ${intro} ạ.`;
    case 'younger':
      return `Chào ${other} nhé, ${self} là ${lym}, ${intro} nè.`;
    default:
      return `Dạ, ${self} chào ${other} ạ, ${self} là ${lym}, ${intro}.`;
  }
}

// ---- fact labels (24.3) ----

const audienceOf = (fact) => (AUDIENCE_TEXT[fact?.audience] ? fact.audience : 'owner');

export function audienceBadge(fact) {
  return { text: AUDIENCE_TEXT[audienceOf(fact)], byLym: fact?.audienceBy === 'lym' };
}

// Opening a fact only he knows asks first; closing or widening an open one does not.
export function needsOpenConfirm(fact, next) {
  return audienceOf(fact) === 'owner' && Boolean(AUDIENCE_TEXT[next]) && next !== 'owner';
}

// ---- graph reads (confirmed edges only, like kinGraph) ----

function confirmedEdges(doc) {
  return (Array.isArray(doc?.relations) ? doc.relations : [])
    .filter((e) => e && e.confidence === 'confirmed' && e.from !== e.to);
}

function personOf(doc, id) {
  return (Array.isArray(doc?.people) ? doc.people : []).find((p) => p && p.id === id) || null;
}

function genderOf(doc, id) {
  const g = id === 'owner' ? (doc?.owner?.gender || 'm') : personOf(doc, id)?.gender;
  return g === 'm' || g === 'f' ? g : '';
}

function birthYearOf(doc, id) {
  const y = id === 'owner' ? doc?.owner?.birthYear : personOf(doc, id)?.birthYear;
  return Number.isFinite(y) ? y : null;
}

// What b is to a when they are already siblings: 'sibling:older',
// 'sibling:younger', 'sibling' (order unknown), or null when not siblings.
export function existingSiblingStep(doc, a, b) {
  if (!a || !b || a === b) return null;
  const edges = confirmedEdges(doc);
  const between = (e) => (e.from === a && e.to === b) || (e.from === b && e.to === a);
  const direct = edges.some((e) => e.type === 'sibling_of' && between(e));
  const parentsOf = (id) => new Set(edges.filter((e) => e.type === 'parent_of' && e.to === id).map((e) => e.from));
  const pa = parentsOf(a);
  const shared = [...parentsOf(b)].some((p) => pa.has(p));
  if (!direct && !shared) return null;
  const ordered = edges.find((e) => e.type === 'sibling_of' && e.order && between(e));
  if (ordered) {
    const fromOlder = ordered.order === 'from_older';
    return (ordered.from === b ? fromOlder : !fromOlder) ? 'sibling:older' : 'sibling:younger';
  }
  const ya = birthYearOf(doc, a);
  const yb = birthYearOf(doc, b);
  if (ya == null || yb == null || ya === yb) return 'sibling';
  return yb < ya ? 'sibling:older' : 'sibling:younger';
}

function bioParents(doc, id) {
  return confirmedEdges(doc)
    .filter((e) => e.type === 'parent_of' && e.to === id && (e.kind || 'bio') === 'bio')
    .map((e) => e.from);
}

// Parents of `targetId` a chú/cô/cậu/dì/bác can hang off: chú/cô by the
// father, cậu/dì by the mother, bác by either side (`side` 'nội' = father,
// 'ngoại' = mother). Returns { parent } when one fits, else the reason.
function middleParent(doc, choice, personId, targetId, side = '') {
  const parents = bioParents(doc, targetId).filter((p) => p !== personId);
  const ofGender = (g) => parents.filter((p) => genderOf(doc, p) === g);
  let want = '';
  if (choice === 'chú' || choice === 'cô') want = 'm';
  else if (choice === 'cậu' || choice === 'dì') want = 'f';
  else if (choice === 'bác') {
    if (side === 'nội') want = 'm';
    else if (side === 'ngoại') want = 'f';
    else if (parents.length === 1) return { parent: parents[0] };
    else if (parents.length >= 2) return { reason: 'side' };
    else return { reason: 'missing' };
  } else return { reason: 'missing' };
  const fit = ofGender(want);
  if (fit.length === 1) return { parent: fit[0] };
  // Parents are listed but none (or several) has that gender set.
  return { reason: parents.length ? 'gender' : 'missing' };
}

const SIDE_CHOICES = new Set(['bác']);

// True when "Là bác của X" needs "bên nội / bên ngoại" first (both parents listed).
export function needsSide(doc, personId, choice, targetId) {
  return SIDE_CHOICES.has(choice) && middleParent(doc, choice, personId, targetId).reason === 'side';
}

// "Là <choice> của <target>" → the `people:add-relation` payload, or null when
// the graph already says so (no redundant sibling edge, design 19.6) or when
// the side (nội/ngoại) is still needed. Siblings that share a parent but whose
// order is unknown still get an ordered edge: it is the only place the order
// can come from (owner birth year is not set in Settings), and kinGraph reads
// an explicit order first.
export function relationEdgeFor(doc, personId, choice, targetId, side = '') {
  if (!personId || !targetId || personId === targetId) return null;
  switch (choice) {
    case 'mẹ':
    case 'bố':
      return { from: personId, to: targetId, type: 'parent_of', kind: 'bio', ...BASE };
    case 'con':
      return { from: targetId, to: personId, type: 'parent_of', kind: 'bio', ...BASE };
    case 'vợ':
    case 'chồng':
      return { from: personId, to: targetId, type: 'spouse_of', ...BASE };
    case 'anh':
    case 'chị':
    case 'em': {
      const want = choice === 'em' ? 'sibling:younger' : 'sibling:older';
      if (existingSiblingStep(doc, targetId, personId) === want) return null;
      return { from: personId, to: targetId, type: 'sibling_of', order: choice === 'em' ? 'from_younger' : 'from_older', ...BASE };
    }
    case 'bạn':
      return { from: personId, to: targetId, type: 'friend_of', ...BASE };
    case 'đồng nghiệp':
      return { from: personId, to: targetId, type: 'colleague_of', ...BASE };
    default: {
      const m = middleParent(doc, choice, personId, targetId, side);
      if (m.parent) {
        return { from: personId, to: m.parent, type: 'sibling_of', order: choice === 'bác' ? 'from_older' : 'from_younger', ...BASE };
      }
      if (m.reason === 'side') return null;
      return { from: personId, to: targetId, type: 'other', label: choice, ...BASE };
    }
  }
}

const MIDDLE_HINT = { chú: 'bố', cô: 'bố', cậu: 'mẹ', dì: 'mẹ', bác: 'bố hoặc mẹ' };

// A short hint shown under the row ('' when nothing to say).
export function relationNote(doc, personId, choice, targetId, side = '') {
  const who = targetId === 'owner' ? 'anh' : nameOf(doc, targetId);
  if (needsSide(doc, personId, choice, targetId) && !side) {
    return `${choice[0].toUpperCase()}${choice.slice(1)} bên nội hay bên ngoại? Chọn bên rồi bấm Nối.`;
  }
  const edge = relationEdgeFor(doc, personId, choice, targetId, side);
  if (!edge) return ['anh', 'chị', 'em'].includes(choice) ? `Lym đã biết người này là ${choice} của ${who} rồi, không cần thêm.` : '';
  if (edge.type !== 'other') return '';
  const later = targetId === 'owner'
    ? 'Tạm thời Lym gọi theo chữ anh chọn.'
    : 'Tạm thời anh sửa cặp xưng hô bên dưới nếu cần.';
  const hint = MIDDLE_HINT[choice];
  if (hint) {
    if (middleParent(doc, choice, personId, targetId, side).reason === 'gender') {
      return `Chưa biết ai là ${hint} của ${who}: anh đặt giới tính cho bố, mẹ của ${who} trong thẻ của họ rồi chọn lại nhé. ${later}`;
    }
    return `Lym chưa tự hiểu được "${choice}" khi chưa có ${hint} của ${who} trong danh sách. Thêm ${hint} trước rồi chọn lại nhé. ${later}`;
  }
  return `Lym chưa tự suy ra được "${choice}". Anh thêm người ở giữa (bố mẹ, anh chị em) rồi nối từng bước nhé. ${later}`;
}

// ---- lines in the card ----

export function nameOf(doc, id) {
  if (id === 'owner') return 'anh';
  const p = personOf(doc, id);
  return String(p?.displayName || p?.realName || '').trim() || 'người này';
}

const byGender = (g, m, f, n) => (g === 'm' ? m : g === 'f' ? f : n);

// A stored base edge read from `viewerId`'s side: "Là mẹ của anh".
export function edgeText(edge, viewerId, doc) {
  const isFrom = edge.from === viewerId;
  const otherId = isFrom ? edge.to : edge.from;
  const g = genderOf(doc, viewerId);
  let word;
  switch (edge.type) {
    case 'parent_of': word = isFrom ? byGender(g, 'bố', 'mẹ', 'bố/mẹ') : 'con'; break;
    case 'spouse_of': word = byGender(g, 'chồng', 'vợ', 'vợ/chồng'); break;
    case 'sibling_of': {
      const older = edge.order === 'from_older' ? isFrom : edge.order === 'from_younger' ? !isFrom : null;
      word = older === null ? 'anh/chị/em' : older ? byGender(g, 'anh', 'chị', 'anh/chị') : 'em';
      break;
    }
    case 'partner_of': word = 'người yêu'; break;
    case 'friend_of': word = 'bạn'; break;
    case 'colleague_of': word = 'đồng nghiệp'; break;
    case 'neighbor_of': word = 'hàng xóm'; break;
    case 'boss_of': word = isFrom ? 'sếp' : 'nhân viên'; break;
    default:
      if (!isFrom) return `${nameOf(doc, otherId)} là ${edge.label || 'người quen'} của người này`;
      word = edge.label || 'người quen';
  }
  return `Là ${word} của ${nameOf(doc, otherId)}`;
}

// Derived relations from `people:list` (person.derived) as lines to check.
export function derivedLines(person, doc) {
  const list = Array.isArray(person?.derived) ? person.derived : [];
  return list.map((d) => `Là ${d.vi} của ${nameOf(doc, d.to)}`);
}

// ---- 2.3l: the card in the family-tree drawer ----

// Relations that are not family: the tree cannot make them with its "+" buttons.
export const SOCIAL_CHOICES = ['bạn', 'đồng nghiệp'];

// What a person card shows. The list view (compact false) keeps everything.
// In the tree's drawer family links are made with the "+" buttons, so the
// "Là … của …" row goes (only bạn / đồng nghiệp for someone outside the tree)
// and the address fields, filled from the relations, fold away.
export function cardPlan({ compact = false, inTree = false } = {}) {
  if (!compact) return { linkChoices: 'all', foldAddress: false, suggestNote: true };
  return { linkChoices: inTree ? 'none' : 'social', foldAddress: true, suggestNote: false };
}

export function addressSummary(person) {
  const a = person?.address || {};
  const self = String(a.self || '').trim() || 'em';
  const other = String(a.other || '').trim() || 'anh';
  const frame = FRAME_LABELS[person?.frame] || FRAME_LABELS.stranger;
  const byHand = person?.addressSetBy === 'owner' ? ' · anh tự đặt' : '';
  return `Lym xưng "${self}", gọi "${other}" · ${frame}${byHand}`;
}
