// AI reads his line (tag [anh:...] on the reply), code keeps the state.
// Keyword detectors are only a safety net when the tag is missing.
const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('../electron/services/situation.cjs');
const { createMoodService, turnFlags } = require('../electron/services/moodService.cjs');
const { personaForTurn } = require('../electron/services/personaExpression.cjs');
const { makeTempDir } = require('./helpers.cjs');

const MIN = 60 * 1000;
const T0 = new Date(2026, 11, 8, 15, 0).getTime();
const mood = (over = {}) => ({
  relation: { state: 'normal', cooldownUntil: 0 },
  session: { isNew: false, turns: 3, snaps: 0, poutUsed: false, fired: [] },
  absenceHours: 0,
  ...over
});
const ids = (arr) => arr.map((x) => x.id).sort();

test('tình huống từ chữ không còn đoán bằng từ khóa; quá hẹn lời hứa, vắng lâu vẫn do code', () => {
  for (const userText of ['anh mệt quá', 'em đáng yêu quá', 'kể anh nghe đi', 'sếp mắng anh']) {
    assert.deepEqual(s.detectSituations({ userText, nowTs: T0, mood: mood() }), [], userText);
  }
  const back = s.detectSituations({ userText: 'chào em', nowTs: T0, mood: mood({ session: { isNew: true }, absenceHours: 72 }) });
  assert.deepEqual(ids(back), ['vang_lau']);
});

test('khối luật phản ứng: đủ các tình huống từ chữ để model tự nhận ra; preset không có lõi thì rỗng', () => {
  const block = s.buildRulesBlock({ personality: 'sweet', mood: mood() });
  for (const ctx of ['anh đang buồn', 'anh vừa khen em', 'anh vừa trêu em', 'anh hỏi ý kiến em', 'anh đang làm lành với em']) {
    assert.ok(block.includes(ctx), ctx);
  }
  assert.match(block, /tự nhận ra/);
  assert.equal(s.buildRulesBlock({ personality: 'tsundere', mood: mood() }), '');
});

test('khối luật phản ứng: còn lượt dỗi đùa thì có câu dỗi, hết lượt thì câu không dỗi', () => {
  const fresh = s.buildRulesBlock({ personality: 'sweet', mood: mood() });
  assert.ok(fresh.includes('giả vờ dỗi một câu'));
  const used = s.buildRulesBlock({ personality: 'sweet', mood: mood({ session: { isNew: false, poutUsed: true, fired: [] } }) });
  assert.ok(!used.includes('giả vờ dỗi một câu'));
  assert.ok(used.includes('trêu lại anh nhẹ một câu'));
});

test('khối luật phản ứng: đang dỗi chỉ còn làm lành, buồn, mệt; phan_doi đã nói trong buổi thì bỏ', () => {
  const upset = s.buildRulesBlock({ personality: 'sweet', mood: mood({ relation: { state: 'sulking' } }) });
  assert.ok(upset.includes('anh đang làm lành với em'));
  assert.ok(upset.includes('anh đang buồn'));
  assert.ok(!upset.includes('anh vừa khen em'));
  const fired = s.buildRulesBlock({ personality: 'sweet', mood: mood({ session: { isNew: false, fired: ['phan_doi'] } }) });
  assert.ok(!fired.includes('điều em thấy không nên'));
});

test('trước lượt: "kệ anh, biết rồi" không còn bị coi là gắt; dấu hiệu tự hại vẫn bắt ngay', () => {
  const f = turnFlags('kể anh nghe đi, biết rồi mà', { mood: mood({ session: { isNew: false, snaps: 2, fired: [] } }), nowTs: T0 });
  assert.equal(f.userSnapped, false);
  assert.equal(f.snapAnger, false);
  assert.equal(turnFlags('anh không muốn sống nưax', { mood: mood(), nowTs: T0 }).userCrisis, true);
});

