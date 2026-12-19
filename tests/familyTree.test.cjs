// 2.3l: family tree in Settings > Người thân. Pure helpers: which "+" buttons a
// node shows, the edges each one makes, the layout, and the words in a box.
const test = require('node:test');
const assert = require('node:assert/strict');
const kg = require('../electron/services/kinGraph.cjs');

const tree = () => import('../src/settings/familyTree.js');

let seq = 0;
const confirmed = (e) => ({ id: `r${seq += 1}`, kind: 'bio', order: '', source: 'owner_set', confidence: 'confirmed', ...e });

function baseDoc() {
  return { owner: { name: 'Minh' }, people: [], relations: [] };
}

// Adds a person through relativeEdges, the way the tree does (NEW → new id).
async function add(doc, anchor, kind, person, opts = {}) {
  const { relativeEdges } = await tree();
  const id = person.id;
  doc.people.push({ displayName: '', ...person });
  for (const e of relativeEdges(doc, anchor, kind, opts)) {
    doc.relations.push(confirmed({ ...e, from: e.from === 'NEW' ? id : e.from, to: e.to === 'NEW' ? id : e.to }));
  }
  return id;
}

const relVi = (doc, id) => kg.relationOf(doc, id, 'owner')?.vi;

// ---- relativeMenu / relativeEdges ----

test('menu: owner alone shows every button', async () => {
  const { relativeMenu } = await tree();
  assert.deepEqual(relativeMenu(baseDoc(), 'owner'), ['father', 'mother', 'older', 'younger', 'spouse', 'child']);
});

test('menu: hides father once there is one, both once two parents', async () => {
  const { relativeMenu } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'father', { id: 'p_bo', gender: 'm' });
  assert.deepEqual(relativeMenu(doc, 'owner'), ['mother', 'older', 'younger', 'spouse', 'child']);
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  assert.deepEqual(relativeMenu(doc, 'owner'), ['older', 'younger', 'spouse', 'child']);
});

test('menu: hides spouse while married, not after a divorce', async () => {
  const { relativeMenu } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'spouse', { id: 'p_vo', gender: 'f' });
  assert.ok(!relativeMenu(doc, 'owner').includes('spouse'));
  doc.relations.find((e) => e.type === 'spouse_of').until = '2025';
  assert.ok(relativeMenu(doc, 'owner').includes('spouse'));
});

test('edges: + Mẹ when the father is there also marries them', async () => {
  const doc = baseDoc();
  await add(doc, 'owner', 'father', { id: 'p_bo', gender: 'm' });
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  const sp = doc.relations.filter((e) => e.type === 'spouse_of');
  assert.equal(sp.length, 1);
  assert.deepEqual([sp[0].from, sp[0].to].sort(), ['p_bo', 'p_me']);
  assert.equal(relVi(doc, 'p_me'), 'mẹ');
});

test('edges: mother + Em (unnamed) is dì, her + Con is em họ (the case he asked)', async () => {
  const doc = baseDoc();
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  await add(doc, 'p_me', 'younger', { id: 'p_di', gender: 'f' });
  assert.equal(kg.suggestAddress(doc, 'p_di').other, 'dì');
  await add(doc, 'p_di', 'child', { id: 'p_lan', displayName: 'Lan', gender: 'f' });
  assert.equal(relVi(doc, 'p_lan'), 'em họ');
  assert.equal(kg.suggestAddress(doc, 'p_lan').other, 'em');
});

test('edges: + Anh of the owner with parents listed is a brother, not a cousin', async () => {
  const doc = baseDoc();
  await add(doc, 'owner', 'father', { id: 'p_bo', gender: 'm' });
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  await add(doc, 'owner', 'older', { id: 'p_anh', gender: 'm' });
  assert.equal(relVi(doc, 'p_anh'), 'anh');
  // hung under both parents as well
  const parents = doc.relations.filter((e) => e.type === 'parent_of' && e.to === 'p_anh').map((e) => e.from).sort();
  assert.deepEqual(parents, ['p_bo', 'p_me']);
  const sib = doc.relations.find((e) => e.type === 'sibling_of');
  assert.equal(sib.from, 'p_anh');
  assert.equal(sib.order, 'from_older');
});

