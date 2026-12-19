// Stage 2.3l: the family tree in Settings > "Người thân". Pure helpers, no DOM
// and no IPC: which "+" buttons a box shows, the edges each button makes, where
// every box goes, and the words inside a box. familyTreeView.js draws them.
//
// The edges use the same shapes as peopleView.relationEdgeFor and kinGraph:
// parent_of (from parent to child, kind 'bio'), sibling_of with an order
// ('from_older' = `from` is the older one), spouse_of (no `until` = still
// married). "NEW" stands for the person being added; main swaps in the id.

export const RELATIVE_KINDS = ['father', 'mother', 'older', 'younger', 'spouse', 'child'];

export const KIND_LABELS = {
  father: 'Bố',
  mother: 'Mẹ',
  older: 'Anh/Chị',
  younger: 'Em',
  spouse: 'Vợ/Chồng',
  child: 'Con'
};

function confirmed(doc) {
  return (Array.isArray(doc?.relations) ? doc.relations : []).filter((e) => e && e.confidence === 'confirmed');
}

function hasNode(doc, id) {
  if (id === 'owner') return true;
  return (Array.isArray(doc?.people) ? doc.people : []).some((p) => p && p.id === id);
}

export function genderOf(doc, id) {
  const g = id === 'owner' ? (doc?.owner?.gender || 'm') : (doc?.people || []).find((p) => p && p.id === id)?.gender;
  return g === 'm' || g === 'f' ? g : '';
}

const isBio = (e) => (e.kind || 'bio') === 'bio';

export function bioParentsOf(doc, id) {
  return confirmed(doc).filter((e) => e.type === 'parent_of' && e.to === id && isBio(e)).map((e) => e.from);
}

// Current spouses (an edge with `until` is a past marriage).
export function spousesOf(doc, id) {
  return confirmed(doc)
    .filter((e) => e.type === 'spouse_of' && !e.until && (e.from === id || e.to === id))
    .map((e) => (e.from === id ? e.to : e.from));
}

export function spouseOf(doc, id) {
  const s = spousesOf(doc, id);
  return s.length === 1 ? s[0] : null;
}

// Children of `id` whose only (biological) parent listed is `id`: a new spouse
// of `id` may be their other parent ("+ Chồng" of mẹ is usually bố).
export function soleParentChildren(doc, id) {
  return confirmed(doc)
    .filter((e) => e.type === 'parent_of' && e.from === id && isBio(e))
    .map((e) => e.to)
    .filter((c, i, all) => all.indexOf(c) === i && bioParentsOf(doc, c).length === 1);
}

// People that may be linked as "<kind> of id" instead of adding someone new:
// first the ones not in the tree yet (opts.firstIds), then everyone else.
// Never id itself, its own parents, children, siblings or spouse, nor the wrong gender for
// bố / mẹ.
export function linkCandidates(doc, id, kind, opts = {}) {
  const people = (Array.isArray(doc?.people) ? doc.people : []).filter((p) => p && p.id);
  const near = new Set([id, 'owner', ...bioParentsOf(doc, id), ...spousesOf(doc, id),
    ...confirmed(doc).filter((e) => e.type === 'parent_of' && e.from === id).map((e) => e.to),
    ...confirmed(doc).filter((e) => e.type === 'sibling_of' && (e.from === id || e.to === id)).map((e) => (e.from === id ? e.to : e.from))]);
  const need = genderForKind(kind);
  const ok = (p) => !near.has(p.id) && (!need || !p.gender || p.gender === need);
  const first = Array.isArray(opts.firstIds) ? opts.firstIds : [];
  const order = (p) => (first.includes(p.id) ? first.indexOf(p.id) : first.length + people.indexOf(p));
  return people.filter(ok).sort((a, b) => order(a) - order(b)).map((p) => p.id);
}

export function genderForKind(kind) {
  if (kind === 'father') return 'm';
  if (kind === 'mother') return 'f';
  return '';
}

