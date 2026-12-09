// Final review fix wave (2.2L): who is speaking and when private memory reopens.
// C1: the owner's own narration never locks a solo chat into guest mode.
// C2: after a guest's farewell only a confident owner line (or a typed one) unlocks.
// U1: a typed owner line after a farewell unlocks like a spoken one ("gõ cũng như nói").
const test = require('node:test');
const assert = require('node:assert/strict');
const { nextAudience, resolveTurnAudience } = require('../electron/services/audienceState.cjs');
const { guessSpeaker } = require('../electron/services/addresseeIntent.cjs');
const { normalizePeopleDoc } = require('../electron/services/peopleStore.cjs');

const MIN = 60 * 1000;
const T0 = 1_800_000_000_000;
const CFG = { audienceIdleMinutes: 10 };

const MOM = { id: 'p_me', displayName: 'Mẹ anh', aliases: ['mẹ anh', 'mẹ'], frame: 'elder', address: { self: 'cháu', other: 'bác' } };
const HUNG = { id: 'p_hung', displayName: 'Hùng', aliases: ['Hùng', 'anh Hùng'], frame: 'senior', address: { self: 'em', other: 'anh' } };
const EMPTY = normalizePeopleDoc({ owner: { name: 'Minh' }, people: [] });
const WITH_MOM = normalizePeopleDoc({ owner: { name: 'Minh' }, people: [MOM] });
const WITH_MOM_HUNG = normalizePeopleDoc({ owner: { name: 'Minh' }, people: [MOM, HUNG] });

const SOLO = {
  mode: 'solo', personId: null, present: ['owner'],
  since: T0, lastTurnAt: T0, segmentStartTs: T0, expectNext: null
};

// One chat turn the way main.audienceForTurn runs it: resolve, then apply the events.
function turn(state, text, inputSource, doc, at) {
  const res = resolveTurnAudience({ text, inputSource, state, doc, cfg: CFG, now: at });
  const next = res.events.reduce(
    (s, e) => nextAudience(s, e, { idleMs: 10 * MIN, ownerLikePresent: res.ownerLikePresent, now: at }),
    state
  );
  return { res, next };
}

// ---- C1: the owner talking alone stays solo ----

const OWNER_NARRATION = [
  'bác sĩ bảo anh nghỉ ngơi',
  'mẹ bảo anh về quê',
  'cô đơn quá em ạ',
  'chú ý nhé em',
  'ông chủ lại mắng anh',
  'bà xã ơi',
  'bố đi làm rồi',
  'mẹ nấu cơm ngon lắm',
  'cô giáo cũ của anh mới gọi'
];

for (const doc of [EMPTY, WITH_MOM]) {
  const label = doc.people.length ? 'có mẹ trong danh sách' : 'danh sách trống';
  for (const text of OWNER_NARRATION) {
    test(`C1: anh nói một mình "${text}" (${label}) → vẫn solo`, () => {
      const { res, next } = turn(SOLO, text, 'voice', doc, T0 + MIN);
      assert.equal(next.mode, 'solo', JSON.stringify(res.events));
      assert.equal(res.speaker, 'owner');
    });
  }
}

for (const text of ['cháu ăn cơm chưa', 'bác hỏi cháu cái này', 'con ăn gì chưa']) {
  test(`C1: "${text}" khi solo vẫn chuyển sang khách (chắc chắn)`, () => {
    for (const doc of [EMPTY, WITH_MOM]) {
      const { next } = turn(SOLO, text, 'voice', doc, T0 + MIN);
      assert.equal(next.mode, 'guest', text);
    }
  });
}

test('C1: guessSpeaker báo độ chắc: gọi Lym là cháu/con thì chắc, tự xưng mẹ/bố khi kể chuyện thì không', () => {
  assert.equal(guessSpeaker('cháu ăn cơm chưa', { present: [] }).confidence, 'high');
  assert.equal(guessSpeaker('con ăn gì chưa', { present: [] }).confidence, 'high');
  assert.equal(guessSpeaker('bác hỏi cái này nhé', { present: [] }).confidence, 'high');
  for (const text of OWNER_NARRATION) {
    const g = guessSpeaker(text, { present: [MOM] });
    assert.ok(g.who === 'owner' || g.who === 'unknown' || g.confidence === 'low', `${text} ${JSON.stringify(g)}`);
  }
});

