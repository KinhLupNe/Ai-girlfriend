const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeTempDir } = require('./helpers.cjs');
const { createPeopleStore, normalizePeopleDoc } = require('../electron/services/peopleStore.cjs');

function setup(now) {
  const dataDir = makeTempDir();
  const store = createPeopleStore({ dataDir, now });
  return { dataDir, store, file: path.join(dataDir, 'people.json') };
}

const edge = (over) => ({ from: 'p_a', to: 'owner', type: 'parent_of', ...over });

test('empty doc is normalized', () => {
  const { store } = setup();
  const doc = store.load();
  assert.equal(doc.version, 1);
  assert.equal(doc.owner.name, '');
  assert.deepEqual(doc.people, []);
  assert.deepEqual(doc.relations, []);
  assert.deepEqual(normalizePeopleDoc(null).people, []);
});

test('upsertPerson creates p_ id and defaults', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'mẹ anh', aliases: ['mẹ'] });
  assert.match(p.id, /^p_/);
  assert.equal(p.consent.rememberFacts, true);
  assert.equal(p.consent.introAs, 'bạn gái ảo của anh {name}');
  assert.equal(p.frame, 'stranger');
  assert.equal(store.load().people.length, 1);
});

test('relation changes re-suggest auto address', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'mẹ anh', aliases: ['mẹ'], gender: 'f' });
  const r = store.addRelation({ from: p.id, to: 'owner', type: 'parent_of' });
  assert.equal(r.ok, true);
  assert.equal(r.edge.confidence, 'confirmed');
  assert.equal(r.edge.source, 'owner_set');
  assert.equal(r.edge.audience, 'family');
  const again = store.upsertPerson({ id: p.id, displayName: 'mẹ anh' });
  assert.equal(again.frame, 'elder');
  assert.equal(again.address.other, 'bác');
  assert.equal(again.address.self, 'cháu');
});

test('explicit address is not overwritten by relations', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'mẹ', address: { self: 'con', other: 'mẹ' }, frame: 'elder' });
  assert.equal(p.addressSetBy, 'owner');
  store.addRelation({ from: p.id, to: 'owner', type: 'parent_of' });
  const got = store.load().people[0];
  assert.equal(got.address.other, 'mẹ');
  assert.equal(got.address.self, 'con');
});

test('addRelation defaults: non-owner source tentative, non-kin audience owner', () => {
  const { store } = setup();
  const a = store.upsertPerson({ displayName: 'A' });
  const r = store.addRelation({ from: a.id, to: 'owner', type: 'parent_of', source: 'guest_said' });
  assert.equal(r.edge.confidence, 'tentative');
  assert.equal(r.edge.audience, 'family');
  const f = store.addRelation({ from: a.id, to: 'owner', type: 'friend_of' });
  assert.equal(f.edge.audience, 'owner');
  const d = store.addRelation({ from: a.id, to: 'owner', type: 'spouse_of', until: '2020' });
  assert.equal(d.edge.audience, 'owner');
  const s = store.addRelation({ from: a.id, to: 'owner', type: 'parent_of', kind: 'step' });
  assert.equal(s.edge.audience, 'owner');
});

test('resolveAlias matches whole phrases, with and without diacritics', () => {
  const { store } = setup();
  const m = store.upsertPerson({ displayName: 'mẹ anh', aliases: ['mẹ'] });
  assert.equal(store.resolveAlias('em chao me anh di'), m.id);
  assert.equal(store.resolveAlias('em chào mẹ ạ'), m.id);
  assert.equal(store.resolveAlias('hom nay troi dep'), null);
  assert.equal(store.resolveAlias('emmerald'), null);
});

test('resolveAlias prefers longest, null on ties between people', () => {
  const { store } = setup();
  const a = store.upsertPerson({ displayName: 'Hùng', aliases: ['Hùng'] });
  const b = store.upsertPerson({ displayName: 'anh Hùng sếp', aliases: ['anh Hùng sếp'] });
  assert.equal(store.resolveAlias('chào anh Hùng sếp nhé'), b.id);
  assert.equal(store.resolveAlias('chào Hùng'), a.id);
  const { store: s2 } = setup();
  s2.upsertPerson({ displayName: 'x', aliases: ['anh Hùng'] });
  s2.upsertPerson({ displayName: 'y', aliases: ['anh Hùng'] });
  assert.equal(s2.resolveAlias('anh Hùng'), null);
});