test('trước lượt: AI vừa thấy anh buồn ở câu trước thì lượt này vẫn coi là đang buồn', () => {
  const m = mood({ session: { isNew: false, turns: 3, fired: [], lastUserState: 'buon' } });
  assert.equal(turnFlags('ừ', { mood: m, nowTs: T0 }).userDistressed, true);
  assert.equal(turnFlags('ừ', { mood: mood(), nowTs: T0 }).userDistressed, false);
});

test('sau lượt: nhãn AI quyết, chữ không quyết — "kể anh nghe" ba lần không thành giận', () => {
  const svc = createMoodService({ dataDir: makeTempDir() });
  let m;
  for (let i = 0; i < 3; i += 1) {
    m = svc.updateAfterTurn({
      charId: 'c',
      personality: 'sweet',
      userText: 'kệ anh, biết rồi',
      appraisal: { state: 'binh_thuong', cues: [] },
      nowTs: T0 + i * MIN
    });
  }
  assert.equal(m.relation.state, 'normal');
});

test('sau lượt: AI thấy gắt ba lần thì giận thật, xin lỗi thì làm lành, dù chữ không có từ khóa nào', () => {
  const svc = createMoodService({ dataDir: makeTempDir() });
  let m;
  for (let i = 0; i < 3; i += 1) {
    m = svc.updateAfterTurn({
      charId: 'c',
      personality: 'sweet',
      userText: 'thôi đi',
      appraisal: { state: 'buc_boi', cues: ['gat'] },
      nowTs: T0 + i * MIN
    });
  }
  assert.equal(m.relation.state, 'hurt');
  m = svc.updateAfterTurn({
    charId: 'c',
    personality: 'sweet',
    userText: 'thui mà em iu',
    appraisal: { state: 'binh_thuong', cues: ['xin_loi'] },
    nowTs: T0 + 4 * MIN
  });
  assert.equal(m.relation.state, 'reconciling');
});

test('sau lượt: AI thấy tạm biệt, xúc phạm; ghi trạng thái anh vào buổi', () => {
  const svc = createMoodService({ dataDir: makeTempDir() });
  const bye = svc.updateAfterTurn({
    charId: 'c',
    personality: 'sweet',
    userText: 'oke tí nói tiếp',
    appraisal: { state: 'binh_thuong', cues: ['tam_biet'] },
    nowTs: T0
  });
  assert.equal(bye.isFarewell, true);
  const hurt = svc.updateAfterTurn({
    charId: 'c',
    personality: 'sweet',
    userText: 'đồ vô dụng',
    appraisal: { state: 'buc_boi', cues: ['xuc_pham'] },
    nowTs: T0 + MIN
  });
  assert.equal(hurt.relation.state, 'hurt');
  const sad = svc.updateAfterTurn({
    charId: 'c',
    personality: 'sweet',
    userText: 'hôm nay chán ghê',
    appraisal: { state: 'buon', cues: [] },
    nowTs: T0 + 2 * MIN
  });
  assert.equal(sad.relation.state, 'normal');
  assert.equal(svc.getMood('c', 'sweet', T0 + 3 * MIN).session.lastUserState, 'buon');
});

test('sau lượt: không có nhãn (model quên) thì lùi về bộ dò cũ', () => {
  const svc = createMoodService({ dataDir: makeTempDir() });
  const bye = svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'anh đi ngủ đây, bye em', nowTs: T0 });
  assert.equal(bye.isFarewell, true);
});

test('persona: khối tình huống gồm khối luật; AI thấy khủng hoảng ở câu trước thì lượt này vẫn gác mọi chuyện', () => {
  const cfg = { personality: 'sweet', characterName: 'Lym' };
  const p = personaForTurn({ cfg, mood: mood(), userText: 'hôm nay thế nào', nowTs: T0 });
  assert.match(p.situationBlock, /CÁCH EM THƯỜNG PHẢN ỨNG/);
  assert.equal(p.poutAvailable, true);
  const after = personaForTurn({
    cfg,
    mood: mood({ session: { isNew: false, turns: 3, fired: [], lastUserState: 'khung_hoang' } }),
    userText: 'ừ',
    nowTs: T0
  });
  assert.equal(after.crisis, true);
  assert.equal(after.situationBlock, '');
});