test('C1: đang hạn chế thì giữ cách cũ (phía kín): "mẹ nấu cơm ngon lắm" vẫn là mẹ nói', () => {
  assert.equal(guessSpeaker('mẹ nấu cơm ngon lắm', { present: [MOM] }).who, 'p_me');
});

// ---- C2: after a farewell, an unknown voice line does not reopen memory ----

const guestMom = () => turn(SOLO, 'em chào mẹ anh đi', 'typed', WITH_MOM, T0).next;

test('C2: mẹ chào về rồi câu không rõ ai nói → vẫn shared, không mở trí nhớ riêng', () => {
  const bye = turn(guestMom(), 'thôi bác về đây', 'voice', WITH_MOM, T0 + 1000);
  assert.equal(bye.next.mode, 'shared');
  assert.equal(bye.next.expectNext, 'owner');
  const after = turn(bye.next, 'à quên, thằng Minh nó có nợ nần gì không', 'voice', WITH_MOM, T0 + 2000);
  assert.equal(after.next.mode, 'shared', JSON.stringify(after.res.events));
  const plain = turn(bye.next, 'trời mưa to quá', 'voice', WITH_MOM, T0 + 2000);
  assert.equal(plain.next.mode, 'shared', JSON.stringify(plain.res.events));
});

test('C2: câu nhắc anh ở ngôi thứ ba là của người khác', () => {
  const opts = { present: [MOM], ownerName: 'Minh' };
  for (const text of ['à quên, thằng Minh nó có nợ nần gì không', 'anh Minh dạo này thế nào', 'Minh đi đâu rồi',
    'nó đi làm chưa', 'anh ấy về chưa em ơi']) {
    assert.equal(guessSpeaker(text, opts).who === 'owner', false, text);
  }
  assert.equal(guessSpeaker('à quên, thằng Minh nó có nợ nần gì không', opts).who, 'guest');
  assert.equal(guessSpeaker('anh ấy về chưa em ơi', { present: [] }).who, 'guest');
});

test('C2: mẹ chào về rồi anh nói "anh về rồi em ơi" → solo khi không ai giống anh', () => {
  const bye = turn(guestMom(), 'thôi bác về đây', 'voice', WITH_MOM, T0 + 1000);
  const back = turn(bye.next, 'anh về rồi em ơi', 'voice', WITH_MOM, T0 + 2000);
  assert.equal(back.next.mode, 'solo');
});

// ---- U1: typed like spoken ----

test('U1: anh gõ sau khi khách chào về → solo', () => {
  const bye = turn(guestMom(), 'thôi bác về đây', 'voice', WITH_MOM, T0 + 1000);
  const typed = turn(bye.next, 'nãy anh kể dở chuyện đi Đà Lạt', 'typed', WITH_MOM, T0 + 2000);
  assert.ok(typed.res.events.some((e) => e.type === 'speaker' && e.who === 'owner' && e.typed === true), JSON.stringify(typed.res.events));
  assert.equal(typed.next.mode, 'solo');
  assert.equal(typed.res.speaker, 'owner');
});

test('U1: anh gõ khi khách chưa chào về (guest) → vẫn guest', () => {
  const typed = turn(guestMom(), 'nãy anh kể dở chuyện đi Đà Lạt', 'typed', WITH_MOM, T0 + 2000);
  assert.equal(typed.next.mode, 'guest');
});

test('U1: anh gõ sau khi khách chào về nhưng có người giống anh → shared', () => {
  let s = turn(SOLO, 'em chào mẹ anh đi', 'typed', WITH_MOM_HUNG, T0).next;
  s = turn(s, 'em chào anh Hùng đi', 'typed', WITH_MOM_HUNG, T0 + 500).next;
  assert.equal(s.mode, 'guest');
  const bye = turn(s, 'thôi anh về đây', 'voice', WITH_MOM_HUNG, T0 + 1000);
  // Whether or not the farewell is caught, a typed line cannot unlock while Hùng is present.
  const typed = turn(bye.next, 'nãy anh kể dở chuyện đi Đà Lạt', 'typed', WITH_MOM_HUNG, T0 + 2000);
  assert.notEqual(typed.next.mode, 'solo');
  // Directly on the state machine: farewell then typed owner with an owner-like person present.
  const f = nextAudience(guestMom(), { type: 'guest_farewell', at: T0 + 1000 }, { ownerLikePresent: true, now: T0 + 1000 });
  const t = nextAudience(f, { type: 'speaker', who: 'owner', typed: true, at: T0 + 2000 }, { ownerLikePresent: true, now: T0 + 2000 });
  assert.equal(t.mode, 'shared');
});

