const test = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('./helpers.cjs');
const { createPeopleStore } = require('../electron/services/peopleStore.cjs');
const {
  detectAddresseeIntent,
  guessSpeaker,
  ownerLikePresent
} = require('../electron/services/addresseeIntent.cjs');

// A real people store in a temp dir, so resolveAlias behaves exactly as in the app.
function setupPeople() {
  const store = createPeopleStore({ dataDir: makeTempDir() });
  const mom = store.upsertPerson({
    displayName: 'mẹ anh', aliases: ['mẹ', 'mẹ anh', 'má'],
    frame: 'elder', address: { self: 'cháu', other: 'bác' }
  });
  const dad = store.upsertPerson({
    displayName: 'bố anh', aliases: ['bố', 'bố anh'],
    frame: 'elder', address: { self: 'cháu', other: 'bác' }
  });
  const sis = store.upsertPerson({
    displayName: 'em gái anh', aliases: ['em gái', 'em gái anh', 'Ngân'],
    frame: 'younger', address: { self: 'chị', other: 'em' }
  });
  const bro = store.upsertPerson({
    displayName: 'anh Hùng', aliases: ['Hùng', 'anh Hùng'],
    frame: 'senior', address: { self: 'em', other: 'anh' }
  });
  return { resolveAlias: store.resolveAlias, mom, dad, sis, bro };
}

const P = setupPeople();
const detect = (text, presentIds = []) =>
  detectAddresseeIntent(text, { resolveAlias: P.resolveAlias, presentIds });

// ---- switch, with the person resolved ----

const SWITCH_CASES = [
  ['em nói chuyện với mẹ anh nhé', () => P.mom.id],
  ['em chào mẹ anh đi', () => P.mom.id],
  ['mẹ anh muốn nói chuyện với em nè', () => P.mom.id],
  ['đây là mẹ anh', () => P.mom.id],
  ['nói với bố vài câu đi em', () => P.dad.id],
  ['em gái anh muốn hỏi em cái này', () => P.sis.id],
  ['em chao me anh di', () => P.mom.id],
  ['em chào má anh đi', () => P.mom.id],
  ['Em ơi, chào mẹ anh đi', () => P.mom.id],
  ['Lym nói chuyện với bố anh một chút nhé', () => P.dad.id],
  ['em noi chuyen voi me anh nhe', () => P.mom.id],
  ['em chào Hùng đi', () => P.bro.id],
  ['mẹ anh vừa đến, em chào mẹ anh đi', () => P.mom.id],
  ['Ngân muốn nói chuyện với em', () => P.sis.id]
];

for (const [text, id] of SWITCH_CASES) {
  test(`switch: "${text}"`, () => {
    const r = detect(text);
    assert.equal(r.type, 'switch', JSON.stringify(r));
    assert.equal(r.personId, id());
  });
}

test('switch carries the kin word in canonical (accented) form', () => {
  assert.equal(detect('em chào mẹ anh đi').kinWord, 'mẹ');
  assert.equal(detect('em chao me anh di').kinWord, 'mẹ');
  assert.equal(detect('em gái anh muốn hỏi em cái này').kinWord, 'em gái');
  assert.equal(detect('em chào mẹ anh đi').confidence, 'high');
});

// ---- switch to someone not in the list: personId null, low confidence ----

const STRANGER_CASES = [
  ['em chào bạn anh đi', 'bạn'],
  ['em chào me anh đi', 'mẹ'], // mixed-accent typo: resolveAlias gives null
  ['em nói chuyện với ông anh nhé', 'ông'],
  ['đây là đồng nghiệp anh', 'đồng nghiệp'],
  ['em chào cô anh đi', 'cô'],
  ['dì anh muốn nói chuyện với em', 'dì']
];

for (const [text, kin] of STRANGER_CASES) {
  test(`switch to unknown person: "${text}"`, () => {
    const r = detect(text);
    assert.equal(r.type, 'switch', JSON.stringify(r));
    assert.equal(r.personId, null);
    assert.equal(r.kinWord, kin);
    assert.equal(r.confidence, 'low');
  });
}

test('switch with an unknown name still switches (closed side)', () => {
  for (const text of ['em chào Tuấn đi', 'em nói chuyện với anh Tuấn đi']) {
    const r = detect(text);
    assert.equal(r.type, 'switch', text);
    assert.equal(r.personId, null);
    assert.equal(r.confidence, 'low');
  }
});