test('addRelation rejects cycle and leaves file untouched', () => {
  const { store, file } = setup();
  const a = store.upsertPerson({ displayName: 'A' });
  assert.equal(store.addRelation({ from: a.id, to: 'owner', type: 'parent_of' }).ok, true);
  const before = fs.readFileSync(file, 'utf-8');
  const r = store.addRelation({ from: 'owner', to: a.id, type: 'parent_of' });
  assert.deepEqual(r, { ok: false, reason: 'ancestor_cycle' });
  assert.equal(fs.readFileSync(file, 'utf-8'), before);
});

test('confirmRelation validates without the edge itself', () => {
  const { store } = setup();
  const a = store.upsertPerson({ displayName: 'A' });
  const r = store.addRelation({ from: a.id, to: 'owner', type: 'parent_of', source: 'guest_said' });
  assert.equal(r.edge.confidence, 'tentative');
  const c = store.confirmRelation(r.edge.id);
  assert.equal(c.ok, true);
  assert.equal(store.load().relations[0].confidence, 'confirmed');
  assert.equal(store.confirmRelation('r_nope').ok, false);

  // a tentative cycle edge cannot be confirmed
  const t = store.addRelation({ from: 'owner', to: a.id, type: 'parent_of', source: 'guest_said' });
  assert.equal(t.ok, false);
  const { store: s2 } = setup();
  const b = s2.upsertPerson({ displayName: 'B' });
  const e1 = s2.addRelation({ from: b.id, to: 'owner', type: 'parent_of', source: 'guest_said' });
  const e2 = s2.addRelation({ from: 'owner', to: b.id, type: 'parent_of', source: 'guest_said' });
  assert.equal(e1.ok && e2.ok, true);
  assert.equal(s2.confirmRelation(e1.edge.id).ok, true);
  assert.deepEqual(s2.confirmRelation(e2.edge.id), { ok: false, reason: 'ancestor_cycle' });
  assert.equal(s2.load().relations.find((e) => e.id === e2.edge.id).confidence, 'tentative');
});

test('removeRelation and deletePerson drop edges', () => {
  const { store } = setup();
  const a = store.upsertPerson({ displayName: 'A' });
  const b = store.upsertPerson({ displayName: 'B' });
  const r1 = store.addRelation({ from: a.id, to: 'owner', type: 'parent_of' });
  store.addRelation({ from: b.id, to: 'owner', type: 'parent_of' });
  store.addRelation({ from: a.id, to: b.id, type: 'spouse_of' });
  store.removeRelation(r1.edge.id);
  assert.equal(store.load().relations.length, 2);
  store.deletePerson(a.id);
  const doc = store.load();
  assert.equal(doc.people.length, 1);
  assert.equal(doc.relations.length, 1);
  assert.equal(doc.relations[0].from, b.id);
});

test('state defaults, stage, introduced', () => {
  const { store } = setup(() => 1234);
  assert.equal(store.stateFor('p_x', 'lym').closeness, 15);
  const y = store.upsertPerson({ displayName: 'em', frame: 'younger' });
  assert.equal(store.stateFor(y.id, 'lym').closeness, 25);
  store.setStage(y.id, 'lym', 1);
  store.markIntroduced(y.id, 'lym');
  const st = store.stateFor(y.id, 'lym');
  assert.equal(st.stage, 1);
  assert.equal(st.introducedAt, 1234);
  assert.equal(store.stateFor(y.id, 'other').introducedAt, 0);
  assert.equal(store.load().people[0].states.lym.introducedAt, 1234);
});

test('setOwner merges name and notes', () => {
  const { store } = setup();
  const d = store.setOwner({ name: ' Minh ', publicNotes: { family: 'f' } });
  assert.equal(d.owner.name, 'Minh');
  assert.equal(d.owner.publicNotes.family, 'f');
  assert.equal(d.owner.publicNotes.anyone, '');
});

test('corrupt file loads as empty doc without throwing', () => {
  const { store, file } = setup();
  fs.writeFileSync(file, '{not json', 'utf-8');
  const doc = store.load();
  assert.deepEqual(doc.people, []);
});

test('files are written only inside dataDir', () => {
  const { store, dataDir } = setup();
  const a = store.upsertPerson({ displayName: 'A' });
  store.addRelation({ from: a.id, to: 'owner', type: 'friend_of' });
  const files = fs.readdirSync(dataDir);
  assert.deepEqual(files, ['people.json']);
});

