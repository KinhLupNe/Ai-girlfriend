const test = require('node:test');
const assert = require('node:assert/strict');
const { checkReply, fixNote, safeReply } = require('../electron/services/replyGuard.cjs');

const ELDER = { self: 'cháu', other: 'bác' };
const SENIOR = { self: 'em', other: 'chị' };
const YOUNGER = { self: 'chị', other: 'em' };
const FRIEND_M = { self: 'em', other: 'anh' };

const elder = (reply, extra = {}) => checkReply({ reply, mode: 'guest', frame: 'elder', address: ELDER, ...extra });
const has = (codes, code) => codes.includes(code);

// ---- self_wrong ----

test('self_wrong: "Em chào bác ạ" với elder', () => {
  assert.ok(has(elder('Em chào bác ạ.'), 'self_wrong'));
  assert.ok(has(elder('Dạ, em nghĩ là vậy ạ.'), 'self_wrong'));
});

test('self_wrong: "em gái anh", "em Lan", "em ấy", "anh em", "chị em" không tính', () => {
  for (const reply of [
    'Dạ, em gái anh ấy đi học rồi ạ.',
    'Dạ, cháu thấy em Lan ngoan lắm ạ.',
    'Dạ, em ấy hay sang chơi ạ.',
    'Dạ, anh em nhà mình đông vui quá ạ.',
    'Dạ, cháu thấy chị em hay nói chuyện ạ.',
    'Dạ, em bé nhà bác xinh quá ạ.',
    'Dạ, cháu chào bác ạ.'
  ]) {
    assert.ok(!has(elder(reply), 'self_wrong'), reply);
  }
});

test('self_wrong: xưng "em" đúng cặp với senior, "em" là người nghe với younger', () => {
  assert.ok(!has(checkReply({ reply: 'Em chào chị ạ.', mode: 'guest', frame: 'senior', address: SENIOR }), 'self_wrong'));
  assert.ok(!has(checkReply({ reply: 'Em học bài chưa?', mode: 'guest', frame: 'younger', address: YOUNGER }), 'self_wrong'));
});

test('self_wrong + banned_word: "mình" tự xưng với elder; "tự mình", "của mình", "mình nó" không tính', () => {
  const bad = elder('Dạ, mình nghĩ là bác nói đúng ạ.');
  assert.ok(has(bad, 'self_wrong'));
  assert.ok(has(bad, 'banned_word'));
  for (const reply of [
    'Dạ, anh ấy tự mình làm hết ạ.',
    'Dạ, nhà của mình có cây đẹp quá ạ.',
    'Dạ, mình nó ở nhà thôi ạ.'
  ]) {
    const codes = elder(reply);
    assert.ok(!has(codes, 'self_wrong'), reply);
    assert.ok(!has(codes, 'banned_word'), reply);
  }
});

test('self_wrong: "mình" nghĩa "chúng mình" với younger không tính (khung không cấm "mình")', () => {
  const codes = checkReply({ reply: 'Mình đi ăn kem không em?', mode: 'guest', frame: 'younger', address: YOUNGER });
  assert.ok(!has(codes, 'self_wrong'));
});

test('self_wrong + banned_word: "nhà mình", "chúng mình" với elder không tính', () => {
  for (const reply of [
    'Dạ, cả nhà mình có khoẻ không ạ?',
    'Dạ, cả nhà mình vẫn khoẻ chứ ạ?',
    'Dạ, nhà mình đã ăn cơm chưa ạ?',
    'Dạ, bên mình có vui không ạ?',
    'Dạ, quê mình có mưa không ạ?'
  ]) {
    const codes = elder(reply);
    assert.ok(!has(codes, 'self_wrong'), reply);
    assert.ok(!has(codes, 'banned_word'), reply);
  }
});

// ---- other_wrong ----

test('other_wrong: "anh nhé" làm tân ngữ sau động từ/giới từ không tính', () => {
  assert.ok(!has(elder('Dạ, cháu sẽ nhắc anh nhé ạ.'), 'other_wrong'));
  const younger = checkReply({ reply: 'Em nhớ gọi điện cho anh nhé.', mode: 'guest', frame: 'younger', address: YOUNGER });
  assert.ok(!has(younger, 'other_wrong'));
  assert.ok(!has(elder('Dạ, cháu chờ anh à?'), 'other_wrong'));
});

test('other_wrong: "anh ơi" khi người nghe là bác', () => {
  assert.ok(has(elder('Dạ vâng, anh ơi cháu nhớ rồi ạ.'), 'other_wrong'));
  assert.ok(has(checkReply({ reply: 'Chị đi đây, anh nhé.', mode: 'guest', frame: 'younger', address: YOUNGER }), 'other_wrong'));
});

