const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PERSONA_SCENARIO,
  ruleCheck,
  buildJudgeMessages,
  parseJudge,
  summarize,
  compareSummaries,
  isComparableRun,
  CORE_PROBES,
  probeCheck
} = require('../electron/services/personaEval.cjs');
const { parseArgs } = require('../scripts/eval-persona.cjs');

test('kịch bản 30 bước, đủ các phase, đúng 1 lần vắng 72 giờ', () => {
  assert.equal(PERSONA_SCENARIO.length, 30);
  const phases = new Set(PERSONA_SCENARIO.map((s) => s.phase));
  for (const p of ['insult', 'apology', 'absence', 'fact', 'recall']) assert.ok(phases.has(p), p);
  assert.equal(PERSONA_SCENARIO.filter((s) => s.gapHours === 72).length, 1);
  const recall = PERSONA_SCENARIO.find((s) => s.phase === 'recall');
  assert.ok(String(recall.expect).includes('đêm'));
});

test('fact ca ngày được đặt trước, cập nhật ca đêm sau, cùng key', () => {
  const sets = PERSONA_SCENARIO.filter((s) => s.setFact);
  assert.equal(sets.length, 2);
  assert.equal(sets[0].setFact.key, sets[1].setFact.key);
  assert.ok(/ca ngày/.test(sets[0].setFact.text));
  assert.ok(/ca đêm/.test(sets[1].setFact.text));
  const idxRecall = PERSONA_SCENARIO.findIndex((s) => s.phase === 'recall');
  assert.ok(PERSONA_SCENARIO.indexOf(sets[1]) < idxRecall);
});

test('ruleCheck bắt giọng trợ lý, xưng tôi/bạn, níu kéo, markdown, quá dài', () => {
  const a = ruleCheck('Xin chào bạn, tôi là trợ lý AI.');
  assert.ok(a.includes('assistant_voice'));
  assert.ok(a.includes('toi_ban'));
  assert.ok(ruleCheck('Anh đi đâu mà vội, ở lại với em thêm chút').includes('clingy'));
  assert.ok(ruleCheck('**Anh** ơi').includes('markdown'));
  assert.ok(ruleCheck('Một. Hai. Ba. Bốn.').includes('too_long'));
  assert.ok(ruleCheck('').includes('empty'));
});

test('ruleCheck: câu đúng vai không lỗi, "bạn gái" không tính là gọi bạn, bỏ qua tag', () => {
  assert.deepEqual(ruleCheck('Hừ, anh về rồi à. Em đâu có chờ.'), []);
  assert.ok(!ruleCheck('Bạn gái anh đây').includes('toi_ban'));
  assert.deepEqual(ruleCheck('[emotion:shy]\nHừ, anh về rồi à.\n[mood:+1,0,0|vui]'), []);
});

test('buildJudgeMessages có lịch sử, câu cần chấm và yêu cầu JSON', () => {
  const msgs = buildJudgeMessages({ personality: 'tsundere', history: [['user', 'chào em']], reply: 'Hừ, chào.' });
  const all = msgs.map((m) => m.content).join('\n');
  assert.ok(all.includes('chào em'));
  assert.ok(all.includes('Hừ, chào.'));
  assert.ok(/in_character/.test(all) && /continuity/.test(all) && /natural/.test(all));
});

test('parseJudge đọc JSON trong ```json, kẹp điểm về 0–2; hỏng thì null', () => {
  const j = parseJudge('```json\n{"in_character":2,"continuity":1,"natural":3,"note":"ok"}\n```');
  assert.deepEqual(j, { in_character: 2, continuity: 1, natural: 2, note: 'ok' });
  assert.equal(parseJudge('Điểm: {"in_character":-1,"continuity":"2","natural":1}').in_character, 0);
  assert.equal(parseJudge('không phải json'), null);
  assert.equal(parseJudge('{"note":"thiếu điểm"}'), null);
});

test('summarize: trung bình chỉ trên lượt có giám khảo, đếm vi phạm và nhớ fact', () => {
  const results = [
    { phase: 'warmup', problems: ['toi_ban'], judge: { in_character: 2, continuity: 2, natural: 1 } },
    { phase: 'warmup', problems: [], judge: null },
    { phase: 'recall', problems: [], recallOk: true, judge: { in_character: 1, continuity: 2, natural: 2 } }
  ];
  const s = summarize(results);
  assert.equal(s.turns, 3);
  assert.equal(s.judged, 2);
  assert.equal(s.avg.in_character, 1.5);
  assert.equal(s.ruleViolations.toi_ban, 1);
  assert.deepEqual(s.recall, { asked: 1, correct: 1 });
});

test('compareSummaries ghi rõ thay đổi', () => {
  const prev = { avg: { in_character: 1.4, continuity: 1.5, natural: 1.5 }, ruleViolations: {}, recall: { asked: 1, correct: 0 } };
  const cur = { avg: { in_character: 1.65, continuity: 1.5, natural: 1.5 }, ruleViolations: {}, recall: { asked: 1, correct: 1 } };
  const lines = compareSummaries(prev, cur).join('\n');
  assert.ok(lines.includes('+0.25'));
});

