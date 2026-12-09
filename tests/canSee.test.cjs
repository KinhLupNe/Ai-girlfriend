const test = require('node:test');
const assert = require('node:assert/strict');
const { canSee, canSeeAll } = require('../electron/services/audienceGate.cjs');

const fact = (over = {}) => ({
  id: 'f1', text: 'chuyện gì đó', about: 'owner', saidBy: 'owner', knownBy: ['owner'],
  audience: 'owner', sensitivity: 'high', heardIn: 'chat', ...over
});

const OWNER = { id: 'owner', frame: 'partner' };
const ME = { id: 'p_me', frame: 'elder' };
const ANH = { id: 'p_anh', frame: 'senior' };
const LAN = { id: 'p_lan', frame: 'younger' };
const HUNG = { id: 'p_hung', frame: 'friend' };
const LA = { id: null, frame: 'stranger' };

// Truth table, design 8.3 (with §24: audience may be family/anyone, high still blocks).
const CASES = [
  // [label, fact fields, listener, expected]
  ['anh thấy fact kín nhất', { audience: 'owner', sensitivity: 'high' }, OWNER, true],
  ['anh thấy fact anyone', { audience: 'anyone', sensitivity: 'normal' }, OWNER, true],
  ['elder: owner/normal → không', { audience: 'owner', sensitivity: 'normal' }, ME, false],
  ['elder: owner/high → không', { audience: 'owner', sensitivity: 'high' }, ME, false],
  ['elder: family/normal → thấy', { audience: 'family', sensitivity: 'normal' }, ME, true],
  ['elder: family/high → không', { audience: 'family', sensitivity: 'high' }, ME, false],
  ['elder: anyone/normal → thấy', { audience: 'anyone', sensitivity: 'normal' }, ME, true],
  ['elder: anyone/high → không', { audience: 'anyone', sensitivity: 'high' }, ME, false],
  ['senior: family/normal → thấy', { audience: 'family', sensitivity: 'normal' }, ANH, true],
  ['younger: family/normal → thấy', { audience: 'family', sensitivity: 'normal' }, LAN, true],
  ['younger: owner/normal → không', { audience: 'owner', sensitivity: 'normal' }, LAN, false],
  ['friend: family/normal → không', { audience: 'family', sensitivity: 'normal' }, HUNG, false],
  ['friend: anyone/normal → thấy', { audience: 'anyone', sensitivity: 'normal' }, HUNG, true],
  ['friend: anyone/high → không', { audience: 'anyone', sensitivity: 'high' }, HUNG, false],
  ['stranger: family/normal → không', { audience: 'family', sensitivity: 'normal' }, LA, false],
  ['stranger: anyone/normal → thấy', { audience: 'anyone', sensitivity: 'normal' }, LA, true],
  ['stranger: owner/high → không', { audience: 'owner', sensitivity: 'high' }, LA, false],
  ['knownBy có người nghe → thấy dù kín', { audience: 'owner', sensitivity: 'high', knownBy: ['owner', 'p_me'] }, ME, true],
  ['knownBy người khác → không', { audience: 'owner', sensitivity: 'high', knownBy: ['owner', 'p_lan'] }, ME, false],
  ['saidBy người nghe → thấy dù kín', { audience: 'owner', sensitivity: 'high', saidBy: 'p_hung' }, HUNG, true],
  ['friend knownBy → thấy', { audience: 'owner', sensitivity: 'high', knownBy: ['p_hung'] }, HUNG, true],
  ['about người nghe nhưng anh kể riêng → không', { audience: 'owner', sensitivity: 'high', about: 'p_me' }, ME, false],
  ['người lạ không khớp knownBy null', { audience: 'owner', sensitivity: 'high', knownBy: [null, 'owner'] }, LA, false],
  ['khung lạ → coi như stranger', { audience: 'family', sensitivity: 'normal' }, { id: 'p_x', frame: 'xyz' }, false],
  ['khách mang khung partner không thấy hết', { audience: 'family', sensitivity: 'normal' }, { id: 'p_x', frame: 'partner' }, false],
  ['khách mang khung partner vẫn thấy anyone', { audience: 'anyone', sensitivity: 'normal' }, { id: 'p_x', frame: 'partner' }, true]
];

for (const [label, over, listener, expected] of CASES) {
  test(`canSee: ${label}`, () => {
    assert.equal(canSee(fact(over), listener), expected);
  });
}

test('canSee: fact cũ thiếu trường thì kín (mặc định owner/high)', () => {
  const old = { id: 'f_old', text: 'chuyện cũ' };
  assert.equal(canSee(old, ME), false);
  assert.equal(canSee(old, HUNG), false);
  assert.equal(canSee(old, OWNER), true);
});

test('canSee: giá trị lạ rơi về phía kín', () => {
  assert.equal(canSee(fact({ audience: 'everyone', sensitivity: 'normal' }), ME), false);
  assert.equal(canSee(fact({ audience: 'family', sensitivity: 'low' }), ME), false);
  assert.equal(canSee(fact({ audience: 'family', sensitivity: 'normal', knownBy: 'p_me' }), HUNG), false);
});

test('canSee: đầu vào hỏng không ném lỗi, trả false', () => {
  assert.equal(canSee(null, ME), false);
  assert.equal(canSee(fact({ audience: 'anyone', sensitivity: 'normal' }), null), false);
  assert.equal(canSee(fact({ audience: 'anyone', sensitivity: 'normal' }), {}), true);
});

test('canSeeAll: nhiều người có mặt, phải mọi người cùng thấy', () => {
  const fam = fact({ audience: 'family', sensitivity: 'normal' });
  assert.equal(canSeeAll(fam, [ME, LAN]), true);
  assert.equal(canSeeAll(fam, [ME, HUNG]), false);
  const known = fact({ knownBy: ['owner', 'p_me'] });
  assert.equal(canSeeAll(known, [ME]), true);
  assert.equal(canSeeAll(known, [ME, LAN]), false);
  const both = fact({ knownBy: ['owner', 'p_me', 'p_lan'] });
  assert.equal(canSeeAll(both, [ME, LAN]), true);
  const any = fact({ audience: 'anyone', sensitivity: 'normal' });
  assert.equal(canSeeAll(any, [ME, HUNG, LA]), true);
});

test('canSeeAll: danh sách rỗng là kín', () => {
  assert.equal(canSeeAll(fact({ audience: 'anyone', sensitivity: 'normal' }), []), false);
  assert.equal(canSeeAll(fact({ audience: 'anyone', sensitivity: 'normal' }), null), false);
});
