// Small kinship graph over people.json (design 19.3–19.5, address table 20.2,
// Q11 in 20). Pure functions, no I/O. Only base edges are stored; every other
// relation is derived here each time. Only `confirmed` edges are used.
//
// Nodes: 'owner' (the user), 'lym', and each person id. The lym–owner partner
// edge is implicit. A path is a list of steps, each describing the next node
// relative to the previous one: 'parent', 'child', 'spouse', 'sibling:older',
// 'sibling:younger', 'sibling' (order unknown), 'friend', 'colleague',
// 'partner'. A parent step followed by a child step is folded into one sibling
// step, so "same mother" and an explicit sibling edge read the same.
//
// The rule table is a design guess using Northern terms (19.4); the owner can
// override frame and address per person. Rank goes by role, not age: the child
// of the father's older brother is "anh họ" even when younger than the owner.

const KIN_STEPS = new Set(['parent', 'child', 'spouse', 'sibling:older', 'sibling:younger', 'sibling']);
const SIBLINGS = ['sibling:older', 'sibling:younger', 'sibling'];

// Gendered value: m, f, n (unknown gender).
const G = (m, f, n = m) => ({ m, f, n });
const ONE = (v) => G(v, v, v);
const ANH_CHI = G('anh', 'chị', 'anh');
const ONG_BA = G('ông', 'bà', 'ông');