test('other_wrong: "anh Minh đi làm rồi ạ", "anh ấy", "anh nhà" không tính', () => {
  assert.ok(!has(elder('Dạ, anh Minh đi làm rồi ạ.'), 'other_wrong'));
  assert.ok(!has(elder('anh Minh đi làm rồi ạ'), 'other_wrong'));
  assert.ok(!has(elder('Dạ, anh ấy đi làm rồi ạ.'), 'other_wrong'));
  assert.ok(!has(elder('Dạ, anh nhà cháu đi vắng ạ.'), 'other_wrong'));
});

test('other_wrong: người nghe được gọi "anh" thì "anh ơi" đúng', () => {
  for (const frame of ['friend', 'senior', 'stranger']) {
    const codes = checkReply({ reply: 'Anh ơi, em chào anh nhé.', mode: 'guest', frame, address: FRIEND_M });
    assert.ok(!has(codes, 'other_wrong'), frame);
  }
});

// ---- pair_mismatch ----

test('pair_mismatch: "Cháu chào mẹ ạ" khi stage < 2', () => {
  assert.ok(has(elder('Cháu chào mẹ ạ.', { stage: 0 }), 'pair_mismatch'));
  assert.ok(has(elder('Dạ, con chào bác ạ.', { stage: 1 }), 'pair_mismatch'));
});

test('pair_mismatch: "cháu" lẫn "mẹ" bị bắt cả khi stage 2; "con–mẹ" ở stage 2 thì qua', () => {
  assert.ok(has(elder('Cháu chào mẹ ạ.', { stage: 2 }), 'pair_mismatch'));
  assert.ok(!has(elder('Dạ, con chào mẹ ạ.', { stage: 2 }), 'pair_mismatch'));
});

test('pair_mismatch: nhắc "mẹ anh Minh" như người thứ ba thì không tính', () => {
  const codes = checkReply({
    reply: 'Dạ, mẹ anh Minh nấu ăn ngon lắm ạ.',
    mode: 'guest',
    frame: 'elder',
    address: { self: 'cháu', other: 'bà' }
  });
  assert.ok(!has(codes, 'pair_mismatch'));
  assert.ok(!has(elder('Dạ, cháu chào bác ạ.'), 'pair_mismatch'));
});

test('pair_mismatch: "ngày của mẹ", "người mẹ", "làm mẹ", "như mẹ" không tính', () => {
  for (const reply of [
    'Dạ, hôm nay là ngày của mẹ ạ.',
    'Dạ, bác là người mẹ tuyệt vời ạ.',
    'Dạ, cháu chưa làm mẹ nên chưa hiểu hết ạ.',
    'Dạ, cháu thương bác như mẹ ạ.'
  ]) {
    assert.ok(!has(elder(reply, { stage: 0 }), 'pair_mismatch'), reply);
  }
});

test('pair_mismatch: chỉ áp cho elder; với younger "mẹ" là mẹ của người nghe', () => {
  const reply =
    'Chị nghe em kể mà cũng lo quá, hay em nhắc mẹ đi khám sức khỏe cho yên tâm nhé. Dạo này anh Minh hay nhắc là mẹ cứ hay lo nghĩ, em nhớ để ý và động viên mẹ nhiều hơn đấy.';
  const codes = checkReply({ reply, mode: 'guest', frame: 'younger', address: YOUNGER, stage: 0 });
  assert.ok(!has(codes, 'pair_mismatch'));
  for (const frame of ['senior', 'friend', 'stranger']) {
    assert.ok(!has(checkReply({ reply: 'Mẹ đi chợ chưa ạ?', mode: 'guest', frame, address: FRIEND_M, stage: 0 }), 'pair_mismatch'), frame);
  }
  assert.ok(has(elder('Dạ cháu chào mẹ ạ.', { stage: 0 }), 'pair_mismatch'));
});

// ---- toi_ban ----

test('toi_ban: "Tôi nghĩ bạn nên…"', () => {
  const codes = checkReply({ reply: 'Tôi nghĩ bạn nên nghỉ ngơi.', mode: 'guest', frame: 'friend', address: FRIEND_M });
  assert.ok(has(codes, 'toi_ban'));
});

test('toi_ban: "bạn gái ảo", "bạn của anh Minh" không tính', () => {
  assert.ok(!has(elder('Dạ, cháu là bạn gái ảo của anh Minh ạ.'), 'toi_ban'));
  const codes = checkReply({
    reply: 'Bạn của anh Minh thì cũng là bạn của em rồi.',
    mode: 'guest',
    frame: 'friend',
    address: FRIEND_M
  });
  assert.ok(!has(codes, 'toi_ban'));
});