test('resolveAlias keeps diacritics when the text has them', () => {
  const { store } = setup();
  const dad = store.upsertPerson({ displayName: 'bố', aliases: ['ba'] });
  assert.equal(store.resolveAlias('bà ơi'), null);
  assert.equal(store.resolveAlias('ba oi'), dad.id);
  const { store: s2 } = setup();
  const mom = s2.upsertPerson({ displayName: 'mẹ anh', aliases: ['mẹ'] });
  assert.equal(s2.resolveAlias('em mê bài này'), null);
  assert.equal(s2.resolveAlias('em chao me anh di'), mom.id);
  assert.equal(s2.resolveAlias('em chào mẹ anh đi'), mom.id);
});

test('resolveAlias: only Vietnamese marks disable the unaccented fallback', () => {
  const { store } = setup();
  const mom = store.upsertPerson({ displayName: 'mẹ anh', aliases: ['mẹ'] });
  assert.equal(store.resolveAlias('chao me anh di \u{1F60A}'), mom.id);
  assert.equal(store.resolveAlias('chao me anh di\u2026'), mom.id);
  assert.equal(store.resolveAlias('chao me \u2019anh\u2019 di'), mom.id);
  assert.equal(store.resolveAlias('\u0111i chao me anh'), null);
  const { store: s2 } = setup();
  s2.upsertPerson({ displayName: 'bố', aliases: ['ba'] });
  assert.equal(s2.resolveAlias('em chào bà đi'), null);
});

test('chỉ bật "Cho đổi sang con–mẹ" không khoá xưng hô tự điền', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'mẹ anh', gender: 'f' });
  const saved = store.upsertPerson({ id: p.id, address: { allowUpgradeOnInvite: true, upgrade: { self: 'con', other: 'mẹ' } } });
  assert.equal(saved.addressSetBy, 'auto');
  assert.equal(saved.address.allowUpgradeOnInvite, true);
  store.addRelation({ from: p.id, to: 'owner', type: 'parent_of' });
  const got = store.load().people[0];
  assert.equal(got.address.other, 'bác');
  assert.equal(got.address.upgrade.other, 'mẹ');
});

test('thêm trùng một quan hệ (bấm Nối hai lần) chỉ giữ một cạnh', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'mẹ anh', gender: 'f' });
  const a = store.addRelation({ from: p.id, to: 'owner', type: 'parent_of', kind: 'bio' });
  const b = store.addRelation({ from: p.id, to: 'owner', type: 'parent_of', kind: 'bio' });
  assert.equal(a.ok && b.ok, true);
  assert.equal(b.edge.id, a.edge.id);
  assert.equal(store.load().relations.length, 1);
  // Same pair written the other way round is the same sibling edge.
  const q = store.upsertPerson({ displayName: 'Lan' });
  store.addRelation({ from: q.id, to: 'owner', type: 'sibling_of', order: 'from_younger' });
  store.addRelation({ from: 'owner', to: q.id, type: 'sibling_of', order: 'from_older' });
  assert.equal(store.load().relations.filter((e) => e.type === 'sibling_of').length, 1);
});

test('đổi "chị" thành "em" thay cạnh cũ, xưng hô theo cạnh mới', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'Lan', gender: 'f' });
  store.addRelation({ from: p.id, to: 'owner', type: 'sibling_of', order: 'from_older' });
  assert.equal(store.load().people[0].address.other, 'chị');
  const r = store.addRelation({ from: p.id, to: 'owner', type: 'sibling_of', order: 'from_younger' });
  assert.equal(r.ok, true);
  const sib = store.load().relations.filter((e) => e.type === 'sibling_of');
  assert.equal(sib.length, 1);
  assert.equal(sib[0].order, 'from_younger');
  assert.equal(store.load().people[0].address.other, 'em');
  assert.equal(store.load().people[0].frame, 'younger');
});