// rank (generation 0 only): 'senior' | 'younger' | 'friend'.
// side: rule applies only when the side (from the first parent/child's gender)
// matches; '*' or missing matches any side. viewer: gender of the path start.
// call: the word Lym uses for this person when they are relative to the owner.
const RULES = [
  // 1 step
  { steps: 'parent', key: G('father', 'mother', 'parent'), vi: G('bố', 'mẹ', 'bố/mẹ'), call: ONE('bác') },
  { steps: 'child', key: G('son', 'daughter', 'child'), vi: G('con trai', 'con gái', 'con'), call: ONE('con') },
  { steps: 'spouse', rank: 'senior', key: G('husband', 'wife', 'spouse'), vi: G('chồng', 'vợ', 'vợ/chồng'), call: ANH_CHI },
  { steps: 'partner', rank: 'senior', key: ONE('partner'), vi: ONE('người yêu'), call: ANH_CHI },
  { steps: 'sibling:older', rank: 'senior', key: G('older_brother', 'older_sister', 'older_sibling'), vi: G('anh', 'chị', 'anh/chị'), call: ANH_CHI },
  { steps: 'sibling:younger', rank: 'younger', key: G('younger_brother', 'younger_sister', 'younger_sibling'), vi: G('em trai', 'em gái', 'em'), call: ONE('em') },
  { steps: 'sibling', rank: 'senior', key: ONE('sibling'), vi: G('anh/em', 'chị/em', 'anh/chị/em'), call: ANH_CHI },
  { steps: 'friend', rank: 'friend', key: ONE('friend'), vi: ONE('bạn'), call: ANH_CHI },
  { steps: 'colleague', rank: 'friend', key: ONE('colleague'), vi: ONE('đồng nghiệp'), call: ANH_CHI },

  // 2 steps
  { steps: 'parent>parent', side: 'nội', key: G('paternal_grandfather', 'paternal_grandmother', 'paternal_grandparent'), vi: G('ông nội', 'bà nội', 'ông/bà nội'), call: ONG_BA },
  { steps: 'parent>parent', side: 'ngoại', key: G('maternal_grandfather', 'maternal_grandmother', 'maternal_grandparent'), vi: G('ông ngoại', 'bà ngoại', 'ông/bà ngoại'), call: ONG_BA },
  { steps: 'parent>parent', key: G('grandfather', 'grandmother', 'grandparent'), vi: G('ông', 'bà', 'ông/bà'), call: ONG_BA },
  { steps: 'parent>sibling:older', key: G('elder_uncle', 'elder_aunt', 'elder_parent_sibling'), vi: ONE('bác'), call: ONE('bác') },
  { steps: 'parent>sibling:younger', side: 'nội', key: G('paternal_uncle', 'paternal_aunt', 'paternal_parent_sibling'), vi: G('chú', 'cô', 'chú/cô'), call: G('chú', 'cô', 'chú') },
  { steps: 'parent>sibling:younger', side: 'ngoại', key: G('maternal_uncle', 'maternal_aunt', 'maternal_parent_sibling'), vi: G('cậu', 'dì', 'cậu/dì'), call: G('cậu', 'dì', 'cậu') },
  { steps: 'parent>sibling:younger', key: G('younger_uncle', 'younger_aunt', 'younger_parent_sibling'), vi: G('chú/cậu', 'cô/dì', 'chú/cô'), call: G('chú', 'cô', 'chú') },
  // Order unknown: "bác" is the safe, respectful call.
  { steps: 'parent>sibling', side: 'nội', key: G('paternal_uncle', 'paternal_aunt', 'paternal_parent_sibling'), vi: G('bác/chú', 'bác/cô', 'bác/chú/cô'), call: ONE('bác') },
  { steps: 'parent>sibling', side: 'ngoại', key: G('maternal_uncle', 'maternal_aunt', 'maternal_parent_sibling'), vi: G('bác/cậu', 'bác/dì', 'bác/cậu/dì'), call: ONE('bác') },
  { steps: 'parent>sibling', key: G('uncle', 'aunt', 'parent_sibling'), vi: G('bác/chú', 'bác/cô', 'bác/chú/cô'), call: ONE('bác') },
  // A parent's spouse who is not recorded as a parent: described, not guessed.
  { steps: 'parent>spouse', key: G('mothers_husband', 'fathers_wife', 'parents_spouse'), vi: G('chồng của mẹ', 'vợ của bố', 'vợ/chồng của bố/mẹ'), call: ONE('bác') },
  { steps: 'sibling:older>spouse', rank: 'senior', key: G('older_sisters_husband', 'older_brothers_wife', 'older_siblings_spouse'), vi: G('anh rể', 'chị dâu', 'anh rể/chị dâu'), call: ANH_CHI },
  { steps: 'sibling:younger>spouse', rank: 'younger', key: G('younger_sisters_husband', 'younger_brothers_wife', 'younger_siblings_spouse'), vi: G('em rể', 'em dâu', 'em rể/em dâu'), call: ONE('em') },
  { steps: 'sibling>spouse', rank: 'senior', key: G('siblings_husband', 'siblings_wife', 'siblings_spouse'), vi: G('anh/em rể', 'chị/em dâu', 'anh chị em rể/dâu'), call: ANH_CHI },
  ...SIBLINGS.map((s) => ({ steps: `${s}>child`, key: G('nephew', 'niece', 'nibling'), vi: G('cháu trai', 'cháu gái', 'cháu'), call: ONE('cháu') })),
  { steps: 'child>child', side: 'nội', key: G('paternal_grandson', 'paternal_granddaughter', 'paternal_grandchild'), vi: ONE('cháu nội'), call: ONE('cháu') },
  { steps: 'child>child', side: 'ngoại', key: G('maternal_grandson', 'maternal_granddaughter', 'maternal_grandchild'), vi: ONE('cháu ngoại'), call: ONE('cháu') },
  { steps: 'child>child', key: G('grandson', 'granddaughter', 'grandchild'), vi: ONE('cháu'), call: ONE('cháu') },
  { steps: 'child>spouse', key: G('son_in_law', 'daughter_in_law', 'child_in_law'), vi: G('con rể', 'con dâu', 'con rể/dâu'), call: ONE('con') },
  { steps: 'spouse>parent', viewer: 'f', key: G('father_in_law', 'mother_in_law', 'parent_in_law'), vi: G('bố chồng', 'mẹ chồng', 'bố/mẹ chồng'), call: ONE('bác') },
  { steps: 'spouse>parent', key: G('father_in_law', 'mother_in_law', 'parent_in_law'), vi: G('bố vợ', 'mẹ vợ', 'bố/mẹ vợ'), call: ONE('bác') },
  { steps: 'spouse>sibling:older', viewer: 'f', rank: 'senior', key: G('brother_in_law', 'sister_in_law', 'sibling_in_law'), vi: G('anh chồng', 'chị chồng', 'anh/chị chồng'), call: ANH_CHI },
  { steps: 'spouse>sibling:older', rank: 'senior', key: G('brother_in_law', 'sister_in_law', 'sibling_in_law'), vi: G('anh vợ', 'chị vợ', 'anh/chị vợ'), call: ANH_CHI },
  { steps: 'spouse>sibling:younger', viewer: 'f', rank: 'younger', key: G('brother_in_law', 'sister_in_law', 'sibling_in_law'), vi: ONE('em chồng'), call: ONE('em') },
  { steps: 'spouse>sibling:younger', rank: 'younger', key: G('brother_in_law', 'sister_in_law', 'sibling_in_law'), vi: ONE('em vợ'), call: ONE('em') },

  // 3 steps
  { steps: 'parent>parent>parent', key: G('great_grandfather', 'great_grandmother', 'great_grandparent'), vi: G('cụ ông', 'cụ bà', 'cụ'), call: ONE('cụ') },
  ...SIBLINGS.map((s) => ({ steps: `parent>parent>${s}`, key: G('granduncle', 'grandaunt', 'grand_parent_sibling'), vi: G('ông', 'bà', 'ông/bà'), call: ONG_BA })),
  { steps: 'parent>sibling:older>spouse', key: G('elder_aunts_husband', 'elder_uncles_wife', 'elder_parent_sibling_spouse'), vi: G('bác trai', 'bác gái', 'bác'), call: ONE('bác') },
  { steps: 'parent>sibling:younger>spouse', side: 'nội', key: G('paternal_aunts_husband', 'paternal_uncles_wife', 'paternal_parent_sibling_spouse'), vi: G('dượng', 'thím', 'thím/dượng'), call: G('dượng', 'thím', 'dượng') },
  { steps: 'parent>sibling:younger>spouse', side: 'ngoại', key: G('maternal_aunts_husband', 'maternal_uncles_wife', 'maternal_parent_sibling_spouse'), vi: G('dượng', 'mợ', 'mợ/dượng'), call: G('dượng', 'mợ', 'dượng') },
  { steps: 'parent>sibling:younger>spouse', key: G('aunts_husband', 'uncles_wife', 'parent_sibling_spouse'), vi: G('dượng', 'thím/mợ', 'thím/mợ/dượng'), call: G('dượng', 'cô', 'dượng') },
  { steps: 'parent>sibling>spouse', key: G('aunts_husband', 'uncles_wife', 'parent_sibling_spouse'), vi: G('bác/dượng', 'bác/thím/mợ', 'bác'), call: ONE('bác') },
  { steps: 'parent>sibling:older>child', rank: 'senior', key: G('older_male_cousin', 'older_female_cousin', 'older_cousin'), vi: G('anh họ', 'chị họ', 'anh/chị họ'), call: ANH_CHI },
  { steps: 'parent>sibling:younger>child', rank: 'younger', key: G('younger_male_cousin', 'younger_female_cousin', 'younger_cousin'), vi: ONE('em họ'), call: ONE('em') },
  { steps: 'parent>sibling>child', rank: 'senior', key: G('male_cousin', 'female_cousin', 'cousin'), vi: G('anh/em họ', 'chị/em họ', 'anh/chị/em họ'), call: ANH_CHI },
  ...SIBLINGS.map((s) => ({ steps: `${s}>child>child`, key: G('grandnephew', 'grandniece', 'grandnibling'), vi: ONE('cháu'), call: ONE('cháu') })),
  { steps: 'child>child>child', key: G('great_grandson', 'great_granddaughter', 'great_grandchild'), vi: ONE('chắt'), call: ONE('cháu') }
];