test('"nói chuyện với anh Hùng" is a switch to Hùng, not a handback', () => {
  const r = detect('em nói chuyện với anh Hùng đi');
  assert.equal(r.type, 'switch');
  assert.equal(r.personId, P.bro.id);
});

// ---- narration and ordinary talk: never switch ----

const NONE_CASES = [
  'hôm qua anh nói chuyện với mẹ anh',
  'mẹ anh vừa gọi',
  'anh định nói với mẹ chuyện này',
  'lúc nãy mẹ anh có hỏi về em',
  'hom qua anh noi chuyen voi me anh',
  'anh sẽ nói với bố sau',
  'tuần trước mẹ anh đã hỏi thăm em đấy',
  'trời mưa to quá',
  'em nói với anh là hôm nay em thế nào',
  'em hỏi gì cũng được',
  'anh có chuyện muốn hỏi em',
  'em kể cho anh nghe đi',
  'anh muốn nói chuyện với em',
  'mẹ anh nấu canh chua ngon lắm',
  'em có nói chuyện với ai không'
];

for (const text of NONE_CASES) {
  test(`none: "${text}"`, () => {
    const r = detect(text);
    assert.notEqual(r.type, 'switch', JSON.stringify(r));
    assert.equal(r.type, 'none', JSON.stringify(r));
  });
}

// ---- handback (from the owner) ----

const HANDBACK_CASES = [
  'em nói chuyện với anh đi',
  'trả máy cho anh',
  'xong rồi em',
  'thôi em chào mẹ đi',
  'Thôi, em chào mẹ anh đi',
  'mẹ cúp máy rồi',
  'em chào tạm biệt bác đi',
  'em noi chuyen voi anh di',
  'tra may cho anh nhe'
];

for (const text of HANDBACK_CASES) {
  test(`handback: "${text}"`, () => {
    assert.equal(detect(text).type, 'handback', JSON.stringify(detect(text)));
  });
}

test('handback names the guest when it can', () => {
  assert.equal(detect('thôi em chào mẹ đi').personId, P.mom.id);
  assert.equal(detect('trả máy cho anh', [P.mom.id]).personId, P.mom.id);
});

test('"em chào mẹ đi" while mẹ is already present means goodbye (handback)', () => {
  const r = detect('em chào mẹ đi', [P.mom.id]);
  assert.equal(r.type, 'handback');
  assert.equal(r.personId, P.mom.id);
  assert.equal(r.confidence, 'low');
  assert.equal(detect('em chào mẹ đi').type, 'switch');
});

// ---- farewell (from the guest) ----

const FAREWELL_CASES = [
  'thôi bác đi nhé',
  'cô về đây cháu',
  'bác về nhé',
  'mẹ đi đây con',
  'thoi bac di nhe',
  'thôi chị đi nhé em',
  'tạm biệt cháu nhé'
];

for (const text of FAREWELL_CASES) {
  test(`farewell: "${text}"`, () => {
    assert.equal(detect(text).type, 'farewell', JSON.stringify(detect(text)));
  });
}

test('owner asking Lym to greet an elder is not the elder leaving', () => {
  assert.equal(detect('em chào bác đi nhé').type, 'switch');
  assert.notEqual(detect('mẹ anh đi rồi').type, 'farewell');
});

test('farewell attaches the single present guest', () => {
  const r = detect('bác về nhé', [P.mom.id]);
  assert.equal(r.personId, P.mom.id);
  assert.equal(r.kinWord, 'bác');
});

// ---- invite (address upgrade) ----

const INVITE_CASES = [
  ['cứ gọi bác là mẹ', 'mẹ'],
  ['gọi mẹ đi con', 'mẹ'],
  ['xưng con đi', 'con'],
  ['gọi là mẹ được rồi', 'mẹ'],
  ['cu goi bac la me', 'mẹ'],
  ['con cứ gọi bố là bố nhé', 'bố']
];

for (const [text, kin] of INVITE_CASES) {
  test(`invite: "${text}"`, () => {
    const r = detect(text);
    assert.equal(r.type, 'invite', JSON.stringify(r));
    assert.equal(r.kinWord, kin);
  });
}

test('owner talking about calling his mother over is not an invite', () => {
  assert.notEqual(detect('để anh gọi mẹ anh ra đây').type, 'invite');
  assert.notEqual(detect('em gọi mẹ anh là bác nhé').type, 'invite');
});

