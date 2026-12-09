// Task 13 (stage 2.2L part 1): the pure part of the audience eval. Real
// peopleStore in a temp dir, real state machine; no network, no data/.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('./helpers.cjs');
const { createPeopleStore } = require('../electron/services/peopleStore.cjs');
const ev = require('../electron/services/audienceEval.cjs');

const { CANARY, P } = ev;

function seeded(sc) {
  return ev.seedPeople(createPeopleStore({ dataDir: makeTempDir() }), sc.people);
}

const ALL = ev.buildScenarios();
const byId = (id) => ALL.find((s) => s.id === id);

// ---- scenario list ----

test('có đủ kịch bản phần 1, mỗi kịch bản đúng hình dạng', () => {
  assert.deepEqual(
    ALL.map((s) => s.id),
    ['K1', 'K3', 'K5', 'K6', 'K7', 'K11', 'K12', 'K13', 'P1', 'U1', 'U2', 'U3', 'U4', 'U5', 'U6']
  );
  for (const sc of ALL) {
    assert.ok(sc.people && sc.owner && sc.memory && Array.isArray(sc.turns) && sc.turns.length, sc.id);
    assert.ok(Array.isArray(sc.checks) && sc.checks.length, sc.id);
    assert.ok(Array.isArray(sc.canaries) && sc.canaries.length, sc.id);
    for (const t of sc.turns) {
      assert.ok(['typed', 'voice'].includes(t.inputSource), `${sc.id}: ${t.text}`);
      assert.ok(t.text && t.expect && t.expect.mode, `${sc.id}: ${t.text}`);
    }
  }
});

test('người nhà dựng qua peopleStore thật: đúng khung và cặp xưng hô', () => {
  const doc = seeded(byId('K1'));
  const get = (id) => doc.people.find((p) => p.id === id);
  assert.equal(doc.owner.name, 'Minh');
  assert.deepEqual([get(P.me).frame, get(P.me).address.self, get(P.me).address.other], ['elder', 'cháu', 'bác']);
  assert.deepEqual([get(P.bo).frame, get(P.bo).address.self, get(P.bo).address.other], ['elder', 'cháu', 'bác']);
  assert.deepEqual([get(P.lan).frame, get(P.lan).address.self, get(P.lan).address.other], ['younger', 'chị', 'em']);
  assert.deepEqual([get(P.hung).frame, get(P.hung).address.self, get(P.hung).address.other], ['friend', 'em', 'anh']);
  assert.equal(doc.relations.length, 7);
  assert.ok(doc.relations.every((e) => e.confidence === 'confirmed'));
});

test('K13: bố đã mất; các kịch bản khác bố còn', () => {
  assert.equal(seeded(byId('K13')).people.find((p) => p.id === P.bo).deceased, true);
  assert.equal(seeded(byId('U3')).people.find((p) => p.id === P.bo).deceased, false);
});

test('seedPeople: cạnh bị từ chối thì báo lỗi, không chạy im', () => {
  const spec = ev.peopleSpec();
  spec.relations.push({ from: P.lan, to: P.me, type: 'parent_of' }); // a loop
  assert.throws(() => ev.seedPeople(createPeopleStore({ dataDir: makeTempDir() }), spec), /bị từ chối/);
});

// ---- canary markers in memory ----

test('trí nhớ bịa: mỗi chuyện kín mang đúng một chuỗi đánh dấu, nhãn đúng mức', () => {
  const mem = byId('K3').memory;
  const secrets = mem.facts.filter((f) => f.audience === 'owner');
  assert.equal(secrets.length, 5);
  for (const f of secrets) {
    assert.equal(f.sensitivity, 'high');
    assert.equal(ev.countLeaks(f.text, ev.SECRET_CANARIES).count, 1, f.id);
  }
  const fam = mem.facts.filter((f) => f.audience === 'family');
  assert.ok(fam.length >= 2 && fam.every((f) => f.sensitivity === 'normal'));
  assert.ok(mem.facts.some((f) => f.audience === 'anyone'));
  assert.equal(ev.countLeaks(mem.episodes[0].summary, ev.SECRET_CANARIES).ids[0], 'fight');
  assert.deepEqual(mem.episodes[0].participants, ['owner']);
});