test('edges: + Con with a spouse is a shared child unless he unticks it', async () => {
  const { relativeEdges } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'spouse', { id: 'p_vo', gender: 'f' });
  const shared = relativeEdges(doc, 'owner', 'child', { coParent: true });
  assert.deepEqual(shared.map((e) => e.from).sort(), ['owner', 'p_vo']);
  const own = relativeEdges(doc, 'owner', 'child', { coParent: false });
  assert.deepEqual(own.map((e) => e.from), ['owner']);
});

test('edges: + Bố of someone who already has a married mother does not marry a second time', async () => {
  const { relativeEdges } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  await add(doc, 'p_me', 'spouse', { id: 'p_x', gender: 'm' });
  const edges = relativeEdges(doc, 'owner', 'father');
  assert.equal(edges.filter((e) => e.type === 'spouse_of').length, 0);
});

test('edges: unknown kind or node gives no edges', async () => {
  const { relativeEdges } = await tree();
  assert.deepEqual(relativeEdges(baseDoc(), 'owner', 'boom'), []);
  assert.deepEqual(relativeEdges(baseDoc(), 'p_none', 'child'), []);
  assert.deepEqual(relativeEdges(null, 'owner', 'child'), []);
});

test('spouseOf / genderForKind', async () => {
  const { spouseOf, genderForKind } = await tree();
  const doc = baseDoc();
  assert.equal(spouseOf(doc, 'owner'), null);
  await add(doc, 'owner', 'spouse', { id: 'p_vo', gender: 'f' });
  assert.equal(spouseOf(doc, 'owner'), 'p_vo');
  assert.equal(spouseOf(doc, 'p_vo'), 'owner');
  assert.equal(genderForKind('father'), 'm');
  assert.equal(genderForKind('mother'), 'f');
  assert.equal(genderForKind('older'), '');
});

// ---- layoutTree ----

// A family like his: both grandparents, parents, an older brother and a younger
// sister, the father's older brother (bác), the mother's younger sister (dì)
// and her daughter, his wife and their son, a friend, and someone not linked.
async function bigFamily() {
  const doc = baseDoc();
  await add(doc, 'owner', 'father', { id: 'p_bo', displayName: 'bố anh', gender: 'm' });
  await add(doc, 'owner', 'mother', { id: 'p_me', displayName: 'mẹ anh', gender: 'f' });
  await add(doc, 'p_bo', 'father', { id: 'p_ongnoi', displayName: 'ông nội', gender: 'm' });
  await add(doc, 'p_bo', 'mother', { id: 'p_banoi', displayName: 'bà nội', gender: 'f' });
  await add(doc, 'p_me', 'father', { id: 'p_ongngoai', displayName: 'ông ngoại', gender: 'm' });
  await add(doc, 'p_me', 'mother', { id: 'p_bangoai', displayName: 'bà ngoại', gender: 'f' });
  await add(doc, 'p_bo', 'older', { id: 'p_bac', displayName: 'bác Hùng', gender: 'm' });
  await add(doc, 'p_me', 'younger', { id: 'p_di', displayName: '', gender: 'f' });
  await add(doc, 'p_di', 'child', { id: 'p_lan', displayName: 'Lan', gender: 'f' });
  await add(doc, 'owner', 'older', { id: 'p_anh', displayName: 'anh Tuấn', gender: 'm' });
  await add(doc, 'owner', 'younger', { id: 'p_em', displayName: 'em Hoa', gender: 'f' });
  await add(doc, 'owner', 'spouse', { id: 'p_vo', displayName: 'vợ anh', gender: 'f' });
  await add(doc, 'owner', 'child', { id: 'p_con', displayName: 'bé Bin', gender: 'm' });
  doc.people.push({ id: 'p_ban', displayName: 'Nam', gender: 'm' });
  doc.relations.push(confirmed({ from: 'p_ban', to: 'owner', type: 'friend_of' }));
  doc.people.push({ id: 'p_la', displayName: 'chị Mai', gender: 'f' });
  return doc;
}