// The "+" buttons a box shows: no third parent, no second father or mother,
// no second spouse while married.
export function relativeMenu(doc, id) {
  if (!hasNode(doc, id)) return [];
  const parents = bioParentsOf(doc, id);
  const parentGenders = parents.map((p) => genderOf(doc, p));
  const out = [];
  if (parents.length < 2 && !parentGenders.includes('m')) out.push('father');
  if (parents.length < 2 && !parentGenders.includes('f')) out.push('mother');
  out.push('older', 'younger');
  if (spousesOf(doc, id).length === 0) out.push('spouse');
  out.push('child');
  return out;
}

// The edges for "+ <kind>" on box `id`. opts.coParent: a child of `id` and
// their spouse (default true when there is exactly one spouse).
export function relativeEdges(doc, id, kind, opts = {}) {
  if (!doc || !hasNode(doc, id) || !RELATIVE_KINDS.includes(kind)) return [];
  const parents = bioParentsOf(doc, id);
  switch (kind) {
    case 'father':
    case 'mother': {
      const edges = [{ from: 'NEW', to: id, type: 'parent_of', kind: 'bio' }];
      // The other parent, if alone and not married to someone else, marries the new one.
      if (parents.length === 1 && spousesOf(doc, parents[0]).length === 0) {
        edges.push({ from: 'NEW', to: parents[0], type: 'spouse_of' });
      }
      return edges;
    }
    case 'older':
    case 'younger': {
      // Ordered sibling edge (order is meaning: bác or chú, anh họ or em họ),
      // plus the same parents, so the tree knows where to draw them.
      const edges = [{ from: 'NEW', to: id, type: 'sibling_of', order: kind === 'older' ? 'from_older' : 'from_younger' }];
      for (const p of parents) edges.push({ from: p, to: 'NEW', type: 'parent_of', kind: 'bio' });
      return edges;
    }
    case 'spouse': {
      // opts.adoptChildren: also the other parent of id's children who have only id.
      const edges = [{ from: 'NEW', to: id, type: 'spouse_of' }];
      if (opts.adoptChildren) {
        for (const c of soleParentChildren(doc, id)) edges.push({ from: 'NEW', to: c, type: 'parent_of', kind: 'bio' });
      }
      return edges;
    }
    case 'child': {
      const edges = [{ from: id, to: 'NEW', type: 'parent_of', kind: 'bio' }];
      const sp = spouseOf(doc, id);
      if (sp && opts.coParent !== false) edges.push({ from: sp, to: 'NEW', type: 'parent_of', kind: 'bio' });
      return edges;
    }
    default:
      return [];
  }
}

// ---- layout ----
//
// Rows by generation from the owner (Sugiyama-style layers). A married-in
// spouse (no parents or siblings of their own in the tree) stands next to
// their spouse in one block, like dTree's marriage node. Blood siblings form a
// group, oldest on the left. Groups are ordered by a first guess (father's
// side left, mother's right) and a few barycenter sweeps, then each row is
// placed with an order-preserving least-squares fit (pool adjacent violators)
// pulling every block toward the middle of its parents and of its children.

export const LAYOUT = {
  boxW: 150,
  boxH: 64,
  coupleGap: 16,
  siblingGap: 28,
  groupGap: 56,
  rowH: 130,
  marginX: 120, // room for the "Đời …" labels on the left
  marginY: 40
};

const GEN_LABELS = { '-3': 'Đời cụ', '-2': 'Đời ông bà', '-1': 'Đời bố mẹ', 0: 'Đời anh', 1: 'Đời con', 2: 'Đời cháu', 3: 'Đời chắt' };

export function genLabel(g) {
  return GEN_LABELS[g] || `Đời ${g}`;
}

const OUTSIDE_TYPES = new Set(['friend_of', 'colleague_of', 'boss_of', 'neighbor_of', 'partner_of']);
const KIN_TYPES = new Set(['parent_of', 'spouse_of', 'sibling_of']);

// Least squares fit of y to target t with y non-decreasing (pool adjacent violators).
function isotonic(t) {
  const blocks = [];
  for (const v of t) {
    blocks.push({ sum: v, n: 1 });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1];
      const a = blocks[blocks.length - 2];
      if (a.sum / a.n <= b.sum / b.n) break;
      a.sum += b.sum;
      a.n += b.n;
      blocks.pop();
    }
  }
  const out = [];
  for (const b of blocks) for (let i = 0; i < b.n; i += 1) out.push(b.sum / b.n);
  return out;
}

