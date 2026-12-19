// Task 12 (2.2L): pure helpers behind the "👪 Người thân" tab in Settings.
const test = require('node:test');
const assert = require('node:assert/strict');
const kg = require('../electron/services/kinGraph.cjs');

const view = () => import('../src/settings/peopleView.js');

const person = (over = {}) => ({
  id: 'p_x',
  displayName: '',
  frame: 'stranger',
  address: { self: 'em', other: 'anh', stage: 0, upgrade: null, allowUpgradeOnInvite: false },
  consent: { rememberFacts: true, introAs: 'bạn gái ảo của anh {name}' },
  ...over
});

const confirmed = (e) => ({ kind: 'bio', order: '', source: 'owner_set', confidence: 'confirmed', ...e });

function familyDoc({ ownerYear, lanYear } = {}) {
  const owner = { name: 'Minh', gender: 'm' };
  if (ownerYear) owner.birthYear = ownerYear;
  const lan = { id: 'p_lan', displayName: 'Lan', gender: 'f' };
  if (lanYear) lan.birthYear = lanYear;
  return {
    owner,
    people: [{ id: 'p_me', displayName: 'mẹ anh', gender: 'f' }, lan, { id: 'p_bo', displayName: 'bố anh', gender: 'm' }],
    relations: [
      confirmed({ id: 'r1', from: 'p_me', to: 'owner', type: 'parent_of' }),
      confirmed({ id: 'r2', from: 'p_me', to: 'p_lan', type: 'parent_of' })
    ]
  };
}

// ---- previewLine ----

test('previewLine: elder (bố mẹ anh) lễ phép, có "ạ", giới thiệu bạn gái ảo của anh Minh', async () => {
  const { previewLine } = await view();
  const p = person({ frame: 'elder', address: { self: 'cháu', other: 'bác', stage: 0 } });
  assert.equal(previewLine(p, 'Minh'), 'Dạ, cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh ạ.');
});

test('previewLine: younger (em anh) như chị lớn, không "Dạ"', async () => {
  const { previewLine } = await view();
  const p = person({ frame: 'younger', address: { self: 'chị', other: 'em', stage: 0 } });
  assert.equal(previewLine(p, 'Minh'), 'Chào em nhé, chị là Lym, bạn gái ảo của anh Minh nè.');
});

test('previewLine: friend lễ phép vừa', async () => {
  const { previewLine } = await view();
  const p = person({ frame: 'friend', address: { self: 'em', other: 'anh', stage: 0 } });
  assert.equal(previewLine(p, 'Minh'), 'Dạ, em chào anh ạ, em là Lym, bạn gái ảo của anh Minh.');
});

test('previewLine: tên anh trống thì nói "anh ấy"; tên Lym đổi được', async () => {
  const { previewLine } = await view();
  const p = person({ frame: 'elder', address: { self: 'cháu', other: 'bác', stage: 0 } });
  assert.equal(previewLine(p, ''), 'Dạ, cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh ấy ạ.');
  assert.equal(previewLine(p, '  ', 'Mai'), 'Dạ, cháu chào bác ạ, cháu là Mai, bạn gái ảo của anh ấy ạ.');
});

test('previewLine: dùng cặp con–mẹ khi đã ở giai đoạn 2', async () => {
  const { previewLine } = await view();
  // Stage lives per character in states[charId] (the field main.setStage writes).
  const p = person({ frame: 'elder', address: { self: 'cháu', other: 'bác', upgrade: { self: 'con', other: 'mẹ' } }, states: { c1: { stage: 2 } } });
  assert.equal(previewLine(p, 'Minh', 'Lym', 'c1'), 'Dạ, con chào mẹ ạ, con là Lym, bạn gái ảo của anh Minh ạ.');
});

// ---- audienceBadge ----

test('audienceBadge: ba mức, "(Lym chọn)" khi audienceBy lym, thiếu thì kín', async () => {
  const { audienceBadge } = await view();
  assert.deepEqual(audienceBadge({ audience: 'owner' }), { text: 'Chỉ anh', byLym: false });
  assert.deepEqual(audienceBadge({ audience: 'family', audienceBy: 'lym' }), { text: 'Người nhà', byLym: true });
  assert.deepEqual(audienceBadge({ audience: 'anyone', audienceBy: 'owner' }), { text: 'Ai cũng được', byLym: false });
  assert.deepEqual(audienceBadge({}), { text: 'Chỉ anh', byLym: false });
  assert.deepEqual(audienceBadge({ audience: 'weird' }), { text: 'Chỉ anh', byLym: false });
});