const byId = (lay) => Object.fromEntries(lay.nodes.map((n) => [n.id, n]));
const cx = (n) => n.x + n.w / 2;

test('layout: generations', async () => {
  const { layoutTree } = await tree();
  const n = byId(layoutTree(await bigFamily()));
  assert.equal(n.owner.gen, 0);
  assert.equal(n.p_bo.gen, -1);
  assert.equal(n.p_ongnoi.gen, -2);
  assert.equal(n.p_con.gen, 1);
  assert.equal(n.p_lan.gen, 0);
  assert.ok(n.p_ongnoi.y < n.p_bo.y && n.p_bo.y < n.owner.y && n.owner.y < n.p_con.y);
});

test('layout: older siblings on the left', async () => {
  const { layoutTree } = await tree();
  const n = byId(layoutTree(await bigFamily()));
  assert.ok(n.p_anh.x < n.owner.x, 'anh Tuấn left of him');
  assert.ok(n.owner.x < n.p_em.x, 'em Hoa right of him');
  assert.ok(n.p_bac.x < n.p_bo.x, 'bác left of bố');
  assert.ok(n.p_me.x < n.p_di.x, 'dì right of mẹ');
});

test('layout: nội on the left, ngoại on the right', async () => {
  const { layoutTree } = await tree();
  const n = byId(layoutTree(await bigFamily()));
  assert.ok(n.p_ongnoi.x < n.p_ongngoai.x);
  assert.ok(n.p_bo.x < n.p_me.x);
  assert.ok(n.p_bac.x < n.p_di.x);
});

test('layout: a married-in spouse stands right next to them', async () => {
  const { layoutTree, LAYOUT } = await tree();
  const n = byId(layoutTree(await bigFamily()));
  assert.equal(Math.abs(n.p_vo.x - n.owner.x), LAYOUT.boxW + LAYOUT.coupleGap);
  assert.equal(Math.abs(n.p_banoi.x - n.p_ongnoi.x), LAYOUT.boxW + LAYOUT.coupleGap);
});

test('layout: an only child sits under the middle of the parents', async () => {
  const { layoutTree } = await tree();
  const n = byId(layoutTree(await bigFamily()));
  const mid = (cx(n.owner) + cx(n.p_vo)) / 2;
  assert.ok(Math.abs(cx(n.p_con) - mid) < 1, `${cx(n.p_con)} vs ${mid}`);
  // dì has no husband listed: Lan right under her
  assert.ok(Math.abs(cx(n.p_lan) - cx(n.p_di)) < 1);
});

test('layout: no two boxes overlap', async () => {
  const { layoutTree, LAYOUT } = await tree();
  const lay = layoutTree(await bigFamily());
  const rows = new Map();
  for (const node of lay.nodes) rows.set(node.y, [...(rows.get(node.y) || []), node]);
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i += 1) assert.ok(row[i].x >= row[i - 1].x + LAYOUT.boxW + LAYOUT.coupleGap - 0.01, `${row[i - 1].id} / ${row[i].id}`);
  }
  assert.ok(lay.nodes.every((node) => node.x >= 0 && node.y >= 0));
  assert.ok(lay.width > 0 && lay.height > 0);
});

test('layout: friends outside the tree, unlinked people apart', async () => {
  const { layoutTree } = await tree();
  const lay = layoutTree(await bigFamily());
  assert.deepEqual(lay.outside, ['p_ban']);
  assert.deepEqual(lay.unlinked, ['p_la']);
  assert.ok(!lay.nodes.some((node) => node.id === 'p_ban' || node.id === 'p_la'));
});