export function layoutTree(doc) {
  const L = LAYOUT;
  const people = (Array.isArray(doc?.people) ? doc.people : [])
    .filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id && p.id !== 'owner');
  const personById = new Map(people.map((p) => [p.id, p]));
  const ids = new Set(['owner', ...personById.keys()]);
  const docIndex = new Map([['owner', -1], ...people.map((p, i) => [p.id, i])]);
  const gender = (id) => genderOf(doc || {}, id);
  const rels = (Array.isArray(doc?.relations) ? doc.relations : [])
    .filter((e) => e && typeof e === 'object' && ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  const conf = rels.filter((e) => e.confidence === 'confirmed');
  const kin = conf.filter((e) => KIN_TYPES.has(e.type));
  const warnings = new Map(); // key -> text, one per pair
  const shownName = (id) => {
    if (id === 'owner') return 'anh';
    const p = personById.get(id);
    return String(p?.displayName || p?.realName || '').trim() || 'một người chưa đặt tên';
  };

  // 1. Generations (BFS from the owner) and a first left-right guess.
  const adj = new Map();
  const link = (a, b, d, e) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push({ to: b, d, e });
  };
  for (const e of kin) {
    if (e.type === 'parent_of') {
      link(e.from, e.to, 1, e);
      link(e.to, e.from, -1, e);
    } else {
      link(e.from, e.to, 0, e);
      link(e.to, e.from, 0, e);
    }
  }
  const gen = new Map([['owner', 0]]);
  const guess = new Map([['owner', 0]]);
  const queue = ['owner'];
  while (queue.length) {
    const cur = queue.shift();
    for (const { to, d, e } of adj.get(cur) || []) {
      const g = gen.get(cur) + d;
      if (gen.has(to)) {
        if (gen.get(to) !== g) {
          const [a, b] = [cur, to].sort();
          warnings.set(`${a}|${b}`, `Quan hệ giữa ${shownName(a)} và ${shownName(b)} không khớp đời, sơ đồ có thể xếp sai chỗ.`);
        }
        continue;
      }
      gen.set(to, g);
      const step = 1 / 2 ** Math.max(1, Math.abs(g));
      let pos = guess.get(cur);
      if (d === -1) pos += gender(to) === 'm' ? -step : gender(to) === 'f' ? step : 0;
      else if (d === 0 && e.type === 'sibling_of') {
        const toOlder = (e.from === to) === (e.order === 'from_older');
        pos += e.order ? (toOlder ? -0.01 : 0.01) : 0.005;
      } else if (d === 0) pos += gender(to) === 'm' ? -0.001 : 0.001;
      guess.set(to, pos);
      queue.push(to);
    }
  }
  const placed = (id) => gen.has(id);

  const outside = [];
  const unlinked = [];
  for (const p of people) {
    if (placed(p.id)) continue;
    const social = conf.some((e) => OUTSIDE_TYPES.has(e.type) && (e.from === p.id || e.to === p.id));
    (social ? outside : unlinked).push(p.id);
  }

  // 2. Parents (one generation up only), spouses, sibling groups.
  const parentEdges = new Map();
  for (const e of conf) {
    if (e.type !== 'parent_of' || !placed(e.from) || !placed(e.to)) continue;
    if (gen.get(e.from) !== gen.get(e.to) - 1) continue;
    if (!parentEdges.has(e.to)) parentEdges.set(e.to, []);
    parentEdges.get(e.to).push(e);
  }
  const byGenderThenIndex = (a, b) => {
    const ga = gender(a) === 'm' ? 0 : gender(a) === 'f' ? 1 : 2;
    const gb = gender(b) === 'm' ? 0 : gender(b) === 'f' ? 1 : 2;
    return ga - gb || docIndex.get(a) - docIndex.get(b);
  };
  const parentsOf = (id) => parentCache.get(id) || [];
  const parentCache = new Map();
  const childMap = new Map();
  for (const c of gen.keys()) {
    const ps = [...new Set((parentEdges.get(c) || []).map((e) => e.from))].sort(byGenderThenIndex);
    parentCache.set(c, ps);
    for (const p of ps) {
      if (!childMap.has(p)) childMap.set(p, []);
      childMap.get(p).push(c);
    }
  }
  const childrenOf = (id) => childMap.get(id) || [];
  const sameRow = (e) => placed(e.from) && placed(e.to) && gen.get(e.from) === gen.get(e.to);
  const spouseEdges = conf.filter((e) => e.type === 'spouse_of' && sameRow(e));
  const siblingEdges = conf.filter((e) => e.type === 'sibling_of' && sameRow(e));
  const spousesOfP = (id) => spouseEdges.filter((e) => e.from === id || e.to === id).map((e) => (e.from === id ? e.to : e.from));
  const loose = (id) => parentsOf(id).length === 0 && !siblingEdges.some((e) => e.from === id || e.to === id);

  // Married-in spouses join their partner's block.
  const attach = new Map();
  for (const id of gen.keys()) {
    if (id === 'owner' || !loose(id)) continue;
    const sp = spousesOfP(id).sort((a, b) => docIndex.get(a) - docIndex.get(b));
    const target = sp.find((s) => !loose(s) || s === 'owner') ||
      sp.find((s) => byGenderThenIndex(s, id) < 0);
    if (target) attach.set(id, target);
  }
  const anchorOf = (id) => {
    let cur = id;
    const seen = new Set();
    while (attach.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = attach.get(cur);
    }
    return cur;
  };
  const blocks = new Map(); // anchor -> members in order
  for (const id of gen.keys()) {
    const a = anchorOf(id);
    if (!blocks.has(a)) blocks.set(a, [a]);
    if (a !== id) blocks.get(a).push(id);
  }
  for (const [a, members] of blocks) {
    if (members.length === 2) members.sort((x, y) => (gender(x) === 'm' ? -1 : gender(y) === 'm' ? 1 : x === a ? -1 : 1));
    else if (members.length > 2) {
      const rest = members.slice(1);
      const left = rest.slice(0, Math.floor(rest.length / 2));
      blocks.set(a, [...left, a, ...rest.slice(left.length)]);
    }
  }

  // Sibling groups among anchors (shared parent or sibling_of), oldest first.
  const parent = new Map([...blocks.keys()].map((a) => [a, a]));
  const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const anchors = [...blocks.keys()];
  for (let i = 0; i < anchors.length; i += 1) {
    for (let j = i + 1; j < anchors.length; j += 1) {
      const a = anchors[i];
      const b = anchors[j];
      if (gen.get(a) !== gen.get(b)) continue;
      const pa = parentsOf(a);
      if (pa.some((p) => parentsOf(b).includes(p))) unite(a, b);
    }
  }
  for (const e of siblingEdges) {
    const a = anchorOf(e.from);
    const b = anchorOf(e.to);
    if (blocks.has(a) && blocks.has(b)) unite(a, b);
  }
  const groupsMap = new Map();
  for (const a of anchors) {
    const r = find(a);
    if (!groupsMap.has(r)) groupsMap.set(r, []);
    groupsMap.get(r).push(a);
  }
  const birth = (id) => {
    const y = id === 'owner' ? doc?.owner?.birthYear : personById.get(id)?.birthYear;
    return Number.isFinite(y) ? y : null;
  };
  function ageOrder(members) {
    if (members.length < 2) return members.slice();
    const set = new Set(members);
    const older = new Map(members.map((m) => [m, new Set()])); // m -> who is younger than m
    const pairKnown = new Set();
    for (const e of siblingEdges) {
      if (!set.has(e.from) || !set.has(e.to) || !e.order) continue;
      const [o, y] = e.order === 'from_older' ? [e.from, e.to] : [e.to, e.from];
      older.get(o).add(y);
      pairKnown.add([o, y].sort().join('|'));
    }
    for (const a of members) {
      for (const b of members) {
        if (a === b || pairKnown.has([a, b].sort().join('|'))) continue;
        const ya = birth(a);
        const yb = birth(b);
        if (ya !== null && yb !== null && ya < yb) older.get(a).add(b);
      }
    }
    const indeg = new Map(members.map((m) => [m, 0]));
    for (const [, ys] of older) for (const y of ys) indeg.set(y, indeg.get(y) + 1);
    const out = [];
    const ready = members.filter((m) => indeg.get(m) === 0);
    const key = (m) => docIndex.get(m);
    while (ready.length) {
      ready.sort((a, b) => key(a) - key(b));
      const m = ready.shift();
      out.push(m);
      for (const y of older.get(m)) {
        indeg.set(y, indeg.get(y) - 1);
        if (indeg.get(y) === 0) ready.push(y);
      }
    }
    if (out.length < members.length) {
      warnings.set('order', 'Thứ tự lớn bé giữa anh chị em bị vòng lại.');
      for (const m of members.slice().sort((a, b) => key(a) - key(b))) if (!out.includes(m)) out.push(m);
    }
    return out;
  }
  const groups = [...groupsMap.values()].map((members) => ({ anchors: ageOrder(members), gen: gen.get(members[0]) }));

  // 3. Rows: order groups by the first guess, then barycenter sweeps.
  const gens = [...new Set([...gen.values()])].sort((a, b) => a - b);
  const memberList = (g) => g.anchors.flatMap((a) => blocks.get(a));
  const avg = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const rows = new Map(gens.map((g) => [g, []]));
  for (const g of groups) rows.get(g.gen).push(g);
  for (const row of rows.values()) {
    row.sort((a, b) => avg(memberList(a).map((m) => guess.get(m))) - avg(memberList(b).map((m) => guess.get(m))) ||
      Math.min(...memberList(a).map((m) => docIndex.get(m))) - Math.min(...memberList(b).map((m) => docIndex.get(m))));
  }

  const x = new Map(); // id -> left
  const blockW = (a) => blocks.get(a).length * L.boxW + (blocks.get(a).length - 1) * L.coupleGap;
  function rowSeq(g) {
    const seq = [];
    rows.get(g).forEach((grp, gi) => grp.anchors.forEach((a, ai) => seq.push({ a, gap: seq.length === 0 ? 0 : (ai === 0 && gi > 0 ? L.groupGap : L.siblingGap) })));
    return seq;
  }
  function setBlock(a, left) {
    blocks.get(a).forEach((m, i) => x.set(m, left + i * (L.boxW + L.coupleGap)));
  }
  // Place a row in its current order, each block as near as it can get to
  // wantOf(anchor) (a centre), no overlaps (pool adjacent violators).
  function fitRow(g, wantOf) {
    const seq = rowSeq(g);
    let off = 0;
    const offs = [];
    const want = [];
    for (const { a, gap } of seq) {
      off += gap;
      offs.push(off);
      want.push(wantOf(a) - blockW(a) / 2 - off);
      off += blockW(a);
    }
    const fit = isotonic(want);
    seq.forEach(({ a }, i) => setBlock(a, fit[i] + offs[i]));
  }
  // Start from the first guess (father's side left, mother's right) in every
  // row, so a row whose groups have no parents to follow keeps its sides.
  const GUESS_SCALE = 2000;
  for (const g of gens) fitRow(g, (a) => avg(blocks.get(a).map((m) => guess.get(m))) * GUESS_SCALE);
  const center = (id) => x.get(id) + L.boxW / 2;
  const blockCenter = (a) => x.get(blocks.get(a)[0]) + blockW(a) / 2;
  const targets = (a, useUp, useDown) => {
    const t = [];
    if (useUp) {
      const ps = parentsOf(a);
      if (ps.length) t.push(avg(ps.map(center)));
    }
    if (useDown) {
      const kids = [...new Set(blocks.get(a).flatMap(childrenOf))];
      if (kids.length) t.push(avg(kids.map(center)));
    }
    return t;
  };
  for (let round = 0; round < 3; round += 1) {
    for (const [dir, list] of [['down', gens], ['up', gens.slice().reverse()]]) {
      for (const g of list) {
        const row = rows.get(g);
        const bary = (grp) => {
          const t = grp.anchors.flatMap((a) => targets(a, dir === 'down', dir === 'up'));
          return t.length ? avg(t) : avg(grp.anchors.map(blockCenter));
        };
        const keyed = row.map((grp, i) => ({ grp, k: bary(grp), i }));
        keyed.sort((p, q) => p.k - q.k || p.i - q.i);
        rows.set(g, keyed.map((v) => v.grp));
        const kOf = new Map(keyed.flatMap((v) => v.grp.anchors.map((a) => [a, v.k])));
        fitRow(g, (a) => kOf.get(a));
      }
    }
  }

  // 4. Place each row: least squares, order kept (pool adjacent violators).
  // Parents sit over the middle of their children (tidy-tree rule); a block
  // with no children follows its parents.
  for (let round = 0; round < 12; round += 1) {
    for (const g of gens) placeTree(g);
    for (const g of gens.slice().reverse()) placeTree(g);
  }
  for (const g of gens) placeTree(g); // childless blocks settle under their parents
  for (const g of gens.slice().reverse()) placeTree(g, true); // then parents exactly over them
  function placeTree(g, parentsOnly = false) {
    fitRow(g, (a) => {
      const down = targets(a, false, true);
      const t = down.length ? down : parentsOnly ? [] : targets(a, true, false);
      return t.length ? avg(t) : blockCenter(a);
    });
  }


  // 5. Shift into view, build nodes and links.
  const minX = Math.min(...[...x.values()]);
  const minGen = gens[0];
  const nodes = [...gen.keys()]
    .map((id) => ({
      id,
      gen: gen.get(id),
      x: Math.round(x.get(id) - minX + L.marginX),
      y: L.marginY + (gen.get(id) - minGen) * L.rowH,
      w: L.boxW,
      h: L.boxH
    }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const maxX = Math.max(...nodes.map((n) => n.x + n.w));

  const links = [];
  for (const e of spouseEdges) links.push({ type: 'spouse', id: e.id, a: e.from, b: e.to, ended: Boolean(e.until) });
  const families = new Map();
  for (const c of gen.keys()) {
    const ps = parentsOf(c);
    if (!ps.length) continue;
    const key = ps.join('+');
    if (!families.has(key)) families.set(key, { type: 'family', parents: ps, children: [], dashed: false });
    const f = families.get(key);
    f.children.push(c);
    if ((parentEdges.get(c) || []).some((e) => (e.kind || 'bio') !== 'bio')) f.dashed = true;
  }
  const xs = new Map(nodes.map((n) => [n.id, n.x]));
  for (const f of families.values()) {
    f.children.sort((a, b) => xs.get(a) - xs.get(b));
    links.push(f);
  }
  for (const grp of groups) {
    if (grp.anchors.length < 2 || grp.anchors.every((a) => parentsOf(a).length)) continue;
    links.push({ type: 'siblings', children: grp.anchors.slice().sort((a, b) => xs.get(a) - xs.get(b)) });
  }
  for (const e of rels) {
    if (e.confidence !== 'tentative' || !placed(e.from) || !placed(e.to)) continue;
    links.push({ type: 'tentative', id: e.id, a: e.from, b: e.to, kind: e.type });
  }

  return {
    nodes,
    links,
    gens: gens.map((g) => ({ gen: g, label: genLabel(g), y: L.marginY + (g - minGen) * L.rowH })),
    outside,
    unlinked,
    warnings: [...warnings.values()],
    width: maxX + 100, // room for the "+ Em" button on the right
    height: L.marginY * 2 + (gens.length - 1) * L.rowH + L.boxH
  };
}

// ---- words in a box ----

export function nodeLines(doc, p) {
  if (p === 'owner') {
    const name = String(doc?.owner?.name || '').trim();
    return { title: name ? `Anh ${name}` : 'Anh', role: 'chủ máy', call: '', unnamed: false, deceased: false, owner: true };
  }
  const name = String(p?.displayName || '').trim() || String(p?.realName || '').trim();
  let role = 'chưa rõ quan hệ';
  if (p?.relationToOwner && p.relationToOwner.key !== 'acquaintance' && p.relationToOwner.vi) role = p.relationToOwner.vi;
  else {
    const labelled = confirmed(doc).find((e) => e.type === 'other' && e.from === p?.id && e.to === 'owner' && e.label);
    if (labelled) role = labelled.label;
  }
  const other = String(p?.address?.other || '').trim();
  return {
    title: name || '(chưa đặt tên)',
    role,
    call: other ? `Lym gọi: ${other}` : '',
    unnamed: !name,
    deceased: p?.deceased === true,
    owner: false
  };
}