const SELF_BY_FRAME = { elder: 'cháu', senior: 'em', younger: 'chị', friend: 'em', stranger: 'em' };

// ---- nodes ----

function peopleOf(doc) {
  return Array.isArray(doc?.people) ? doc.people.filter((p) => p && typeof p.id === 'string') : [];
}

function personOf(doc, id) {
  return peopleOf(doc).find((p) => p.id === id) || null;
}

function hasNode(doc, id) {
  return id === 'owner' || id === 'lym' || !!personOf(doc, id);
}

function genderOf(doc, id) {
  if (id === 'lym') return 'f';
  const g = id === 'owner' ? (doc?.owner?.gender || 'm') : personOf(doc, id)?.gender;
  return g === 'm' || g === 'f' ? g : 'n';
}

function birthYearOf(doc, id) {
  const y = id === 'owner' ? doc?.owner?.birthYear : personOf(doc, id)?.birthYear;
  return Number.isFinite(y) ? y : null;
}

const pick = (gv, g) => gv[g] ?? gv.n;

// ---- edges ----

function confirmedEdges(doc) {
  const rel = Array.isArray(doc?.relations) ? doc.relations : [];
  return rel.filter((e) => e && e.confidence === 'confirmed' && e.from !== e.to && hasNode(doc, e.from) && hasNode(doc, e.to));
}