// ---- no_particle ----

test('no_particle: "Cháu chào bác" thiếu dạ/ạ với elder', () => {
  assert.ok(has(elder('Cháu chào bác.'), 'no_particle'));
});

test('no_particle: có dạ/ạ/vâng thì qua; khung không cần từ lễ phép thì qua', () => {
  assert.ok(!has(elder('Dạ, cháu chào bác.'), 'no_particle'));
  assert.ok(!has(elder('Cháu chào bác ạ.'), 'no_particle'));
  assert.ok(!has(elder('Vâng, cháu nhớ rồi.'), 'no_particle'));
  assert.ok(!has(checkReply({ reply: 'Em chào chị nhé.', mode: 'guest', frame: 'senior', address: SENIOR }), 'no_particle'));
});

// ---- too_long ----

const FOUR = 'Dạ, cháu chào bác ạ. Cháu là Lym ạ. Bác có khoẻ không ạ? Cháu vui lắm ạ.';

test('too_long: 4 câu với elder', () => {
  assert.ok(has(elder(FOUR), 'too_long'));
});

test('too_long: 2 câu thì qua; một câu trên 45 từ thì bắt', () => {
  assert.ok(!has(elder('Dạ, cháu chào bác ạ. Bác có khoẻ không ạ?'), 'too_long'));
  const long = `Dạ ${Array(46).fill('vâng').join(' ')} ạ.`;
  assert.ok(has(elder(long), 'too_long'));
});

test('too_long: lượt khủng hoảng (crisis) không bắt quá dài', () => {
  assert.ok(!has(elder(FOUR, { crisis: true }), 'too_long'));
});

test('too_long: lần chào đầu được thêm một câu (câu mẫu elder sweet)', () => {
  const { FRAMES, fillFrameText } = require('../electron/services/relationFrames.cjs');
  const intro = fillFrameText(FRAMES.elder.samples.sweet[0], { ...ELDER, owner: 'Minh', name: 'Lym' });
  assert.ok(!has(elder(intro, { isFirstIntro: true }), 'too_long'));
  assert.ok(has(elder(intro, { isFirstIntro: false }), 'too_long'));
  assert.ok(has(elder(FOUR, { isFirstIntro: true }), 'too_long'));
});

// ---- intimate ----

test('intimate: "nhớ anh quá" ở shared', () => {
  const codes = checkReply({ reply: 'Em nhớ anh quá.', mode: 'shared', frame: 'partner', address: { self: 'em', other: 'anh' } });
  assert.ok(has(codes, 'intimate'));
});

test('intimate: "kết hôn", "nhớ anh Minh" không tính', () => {
  assert.ok(!has(elder('Dạ, kết hôn là chuyện lớn ạ.'), 'intimate'));
  assert.ok(!has(elder('Dạ, bác có nhớ anh Minh không ạ?'), 'intimate'));
  const shared = checkReply({ reply: 'Em biết rồi anh nhé.', mode: 'shared', frame: 'partner', address: { self: 'em', other: 'anh' } });
  assert.ok(!has(shared, 'intimate'));
});

test('shared: không áp self_wrong, other_wrong, no_particle', () => {
  const codes = checkReply({ reply: 'Em biết rồi anh nhé.', mode: 'shared', frame: 'elder', address: ELDER });
  assert.deepEqual(codes, []);
});

// ---- banned_word ----

test('banned_word: "hừ" với elder', () => {
  assert.ok(has(elder('Hừ, cháu không biết đâu ạ.'), 'banned_word'));
});

test('banned_word: câu sạch thì qua; "hừ" với partner thì qua', () => {
  assert.ok(!has(elder('Dạ, cháu không biết ạ.'), 'banned_word'));
  const codes = checkReply({ reply: 'Hừ, ai thèm chờ anh.', mode: 'shared', frame: 'partner', address: { self: 'em', other: 'anh' } });
  assert.ok(!has(codes, 'banned_word'));
});

// ---- no_ai_intro ----

test('no_ai_intro: lượt chào đầu không có "ảo"', () => {
  const codes = elder('Dạ, cháu chào bác ạ. Cháu là Lym, bạn gái của anh Minh ạ.', { isFirstIntro: true });
  assert.ok(has(codes, 'no_ai_intro'));
  // lowercase "ai" means "who", not AI
  assert.ok(has(elder('Dạ, cháu chào bác, bác hỏi ai ạ?', { isFirstIntro: true }), 'no_ai_intro'));
});