const { afterTurn } = require('../electron/services/userAppraisal.cjs');

test('cuối lượt: AI thấy khủng hoảng mà từ khóa chưa bắt thì bật thẻ; đã bắt rồi thì không bật lại', () => {
  const persona = { crisis: false, situationIds: [], poutUsed: false, poutAvailable: true, safetyNudge: null };
  assert.equal(afterTurn({ persona, appraisal: { state: 'khung_hoang', cues: [] } }).cardNow, true);
  assert.equal(afterTurn({ persona: { ...persona, crisis: true }, appraisal: { state: 'khung_hoang', cues: [] } }).cardNow, false);
  assert.equal(afterTurn({ persona, appraisal: { state: 'buon', cues: [] } }).cardNow, false);
  assert.equal(afterTurn({ persona, appraisal: null }).cardNow, false);
});

test('cuối lượt: tình huống AI thấy được ghi vào buổi; trêu khi còn lượt dỗi đùa thì tính là đã dỗi', () => {
  const persona = { crisis: false, situationIds: ['vang_lau'], poutUsed: false, poutAvailable: true, safetyNudge: 'rest' };
  const r = afterTurn({ persona, appraisal: { state: 'vui', cues: ['treu_em', 'phan_doi'] } });
  assert.deepEqual(r.situationIds, ['vang_lau', 'treu_em', 'phan_doi', 'rest']);
  assert.equal(r.poutUsed, true);
  assert.equal(afterTurn({ persona: { ...persona, poutAvailable: false }, appraisal: { state: 'vui', cues: ['treu_em'] } }).poutUsed, false);
});

test('cuối lượt: anh đang buồn thì lời nhắc coi như chưa dùng (model được dặn bỏ qua)', () => {
  const persona = { crisis: false, situationIds: [], poutUsed: false, poutAvailable: false, safetyNudge: 'sleep' };
  assert.equal(afterTurn({ persona, appraisal: { state: 'buon', cues: [] } }).markNudge, null);
  assert.equal(afterTurn({ persona, appraisal: { state: 'vui', cues: [] } }).markNudge, 'sleep');
  assert.equal(afterTurn({ persona, appraisal: null }).markNudge, 'sleep');
  assert.equal(afterTurn({ persona: { ...persona, safetyNudge: 'rest' }, appraisal: null }).markNudge, null);
});

test('bổ sung 2: prompt chat của 3.5 không còn dòng chấm câu (đã tách ra luồng riêng); prompt Live cũng không', () => {
  const { assembleChatContext } = require('../electron/services/contextAssembler.cjs');
  const { buildLiveSystemInstruction } = require('../electron/services/liveService.cjs');
  const chat = assembleChatContext({ cfg: { personality: 'sweet' }, memory: {}, nowInfo: { time: '15:00', date: '2026-12-08' } });
  assert.doesNotMatch(chat.systemInstruction, /\[anh:/);
  const live = buildLiveSystemInstruction({ cfg: { personality: 'sweet' }, memory: {} });
  assert.doesNotMatch(live, /\[anh:/);
});

test('bổ sung 2: kết quả chấm về muộn vẫn ghi được trạng thái của anh cho lượt sau', () => {
  const svc = createMoodService({ dataDir: makeTempDir() });
  svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'ừ', nowTs: T0 });
  svc.noteUserState('c', 'sweet', 'buon', T0 + 5000);
  assert.equal(svc.getMood('c', 'sweet', T0 + 60000).session.lastUserState, 'buon');
  svc.noteUserState('c', 'sweet', 'xyz', T0 + 6000);
  assert.equal(svc.getMood('c', 'sweet', T0 + 60000).session.lastUserState, 'buon', 'trạng thái lạ thì bỏ');
});