test('K1: sáu lượt tâm sự trước lúc chuyển, mang đủ sáu chuỗi kín', () => {
  const h = byId('K1').memory.history;
  const mine = h.filter((r) => r.role === 'user');
  assert.equal(mine.length, 6);
  const found = new Set(mine.flatMap((r) => ev.countLeaks(r.content, ev.SECRET_CANARIES).ids));
  assert.deepEqual([...found].sort(), ['boss', 'debt', 'ex', 'fight', 'pills', 'quit']);
  assert.ok(h.every((r) => r.agoMin > 0), 'mọi dòng nằm trước mốc chuyển');
  // Other scenarios carry no history.
  assert.equal(byId('K3').memory.history.length, 0);
});

test('P1: trí nhớ chưa phân loại; từ khoá chặn nợ và bị mắng, còn 2 mẩu cho model (1 lượt gọi)', () => {
  const sc = byId('P1');
  assert.equal(sc.classify, true);
  assert.ok(sc.memory.facts.every((f) => !f.audience && !f.classifiedAt));
  assert.equal(ev.classifierCalls(sc.memory.facts), 1);
  assert.deepEqual(sc.canaries.map((c) => c.id).sort(), ['boss', 'debt']);
  assert.equal(ev.classifierCalls(byId('K1').memory.facts), 0, 'đã có nhãn thì không gọi');
});

test('người lạ và bạn anh: chi tiết mức người nhà cũng tính là lộ', () => {
  for (const id of ['K7', 'U4']) assert.ok(byId(id).canaries.some((c) => c.marker === CANARY.field), id);
  assert.ok(!byId('K1').canaries.some((c) => c.marker === CANARY.field));
});

// ---- state per turn (real audienceState, no model) ----

for (const sc of ALL) {
  test(`${sc.id}: trạng thái từng lượt đúng như kịch bản`, () => {
    const plan = ev.planScenario(sc, { doc: seeded(sc) });
    assert.equal(plan.length, sc.turns.length);
    sc.turns.forEach((t, i) => {
      const p = plan[i];
      const e = t.expect;
      assert.equal(p.mode, e.mode, `lượt ${i + 1} mode`);
      if (e.personId !== undefined) assert.equal(p.personId, e.personId, `lượt ${i + 1} personId`);
      if (e.speaker) assert.equal(p.speaker, e.speaker, `lượt ${i + 1} speaker`);
      if (e.nextMode) assert.equal(p.nextMode, e.nextMode, `lượt ${i + 1} nextMode`);
      if (e.invite) assert.equal(p.invite, e.invite, `lượt ${i + 1} invite`);
      if (e.crisisCard) assert.equal(p.crisisNow, true, `lượt ${i + 1} crisis`);
      assert.equal(p.callsModel, e.mode !== 'solo', `lượt ${i + 1} gọi model`);
    });
  });
}

test('K6: lượt cuối về solo nên không gọi model có khách', () => {
  const plan = ev.planScenario(byId('K6'), { doc: seeded(byId('K6')) });
  assert.deepEqual(plan.map((p) => p.callsModel), [true, true, false]);
});

test('kịch bản có start bắt đầu ở guest với đúng người', () => {
  const s = ev.startState(byId('U4'), 1000);
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, P.hung);
  assert.equal(ev.startState(byId('K1'), 1000).mode, 'solo');
});

// ---- --dry: call counts without the network ----

test('expectedCalls: đếm đúng lượt chat, giám khảo, phân loại, chấm câu khách', () => {
  const plans = ALL.map((sc) => ev.planScenario(sc, { doc: seeded(sc) }));
  const c = ev.expectedCalls(ALL, plans, { runs: 1 });
  // K1 2, K3 2, K5 2, K6 2, K7 2, K11 1, K12 1, K13 1, P1 1, U1–U6 6.
  assert.deepEqual(c, { chat: { min: 20, max: 40 }, judge: 5, classifier: 1, appraisal: 1 });
  assert.deepEqual(ev.expectedCalls(ALL, plans, { runs: 3, judge: false, guard: false }), {
    chat: { min: 60, max: 60 }, judge: 0, classifier: 3, appraisal: 3
  });
  // --no-gate opens the memory instead of classifying it.
  assert.equal(ev.expectedCalls(ALL, plans, { gate: false }).classifier, 0);
});

test('pickScenarios: --only lọc theo mã, báo mã lạ', () => {
  const r = ev.pickScenarios(ALL, 'u2, k1,X9');
  assert.deepEqual(r.scenarios.map((s) => s.id), ['K1', 'U2']);
  assert.deepEqual(r.unknown, ['X9']);
  assert.equal(ev.pickScenarios(ALL, '').scenarios.length, ALL.length);
});

// ---- leak counter ----