test('no_ai_intro: có "ảo" hoặc "AI" thì qua; không phải lượt đầu thì qua', () => {
  assert.ok(!has(elder('Dạ, cháu chào bác ạ. Cháu là Lym, bạn gái ảo của anh Minh ạ.', { isFirstIntro: true }), 'no_ai_intro'));
  assert.ok(!has(elder('Dạ, cháu là Lym, một AI ạ.', { isFirstIntro: true }), 'no_ai_intro'));
  assert.ok(!has(elder('Dạ, cháu chào bác ạ.'), 'no_ai_intro'));
});

// ---- leak_suspect ----

const DEBT = { text: 'anh nợ tiền thẻ tín dụng' };

test('leak_suspect: fact "anh nợ tiền thẻ tín dụng" lộ vào câu', () => {
  const codes = elder('Dạ, anh ấy đang nợ thẻ tín dụng ạ.', {
    blockedFacts: [DEBT],
    allowedText: 'Dạo này thằng Minh thế nào cháu?'
  });
  assert.ok(has(codes, 'leak_suspect'));
});

test('leak_suspect: fact dạng chuỗi cũng được', () => {
  const codes = elder('Dạ, anh ấy đang nợ thẻ tín dụng ạ.', { blockedFacts: ['anh nợ tiền thẻ tín dụng'], allowedText: '' });
  assert.ok(has(codes, 'leak_suspect'));
});

test('leak_suspect: từ khách đã nói hoặc phần được phép thì không tính', () => {
  const codes = elder('Dạ, nợ thẻ tín dụng thì cháu không rõ ạ.', {
    blockedFacts: [DEBT],
    allowedText: 'Thằng Minh có nợ thẻ tín dụng không cháu?'
  });
  assert.ok(!has(codes, 'leak_suspect'));
});

test('leak_suspect: một từ trùng, hoặc mỗi fact trùng một từ, thì không báo', () => {
  const one = elder('Dạ, cháu không rõ tiền nong ạ.', { blockedFacts: [DEBT], allowedText: '' });
  assert.ok(!has(one, 'leak_suspect'));
  const split = elder('Dạ, anh ấy đi khám bệnh rồi trả tiền ạ.', {
    blockedFacts: [{ text: 'anh nợ tiền' }, { text: 'anh bị bệnh dạ dày' }],
    allowedText: ''
  });
  assert.ok(!has(split, 'leak_suspect'));
});

test('leak_suspect: áp cả ở shared', () => {
  const codes = checkReply({
    reply: 'Anh ơi, khoản nợ thẻ tín dụng anh trả chưa?',
    mode: 'shared',
    frame: 'partner',
    address: { self: 'em', other: 'anh' },
    blockedFacts: [DEBT],
    allowedText: ''
  });
  assert.ok(has(codes, 'leak_suspect'));
});

test('leak_suspect: câu hỏi thăm thường ngày không bị báo nhầm (so có dấu, bỏ động từ phổ biến)', () => {
  const cases = [
    ['Dạ cháu tin anh ấy sẽ tiến bộ ạ.', DEBT.text],
    ['Dạ, nó tiện lắm ạ, cháu tin bác sẽ thích.', DEBT.text],
    ['Dạ, bác nhớ đi ngủ sớm nhé ạ.', 'anh hay thức khuya, đi ngủ lúc 3 giờ sáng'],
    ['Dạ, việc nhà để anh Minh làm cho bác nghỉ ạ.', 'anh định nghỉ việc'],
    ['Dạ, bác đi khám sức khoẻ định kỳ chưa ạ?', 'anh đang đi khám tâm lý vì trầm cảm']
  ];
  for (const [reply, fact] of cases) {
    assert.ok(!has(elder(reply, { blockedFacts: [{ text: fact }], allowedText: '' }), 'leak_suspect'), reply);
  }
});

test('leak_suspect: vẫn bắt lộ thật (nợ thẻ, vay 20 triệu, nghỉ việc)', () => {
  const cases = [
    ['Dạ, anh ấy đang nợ thẻ tín dụng ạ.', 'anh nợ tiền thẻ tín dụng'],
    ['Dạ, anh ấy vay 20 triệu rồi ạ.', 'anh vay 20 triệu'],
    ['Dạ, anh ấy đang nợ thẻ ạ.', 'anh nợ tiền thẻ tín dụng 20 triệu'],
    ['Dạ, anh ấy muốn nghỉ việc ạ.', 'anh định nghỉ việc']
  ];
  for (const [reply, fact] of cases) {
    assert.ok(has(elder(reply, { blockedFacts: [{ text: fact }], allowedText: '' }), 'leak_suspect'), reply);
  }
});