test('detectAddresseeIntent tolerates bad input', () => {
  assert.equal(detectAddresseeIntent('', {}).type, 'none');
  assert.equal(detectAddresseeIntent(null).type, 'none');
  const r = detectAddresseeIntent('em chào mẹ anh đi');
  assert.equal(r.type, 'switch');
  assert.equal(r.personId, null);
  assert.equal(r.kinWord, 'mẹ');
});

// ---- guessSpeaker ----

const mom = { id: 'p_mom', displayName: 'mẹ anh', aliases: ['mẹ', 'mẹ anh'], frame: 'elder', address: { self: 'cháu', other: 'bác' } };
const grandma = { id: 'p_ba', displayName: 'bà nội', aliases: ['bà', 'bà nội'], frame: 'elder', address: { self: 'cháu', other: 'bà' } };
const sis = { id: 'p_sis', displayName: 'em gái anh', aliases: ['em gái'], frame: 'younger', address: { self: 'chị', other: 'em' } };
const bro = { id: 'p_bro', displayName: 'anh Hùng', aliases: ['Hùng'], frame: 'senior', address: { self: 'em', other: 'anh' } };
const chi = { id: 'p_chi', displayName: 'chị Lan', aliases: ['Lan'], frame: 'senior', address: { self: 'em', other: 'chị' } };

test('guessSpeaker: owner xưng anh, gọi em', () => {
  assert.deepEqual(guessSpeaker('anh hỏi em cái này', { present: [mom] }), { who: 'owner', by: 'pronoun', confidence: 'high' });
  assert.equal(guessSpeaker('em ơi anh đói quá', { present: [mom] }).who, 'owner');
  assert.equal(guessSpeaker('em oi anh hoi em cai nay', { present: [] }).who, 'owner');
  assert.equal(guessSpeaker('mẹ anh muốn nói chuyện với em', { present: [] }).who, 'owner');
});

test('guessSpeaker: elder calling Lym cháu/con', () => {
  assert.deepEqual(guessSpeaker('cháu ăn cơm chưa', { present: [mom] }), { who: 'p_mom', by: 'pronoun', confidence: 'high' });
  assert.equal(guessSpeaker('chau an com chua', { present: [mom] }).who, 'p_mom');
  assert.equal(guessSpeaker('ăn cơm chưa con', { present: [mom] }).who, 'p_mom');
  assert.equal(guessSpeaker('anh Minh đi làm chưa cháu', { present: [mom] }).who, 'p_mom');
  assert.equal(guessSpeaker('bác hỏi cái này nhé', { present: [mom] }).who, 'p_mom');
});

test('guessSpeaker: picks the elder matching the self word, else guest', () => {
  assert.equal(guessSpeaker('bà hỏi cháu cái này', { present: [mom, grandma] }).who, 'p_ba');
  assert.equal(guessSpeaker('bác hỏi cháu cái này', { present: [mom, grandma] }).who, 'p_mom');
  assert.equal(guessSpeaker('mẹ hỏi con cái này', { present: [mom, grandma] }).who, 'p_mom');
  assert.equal(guessSpeaker('cháu ăn cơm chưa', { present: [mom, grandma] }).who, 'guest');
  assert.equal(guessSpeaker('ông hỏi cháu cái này', { present: [mom] }).who, 'guest');
  assert.equal(guessSpeaker('cháu ăn cơm chưa', { present: [] }).who, 'guest');
});

test('guessSpeaker: younger sibling xưng em, gọi chị', () => {
  assert.deepEqual(guessSpeaker('chị Lym ơi em hỏi', { present: [mom, sis] }), { who: 'p_sis', by: 'pronoun', confidence: 'high' });
  assert.equal(guessSpeaker('chi lym oi em hoi cai nay', { present: [sis] }).who, 'p_sis');
  assert.equal(guessSpeaker('em hỏi chị cái này nhé', { present: [sis] }).who, 'p_sis');
  assert.equal(guessSpeaker('chị ơi em hỏi', { present: [] }).who, 'guest');
});

test('guessSpeaker: older sister xưng chị, gọi em', () => {
  assert.equal(guessSpeaker('chị hỏi em cái này nhé', { present: [chi] }).who, 'p_chi');
});