test('U1: sự kiện gõ của anh không mở khoá khi chưa có lời chào về (máy trạng thái)', () => {
  const g = guestMom();
  const t = nextAudience(g, { type: 'speaker', who: 'owner', typed: true, at: T0 + 2000 }, { ownerLikePresent: false, now: T0 + 2000 });
  assert.equal(t.mode, 'guest');
  const sh = nextAudience(g, { type: 'handback', at: T0 + 1500 }, { ownerLikePresent: false, now: T0 + 1500 });
  const t2 = nextAudience(sh, { type: 'speaker', who: 'owner', typed: true, at: T0 + 2000 }, { ownerLikePresent: false, now: T0 + 2000 });
  assert.equal(t2.mode, 'shared');
});

// ---- I4: an error while reading the line ----

test('I4: lỗi khi xác định người nghe — câu nói: lượt này là khách lạ (không lưu); câu gõ: giữ trạng thái', () => {
  const { turnAudienceOnError } = require('../electron/services/audienceState.cjs');
  const at = T0 + 5 * MIN;
  const v = turnAudienceOnError(SOLO, { inputSource: 'voice', now: at });
  assert.equal(v.state.mode, 'guest');
  assert.equal(v.state.personId, null);
  assert.ok(v.state.present.includes('stranger'));
  assert.ok(v.state.segmentStartTs >= at, 'no earlier history in this turn');
  assert.equal(v.speaker, 'guest');
  // Missing source is the closed side, like a voice line.
  assert.equal(turnAudienceOnError(SOLO, { now: at }).state.mode, 'guest');
  // A restricted state keeps everyone present and stays closed.
  const g = guestMom();
  const vg = turnAudienceOnError(g, { inputSource: 'voice', now: at });
  assert.equal(vg.state.mode, 'guest');
  assert.ok(vg.state.present.includes('p_me') && vg.state.present.includes('stranger'));
  // Typed: keep the current state, the line is his.
  const t = turnAudienceOnError(SOLO, { inputSource: 'typed', now: at });
  assert.deepEqual(t.state, SOLO);
  assert.equal(t.speaker, 'owner');
  assert.equal(turnAudienceOnError(g, { inputSource: 'typed', now: at }).state.mode, 'guest');
  // Junk never throws and stays closed.
  assert.equal(turnAudienceOnError(null, { inputSource: 'voice', now: NaN }).state.mode, 'guest');
});

// ---- follow-up: guests who self-refer as "chị" or call the owner "anh" still lock solo ----

const SIS = { id: 'p_em', displayName: 'em gái anh', aliases: ['em gái'], frame: 'younger', address: { self: 'chị', other: 'em' } };
const WITH_SIS = normalizePeopleDoc({ owner: { name: 'Minh' }, people: [SIS] });

test('C1 follow-up: "em ơi chị đói quá" khi solo → khách (anh không bao giờ xưng chị)', () => {
  for (const doc of [EMPTY, WITH_MOM]) {
    const { res, next } = turn(SOLO, 'em ơi chị đói quá', 'voice', doc, T0 + MIN);
    assert.equal(next.mode, 'guest', JSON.stringify(res.events));
  }
  assert.equal(guessSpeaker('em ơi chị đói quá', { present: [] }).confidence, 'high');
  assert.equal(guessSpeaker('em hỏi chị cái này nhé', { present: [] }).confidence, 'high');
});

test('C1 follow-up: "anh ơi cho em mượn sạc" khi có đúng một em trong danh sách → khách (người đó)', () => {
  const { res, next } = turn(SOLO, 'anh ơi cho em mượn sạc', 'voice', WITH_SIS, T0 + MIN);
  assert.equal(next.mode, 'guest', JSON.stringify(res.events));
  assert.equal(next.personId, 'p_em');
  // Nobody younger listed: nobody to name, stays solo (unknown).
  assert.equal(turn(SOLO, 'anh ơi cho em mượn sạc', 'voice', EMPTY, T0 + MIN).next.mode, 'solo');
});

test('C1 follow-up: các câu kể chuyện của anh vẫn solo khi có em gái trong danh sách', () => {
  for (const text of OWNER_NARRATION) {
    assert.equal(turn(SOLO, text, 'voice', WITH_SIS, T0 + MIN).next.mode, 'solo', text);
  }
  assert.equal(turn(SOLO, 'em ơi anh đói quá', 'voice', WITH_SIS, T0 + MIN).next.mode, 'solo');
});