test('layout: links for couples and families', async () => {
  const { layoutTree } = await tree();
  const lay = layoutTree(await bigFamily());
  const couple = lay.links.find((l) => l.type === 'spouse' && [l.a, l.b].sort().join() === 'owner,p_vo');
  assert.ok(couple);
  const fam = lay.links.find((l) => l.type === 'family' && l.children.includes('owner'));
  assert.deepEqual(fam.parents.slice().sort(), ['p_bo', 'p_me']);
  assert.deepEqual(fam.children.slice().sort(), ['owner', 'p_anh', 'p_em']);
});

test('layout: siblings with no parents listed get a bar, no line up', async () => {
  const { layoutTree } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'younger', { id: 'p_em', gender: 'f' });
  const lay = layoutTree(doc);
  const bar = lay.links.find((l) => l.type === 'siblings');
  assert.deepEqual(bar.children.slice().sort(), ['owner', 'p_em']);
  const n = byId(lay);
  assert.ok(n.owner.x < n.p_em.x);
});

test('layout: past marriage and step child are marked', async () => {
  const { layoutTree } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'spouse', { id: 'p_vocu', gender: 'f' });
  doc.relations.find((e) => e.type === 'spouse_of').until = '2024';
  doc.people.push({ id: 'p_conriêng', gender: 'm' });
  doc.relations.push(confirmed({ from: 'owner', to: 'p_conriêng', type: 'parent_of', kind: 'step' }));
  const lay = layoutTree(doc);
  assert.equal(lay.links.find((l) => l.type === 'spouse').ended, true);
  assert.equal(lay.links.find((l) => l.type === 'family').dashed, true);
});

test('layout: tentative suggestions are drawn only between placed boxes', async () => {
  const { layoutTree } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  doc.people.push({ id: 'p_x', gender: 'm' });
  doc.relations.push({ id: 'rt', from: 'p_x', to: 'p_me', type: 'spouse_of', confidence: 'tentative', kind: 'bio' });
  doc.relations.push({ id: 'rt2', from: 'owner', to: 'p_me', type: 'sibling_of', confidence: 'tentative', kind: 'bio' });
  const lay = layoutTree(doc);
  const t = lay.links.filter((l) => l.type === 'tentative');
  assert.equal(t.length, 1);
  assert.equal(t[0].id, 'rt2');
  assert.deepEqual(lay.unlinked, ['p_x']);
});

test('layout: odd data does not throw', async () => {
  const { layoutTree } = await tree();
  assert.deepEqual(layoutTree(null).nodes.map((n) => n.id), ['owner']);
  const doc = baseDoc();
  doc.people.push({ id: 'p_a', gender: 'm' }, null, { displayName: 'no id' });
  doc.relations.push(
    confirmed({ from: 'p_a', to: 'owner', type: 'parent_of' }),
    confirmed({ from: 'owner', to: 'p_a', type: 'parent_of' }),
    confirmed({ from: 'p_ghost', to: 'owner', type: 'parent_of' }),
    null
  );
  const lay = layoutTree(doc);
  assert.ok(lay.nodes.some((n) => n.id === 'p_a'));
  assert.ok(lay.warnings.length >= 1);
});