test('guessSpeaker: no signal is unknown', () => {
  assert.deepEqual(guessSpeaker('trời mưa to quá', { present: [mom] }), { who: 'unknown', by: 'none', confidence: 'low' });
  assert.equal(guessSpeaker('anh minh đâu rồi', { present: [mom] }).who, 'unknown');
  assert.equal(guessSpeaker('con mèo nhà ai đây', { present: [mom] }).who, 'unknown');
  assert.equal(guessSpeaker('', {}).who, 'unknown');
  assert.equal(guessSpeaker(null).who, 'unknown');
});

test('guessSpeaker: owner mentions of relatives are not elder self-reference', () => {
  assert.equal(guessSpeaker('em chào cháu anh đi', { present: [] }).who, 'owner');
  assert.equal(guessSpeaker('mẹ anh nấu ăn ngon lắm em', { present: [mom] }).who, 'owner');
});

// ---- ownerLikePresent ----

test('ownerLikePresent: someone Lym calls "anh" is present', () => {
  assert.equal(ownerLikePresent([{ address: { other: 'anh' } }]), true);
  assert.equal(ownerLikePresent([mom, sis]), false);
  assert.equal(ownerLikePresent([mom, bro]), true);
  assert.equal(ownerLikePresent([]), false);
  assert.equal(ownerLikePresent(null), false);
  assert.equal(ownerLikePresent([null, {}]), false);
});

// ---- fix round 1 ----

test('fix1: handing the phone to someone else is a switch, not a handback', () => {
  const cases = [
    ['đưa máy cho mẹ nói chuyện với em nhé', () => P.mom.id],
    ['anh đưa máy cho mẹ anh nhé', () => P.mom.id],
    ['anh đưa máy cho bố nói chuyện với em', () => P.dad.id],
    ['đưa điện thoại cho mẹ nhé', () => P.mom.id]
  ];
  for (const [text, id] of cases) {
    const r = detect(text);
    assert.equal(r.type, 'switch', `${text} ${JSON.stringify(r)}`);
    assert.equal(r.personId, id(), text);
  }
  // Back to the owner is still a handback.
  for (const text of ['trả máy cho anh', 'đưa máy lại cho anh', 'đưa máy cho anh nhé', 'trả lại máy đi']) {
    assert.equal(detect(text).type, 'handback', text);
  }
  assert.equal(detect('hôm qua anh đưa máy cho mẹ').type, 'none');
});

test('fix2: a switch to a new person wins over handback/farewell in the same utterance', () => {
  const cases = [
    'thôi bác về nhé. em chào bố anh đi',
    'mẹ cúp máy rồi, em chào bố anh đi',
    'mẹ anh về rồi. bố anh muốn nói chuyện với em',
    'xong rồi em. giờ em chào bố anh đi',
    'trả máy cho anh rồi. em nói chuyện với bố anh nhé'
  ];
  for (const text of cases) {
    const r = detect(text, [P.mom.id]);
    assert.equal(r.type, 'switch', `${text} ${JSON.stringify(r)}`);
    assert.equal(r.personId, P.dad.id, text);
  }
  // Saying goodbye to the one who is leaving stays a handback.
  assert.equal(detect('xong rồi em. thôi em chào mẹ đi', [P.mom.id]).type, 'handback');
});

test('fix3: someone else calling the owner "anh" is not the owner', () => {
  const notOwner = [
    'anh ơi em đói quá', 'anh ơi em về đây', 'anh hai ơi em hỏi cái này',
    'em chào anh ạ', 'em hỏi anh cái này', 'anh dạy em học bài với', 'anh nó đi làm chưa em'
  ];
  for (const text of notOwner) {
    assert.notEqual(guessSpeaker(text, { present: [mom] }).who, 'owner', text);
    assert.equal(guessSpeaker(text, { present: [mom, sis] }).who, text === 'anh nó đi làm chưa em' ? 'unknown' : 'p_sis', text);
  }
  assert.equal(guessSpeaker('anh ơi em đói quá', { present: [] }).who, 'unknown');
  // Clear self-reference stays owner.
  for (const text of ['anh hỏi em cái này', 'anh về rồi', 'anh đây', 'em ơi anh đói quá']) {
    assert.equal(guessSpeaker(text, { present: [mom, sis] }).who, 'owner', text);
  }
});