test('needsOpenConfirm: chỉ hỏi khi mở một mẩu đang "Chỉ anh"', async () => {
  const { needsOpenConfirm } = await view();
  assert.equal(needsOpenConfirm({ audience: 'owner' }, 'family'), true);
  assert.equal(needsOpenConfirm({}, 'anyone'), true);
  assert.equal(needsOpenConfirm({ audience: 'owner' }, 'owner'), false);
  assert.equal(needsOpenConfirm({ audience: 'family' }, 'anyone'), false);
  assert.equal(needsOpenConfirm({ audience: 'family' }, 'owner'), false);
});

// ---- "Là X của Y" → base edge ----

test('"Là mẹ của anh" → cạnh parent_of tới owner', async () => {
  const { relationEdgeFor } = await view();
  const doc = { owner: { name: 'Minh' }, people: [{ id: 'p_a' }], relations: [] };
  assert.deepEqual(relationEdgeFor(doc, 'p_a', 'mẹ', 'owner'), {
    from: 'p_a', to: 'owner', type: 'parent_of', kind: 'bio', source: 'owner_set', confidence: 'confirmed'
  });
});

test('con, vợ/chồng, bạn, đồng nghiệp ra đúng cạnh gốc', async () => {
  const { relationEdgeFor } = await view();
  const doc = { owner: {}, people: [{ id: 'p_a' }], relations: [] };
  const base = { source: 'owner_set', confidence: 'confirmed' };
  assert.deepEqual(relationEdgeFor(doc, 'p_a', 'con', 'owner'), { from: 'owner', to: 'p_a', type: 'parent_of', kind: 'bio', ...base });
  assert.deepEqual(relationEdgeFor(doc, 'p_a', 'vợ', 'owner'), { from: 'p_a', to: 'owner', type: 'spouse_of', ...base });
  assert.deepEqual(relationEdgeFor(doc, 'p_a', 'bạn', 'owner'), { from: 'p_a', to: 'owner', type: 'friend_of', ...base });
  assert.deepEqual(relationEdgeFor(doc, 'p_a', 'đồng nghiệp', 'owner'), { from: 'p_a', to: 'owner', type: 'colleague_of', ...base });
});

test('anh/chị/em không có cha mẹ chung → sibling_of có thứ tự', async () => {
  const { relationEdgeFor } = await view();
  const doc = { owner: {}, people: [{ id: 'p_a' }], relations: [] };
  assert.equal(relationEdgeFor(doc, 'p_a', 'chị', 'owner').order, 'from_older');
  assert.deepEqual(relationEdgeFor(doc, 'p_a', 'em', 'owner'), {
    from: 'p_a', to: 'owner', type: 'sibling_of', order: 'from_younger', source: 'owner_set', confidence: 'confirmed'
  });
});

test('"Là em của anh" khi đã có mẹ chung (thứ tự đã rõ) → không tạo cạnh thừa, khớp kinGraph.pathBetween', async () => {
  const { relationEdgeFor, existingSiblingStep } = await view();
  const doc = familyDoc({ ownerYear: 1995, lanYear: 2001 });
  assert.deepEqual(kg.pathBetween(doc, 'owner', 'p_lan'), ['sibling:younger']);
  assert.equal(existingSiblingStep(doc, 'owner', 'p_lan'), 'sibling:younger');
  assert.equal(relationEdgeFor(doc, 'p_lan', 'em', 'owner'), null);
  // An explicit sibling edge already saying the same thing is not added twice either.
  const d2 = { owner: {}, people: [{ id: 'p_a' }], relations: [confirmed({ id: 's', from: 'p_a', to: 'owner', type: 'sibling_of', order: 'from_younger' })] };
  assert.deepEqual(kg.pathBetween(d2, 'owner', 'p_a'), ['sibling:younger']);
  assert.equal(relationEdgeFor(d2, 'p_a', 'em', 'owner'), null);
});

test('mẹ chung nhưng chưa biết ai lớn hơn → existingSiblingStep giống pathBetween, cạnh chỉ để ghi thứ tự', async () => {
  const { relationEdgeFor, existingSiblingStep } = await view();
  const doc = familyDoc();
  assert.deepEqual(kg.pathBetween(doc, 'owner', 'p_lan'), ['sibling']);
  assert.equal(existingSiblingStep(doc, 'owner', 'p_lan'), 'sibling');
  const e = relationEdgeFor(doc, 'p_lan', 'em', 'owner');
  assert.equal(e.type, 'sibling_of');
  assert.equal(e.order, 'from_younger');
  // With that edge kinGraph reads the order and Lym calls Lan "em".
  const after = { ...doc, people: doc.people, relations: [...doc.relations, confirmed({ id: 'n', ...e })] };
  assert.equal(kg.suggestAddress(after, 'p_lan').other, 'em');
  assert.equal(existingSiblingStep(doc, 'owner', 'p_bo'), null);
  assert.equal(kg.pathBetween(doc, 'owner', 'p_bo'), null);
});