test('gợi ý tentative không đè quan hệ anh đã đặt; xác nhận gợi ý thì thay cạnh cũ', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'Lan', gender: 'f' });
  store.addRelation({ from: p.id, to: 'owner', type: 'sibling_of', order: 'from_older' });
  const dup = store.addRelation({ from: p.id, to: 'owner', type: 'sibling_of', order: 'from_older', source: 'guest_said' });
  assert.equal(dup.edge.confidence, 'confirmed');
  assert.equal(store.load().relations.length, 1);
  const t = store.addRelation({ from: p.id, to: 'owner', type: 'sibling_of', order: 'from_younger', source: 'owner_said' });
  assert.equal(t.edge.confidence, 'tentative');
  assert.equal(store.load().relations.length, 2);
  assert.equal(store.load().people[0].address.other, 'chị');
  assert.equal(store.confirmRelation(t.edge.id).ok, true);
  const sib = store.load().relations;
  assert.equal(sib.length, 1);
  assert.equal(sib[0].order, 'from_younger');
  assert.equal(store.load().people[0].address.other, 'em');
});

test('cạnh other có nhãn họ hàng: xưng hô tự điền theo nhãn, vẫn là auto', () => {
  const { store } = setup();
  const p = store.upsertPerson({ displayName: 'chú Tư', gender: 'm' });
  store.addRelation({ from: p.id, to: 'owner', type: 'other', label: 'chú' });
  const got = store.load().people[0];
  assert.equal(got.addressSetBy, 'auto');
  assert.deepEqual([got.frame, got.address.self, got.address.other], ['elder', 'cháu', 'chú']);
});

test('F1: people.json hỏng được sao lưu một lần trước khi ghi đè', () => {
  const { dataDir, store, file } = setup(() => 1_800_000_000_000);
  fs.writeFileSync(file, '{"people": [ {"id": "p_me", "displayName": "mẹ anh"', 'utf-8');
  const bad = fs.readFileSync(file, 'utf-8');
  assert.equal(store.load().people.length, 0);
  store.load();
  store.upsertPerson({ displayName: 'bố anh' });
  const baks = fs.readdirSync(dataDir).filter((f) => f.startsWith('people.json.bak-'));
  assert.equal(baks.length, 1, baks.join(','));
  assert.equal(fs.readFileSync(path.join(dataDir, baks[0]), 'utf-8'), bad);
  // The new file is valid and holds the new person.
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf-8')).people.length, 1);
  // A healthy file is never backed up.
  store.upsertPerson({ displayName: 'em gái' });
  assert.equal(fs.readdirSync(dataDir).filter((f) => f.startsWith('people.json.bak-')).length, 1);
});

test('F1 follow-up: nhiều store mới trên cùng file hỏng chỉ tạo một bản sao lưu', () => {
  const dataDir = makeTempDir();
  const file = path.join(dataDir, 'people.json');
  fs.writeFileSync(file, '{"people": [ broken', 'utf-8');
  let t = 1_800_000_000_000;
  for (let i = 0; i < 5; i += 1) createPeopleStore({ dataDir, now: () => (t += 1) }).load();
  const baks = fs.readdirSync(dataDir).filter((f) => f.startsWith('people.json.bak-'));
  assert.equal(baks.length, 1, baks.join(','));
});

// ---- 2.3l: add a relative in one write, preview without writing ----

test('addRelative creates the person and its edges in one write', () => {
  const { store } = setup();
  const res = store.addRelative({
    person: { displayName: 'mẹ anh', gender: 'f' },
    edges: [{ from: 'NEW', to: 'owner', type: 'parent_of', kind: 'bio' }]
  });
  assert.equal(res.ok, true);
  assert.match(res.person.id, /^p_/);
  const doc = store.load();
  assert.equal(doc.people.length, 1);
  assert.equal(doc.relations.length, 1);
  const e = doc.relations[0];
  assert.equal(e.from, res.person.id);
  assert.equal(e.source, 'owner_set');
  assert.equal(e.confidence, 'confirmed');
  // auto address follows the new edge
  assert.equal(doc.people[0].frame, 'elder');
});