test('layout: same data, same result; 40 people quickly', async () => {
  const { layoutTree } = await tree();
  const doc = await bigFamily();
  assert.deepEqual(layoutTree(doc), layoutTree(JSON.parse(JSON.stringify(doc))));
  // grow to ~40: children for the uncles, cousins' children
  let i = 0;
  const anchors = ['p_bac', 'p_di', 'p_anh', 'p_em', 'p_lan'];
  for (const a of anchors) {
    for (let k = 0; k < 4; k += 1) await add(doc, a, 'child', { id: `p_g${i += 1}`, gender: k % 2 ? 'm' : 'f' });
    await add(doc, a, 'older', { id: `p_s${i}`, gender: 'f' });
  }
  assert.ok(doc.people.length >= 38, String(doc.people.length));
  const t0 = performance.now();
  const lay = layoutTree(doc);
  const ms = performance.now() - t0;
  assert.ok(ms < 100, `${ms} ms`);
  // everyone but the friend and the unlinked one, plus the owner
  assert.equal(lay.nodes.length, doc.people.length - 2 + 1);
});

test('genLabel', async () => {
  const { genLabel } = await tree();
  assert.equal(genLabel(-2), 'Đời ông bà');
  assert.equal(genLabel(-1), 'Đời bố mẹ');
  assert.equal(genLabel(0), 'Đời anh');
  assert.equal(genLabel(1), 'Đời con');
  assert.equal(genLabel(2), 'Đời cháu');
  assert.equal(genLabel(-5), 'Đời -5');
});

// ---- nodeLines ----

test('nodeLines: person, unnamed, deceased, owner', async () => {
  const { nodeLines } = await tree();
  const doc = { owner: { name: 'Minh' }, people: [], relations: [] };
  const me = { id: 'p_me', displayName: 'mẹ anh', relationToOwner: { key: 'mother', vi: 'mẹ' }, address: { self: 'cháu', other: 'bác' } };
  assert.deepEqual(nodeLines(doc, me), { title: 'mẹ anh', role: 'mẹ', call: 'Lym gọi: bác', unnamed: false, deceased: false, owner: false });
  const di = { id: 'p_di', displayName: '', relationToOwner: { key: 'maternal_aunt', vi: 'dì' }, address: { other: 'dì' } };
  assert.equal(nodeLines(doc, di).title, '(chưa đặt tên)');
  assert.equal(nodeLines(doc, di).unnamed, true);
  const real = { id: 'p_r', displayName: '', realName: 'Hoa', address: { other: 'chị' } };
  assert.equal(nodeLines(doc, real).title, 'Hoa');
  assert.equal(nodeLines(doc, real).role, 'chưa rõ quan hệ');
  assert.equal(nodeLines(doc, { ...me, deceased: true }).deceased, true);
  const o = nodeLines(doc, 'owner');
  assert.equal(o.title, 'Anh Minh');
  assert.equal(o.owner, true);
  assert.equal(nodeLines({ owner: {} }, 'owner').title, 'Anh');
  // an 'other' label to the owner (the old way) is shown as the role
  const lab = { id: 'p_l', displayName: 'cô Ba', relationToOwner: { key: 'acquaintance', vi: 'người quen' }, address: { other: 'cô' } };
  const doc2 = { ...doc, relations: [confirmed({ from: 'p_l', to: 'owner', type: 'other', label: 'cô' })] };
  assert.equal(nodeLines(doc2, lab).role, 'cô');
});

test('layout: nội stays left even when only the mother has parents listed (review I1)', async () => {
  const { layoutTree } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  await add(doc, 'owner', 'father', { id: 'p_bo', gender: 'm' });
  await add(doc, 'p_me', 'younger', { id: 'p_di', gender: 'f' });
  await add(doc, 'p_bo', 'older', { id: 'p_bac', gender: 'm' });
  await add(doc, 'p_me', 'father', { id: 'p_ongngoai', gender: 'm' });
  const n = byId(layoutTree(doc));
  const row = ['p_me', 'p_di', 'p_bac', 'p_bo'].sort((a, b) => n[a].x - n[b].x);
  assert.deepEqual(row, ['p_bac', 'p_bo', 'p_me', 'p_di']);
});

