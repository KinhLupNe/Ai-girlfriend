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