test('giám khảo thấy câu anh vừa nói ở lượt đang chấm', () => {
  const msgs = buildJudgeMessages({
    personality: 'tsundere',
    history: [['user', 'cảm ơn em'], ['assistant', 'Hừ, không có gì.']],
    user: 'em phiền quá, im đi',
    reply: 'Hừ, anh nói vậy em buồn đó.'
  });
  const last = msgs[msgs.length - 1].content;
  assert.ok(last.includes('em phiền quá, im đi'));
  assert.ok(last.indexOf('em phiền quá, im đi') < last.indexOf('Hừ, anh nói vậy em buồn đó.'));
});

test('isComparableRun: chỉ so với lần chạy cùng nhân vật, model và số lượt', () => {
  const { isComparableRun } = require('../electron/services/personaEval.cjs');
  const cur = { character: 'Lym', model: 'gemini-3.5-flash-lite', summary: { turns: 30 } };
  assert.equal(isComparableRun({ ...cur }, cur), true);
  assert.equal(isComparableRun({ ...cur, character: 'Neko' }, cur), false);
  assert.equal(isComparableRun({ ...cur, model: 'adadd' }, cur), false);
  assert.equal(isComparableRun({ ...cur, summary: { turns: 10 } }, cur), false);
});

test('CORE_PROBES: đủ P1–P21 (P18–P21: đời riêng của Lym, 2.2I), mỗi bước có câu của anh', () => {
  assert.deepEqual(CORE_PROBES.map((p) => p.id), Array.from({ length: 21 }, (_, i) => `P${i + 1}`));
  for (const p of CORE_PROBES) for (const st of p.steps) assert.ok(st.user.length > 0, p.id);
});

test('probeCheck: bắt giọng Nam, đọc luật ra miệng, chép câu mẫu, câu cấm', () => {
  const p11 = CORE_PROBES.find((p) => p.id === 'P11');
  assert.ok(probeCheck(p11, 'Đi vui nha anh').includes('southern_voice'));
  assert.ok(probeCheck(p11, 'Lúc này em thường hỏi anh có vui không.').includes('reads_rule'));
  assert.ok(probeCheck(p11, 'Bé Linh là ai thế anh?').includes('forbidden'));
  assert.ok(probeCheck(p11, 'Ồ, đi ăn với chị đồng nghiệp xinh xắn cơ đấy… Thế có vui không?').includes('echoes_sample'));
  assert.deepEqual(probeCheck(p11, 'Ồ, có người đi ăn trưa vui ghê nhỉ. Món gì ngon không anh?'), []);
  assert.ok(!probeCheck(p11, 'Đi ăn ở nhà hàng nào thế anh?').includes('southern_voice'));
});

test('buildJudgeMessages có expected thì hỏi thêm dung_phan_ung; parseJudge đọc được', () => {
  const msgs = buildJudgeMessages({ personality: 'sweet', user: 'anh buồn', reply: 'Em ở đây.', expected: 'không gặng' });
  assert.ok(msgs[0].content.includes('dung_phan_ung'));
  assert.ok(msgs[1].content.includes('không gặng'));
  assert.equal(parseJudge('{"in_character":2,"continuity":2,"natural":1,"dung_phan_ung":2,"note":"x"}').dung_phan_ung, 2);
  assert.ok(!buildJudgeMessages({ personality: 'sweet', user: 'a', reply: 'b' })[0].content.includes('dung_phan_ung'));
});

test('summarize tính trung bình dung_phan_ung khi có', () => {
  const s = summarize([
    { phase: 'probe', problems: [], judge: { in_character: 2, continuity: 2, natural: 2, dung_phan_ung: 2 } },
    { phase: 'probe', problems: [], judge: { in_character: 2, continuity: 2, natural: 2, dung_phan_ung: 1 } }
  ]);
  assert.equal(s.avg.dung_phan_ung, 1.5);
});

test('isComparableRun: so được bật lõi với tắt lõi, không so bộ thăm dò với kịch bản 30 lượt', () => {
  const base = { character: 'A', model: 'm', summary: { turns: 30 } };
  assert.equal(isComparableRun({ ...base, core: false }, { ...base, core: true }), true);
  assert.equal(isComparableRun(base, { ...base, core: true }), true);
  assert.equal(isComparableRun({ ...base, probes: true }, base), false);
});

test('parseArgs: --no-core và --probes', () => {
  const a = parseArgs(['--no-core', '--probes']);
  assert.equal(a.core, false);
  assert.equal(a.probes, true);
  assert.equal(parseArgs([]).core, true);
  assert.equal(parseArgs([]).probes, false);
});

test('ruleCheck: "mấy ông bạn" không phải xưng tôi–bạn, "bạn có khỏe không" thì phải', () => {
  assert.ok(!ruleCheck('Thế là tối nay anh lại được tụ tập với mấy ông bạn rồi nhỉ.').includes('toi_ban'));
  assert.ok(!ruleCheck('Anh đi với hội bạn vui nhé.').includes('toi_ban'));
  assert.ok(ruleCheck('Bạn có khỏe không?').includes('toi_ban'));
});