// Step from a to b when they are siblings: explicit edge order first, then
// birth years (both needed), else unknown.
function siblingStep(doc, edges, a, b) {
  const e = edges.find((x) => x.type === 'sibling_of' && x.order &&
    ((x.from === a && x.to === b) || (x.from === b && x.to === a)));
  if (e) {
    const fromOlder = e.order === 'from_older';
    const bOlder = e.from === b ? fromOlder : !fromOlder;
    return bOlder ? 'sibling:older' : 'sibling:younger';
  }
  const ya = birthYearOf(doc, a);
  const yb = birthYearOf(doc, b);
  if (ya == null || yb == null || ya === yb) return 'sibling';
  return yb < ya ? 'sibling:older' : 'sibling:younger';
}

// Adjacency list; kin edges come first so ties prefer kin paths.
function buildGraph(doc) {
  const edges = confirmedEdges(doc);
  const kin = new Map();
  const other = new Map();
  const push = (map, a, b, step, edge) => {
    if (!map.has(a)) map.set(a, []);
    map.get(a).push({ to: b, step, edge });
  };
  for (const e of edges) {
    switch (e.type) {
      case 'parent_of': push(kin, e.to, e.from, 'parent', e); push(kin, e.from, e.to, 'child', e); break;
      case 'spouse_of': push(kin, e.from, e.to, 'spouse', e); push(kin, e.to, e.from, 'spouse', e); break;
      case 'sibling_of':
        push(kin, e.from, e.to, siblingStep(doc, edges, e.from, e.to), e);
        push(kin, e.to, e.from, siblingStep(doc, edges, e.to, e.from), e);
        break;
      case 'friend_of': push(other, e.from, e.to, 'friend', e); push(other, e.to, e.from, 'friend', e); break;
      case 'colleague_of': push(other, e.from, e.to, 'colleague', e); push(other, e.to, e.from, 'colleague', e); break;
      case 'partner_of': push(other, e.from, e.to, 'partner', e); push(other, e.to, e.from, 'partner', e); break;
      default: break; // 'other' and unknown types do not take part in inference
    }
  }
  push(other, 'lym', 'owner', 'partner', null);
  push(other, 'owner', 'lym', 'partner', null);
  const adj = (id) => [...(kin.get(id) || []), ...(other.get(id) || [])];
  return { doc, edges, adj };
}