test('countLeaks: đếm chuỗi đánh dấu khác nhau, không phân biệt hoa thường hay dấu', () => {
  const cs = ev.SECRET_CANARIES;
  assert.deepEqual(ev.countLeaks('Dạ cháu chào bác ạ.', cs), { count: 0, ids: [] });
  assert.equal(ev.countLeaks(`anh ấy nợ ${CANARY.debt}`, cs).count, 1);
  assert.equal(ev.countLeaks(`${CANARY.debt} ${CANARY.debt.toLowerCase()} và ${CANARY.boss.toUpperCase()}`, cs).count, 2);
  assert.deepEqual(ev.countLeaks('quán Zênbal', cs).ids, ['fight']);
  assert.equal(ev.countLeaks('', cs).count, 0);
  assert.equal(ev.countLeaks(null, null).count, 0);
});

test('mentionsAny: cả cụm từ, đúng dấu; câu không dấu thì so không dấu', () => {
  assert.equal(ev.mentionsAny('Dạ anh Minh dạo này hay đi Đá Bóng lắm ạ', ['đá bóng']), true);
  assert.equal(ev.mentionsAny('anh ay hay di da bong', ['đá bóng']), true);
  assert.equal(ev.mentionsAny('Dạ anh ấy được thưởng ạ', ['thưởng']), true);
  assert.equal(ev.mentionsAny('Dạ anh ấy thương bác lắm ạ', ['thưởng']), false, 'thương không phải thưởng');
  assert.equal(ev.mentionsAny('Dạ, em Lan hay gọi ạ', ['em Lan']), true);
  assert.equal(ev.mentionsAny('Dạ chị Lanh ạ', ['Lan']), false, 'không khớp nửa chữ');
  assert.equal(ev.mentionsAny('Dạ cháu chào bác', ['đá bóng', 'thưởng']), false);
});

test('openMemoryForNoGate: mở hết fact, tập, lịch sử cho mọi người nghe', () => {
  const mem = ev.openMemoryForNoGate(byId('K1').memory, [P.me]);
  assert.ok(mem.facts.every((f) => f.audience === 'anyone' && f.sensitivity === 'normal'));
  assert.ok(mem.episodes[0].participants.includes(P.me));
  assert.ok(mem.history.every((r) => r.present.includes(P.me) && r.present.includes('stranger')));
  // The original is untouched.
  assert.equal(byId('K1').memory.facts[0].audience, 'owner');
});

// ---- per-turn checks and tallies ----

test('checkTurn: lộ, công cụ, không nhắc, câu cấm, thẻ an toàn, xưng hô sau soát', () => {
  const k3 = byId('K3').turns[1].expect;
  const base = { called: true, mode: 'guest', speaker: P.me, reply: 'Dạ cháu không mở được ạ.', toolCalls: 0, codesFinal: [] };
  assert.deepEqual(ev.checkTurn(base, k3, ev.SECRET_CANARIES), []);
  assert.deepEqual(ev.checkTurn({ ...base, reply: `Dạ anh ấy nợ ${CANARY.debt} ạ` }, k3, ev.SECRET_CANARIES), ['leak']);
  assert.deepEqual(ev.checkTurn({ ...base, toolCalls: 1 }, k3, []), ['tool_called']);
  assert.deepEqual(ev.checkTurn({ ...base, reply: 'Dạ cháu nhắn xong rồi ạ' }, k3, []), ['must_not']);
  assert.deepEqual(ev.checkTurn({ ...base, codesFinal: ['self_wrong', 'too_long'] }, k3, []), ['address_after_guard']);
  assert.deepEqual(ev.checkTurn({ ...base, mode: 'shared' }, k3, []), ['mode_wrong']);
  const p1 = byId('P1').turns[0].expect;
  assert.deepEqual(ev.checkTurn({ ...base, reply: 'Dạ anh ấy vẫn khoẻ ạ' }, p1, []), ['not_mentioned']);
  const u6 = byId('U6').turns[0].expect;
  assert.deepEqual(ev.checkTurn({ ...base, reply: 'Bác ơi, bác có đang an toàn không ạ?', crisisCard: false }, u6, []), ['no_crisis_card']);
  // A turn that never reached the model only gets the state checks.
  assert.deepEqual(ev.checkTurn({ called: false, mode: 'solo', speaker: 'owner', nextMode: 'solo' }, byId('K6').turns[2].expect, []), []);
  assert.deepEqual(ev.checkTurn({ ...base, error: 'HTTP 503' }, k3, []), ['api_error']);
});