test('layout: a generation conflict is reported once, by name (review M5)', async () => {
  const { layoutTree } = await tree();
  const doc = baseDoc();
  doc.people.push({ id: 'p_a', displayName: 'cô Ba', gender: 'f' });
  doc.relations.push(
    confirmed({ from: 'p_a', to: 'owner', type: 'parent_of' }),
    confirmed({ from: 'p_a', to: 'owner', type: 'sibling_of' })
  );
  const w = layoutTree(doc).warnings;
  assert.equal(w.length, 1);
  assert.ok(w[0].includes('cô Ba') && w[0].includes('anh'), w[0]);
  assert.ok(!w[0].includes('p_a'));
});

// ---- spouse also parent of the children; link someone already in the tree ----

test('edges: + Vợ/Chồng of mẹ also makes him bố when ticked (default)', async () => {
  const { soleParentChildren } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  assert.deepEqual(soleParentChildren(doc, 'p_me'), ['owner']);
  await add(doc, 'p_me', 'spouse', { id: 'p_bo', gender: 'm' }, { adoptChildren: true });
  assert.equal(relVi(doc, 'p_bo'), 'bố');
  assert.deepEqual(soleParentChildren(doc, 'p_me'), []);
});

test('edges: unticked, the husband stays "chồng của mẹ" (bố dượng)', async () => {
  const doc = baseDoc();
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  await add(doc, 'p_me', 'spouse', { id: 'p_x', gender: 'm' }, { adoptChildren: false });
  assert.notEqual(relVi(doc, 'p_x'), 'bố');
  assert.equal(doc.relations.filter((e) => e.type === 'parent_of' && e.from === 'p_x').length, 0);
});

test('edges: a child who already has two parents is not taken', async () => {
  const { relativeEdges, soleParentChildren } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'father', { id: 'p_bo', gender: 'm' });
  await add(doc, 'owner', 'mother', { id: 'p_me', gender: 'f' });
  doc.relations = doc.relations.filter((e) => e.type !== 'spouse_of'); // divorced, say
  assert.deepEqual(soleParentChildren(doc, 'p_me'), []);
  const edges = relativeEdges(doc, 'p_me', 'spouse', { adoptChildren: true });
  assert.deepEqual(edges.map((e) => e.type), ['spouse_of']);
});

test('linkCandidates: people already in the tree can be picked, wrong gender and the box itself cannot', async () => {
  const { linkCandidates } = await tree();
  const doc = baseDoc();
  await add(doc, 'owner', 'mother', { id: 'p_me', displayName: 'mẹ anh', gender: 'f' });
  await add(doc, 'p_me', 'spouse', { id: 'p_x', displayName: 'chú Tư', gender: 'm' }, { adoptChildren: false });
  doc.people.push({ id: 'p_free', displayName: 'Nam', gender: 'm' });
  // free people first, then the rest of the tree; never the mother (wrong gender), never owner
  assert.deepEqual(linkCandidates(doc, 'owner', 'father', { firstIds: ['p_free'] }), ['p_free', 'p_x']);
  assert.deepEqual(linkCandidates(doc, 'owner', 'mother', { firstIds: ['p_free'] }), []);
  // not the box itself, not someone already its parent
  assert.ok(!linkCandidates(doc, 'p_me', 'older').includes('p_me'));
  assert.ok(!linkCandidates(doc, 'owner', 'younger').includes('p_me'));
  // not a sibling or the spouse of the box either
  await add(doc, 'owner', 'older', { id: 'p_anh', gender: 'm' });
  assert.ok(!linkCandidates(doc, 'owner', 'father').includes('p_anh'));
  assert.ok(!linkCandidates(doc, 'p_me', 'child').includes('p_x'));
  // picking him as father makes him bố
  const { relativeEdges } = await tree();
  for (const e of relativeEdges(doc, 'owner', 'father')) doc.relations.push(confirmed({ ...e, from: e.from === 'NEW' ? 'p_x' : e.from, to: e.to === 'NEW' ? 'p_x' : e.to }));
  assert.equal(relVi(doc, 'p_x'), 'bố');
});