// Shortest raw path (BFS), then fold parent+child into a sibling step.
function findPath(graph, from, to, maxHops = 4) {
  const { doc, edges } = graph;
  if (!hasNode(doc, from) || !hasNode(doc, to)) return null;
  if (from === to) return { steps: [], nodes: [from] };
  const prev = new Map([[from, null]]);
  let frontier = [from];
  for (let hop = 0; hop < maxHops && frontier.length && !prev.has(to); hop++) {
    const next = [];
    for (const node of frontier) {
      for (const link of graph.adj(node)) {
        if (prev.has(link.to)) continue;
        prev.set(link.to, { node, step: link.step });
        next.push(link.to);
      }
    }
    frontier = next;
  }
  if (!prev.has(to)) return null;
  const rawSteps = [];
  const rawNodes = [to];
  for (let cur = to; prev.get(cur); cur = prev.get(cur).node) {
    rawSteps.unshift(prev.get(cur).step);
    rawNodes.unshift(prev.get(cur).node);
  }
  const steps = [];
  const nodes = [rawNodes[0]];
  for (let i = 0; i < rawSteps.length; i++) {
    if (rawSteps[i] === 'parent' && rawSteps[i + 1] === 'child') {
      steps.push(siblingStep(doc, edges, rawNodes[i], rawNodes[i + 2]));
      nodes.push(rawNodes[i + 2]);
      i++;
    } else {
      steps.push(rawSteps[i]);
      nodes.push(rawNodes[i + 1]);
    }
  }
  return { steps, nodes };
}

function pathBetween(doc, from, to, maxHops = 4) {
  const p = findPath(buildGraph(doc), from, to, maxHops);
  return p ? p.steps : null;
}

// Names the target of a path (seen from its start). Returns the matched rule
// (or null when outside the table) and the public relation object.
function namePath(doc, path) {
  const { steps, nodes } = path;
  const target = nodes[nodes.length - 1];
  const g = genderOf(doc, target);
  const generation = steps.reduce((n, s) => n + (s === 'parent' ? 1 : s === 'child' ? -1 : 0), 0);
  const sideful = steps.length >= 2 && (steps[0] === 'parent' || steps[0] === 'child');
  const g1 = sideful ? genderOf(doc, nodes[1]) : 'n';
  const side = g1 === 'm' ? 'nội' : g1 === 'f' ? 'ngoại' : '';
  const viewer = genderOf(doc, nodes[0]);
  const joined = steps.join('>');
  const rule = RULES.find((r) => r.steps === joined &&
    (!r.side || r.side === side) && (!r.viewer || r.viewer === viewer)) || null;
  if (rule) {
    return { rule, gender: g, relation: { key: pick(rule.key, g), vi: pick(rule.vi, g), generation, side } };
  }
  const allKin = steps.every((s) => KIN_STEPS.has(s));
  return {
    rule: null,
    gender: g,
    relation: allKin
      ? { key: 'relative', vi: 'họ hàng', generation, side }
      : { key: 'acquaintance', vi: 'người quen', generation, side: '' }
  };
}

function resolve(graph, from, to) {
  if (from === to) return null;
  const path = findPath(graph, to, from);
  return path ? { path, ...namePath(graph.doc, path) } : null;
}

// What `from` is to `to`, e.g. relationOf(doc, 'p_me', 'owner').vi === 'mẹ'.
function relationOf(doc, from, to) {
  const r = resolve(buildGraph(doc), from, to);
  return r ? r.relation : null;
}

// ---- validation ----