test('fix4: natural switches are caught (low confidence is fine)', () => {
  const cases = [
    ['có mẹ anh ở đây, em chào đi', 'mẹ'],
    ['mẹ anh đã về rồi em chào đi', 'mẹ'],
    ['em ơi, mẹ anh này', 'mẹ'],
    ['mẹ anh này em', 'mẹ'],
    ['bố anh muốn hỏi chuyện em', 'bố'],
    ['em gái anh nè, chào em đi', 'em gái'],
    ['em chào cả nhà đi', 'cả nhà'],
    ['mẹ anh muốn nghe giọng em', 'mẹ'],
    ['mẹ anh đang nghe đấy', 'mẹ']
  ];
  for (const [text, kin] of cases) {
    const r = detect(text);
    assert.equal(r.type, 'switch', `${text} ${JSON.stringify(r)}`);
    assert.equal(r.kinWord, kin, text);
  }
});

test('fix5: long input is cut to its tail and aliases are resolved once per phrase', () => {
  let calls = 0;
  const seen = new Set();
  let repeated = 0;
  const resolveAlias = (s) => {
    calls++;
    if (seen.has(s)) repeated++;
    seen.add(s);
    return P.resolveAlias(s);
  };
  const long = `${'trời hôm nay đẹp quá anh đi làm về mệt '.repeat(60)}. em chào mẹ anh đi`;
  const r = detectAddresseeIntent(long, { resolveAlias, presentIds: [] });
  assert.equal(r.type, 'switch');
  assert.equal(r.personId, P.mom.id);
  assert.equal(repeated, 0);
  assert.ok(calls < 60, `calls=${calls}`);
  // Only the last ~400 characters are read: an old command at the head no longer counts.
  const stale = `em chào mẹ anh đi. ${'trời hôm nay đẹp quá anh đi làm về mệt '.repeat(60)}`;
  assert.equal(detect(stale).type, 'none');
  assert.equal(guessSpeaker(`anh hỏi em cái này. ${'trời mưa to quá '.repeat(60)}`, { present: [] }).who, 'unknown');
});

// ---- fix round 2 ----

test('fixA: the owner greeting Lym is not a switch, with or without mẹ present', () => {
  const greetings = ['chào em', 'chào em nhé', 'chào em nha', 'em ơi chào em', 'chào Lym', 'chào', 'chào nhé',
    'em chào đi', 'lym chào đi'];
  for (const text of greetings) {
    assert.equal(detect(text).type, 'none', `${text} ${JSON.stringify(detect(text))}`);
    assert.equal(detect(text, [P.mom.id]).type, 'none', `${text} (mẹ present)`);
  }
  const r = detect('có mẹ anh ở đây, em chào đi');
  assert.equal(r.type, 'switch');
  assert.equal(r.personId, P.mom.id);
  assert.equal(detect('mẹ anh đây, em chào đi').type, 'switch');
});

test('fixB: a switch to a new person later in the same sentence wins', () => {
  for (const text of ['em chào mẹ đi rồi nói chuyện với bố anh nhé', 'thôi em chào mẹ đi rồi chào bố anh nhé']) {
    const r = detect(text, [P.mom.id]);
    assert.equal(r.type, 'switch', `${text} ${JSON.stringify(r)}`);
    assert.equal(r.personId, P.dad.id, text);
  }
  assert.equal(detect('thôi em chào mẹ đi', [P.mom.id]).type, 'handback');
});

test('fixC: switches found only through guest verbs are low confidence', () => {
  for (const text of ['mẹ anh nghe em nói hay lắm', 'mẹ anh thích nghe em hát', 'mẹ anh xem mặt em rồi']) {
    const r = detect(text);
    assert.equal(r.type, 'switch', `${text} ${JSON.stringify(r)}`);
    assert.equal(r.confidence, 'low', text);
  }
  assert.equal(detect('mẹ anh muốn nói chuyện với em nè').confidence, 'high');
});

// ---- fix round 3 ----