test('chú/bác/cô… thiếu người ở giữa → cạnh other có nhãn và gợi ý thêm bố mẹ', async () => {
  const { relationEdgeFor, relationNote } = await view();
  const doc = { owner: {}, people: [{ id: 'p_a' }], relations: [] };
  const e = relationEdgeFor(doc, 'p_a', 'chú', 'owner');
  assert.deepEqual(e, {
    from: 'p_a', to: 'owner', type: 'other', label: 'chú', source: 'owner_set', confidence: 'confirmed'
  });
  assert.match(relationNote(doc, 'p_a', 'chú', 'owner'), /bố/);
  assert.equal(relationNote(doc, 'p_a', 'mẹ', 'owner'), '');
  // The labelled edge gives the 20.2 address through kinGraph (auto, follows the graph).
  const after = { ...doc, relations: [confirmed({ id: 'o', ...e })] };
  assert.deepEqual(kg.suggestAddress(after, 'p_a'), { frame: 'elder', self: 'cháu', other: 'chú' });
});

function twoParentsDoc() {
  return {
    owner: { name: 'Minh', gender: 'm' },
    people: [{ id: 'p_bo', gender: 'm' }, { id: 'p_me', gender: 'f' }, { id: 'p_bac', gender: 'f' }],
    relations: [
      confirmed({ id: 'r1', from: 'p_bo', to: 'owner', type: 'parent_of' }),
      confirmed({ id: 'r2', from: 'p_me', to: 'owner', type: 'parent_of' })
    ]
  };
}

test('"Là bác của anh" khi đã có cả bố lẫn mẹ → hỏi bên nội hay ngoại, không bảo thêm bố mẹ', async () => {
  const { relationEdgeFor, relationNote, needsSide } = await view();
  const doc = twoParentsDoc();
  assert.equal(needsSide(doc, 'p_bac', 'bác', 'owner'), true);
  assert.equal(needsSide(doc, 'p_bac', 'chú', 'owner'), false);
  assert.equal(needsSide({ owner: {}, people: [{ id: 'p_bac' }], relations: [] }, 'p_bac', 'bác', 'owner'), false);
  assert.equal(relationEdgeFor(doc, 'p_bac', 'bác', 'owner'), null);
  const note = relationNote(doc, 'p_bac', 'bác', 'owner');
  assert.match(note, /bên nội hay bên ngoại/);
  assert.doesNotMatch(note, /Thêm/);
  const noi = relationEdgeFor(doc, 'p_bac', 'bác', 'owner', 'nội');
  assert.deepEqual(noi, { from: 'p_bac', to: 'p_bo', type: 'sibling_of', order: 'from_older', source: 'owner_set', confidence: 'confirmed' });
  const ngoai = relationEdgeFor(doc, 'p_bac', 'bác', 'owner', 'ngoại');
  assert.equal(ngoai.to, 'p_me');
  assert.equal(relationNote(doc, 'p_bac', 'bác', 'owner', 'ngoại'), '');
  const after = { ...doc, relations: [...doc.relations, confirmed({ id: 'n', ...ngoai })] };
  assert.equal(kg.relationOf(after, 'p_bac', 'owner').vi, 'bác');
});

test('chú khi có bố mẹ nhưng chưa đặt giới tính cho bố → bảo đặt giới tính, không bảo thêm người', async () => {
  const { relationEdgeFor, relationNote } = await view();
  const doc = twoParentsDoc();
  doc.people[0].gender = '';
  doc.people[1].gender = '';
  assert.equal(relationEdgeFor(doc, 'p_bac', 'chú', 'owner').type, 'other');
  const note = relationNote(doc, 'p_bac', 'chú', 'owner');
  assert.match(note, /giới tính/);
  assert.doesNotMatch(note, /Thêm bố/);
});

test('chú khi đã có bố anh trong danh sách → em trai của bố (kinGraph suy ra chú)', async () => {
  const { relationEdgeFor } = await view();
  const doc = {
    owner: { name: 'Minh', gender: 'm' },
    people: [{ id: 'p_bo', gender: 'm' }, { id: 'p_chu', gender: 'm' }],
    relations: [confirmed({ id: 'r1', from: 'p_bo', to: 'owner', type: 'parent_of' })]
  };
  const e = relationEdgeFor(doc, 'p_chu', 'chú', 'owner');
  assert.deepEqual(e, { from: 'p_chu', to: 'p_bo', type: 'sibling_of', order: 'from_younger', source: 'owner_set', confidence: 'confirmed' });
  const after = { ...doc, relations: [...doc.relations, confirmed({ id: 'n', ...e })] };
  assert.equal(kg.relationOf(after, 'p_chu', 'owner').vi, 'chú');
});