test('addRelative writes nothing when an edge is refused', () => {
  const { store } = setup();
  const a = store.upsertPerson({ displayName: 'bố anh', gender: 'm' });
  const b = store.upsertPerson({ displayName: 'mẹ anh', gender: 'f' });
  store.addRelation({ from: a.id, to: 'owner', type: 'parent_of' });
  store.addRelation({ from: b.id, to: 'owner', type: 'parent_of' });
  const before = store.load();
  const res = store.addRelative({
    person: { displayName: 'mẹ khác', gender: 'f' },
    edges: [
      { from: 'NEW', to: a.id, type: 'spouse_of' },
      { from: 'NEW', to: 'owner', type: 'parent_of', kind: 'bio' }
    ]
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'third_bio_parent');
  assert.deepEqual(store.load(), before);
});

test('addRelative refuses an ancestor cycle and keeps the file', () => {
  const { store } = setup();
  const m = store.upsertPerson({ displayName: 'mẹ anh', gender: 'f' });
  store.addRelation({ from: m.id, to: 'owner', type: 'parent_of' });
  const before = store.load();
  // owner as the parent of his own mother
  const res = store.addRelative({ personId: m.id, edges: [{ from: 'owner', to: m.id, type: 'parent_of' }] });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'ancestor_cycle');
  assert.deepEqual(store.load(), before);
});

test('addRelative links an existing person without creating one', () => {
  const { store } = setup();
  const lan = store.upsertPerson({ displayName: 'Lan', gender: 'f' });
  const res = store.addRelative({ personId: lan.id, edges: [{ from: 'NEW', to: 'owner', type: 'sibling_of', order: 'from_younger' }] });
  assert.equal(res.ok, true);
  assert.equal(res.person.id, lan.id);
  const doc = store.load();
  assert.equal(doc.people.length, 1);
  assert.equal(doc.relations.length, 1);
  assert.equal(doc.people[0].address.other, 'em');
});

test('addRelative accepts an unnamed person', () => {
  const { store } = setup();
  const res = store.addRelative({ person: { displayName: '', gender: 'f' }, edges: [{ from: 'NEW', to: 'owner', type: 'parent_of' }] });
  assert.equal(res.ok, true);
  assert.equal(store.load().people[0].displayName, '');
});

test('addRelative refuses a missing person or bad input', () => {
  const { store } = setup();
  assert.equal(store.addRelative({ personId: 'p_nope', edges: [] }).ok, false);
  assert.equal(store.addRelative({ person: { displayName: 'x' }, edges: [{ from: 'NEW', to: 'owner', type: 'boom' }] }).reason, 'bad_type');
  assert.equal(store.addRelative(null).ok, false);
  assert.equal(store.load().people.length, 0);
});

test('previewRelative names a cousin through an unnamed aunt and writes nothing', () => {
  const { store, file } = setup();
  // mother, her younger sister (unnamed), and the sister's daughter
  const m = store.addRelative({ person: { displayName: 'mẹ anh', gender: 'f' }, edges: [{ from: 'NEW', to: 'owner', type: 'parent_of' }] }).person;
  const di = store.addRelative({ person: { displayName: '', gender: 'f' }, edges: [{ from: 'NEW', to: m.id, type: 'sibling_of', order: 'from_younger' }] }).person;
  const before = fs.readFileSync(file, 'utf-8');
  const pv = store.previewRelative({ person: { displayName: 'Lan', gender: 'f' }, edges: [{ from: di.id, to: 'NEW', type: 'parent_of' }] });
  assert.equal(pv.ok, true);
  assert.equal(pv.relationToOwner.vi, 'em họ');
  assert.equal(pv.address.other, 'em');
  assert.equal(fs.readFileSync(file, 'utf-8'), before);
  // the aunt herself is "dì"
  assert.equal(store.load().people.find((p) => p.id === di.id).address.other, 'dì');
});

test('previewRelative reports a refused edge', () => {
  const { store } = setup();
  const m = store.upsertPerson({ displayName: 'mẹ anh', gender: 'f' });
  store.addRelation({ from: m.id, to: 'owner', type: 'parent_of' });
  const pv = store.previewRelative({ personId: m.id, edges: [{ from: 'owner', to: m.id, type: 'parent_of' }] });
  assert.equal(pv.ok, false);
  assert.equal(pv.reason, 'ancestor_cycle');
});

test('addRelative refuses edges that never touch the person (review M1)', () => {
  const { store } = setup();
  assert.equal(store.addRelative({ person: { displayName: 'x' }, edges: [] }).reason, 'bad_input');
  const m = store.upsertPerson({ displayName: 'mẹ anh', gender: 'f' });
  const r = store.addRelative({ person: { displayName: 'y' }, edges: [{ from: m.id, to: 'owner', type: 'parent_of' }] });
  assert.equal(r.reason, 'bad_input');
  assert.equal(store.load().people.length, 1);
  assert.equal(store.load().relations.length, 0);
});
