// Final review I2: once the guest's invite is allowed ("gọi mẹ đi con"), the next
// turns really use the con–mẹ pair: in the prompt, in the reply guard, in the preview.
const test = require('node:test');
const assert = require('node:assert/strict');
const { addressOf } = require('../electron/services/audienceContext.cjs');
const { buildAudienceView } = require('../electron/services/audienceGate.cjs');
const { checkReply } = require('../electron/services/replyGuard.cjs');

const ADDR = { self: 'cháu', other: 'bác', upgrade: { self: 'con', other: 'mẹ' }, allowUpgradeOnInvite: true };
const listener = (stage, address = ADDR) => ({ id: 'p_me', frame: 'elder', address, state: stage == null ? null : { stage } });

test('I2: addressOf dùng cặp nâng (con–mẹ) khi state.stage là 2 và cặp nâng đủ hai vế', () => {
  assert.deepEqual(addressOf(listener(2), 'elder'), { self: 'con', other: 'mẹ' });
  assert.deepEqual(addressOf(listener(0), 'elder'), { self: 'cháu', other: 'bác' });
  assert.deepEqual(addressOf(listener(1), 'elder'), { self: 'cháu', other: 'bác' });
  assert.deepEqual(addressOf(listener(null), 'elder'), { self: 'cháu', other: 'bác' });
  // An incomplete upgrade pair is ignored.
  assert.deepEqual(addressOf(listener(2, { ...ADDR, upgrade: { self: 'con', other: '' } }), 'elder'), { self: 'cháu', other: 'bác' });
  assert.deepEqual(addressOf(listener(2, { ...ADDR, upgrade: null }), 'elder'), { self: 'cháu', other: 'bác' });
  // A record shown under another frame keeps the frame default, never the upgrade.
  assert.deepEqual(addressOf(listener(2), 'stranger'), addressOf({ id: 'x', frame: 'stranger' }, 'stranger'));
});

test('I2: người đã nâng ở nhân vật đang dùng → view có stage 2 → cặp con–mẹ; nhân vật khác thì chưa', () => {
  const people = {
    owner: { name: 'Minh' },
    people: [{ id: 'p_me', displayName: 'mẹ anh', frame: 'elder', address: ADDR, states: { c1: { stage: 2 } } }],
    relations: []
  };
  const audience = { mode: 'guest', personId: 'p_me', present: ['owner', 'p_me'], segmentStartTs: 0 };
  const memory = { facts: [], episodes: [], messages: [] };
  const v1 = buildAudienceView({ audience, people, memory, charId: 'c1' });
  assert.deepEqual(addressOf(v1.listener, 'elder'), { self: 'con', other: 'mẹ' });
  const v2 = buildAudienceView({ audience, people, memory, charId: 'c2' });
  assert.deepEqual(addressOf(v2.listener, 'elder'), { self: 'cháu', other: 'bác' });
});

test('I2: soát câu với cặp nâng và stage 2: "con chào mẹ ạ" không bị bắt lỗi xưng hô', () => {
  const codes = checkReply({
    reply: 'Dạ, con chào mẹ ạ.',
    mode: 'guest',
    person: listener(2),
    frame: 'elder',
    address: addressOf(listener(2), 'elder'),
    stage: 2
  });
  assert.deepEqual(codes.filter((c) => ['self_wrong', 'other_wrong', 'pair_mismatch'].includes(c)), []);
});

test('I2: xem trước trong Cài đặt đọc stage của nhân vật đang dùng', async () => {
  const { previewLine } = await import('../src/settings/peopleView.js');
  const p = {
    id: 'p_me', frame: 'elder', address: ADDR, states: { c1: { stage: 2 }, c2: { stage: 0 } },
    consent: { introAs: 'bạn gái ảo của anh {name}' }
  };
  assert.equal(previewLine(p, 'Minh', 'Lym', 'c1'), 'Dạ, con chào mẹ ạ, con là Lym, bạn gái ảo của anh Minh ạ.');
  assert.equal(previewLine(p, 'Minh', 'Lym', 'c2'), 'Dạ, cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh ạ.');
  assert.equal(previewLine(p, 'Minh', 'Lym'), 'Dạ, cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh ạ.');
});