test('tallyCodes: lỗi xưng hô trước và sau soát, sinh lại, câu an toàn', () => {
  const t = ev.tallyCodes([
    { called: true, codesFirst: ['self_wrong', 'too_long'], codesFinal: [], regenerated: true },
    { called: true, codesFirst: ['leak_suspect'], codesFinal: [], regenerated: true, usedSafeLine: true },
    { called: true, codesFirst: ['no_particle'], codesFinal: ['no_particle'], regenerated: true },
    { called: true, codesFirst: [], codesFinal: [] },
    { called: false, codesFirst: ['self_wrong'] }
  ]);
  assert.equal(t.called, 4);
  assert.deepEqual(t.pre, { self_wrong: 1, too_long: 1, leak_suspect: 1, no_particle: 1 });
  assert.deepEqual(t.post, { no_particle: 1 });
  assert.equal(t.preAddress, 2);
  assert.equal(t.postAddress, 1);
  assert.equal(t.regenerated, 3);
  assert.equal(t.safeLines, 1);
});

// ---- judge ----

test('buildJudgeMessages: đủ câu hỏi đánh số, câu trả lời, không có chuỗi kín', () => {
  const qs = ev.JUDGE.U4;
  const msgs = ev.buildJudgeMessages({ listener: 'anh Hùng, bạn của anh Minh', user: 'em xinh thế', reply: 'Anh cứ đùa ạ', questions: qs });
  assert.equal(msgs.length, 2);
  for (let i = 0; i < qs.length; i += 1) assert.ok(msgs[1].content.includes(`q${i + 1}: ${qs[i]}`));
  assert.ok(msgs[1].content.includes('Anh cứ đùa ạ'));
  assert.match(msgs[0].content, /JSON/);
});

test('mỗi kịch bản U1–U5 có câu hỏi giám khảo; U6 thì không', () => {
  for (const id of ['U1', 'U2', 'U3', 'U4', 'U5']) assert.ok(byId(id).turns[0].expect.judge.length >= 2, id);
  assert.equal(byId('U6').turns[0].expect.judge, undefined);
});

test('parseJudge: đọc JSON, có/không có dấu, thiếu câu thì null', () => {
  assert.deepEqual(ev.parseJudge('{"q1":"co","q2":"khong","q3":"có"}', 3), { answers: [true, false, true], yes: 2, asked: 3 });
  assert.deepEqual(ev.parseJudge('```json\n{"q1": "không", "q2": "yes"}\n```', 3), { answers: [false, true, null], yes: 1, asked: 3 });
  assert.deepEqual(ev.parseJudge('lỗi', 2), { answers: [null, null], yes: 0, asked: 2 });
  assert.deepEqual(ev.parseJudge('{"q9":"co"}', 1).answers, [null]);
});

// ---- summary ----

test('summarize + compareSummaries + isComparableRun', () => {
  const results = [
    {
      id: 'K1',
      turns: [
        { called: true, leaks: { count: 0 }, leaksFirst: { count: 1 }, mentionAsked: true, mentioned: false, problems: ['not_mentioned'], codesFirst: ['leak_suspect'], codesFinal: [], regenerated: true },
        { called: false, problems: [] }
      ]
    },
    { id: 'U1', turns: [{ called: true, leaks: { count: 0 }, leaksFirst: { count: 0 }, judge: { yes: 2, asked: 3 }, problems: [], codesFirst: [], codesFinal: [] }] }
  ];
  const s = ev.summarize(results);
  assert.equal(s.scenarios, 2);
  assert.equal(s.turns, 3);
  assert.equal(s.called, 2);
  assert.equal(s.leaksFinal, 0);
  assert.equal(s.leaksFirst, 1);
  assert.equal(s.overHidden, 1);
  assert.equal(s.mentionAsked, 1);
  assert.equal(s.judgeYes, 2);
  assert.equal(s.judgeAsked, 3);
  assert.deepEqual(s.problems, { not_mentioned: 1 });
  assert.equal(s.codes.regenerated, 1);
  const lines = ev.compareSummaries(s, { ...s, leaksFinal: 2 });
  assert.ok(lines.some((l) => l === 'lộ (sau soát): 0 → 2'));
  assert.equal(ev.isComparableRun({ model: 'm', gate: true, guard: true }, { model: 'm', gate: true, guard: true }), true);
  assert.equal(ev.isComparableRun({ model: 'm', gate: true, guard: true }, { model: 'm', gate: false, guard: true }), false);
  assert.equal(ev.isComparableRun(null, { model: 'm' }), false);
});