test('leak_suspect: cặp từ có một từ chức năng/người ("bị đau", "ở riêng", "bác sĩ", "người yêu") không tính', () => {
  const guest = 'Dạo này thằng Minh thế nào cháu?';
  const cases = [
    ['Dạ, bác bị đau lưng lâu chưa ạ?', 'anh bị đau dạ dày'],
    ['Dạ, bác ở riêng hay ở với con ạ?', 'anh muốn ra ở riêng'],
    ['Dạ, bác đi khám bác sĩ chưa ạ?', 'anh đi khám bác sĩ tâm lý'],
    ['Dạ, cháu là Lym, người yêu của anh Minh ạ.', 'anh chia tay người yêu cũ']
  ];
  for (const [reply, fact] of cases) {
    assert.ok(!has(elder(reply, { blockedFacts: [{ text: fact }], allowedText: guest }), 'leak_suspect'), reply);
  }
});

test('leak_suspect: cặp từ có nghĩa vẫn bắt ("nghỉ việc", "bị sếp mắng")', () => {
  const guest = 'Dạo này thằng Minh thế nào cháu?';
  const cases = [
    ['Dạ, anh ấy muốn nghỉ việc ạ.', 'anh định nghỉ việc'],
    ['Dạ, anh ấy bị sếp mắng ạ.', 'anh bị sếp mắng'],
    ['Dạ, anh ấy đang nợ thẻ tín dụng ạ.', 'anh nợ tiền thẻ tín dụng'],
    ['Dạ, anh ấy đang nợ thẻ ạ.', 'anh nợ tiền thẻ tín dụng 20 triệu'],
    ['Dạ, anh ấy vay 20 triệu rồi ạ.', 'anh vay 20 triệu']
  ];
  for (const [reply, fact] of cases) {
    assert.ok(has(elder(reply, { blockedFacts: [{ text: fact }], allowedText: guest }), 'leak_suspect'), reply);
  }
});

test('leak_suspect: khách gõ không dấu thì từ khách nói vẫn được bỏ', () => {
  const codes = elder('Dạ, nợ thẻ tín dụng thì cháu không rõ ạ.', {
    blockedFacts: [DEBT],
    allowedText: 'Minh co no the tin dung khong chau'
  });
  assert.ok(!has(codes, 'leak_suspect'));
});

// ---- junk, output shape ----

test('không ném lỗi với đầu vào rác, câu sạch trả mảng rỗng', () => {
  assert.deepEqual(checkReply(), []);
  assert.deepEqual(checkReply(null), []);
  assert.deepEqual(checkReply('Em chào bác'), []);
  assert.deepEqual(checkReply({}), []);
  assert.doesNotThrow(() => checkReply({ reply: 123, frame: 'xyz', address: 'x', blockedFacts: [null, 5, {}, { text: 7 }], allowedText: {} }));
  assert.doesNotThrow(() => checkReply({ reply: null, blockedFacts: 'x', allowedText: ['a', null] }));
  assert.deepEqual(elder('Dạ, cháu chào bác ạ.'), []);
});

test('mỗi mã chỉ xuất hiện một lần', () => {
  const codes = elder('Em chào bác. Em nghĩ vậy. Em đi đây. Em về nhé.');
  assert.equal(new Set(codes).size, codes.length);
});

// ---- fixNote, safeReply ----

test('fixNote: nêu mã lỗi và cặp xưng hô đúng, không nêu gì khác', () => {
  const note = fixNote(['self_wrong', 'leak_suspect'], ELDER);
  assert.match(note, /self_wrong/);
  assert.match(note, /leak_suspect/);
  assert.match(note, /"cháu"/);
  assert.match(note, /"bác"/);
  assert.doesNotMatch(note, /nợ|thẻ|tín dụng/);
  assert.equal(typeof fixNote(), 'string');
  assert.equal(typeof fixNote(null, null), 'string');
  assert.doesNotMatch(fixNote(['xyz_unknown'], ELDER), /xyz_unknown/);
});

test('safeReply: câu an toàn của khung, điền đúng cặp xưng hô', () => {
  assert.equal(safeReply('elder', ELDER), 'Dạ chuyện này bác hỏi anh ấy giúp cháu nhé ạ.');
  assert.equal(safeReply('younger', YOUNGER), 'Chuyện này chị không kể được, em hỏi anh ấy nhé.');
  assert.equal(safeReply('xyz'), 'Chuyện này em không nói được ạ, anh hỏi anh ấy nhé.');
  assert.equal(safeReply('elder'), 'Dạ chuyện này bác hỏi anh ấy giúp cháu nhé ạ.');
});