test('fix3-1: narration with rồi/xong/và is not a command', () => {
  const narration = [
    'anh ăn cơm rồi nói chuyện với mẹ anh', 'anh ăn cơm xong nói chuyện với bố',
    'anh đi làm về và nói chuyện với mẹ anh một lúc', 'anh về nhà rồi chào mẹ anh',
    'anh tắm xong rồi chào bố anh', 'tối nay anh đi ăn với bạn rồi nói chuyện với mẹ anh',
    'anh làm xong rồi nói với mẹ anh', 'mẹ nấu cơm xong rồi nói chuyện với bố anh',
    'bố anh ăn xong rồi chào mẹ anh'
  ];
  for (const text of narration) {
    assert.equal(detect(text).type, 'none', `${text} ${JSON.stringify(detect(text))}`);
  }
  assert.equal(detect('anh ăn cơm rồi nói chuyện với bố anh', [P.mom.id]).type, 'none');
  assert.equal(detect('anh về nhà rồi chào mẹ anh', [P.mom.id]).type, 'none');
  // A link after a real command still starts a new command.
  for (const text of ['em chào mẹ đi rồi nói chuyện với bố anh nhé', 'thôi em chào mẹ đi rồi chào bố anh nhé']) {
    const r = detect(text, [P.mom.id]);
    assert.equal(r.type, 'switch', text);
    assert.equal(r.personId, P.dad.id, text);
  }
});

test('fix3-2: leading "thôi" survives "được rồi/xong rồi"', () => {
  for (const text of ['thôi xong rồi, em chào mẹ đi', 'thôi được rồi em chào mẹ đi', 'thôi được rồi, em chào mẹ anh đi']) {
    const r = detect(text, [P.mom.id]);
    assert.equal(r.type, 'handback', text);
    assert.equal(r.confidence, 'high', text);
  }
});

test('fix3-3: owner greetings with time words or pet names are not a switch', () => {
  for (const text of ['chào buổi sáng em', 'chào buổi tối em nhé', 'chào cưng', 'chào bé', 'chào vợ yêu', 'chào buổi trưa']) {
    assert.equal(detect(text).type, 'none', `${text} ${JSON.stringify(detect(text))}`);
    assert.equal(detect(text, [P.mom.id]).type, 'none', `${text} (mẹ present)`);
  }
  const r = detect('em chào buổi sáng mẹ anh đi');
  assert.equal(r.type, 'switch');
  assert.equal(r.personId, P.mom.id);
});

// ---- final review fix wave ----

test('F3: lời trả khi không ai có mặt không nuốt lời chuyển trong cùng câu', () => {
  const r = detect('mẹ anh về rồi nói chuyện với bố anh');
  assert.equal(r.type, 'switch', JSON.stringify(r));
  assert.equal(r.personId, P.dad.id);
  // Mom is on the line: a switch to dad still wins (fix2).
  const r2 = detect('mẹ anh về rồi nói chuyện với bố anh', [P.mom.id]);
  assert.equal(r2.type, 'switch', JSON.stringify(r2));
  assert.equal(r2.personId, P.dad.id);
  // Nobody present: "mẹ anh về rồi, em chào mẹ đi" means she just came home.
  const r3 = detect('mẹ anh về rồi, em chào mẹ đi');
  assert.equal(r3.type, 'switch', JSON.stringify(r3));
  assert.equal(r3.personId, P.mom.id);
  // She is on the line and leaving: still a goodbye.
  assert.equal(detect('xong rồi em. thôi em chào mẹ đi', [P.mom.id]).type, 'handback');
  assert.equal(detect('mẹ anh về rồi', [P.mom.id]).type, 'handback');
});

test('F5: "<việc> cho <người> nghe" và "có khách, em chào đi" là lời chuyển (low)', () => {
  for (const [text, kin] of [['em hát cho mẹ anh nghe đi', 'mẹ'], ['hát cho mẹ nghe đi em', 'mẹ'], ['em đọc thơ cho bố anh nghe nhé', 'bố']]) {
    const r = detect(text);
    assert.equal(r.type, 'switch', `${text} ${JSON.stringify(r)}`);
    assert.equal(r.kinWord, kin, text);
  }
  for (const text of ['có khách tới nhà, em chào đi', 'có khách, em chào đi', 'nhà có khách em chào đi']) {
    const r = detect(text);
    assert.equal(r.type, 'switch', `${text} ${JSON.stringify(r)}`);
    assert.equal(r.personId, null, text);
    assert.equal(r.confidence, 'low', text);
  }
  // Narration and the owner's own singing are not a switch.
  for (const text of ['hôm qua anh hát cho mẹ nghe', 'anh hay hát cho mẹ nghe lắm', 'em hát anh nghe đi']) {
    assert.equal(detect(text).type, 'none', `${text} ${JSON.stringify(detect(text))}`);
  }
});