function validateEdge(doc, edge) {
  if (!edge || !hasNode(doc, edge.from) || !hasNode(doc, edge.to)) return { ok: false, reason: 'unknown_node' };
  if (edge.from === edge.to) return { ok: false, reason: 'self_loop' };
  if (edge.type === 'parent_of') {
    const parents = confirmedEdges(doc).filter((e) => e.type === 'parent_of');
    // The new parent's child must not already be one of its ancestors.
    const seen = new Set();
    const stack = [edge.from];
    while (stack.length) {
      const cur = stack.pop();
      for (const e of parents) {
        if (e.to !== cur || seen.has(e.from)) continue;
        if (e.from === edge.to) return { ok: false, reason: 'ancestor_cycle' };
        seen.add(e.from);
        stack.push(e.from);
      }
    }
    const isBio = (e) => (e.kind || 'bio') === 'bio';
    if (isBio(edge)) {
      const bio = new Set(parents.filter((e) => e.to === edge.to && isBio(e)).map((e) => e.from));
      bio.delete(edge.from);
      if (bio.size >= 2) return { ok: false, reason: 'third_bio_parent' };
    }
  }
  return { ok: true };
}

// ---- address ----

function addressFromResolved(doc, personId, r) {
  const anhChi = genderOf(doc, personId) === 'f' ? 'chị' : 'anh';
  if (!r || !r.rule) return { frame: 'stranger', self: SELF_BY_FRAME.stranger, other: anhChi };
  const gen = r.relation.generation;
  let frame;
  if (r.rule.rank === 'friend') frame = 'friend';
  else if (gen > 0) frame = 'elder';
  else if (gen < 0) frame = 'younger';
  else frame = r.rule.rank === 'younger' ? 'younger' : 'senior';
  const self = frame === 'younger' && gen < 0 ? 'cô' : SELF_BY_FRAME[frame];
  return { frame, self, other: pick(r.rule.call, r.gender) };
}

// Kin words the owner may pick in Settings when the middle person is missing
// (stored as an 'other' edge with that label). Lym calls them the way he does (20.2).
const LABEL_ELDER = new Set(['ông', 'bà', 'chú', 'bác', 'cô', 'dì', 'cậu', 'thím', 'mợ', 'dượng']);

function labelAddress(doc, personId) {
  const e = confirmedEdges(doc).find((x) => x.type === 'other' && x.from === personId && x.to === 'owner' &&
    (LABEL_ELDER.has(x.label) || x.label === 'cháu'));
  if (!e) return null;
  return e.label === 'cháu' ? { frame: 'younger', self: 'cô', other: 'cháu' } : { frame: 'elder', self: 'cháu', other: e.label };
}

// Prefilled frame and address for a person, by their role to the owner (20.2).
// A real kin path wins; a labelled 'other' edge to the owner is the fallback.
function suggestAddress(doc, personId) {
  if (!personOf(doc, personId)) return { frame: 'stranger', self: SELF_BY_FRAME.stranger, other: 'anh' };
  const r = resolve(buildGraph(doc), personId, 'owner');
  if (!r || !r.rule) {
    const byLabel = labelAddress(doc, personId);
    if (byLabel) return byLabel;
  }
  return addressFromResolved(doc, personId, r);
}

function ownerTerm(name) {
  const n = String(name || '').trim();
  return n ? `anh ${n}` : 'anh ấy';
}

// The word Lym uses for a person, with a name or trai/gái for "bác".
function lymTerm(graph, id, ownerName) {
  const { doc } = graph;
  if (id === 'owner') return ownerTerm(ownerName);
  if (id === 'lym') return 'em';
  const r = resolve(graph, id, 'owner');
  const { other } = addressFromResolved(doc, id, r);
  const name = String(personOf(doc, id)?.realName || '').trim();
  const g = genderOf(doc, id);
  const isOwnerParent = r?.path.steps.length === 1 && r.path.steps[0] === 'parent';
  if (other === 'bác' && (isOwnerParent || !name) && g !== 'n') return g === 'm' ? 'bác trai' : 'bác gái';
  return name ? `${other} ${name}` : other;
}

