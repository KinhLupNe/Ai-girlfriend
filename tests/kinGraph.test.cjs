const test = require('node:test');
const assert = require('node:assert/strict');
const kg = require('../electron/services/kinGraph.cjs');

const doc = () => ({ owner: { name: 'Minh', birthYear: 1998 }, people: [
  { id: 'p_me', gender: 'f' }, { id: 'p_bo', gender: 'm' }, { id: 'p_lan', gender: 'f', birthYear: 2003 },
  { id: 'p_chu', gender: 'm' }, { id: 'p_hung', gender: 'm' }, { id: 'p_ba', gender: 'f' } ],
  relations: [
    { from: 'p_me', to: 'owner', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_bo', to: 'owner', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_me', to: 'p_lan', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_bo', to: 'p_lan', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_me', to: 'p_bo', type: 'spouse_of', confidence: 'confirmed' },
    { from: 'p_ba', to: 'p_bo', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_chu', to: 'p_bo', type: 'sibling_of', order: 'from_younger', confidence: 'confirmed' },
    { from: 'p_hung', to: 'owner', type: 'friend_of', confidence: 'confirmed' } ] });

const addPerson = (d, p) => d.people.push(p);
const addEdge = (d, e) => d.relations.push({ confidence: 'confirmed', ...e });

test('quan hệ với anh: mẹ, em gái, bà nội, chú, bạn', () => {
  assert.equal(kg.relationOf(doc(), 'p_me', 'owner').vi, 'mẹ');
  assert.equal(kg.relationOf(doc(), 'p_lan', 'owner').vi, 'em gái'); // cùng cha mẹ, Lan sinh 2003, anh 1998
  assert.equal(kg.relationOf(doc(), 'p_ba', 'owner').vi, 'bà nội');
  assert.equal(kg.relationOf(doc(), 'p_chu', 'owner').vi, 'chú');
  assert.equal(kg.relationOf(doc(), 'p_hung', 'owner').vi, 'bạn');
});

test('relationOf trả key, thế hệ, bên nội/ngoại', () => {
  assert.deepEqual(kg.relationOf(doc(), 'p_ba', 'owner'),
    { key: 'paternal_grandmother', vi: 'bà nội', generation: 2, side: 'nội' });
  assert.equal(kg.relationOf(doc(), 'p_me', 'owner').generation, 1);
  assert.equal(kg.relationOf(doc(), 'owner', 'p_me').vi, 'con trai');
  assert.equal(kg.relationOf(doc(), 'p_me', 'p_me'), null);
});

test('gợi ý xưng hô theo bảng anh duyệt', () => {
  assert.deepEqual(kg.suggestAddress(doc(), 'p_me'), { frame: 'elder', self: 'cháu', other: 'bác' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_ba'), { frame: 'elder', self: 'cháu', other: 'bà' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_chu'), { frame: 'elder', self: 'cháu', other: 'chú' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_lan'), { frame: 'younger', self: 'chị', other: 'em' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_hung'), { frame: 'friend', self: 'em', other: 'anh' });
});

test('nhắc người thứ ba theo vai người nghe (Q11)', () => {
  assert.equal(kg.referTerm(doc(), 'p_lan', 'p_me', 'Minh'), 'mẹ em');
  assert.equal(kg.referTerm(doc(), 'p_me', 'owner', 'Minh'), 'anh Minh');
  assert.equal(kg.referTerm(doc(), 'p_me', 'p_bo', 'Minh'), 'bác trai');
});

test('cạnh tentative không dùng để xưng hô; từ chối vòng lặp và cha mẹ thứ ba', () => {
  const d = doc(); d.relations.push({ from: 'p_hung', to: 'owner', type: 'sibling_of', confidence: 'tentative' });
  assert.equal(kg.suggestAddress(d, 'p_hung').frame, 'friend');
  assert.equal(kg.validateEdge(doc(), { from: 'owner', to: 'p_me', type: 'parent_of' }).reason, 'ancestor_cycle');
  assert.equal(kg.validateEdge(doc(), { from: 'p_chu', to: 'owner', type: 'parent_of', kind: 'bio' }).reason, 'third_bio_parent');
});

test('validateEdge: tự nối, nút lạ, cạnh hợp lệ', () => {
  assert.equal(kg.validateEdge(doc(), { from: 'p_me', to: 'p_me', type: 'spouse_of' }).reason, 'self_loop');
  assert.equal(kg.validateEdge(doc(), { from: 'p_x', to: 'owner', type: 'friend_of' }).reason, 'unknown_node');
  assert.deepEqual(kg.validateEdge(doc(), { from: 'p_ba', to: 'p_chu', type: 'parent_of', kind: 'bio' }), { ok: true });
  // a step parent is not a third bio parent
  assert.equal(kg.validateEdge(doc(), { from: 'p_chu', to: 'owner', type: 'parent_of', kind: 'step' }).ok, true);
});

test('vai trước tuổi: con của bác là anh/chị họ dù nhỏ tuổi hơn', () => {
  const d = doc();
  addPerson(d, { id: 'p_bac', gender: 'm' });
  addPerson(d, { id: 'p_tuan', gender: 'm', birthYear: 2005 });
  addEdge(d, { from: 'p_bac', to: 'p_bo', type: 'sibling_of', order: 'from_older' });
  addEdge(d, { from: 'p_bac', to: 'p_tuan', type: 'parent_of', kind: 'bio' });
  assert.equal(kg.relationOf(d, 'p_tuan', 'owner').vi, 'anh họ');
  assert.deepEqual(kg.suggestAddress(d, 'p_tuan'), { frame: 'senior', self: 'em', other: 'anh' });
  assert.equal(kg.relationOf(d, 'p_bac', 'owner').vi, 'bác');
});

test('anh chị em ruột không rõ thứ tự thì tên trung tính', () => {
  const d = doc();
  addPerson(d, { id: 'p_x', gender: 'm' }); // no birthYear
  addEdge(d, { from: 'p_me', to: 'p_x', type: 'parent_of', kind: 'bio' });
  assert.equal(kg.relationOf(d, 'p_x', 'owner').vi, 'anh/em');
  // explicit order on a sibling edge wins over birth years
  addEdge(d, { from: 'p_lan', to: 'owner', type: 'sibling_of', order: 'from_older' });
  assert.equal(kg.relationOf(d, 'p_lan', 'owner').vi, 'chị');
});

test('bảng luật: ngoại, cậu/dì, thím/mợ/dượng, rể/dâu, cháu', () => {
  const d = doc();
  addPerson(d, { id: 'p_bangoai', gender: 'f' });
  addPerson(d, { id: 'p_cau', gender: 'm' });
  addPerson(d, { id: 'p_mo', gender: 'f' });
  addPerson(d, { id: 'p_di', gender: 'f' });
  addPerson(d, { id: 'p_duong', gender: 'm' });
  addPerson(d, { id: 'p_thim', gender: 'f' });
  addPerson(d, { id: 'p_rele', gender: 'm' });
  addPerson(d, { id: 'p_con', gender: 'f' });
  addPerson(d, { id: 'p_chau', gender: 'm' });
  addEdge(d, { from: 'p_bangoai', to: 'p_me', type: 'parent_of', kind: 'bio' });
  addEdge(d, { from: 'p_cau', to: 'p_me', type: 'sibling_of', order: 'from_younger' });
  addEdge(d, { from: 'p_cau', to: 'p_mo', type: 'spouse_of' });
  addEdge(d, { from: 'p_di', to: 'p_me', type: 'sibling_of', order: 'from_younger' });
  addEdge(d, { from: 'p_di', to: 'p_duong', type: 'spouse_of' });
  addEdge(d, { from: 'p_chu', to: 'p_thim', type: 'spouse_of' });
  addEdge(d, { from: 'p_lan', to: 'p_rele', type: 'spouse_of' });
  addEdge(d, { from: 'owner', to: 'p_con', type: 'parent_of', kind: 'bio' });
  addEdge(d, { from: 'p_lan', to: 'p_chau', type: 'parent_of', kind: 'bio' });
  const vi = (id) => kg.relationOf(d, id, 'owner').vi;
  assert.equal(vi('p_bangoai'), 'bà ngoại');
  assert.equal(vi('p_cau'), 'cậu');
  assert.equal(vi('p_mo'), 'mợ');
  assert.equal(vi('p_di'), 'dì');
  assert.equal(vi('p_duong'), 'dượng');
  assert.equal(vi('p_thim'), 'thím');
  assert.equal(vi('p_rele'), 'em rể');
  assert.equal(vi('p_con'), 'con gái');
  assert.equal(vi('p_chau'), 'cháu trai');
  assert.equal(kg.relationOf(d, 'p_cau', 'owner').side, 'ngoại');
  assert.deepEqual(kg.suggestAddress(d, 'p_mo'), { frame: 'elder', self: 'cháu', other: 'mợ' });
  assert.deepEqual(kg.suggestAddress(d, 'p_rele'), { frame: 'younger', self: 'chị', other: 'em' });
  assert.deepEqual(kg.suggestAddress(d, 'p_con'), { frame: 'younger', self: 'cô', other: 'con' });
  // change of viewpoint: the owner's mother seen from the owner's child
  assert.equal(kg.relationOf(d, 'p_me', 'p_con').vi, 'bà nội');
});

test('ngoài bảng luật thì "họ hàng"; không có đường thì stranger', () => {
  const d = doc();
  addPerson(d, { id: 'p_la', gender: 'f' });
  addPerson(d, { id: 'p_xa2', gender: 'm' });
  addEdge(d, { from: 'p_ba', to: 'p_xa2', type: 'sibling_of', order: 'from_older' });
  addPerson(d, { id: 'p_xa3', gender: 'm' });
  addEdge(d, { from: 'p_xa2', to: 'p_xa3', type: 'parent_of', kind: 'bio' });
  // owner > bo > ba > xa2 > xa3 = parent, parent, sibling, child: 4 steps, outside the table
  assert.equal(kg.relationOf(d, 'p_xa3', 'owner').vi, 'họ hàng');
  assert.equal(kg.relationOf(d, 'p_la', 'owner'), null);
  assert.deepEqual(kg.suggestAddress(d, 'p_la'), { frame: 'stranger', self: 'em', other: 'chị' });
});

test('pathBetween: chuỗi bước ngắn nhất, quá số bước thì null', () => {
  assert.deepEqual(kg.pathBetween(doc(), 'owner', 'p_ba'), ['parent', 'parent']);
  assert.deepEqual(kg.pathBetween(doc(), 'owner', 'p_lan'), ['sibling:younger']);
  assert.deepEqual(kg.pathBetween(doc(), 'owner', 'p_chu'), ['parent', 'sibling:younger']);
  assert.deepEqual(kg.pathBetween(doc(), 'owner', 'p_hung'), ['friend']);
  assert.equal(kg.pathBetween(doc(), 'owner', 'p_ba', 1), null);
  assert.deepEqual(kg.pathBetween(doc(), 'owner', 'owner'), []);
});

test('cạnh có until (ly hôn) vẫn suy ra cha mẹ nhưng describeFor ghi "đã ly hôn"', () => {
  const d = doc();
  d.relations.find((r) => r.type === 'spouse_of').until = '2020';
  assert.equal(kg.relationOf(d, 'p_me', 'owner').vi, 'mẹ');
  const lines = kg.describeFor(d, 'p_me');
  assert.ok(lines.some((s) => s.includes('đã ly hôn')), lines.join('\n'));
  assert.ok(!lines.some((s) => s.includes('là vợ của')), lines.join('\n'));
});

test('người đã mất có dòng ranh giới', () => {
  const d = doc();
  d.people.find((p) => p.id === 'p_bo').deceased = true;
  const lines = kg.describeFor(d, 'p_me');
  assert.ok(lines.some((s) => s.includes('đã mất')), lines.join('\n'));
});

test('describeFor: câu tiếng Việt, tối đa max dòng, bỏ qua cạnh tentative', () => {
  const lines = kg.describeFor(doc(), 'p_me');
  assert.equal(lines[0], 'Bác là mẹ của anh Minh.');
  assert.ok(lines.includes('Bác là mẹ của em (em gái anh Minh).'), lines.join('\n'));
  assert.ok(lines.length <= 5);
  assert.equal(kg.describeFor(doc(), 'p_me', 2).length, 2);
  const d = doc();
  d.relations.push({ from: 'p_hung', to: 'p_me', type: 'parent_of', confidence: 'tentative' });
  assert.ok(!kg.describeFor(d, 'p_hung').some((s) => s.includes('con')));
});

test('derivedRelations: quan hệ suy ra của một người với anh và người khác, bỏ "người quen", "họ hàng" mơ hồ', () => {
  const list = kg.derivedRelations(doc(), 'p_lan');
  assert.deepEqual(list[0], { to: 'owner', vi: 'em gái' });
  assert.ok(list.some((r) => r.to === 'p_me' && r.vi === 'con gái'), JSON.stringify(list));
  assert.ok(list.some((r) => r.to === 'p_ba' && r.vi === 'cháu nội'), JSON.stringify(list));
  assert.ok(!list.some((r) => r.to === 'p_hung'), JSON.stringify(list));
  assert.deepEqual(kg.derivedRelations(doc(), 'p_khong_co'), []);
  assert.equal(kg.derivedRelations(doc(), 'p_lan', 2).length, 2);
  const d = doc();
  d.relations = d.relations.filter((r) => r.type !== 'spouse_of');
  assert.ok(!kg.derivedRelations(d, 'p_me').some((r) => r.to === 'p_bo'), 'hai người chỉ chung con: không ghi "họ hàng"');
});