test('choiceGender cho giới tính đi kèm lựa chọn', async () => {
  const { choiceGender, RELATION_CHOICES } = await view();
  assert.equal(choiceGender('mẹ'), 'f');
  assert.equal(choiceGender('bố'), 'm');
  assert.equal(choiceGender('em'), '');
  for (const c of ['mẹ', 'bố', 'ông', 'bà', 'vợ', 'chồng', 'anh', 'chị', 'em', 'con', 'cháu', 'chú', 'bác', 'cô', 'dì', 'cậu', 'thím', 'mợ', 'dượng', 'bạn', 'đồng nghiệp']) {
    assert.ok(RELATION_CHOICES.includes(c), c);
  }
});

// ---- lines shown in the card ----

test('edgeText: cạnh gốc đọc từ phía người trong thẻ', async () => {
  const { edgeText } = await view();
  const doc = familyDoc();
  doc.people.push({ id: 'p_x', displayName: 'Hùng', gender: 'm' });
  assert.equal(edgeText(doc.relations[0], 'p_me', doc), 'Là mẹ của anh');
  assert.equal(edgeText(doc.relations[1], 'p_lan', doc), 'Là con của mẹ anh');
  assert.equal(edgeText({ from: 'p_x', to: 'owner', type: 'sibling_of', order: 'from_older' }, 'p_x', doc), 'Là anh của anh');
  assert.equal(edgeText({ from: 'p_x', to: 'owner', type: 'sibling_of', order: 'from_older' }, 'owner', doc), 'Là em của Hùng');
  assert.equal(edgeText({ from: 'p_x', to: 'owner', type: 'other', label: 'chú' }, 'p_x', doc), 'Là chú của anh');
  assert.equal(edgeText({ from: 'p_x', to: 'p_me', type: 'spouse_of' }, 'p_x', doc), 'Là chồng của mẹ anh');
});

test('derivedLines: quan hệ suy ra để soát', async () => {
  const { derivedLines } = await view();
  const doc = familyDoc();
  const lan = { id: 'p_lan', derived: [{ to: 'owner', vi: 'chị/em' }, { to: 'p_me', vi: 'con gái' }] };
  assert.deepEqual(derivedLines(lan, doc), ['Là chị/em của anh', 'Là con gái của mẹ anh']);
  assert.deepEqual(derivedLines({ id: 'p_x' }, doc), []);
});

// ---- 2.3l: compact card in the family-tree drawer ----

test('cardPlan: drawer card hides the "Là … của …" row for people in the tree', async () => {
  const { cardPlan } = await view();
  assert.deepEqual(cardPlan({ compact: false }), { linkChoices: 'all', foldAddress: false, suggestNote: true });
  assert.deepEqual(cardPlan({ compact: true, inTree: true }), { linkChoices: 'none', foldAddress: true, suggestNote: false });
  // not in the tree (friend, or not linked yet): only bạn / đồng nghiệp here,
  // family goes through the "+" buttons on the tree
  assert.deepEqual(cardPlan({ compact: true, inTree: false }), { linkChoices: 'social', foldAddress: true, suggestNote: false });
});

test('SOCIAL_CHOICES are the non-family relations', async () => {
  const { SOCIAL_CHOICES, RELATION_CHOICES } = await view();
  assert.deepEqual(SOCIAL_CHOICES, ['bạn', 'đồng nghiệp']);
  assert.ok(SOCIAL_CHOICES.every((c) => RELATION_CHOICES.includes(c)));
});

test('addressSummary: one line for how Lym talks to them', async () => {
  const { addressSummary } = await view();
  assert.equal(addressSummary(person({ frame: 'elder', address: { self: 'cháu', other: 'dì', stage: 0 } })), 'Lym xưng "cháu", gọi "dì" · Người lớn (bố mẹ, ông bà, cô chú…)');
  assert.equal(addressSummary(person({ frame: 'elder', addressSetBy: 'owner', address: { self: 'con', other: 'mẹ', stage: 0 } })), 'Lym xưng "con", gọi "mẹ" · Người lớn (bố mẹ, ông bà, cô chú…) · anh tự đặt');
  assert.equal(addressSummary({}), 'Lym xưng "em", gọi "anh" · Người lạ');
});