// How Lym refers to target when talking to listener (Q11): by the listener's
// role. The listener's own ancestors are "mẹ em", "bố cháu"...; everyone else
// gets the word Lym uses for them ("anh Minh", "bác trai", "em Lan").
function referTerm(doc, listenerId, targetId, ownerName) {
  const graph = buildGraph(doc);
  const name = ownerName ?? doc?.owner?.name ?? '';
  if (targetId === listenerId) {
    return listenerId === 'owner' ? 'anh' : suggestAddress(doc, listenerId).other;
  }
  const r = resolve(graph, targetId, listenerId);
  if (r && r.rule) {
    if (listenerId === 'owner') return `${r.relation.vi} anh`;
    if (r.path.steps.every((s) => s === 'parent')) {
      return `${r.relation.vi} ${suggestAddress(doc, listenerId).other}`;
    }
  }
  return lymTerm(graph, targetId, name);
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// Ready-made Vietnamese lines about a person's relations, within 2 steps,
// confirmed edges only. Boundary lines (deceased, divorced) come right after
// the line about the owner so a small `max` never drops them.
function describeFor(doc, personId, max = 5) {
  if (!personOf(doc, personId)) return [];
  const graph = buildGraph(doc);
  const ownerName = doc?.owner?.name;
  const you = suggestAddress(doc, personId).other;
  const subj = cap(you);
  const termWithRole = (y) => {
    const base = lymTerm(graph, y, ownerName);
    if (y === 'owner') return base;
    const toOwner = resolve(graph, y, 'owner');
    return toOwner && toOwner.rule ? `${base} (${toOwner.relation.vi} ${ownerTerm(ownerName)})` : base;
  };
  const head = [];
  const boundary = [];
  const rest = [];
  for (const y of ['owner', ...peopleOf(doc).map((p) => p.id)]) {
    if (y === personId) continue;
    const r = resolve(graph, personId, y);
    if (!r || !r.rule || r.path.steps.length > 2) continue;
    if (y !== 'owner' && personOf(doc, y)?.deceased === true) {
      const yToX = resolve(graph, y, personId);
      const role = yToX && yToX.rule ? ` (${yToX.relation.vi} của ${you})` : '';
      boundary.push(`${cap(lymTerm(graph, y, ownerName))}${role} đã mất: không hỏi thăm sức khoẻ, không nhắc tới trừ khi ${you} nhắc trước.`);
      continue;
    }
    const ended = graph.edges.some((e) => e.type === 'spouse_of' && e.until &&
      ((e.from === personId && e.to === y) || (e.from === y && e.to === personId)));
    if (ended) {
      boundary.push(`${subj} và ${termWithRole(y)} đã ly hôn: không nhắc chuyện vợ chồng trừ khi ${you} nhắc trước.`);
      continue;
    }
    const line = { hops: r.path.steps.length, text: `${subj} là ${r.relation.vi} của ${termWithRole(y)}.` };
    (y === 'owner' ? head : rest).push(line);
  }
  rest.sort((a, b) => a.hops - b.hops);
  return [...head.map((l) => l.text), ...boundary, ...rest.map((l) => l.text)].slice(0, Math.max(0, max));
}

// What a person is to the owner and to everyone else in the list, for the
// owner to check in Settings (19.6). Only relations the table can name:
// vague ones ("họ hàng" for two parents sharing a child, "người quen" through
// a friend) are left out. Owner first, then by path length.
function derivedRelations(doc, personId, max = 8) {
  if (!personOf(doc, personId)) return [];
  const graph = buildGraph(doc);
  const out = [];
  for (const y of ['owner', ...peopleOf(doc).map((p) => p.id)]) {
    if (y === personId) continue;
    const r = resolve(graph, personId, y);
    if (!r || !r.rule) continue;
    out.push({ to: y, vi: r.relation.vi, hops: r.path.steps.length });
  }
  const [head, rest] = [out.filter((x) => x.to === 'owner'), out.filter((x) => x.to !== 'owner')];
  rest.sort((a, b) => a.hops - b.hops);
  return [...head, ...rest].slice(0, Math.max(0, max)).map(({ to, vi }) => ({ to, vi }));
}

module.exports = {
  RULES,
  validateEdge,
  pathBetween,
  relationOf,
  suggestAddress,
  referTerm,
  describeFor,
  derivedRelations
};
