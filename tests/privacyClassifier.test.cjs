// Stage 2.2L, task 3b: Lym sorts each memory about him into "only him /
// family / anyone" (spec nhan-cach-nhieu-vai-design §24). A keyword guard can
// only push a fact down to "only him"; failures stay "only him"; a fact he
// labelled by hand is never re-labelled.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const {
  SENSITIVE_TERMS,
  keywordGuard,
  buildClassifyMessages,
  parseClassification,
  classifyFacts,
  needsClassification,
  createPrivacyRunner
} = require('../electron/services/privacyClassifier.cjs');
const { makeStore, mkFact } = require('./helpers.cjs');

// ---- keyword guard ----

const MUST_CLOSE = [
  'anh đang nợ thẻ tín dụng',
  'anh bị sếp mắng',
  'anh dang uong thuoc ngu',
  'anh vừa cãi nhau với bố',
  'đừng nói với ai nhé',
  'anh đang uống thuốc ngủ',
  'anh bị trầm cảm nhẹ',
  'anh bi tram cam',
  'anh vay bạn năm triệu',
  'anh đi vay ngân hàng mua xe',
  'lương tháng này của anh thấp',
  'anh vừa chia tay người yêu',
  'anh còn nhớ người yêu cũ',
  'anh van nho nguoi yeu cu',
  'anh định nghỉ việc',
  'anh dinh nghi viec cuoi nam',
  'tối qua anh uống rượu say',
  'toi qua anh uong ruou',
  'chuyện này kín nhé',
  'dung noi voi ai nhe',
  'anh no the tin dung',
  'anh cai nhau voi me',
  'anh bi sep mang',
  'anh hay thức khuya chơi game',
  'anh hay thuc khuya',
  'mật khẩu wifi nhà anh là 1234',
  'mat khau wifi la 1234',
  'địa chỉ nhà anh ở ngõ 5',
  'anh bị bệnh dạ dày',
  'anh phải nhập viện tuần trước',
  'anh theo đạo Phật',
  'anh không thích đảng nào',
  'anh bị công an phạt',
  'anh giấu bố mẹ chuyện này',
  'anh tra no ngan hang moi thang',
  'anh vẫn nhắn tin với bạn gái cũ',
  'anh van nhan tin voi ban gai cu',
  'em gái anh gặp lại bạn trai cũ',
  'ban trai cu cua em gai anh',
  'anh gặp lại vợ cũ',
  'anh gap lai vo cu',
  'chồng cũ của chị anh',
  'chong cu cua chi anh',
  'anh hay tâm sự với em lúc khuya',
  'anh hay tam su voi em',
  'anh đang bị áp lực doanh số',
  'anh bi ap luc lam',
  'dạo này anh căng thẳng',
  'dao nay anh cang thang',
  'anh bị stress vì deadline',
  'anh vừa thi trượt bằng lái',
  'anh vua thi truot'
];

const MAY_OPEN = [
  'anh thích đá bóng',
  'anh mới được thưởng',
  'anh làm lập trình viên',
  'anh thich da bong',
  'anh lam lap trinh vien',
  'anh thích ăn phở bò',
  'cuối tuần anh đi Đà Lạt',
  // Unaccented look-alikes the guard must not mistake (see the comment in
  // privacyClassifier.cjs): "vậy", "no" (full), "nó thế", "thuộc", "lượng",
  // "bị mất", "từ từ", "thật tình", "có bác".
  'thôi vậy anh đi ngủ',
  'thoi vay anh di ngu',
  'anh no roi',
  'no the nao roi',
  'anh thuoc bai roi',
  'chat luong phim tot',
  'anh bi mat dien thoai',
  'anh di tu tu thoi',
  'that tinh anh khong biet',
  'nha anh co bac Tu sang choi',
  'anh co cong an viec lam on dinh',
  'anh dang tang luong nuoc uong',
  'anh la nguoi rat kỷ luật',
  'vay muon gi thi noi',
  'anh mình thích mèo'
];

test('keywordGuard: ít nhất 30 câu, có cả câu không dấu', () => {
  assert.ok(MUST_CLOSE.length + MAY_OPEN.length >= 30);
  assert.ok(MUST_CLOSE.some((s) => /dang uong thuoc ngu/.test(s)));
});

for (const s of MUST_CLOSE) {
  test(`keywordGuard ép kín: "${s}"`, () => {
    assert.equal(keywordGuard(s), true);
  });
}

for (const s of MAY_OPEN) {
  test(`keywordGuard không ép: "${s}"`, () => {
    assert.equal(keywordGuard(s), false);
  });
}

test('keywordGuard: viết hoa, dấu câu, Unicode dựng sẵn hay tổ hợp đều bắt được', () => {
  assert.equal(keywordGuard('ANH ĐANG NỢ!!!'), true);
  assert.equal(keywordGuard('anh đang nợ'.normalize('NFD')), true);
  assert.equal(keywordGuard('Anh...cãi nhau,với bố'), true);
  assert.equal(keywordGuard(''), false);
  assert.equal(keywordGuard(null), false);
});

test('SENSITIVE_TERMS có các từ của thiết kế 24.2, cả có dấu và không dấu', () => {
  const must = [
    'bạn gái cũ', 'ban gai cu', 'bạn trai cũ', 'ban trai cu', 'vợ cũ', 'vo cu', 'chồng cũ', 'chong cu', 'tâm sự', 'tam su',
    'áp lực', 'ap luc', 'căng thẳng', 'cang thang', 'stress', 'thi trượt', 'thi truot',
    'bệnh', 'thuốc', 'trầm cảm', 'nợ', 'vay', 'lương', 'cãi nhau', 'chia tay', 'người yêu cũ', 'bị mắng', 'nghỉ việc', 'rượu', 'kín', 'đừng nói',
    'tram cam', 'cai nhau', 'chia tay', 'nguoi yeu cu', 'bi mang', 'nghi viec', 'ruou', 'uong thuoc', 'dung noi voi'
  ];
  for (const w of must) assert.ok(SENSITIVE_TERMS.includes(w), w);
});

// ---- prompt ----

test('buildClassifyMessages: đủ 3 mức của bảng 24.1, đòi JSON, không chắc thì kín hơn', () => {
  const msgs = buildClassifyMessages([
    { id: 'f1', text: 'Anh thích đá bóng' },
    { id: 'f2', text: 'Anh làm kế toán' }
  ]);
  assert.equal(msgs[0].role, 'system');
  const sys = msgs[0].content;
  for (const w of ['owner', 'family', 'anyone', 'sức khoẻ (nặng, tinh thần)', 'tiền bạc, nợ, lương', 'địa chỉ, giấy tờ, mật khẩu', 'sở thích, món thích', 'sinh hoạt thường ngày vô hại', 'sở thích chung chung, nghề nói chung', 'kín hơn', 'JSON', '"muc"']) {
    assert.ok(sys.includes(w), w);
  }
  const user = msgs[msgs.length - 1].content;
  assert.ok(user.includes('f1: Anh thích đá bóng'));
  assert.ok(user.includes('f2: Anh làm kế toán'));
});

// ---- parsing ----

test('parseClassification: JSON chuẩn, trong khối ```json, hay lẫn chữ', () => {
  const ids = ['f1', 'f2'];
  const a = parseClassification('[{"id":"f1","muc":"family"},{"id":"f2","muc":"anyone"}]', ids);
  assert.deepEqual([...a.entries()], [['f1', 'family'], ['f2', 'anyone']]);
  const b = parseClassification('Đây:\n```json\n[{"id": "f1", "muc": "OWNER"}]\n```', ids);
  assert.deepEqual([...b.entries()], [['f1', 'owner']]);
});

test('parseClassification: thiếu JSON hay JSON hỏng → Map rỗng', () => {
  assert.equal(parseClassification('', ['f1']).size, 0);
  assert.equal(parseClassification('em không biết', ['f1']).size, 0);
  assert.equal(parseClassification('[{"id":"f1","muc":', ['f1']).size, 0);
  assert.equal(parseClassification('{"id":"f1","muc":"family"}', ['f1']).size, 0);
  assert.equal(parseClassification(null, ['f1']).size, 0);
});

test('parseClassification: id lạ bị bỏ, mức lạ → owner, mẩu thiếu thì không có trong Map', () => {
  const m = parseClassification(
    '[{"id":"f1","muc":"public"},{"id":"f9","muc":"family"},{"id":"f2"},{"muc":"family"},"rác",{"id":"f3","muc":"anyone"}]',
    ['f1', 'f2', 'f3', 'f4']
  );
  assert.equal(m.get('f1'), 'owner');
  assert.equal(m.get('f2'), 'owner');
  assert.equal(m.get('f3'), 'anyone');
  assert.equal(m.has('f9'), false);
  assert.equal(m.has('f4'), false);
});

test('parseClassification: một id hai mức → lấy mức kín hơn', () => {
  const m = parseClassification('[{"id":"f1","muc":"anyone"},{"id":"f1","muc":"family"}]', ['f1']);
  assert.equal(m.get('f1'), 'family');
});

// ---- classifyFacts with a fake model ----

// Answers with the level in `levels` by fact text; records every call.
function fakeModel(levels = {}, { fallback = 'family' } = {}) {
  const calls = [];
  const llmCaller = async ({ messages }) => {
    const user = messages[messages.length - 1].content;
    const rows = [...user.matchAll(/^(f\d+): (.*)$/gm)].map((m) => ({ id: m[1], text: m[2] }));
    calls.push(rows);
    const out = rows.map((r) => ({ id: r.id, muc: levels[r.text] || fallback }));
    return { ok: true, content: JSON.stringify(out), model: 'fake', errors: [] };
  };
  return { llmCaller, calls };
}

test('classifyFacts: model bảo "nợ thẻ" là family → vẫn owner (lớp từ khoá thắng)', async () => {
  const { llmCaller } = fakeModel({ 'Anh đang nợ thẻ tín dụng': 'family', 'Anh thích đá bóng': 'family' });
  const res = await classifyFacts({
    facts: [
      { id: 'a', text: 'Anh đang nợ thẻ tín dụng' },
      { id: 'b', text: 'Anh thích đá bóng' }
    ],
    llmCaller
  });
  assert.deepEqual(res.get('a'), { audience: 'owner', sensitivity: 'high' });
  assert.deepEqual(res.get('b'), { audience: 'family', sensitivity: 'normal' });
});

test('classifyFacts: model chọn owner → sensitivity high; anyone → normal', async () => {
  const { llmCaller } = fakeModel({ 'Anh sợ độ cao': 'owner', 'Anh làm lập trình viên': 'anyone' });
  const res = await classifyFacts({
    facts: [
      { id: 'a', text: 'Anh sợ độ cao' },
      { id: 'b', text: 'Anh làm lập trình viên' }
    ],
    llmCaller
  });
  assert.deepEqual(res.get('a'), { audience: 'owner', sensitivity: 'high' });
  assert.deepEqual(res.get('b'), { audience: 'anyone', sensitivity: 'normal' });
});

test('classifyFacts: fact anh đặt tay không được gửi cho model, không có trong kết quả', async () => {
  const { llmCaller, calls } = fakeModel();
  const res = await classifyFacts({
    facts: [
      { id: 'a', text: 'Anh thích đá bóng', audienceBy: 'owner', audience: 'owner' },
      { id: 'b', text: 'Anh thích mèo' }
    ],
    llmCaller
  });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].map((r) => r.text), ['Anh thích mèo']);
  assert.equal(res.has('a'), false);
  assert.equal(res.get('b').audience, 'family');
});

test('classifyFacts: 45 fact → 3 lượt gọi, lô tối đa 20', async () => {
  const { llmCaller, calls } = fakeModel();
  const facts = Array.from({ length: 45 }, (_, i) => ({ id: `x${i}`, text: `Anh thích món số ${i}` }));
  const res = await classifyFacts({ facts, llmCaller });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map((c) => c.length), [20, 20, 5]);
  assert.equal(res.size, 45);
  assert.equal(res.get('x44').audience, 'family');
});

test('classifyFacts: llmCaller ném lỗi → Map rỗng', async () => {
  const res = await classifyFacts({
    facts: [
      { id: 'a', text: 'Anh thích đá bóng' },
      { id: 'b', text: 'Anh mới được thưởng' }
    ],
    llmCaller: async () => {
      throw new Error('429');
    }
  });
  assert.equal(res.size, 0);
});

test('classifyFacts: chuỗi model bận (ok:false) ở lô đầu → dừng, không gọi lô sau, không ghi', async () => {
  let n = 0;
  const llmCaller = async ({ messages }) => {
    n += 1;
    if (n === 1) return { ok: false, reason: 'models_busy', errors: [] };
    const user = messages[messages.length - 1].content;
    const ids = [...user.matchAll(/^(f\d+): /gm)].map((m) => m[1]);
    return { ok: true, content: JSON.stringify(ids.map((id) => ({ id, muc: 'family' }))) };
  };
  const facts = Array.from({ length: 45 }, (_, i) => ({ id: `x${i}`, text: `Anh thích món số ${i}` }));
  const omitted = [];
  const res = await classifyFacts({ facts, llmCaller, omitted });
  assert.equal(n, 1);
  assert.equal(res.size, 0);
  assert.deepEqual(omitted, []);
});

test('classifyFacts: lô hai ném lỗi (429) → dừng, lô ba không gọi; lô một vẫn giữ', async () => {
  let n = 0;
  const llmCaller = async ({ messages }) => {
    n += 1;
    if (n === 2) throw new Error('429');
    const user = messages[messages.length - 1].content;
    const ids = [...user.matchAll(/^(f\d+): /gm)].map((m) => m[1]);
    return { ok: true, content: JSON.stringify(ids.map((id) => ({ id, muc: 'family' }))) };
  };
  const facts = Array.from({ length: 45 }, (_, i) => ({ id: `x${i}`, text: `Anh thích món số ${i}` }));
  const res = await classifyFacts({ facts, llmCaller });
  assert.equal(n, 2);
  assert.equal(res.size, 20);
  assert.equal(res.has('x20'), false);
});

test('classifyFacts: mẩu model bỏ sót thì chưa phân loại, vào danh sách omitted', async () => {
  const llmCaller = async () => ({ ok: true, content: '[{"id":"f1","muc":"family"}]' });
  const omitted = [];
  const res = await classifyFacts({
    facts: [
      { id: 'a', text: 'Anh thích đá bóng' },
      { id: 'b', text: 'Anh thích mèo' }
    ],
    llmCaller,
    omitted
  });
  assert.deepEqual([...res.keys()], ['a']);
  assert.deepEqual(omitted, ['b']);
});

test('classifyFacts: mẩu đã bị bỏ sót 2 lần, lần 3 bỏ sót nữa → owner/high', async () => {
  const llmCaller = async () => ({ ok: true, content: '[]' });
  const omitted = [];
  const res = await classifyFacts({
    facts: [
      { id: 'a', text: 'Anh thích đá bóng', classifyAttempts: 2 },
      { id: 'b', text: 'Anh thích mèo', classifyAttempts: 1 }
    ],
    llmCaller,
    omitted
  });
  assert.deepEqual(res.get('a'), { audience: 'owner', sensitivity: 'high' });
  assert.equal(res.has('b'), false);
  assert.deepEqual(omitted, ['b']);
});

test('classifyFacts: mẩu dính từ khoá không tốn lượt gọi', async () => {
  const { llmCaller, calls } = fakeModel();
  const res = await classifyFacts({ facts: [{ id: 'a', text: 'Anh bị sếp mắng' }], llmCaller });
  assert.equal(calls.length, 0);
  assert.deepEqual(res.get('a'), { audience: 'owner', sensitivity: 'high' });
});

test('needsClassification: chỉ mẩu về anh, do anh nói, chưa có nhãn, anh chưa đặt tay', () => {
  assert.equal(needsClassification({ id: 'a', text: 'x' }), true);
  assert.equal(needsClassification({ id: 'a', text: 'x', about: 'owner', saidBy: 'owner', heardIn: 'chat', classifiedAt: 0 }), true);
  assert.equal(needsClassification({ id: 'a', text: 'x', classifiedAt: 123 }), false);
  assert.equal(needsClassification({ id: 'a', text: 'x', audienceBy: 'owner' }), false);
  assert.equal(needsClassification({ id: 'a', text: 'x', about: 'p_me' }), false);
  assert.equal(needsClassification({ id: 'a', text: 'x', saidBy: 'p_me' }), false);
  assert.equal(needsClassification({ id: 'a', text: 'x', heardIn: 'guest' }), false);
  assert.equal(needsClassification({ id: 'a', text: '' }), false);
});

// ---- store fields and writes ----

function factsOf(ctx) {
  return ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg).facts;
}

function writeFacts(ctx, facts) {
  fs.writeFileSync(ctx.memFile, JSON.stringify({ facts, episodes: [] }));
}

test('normalizeFact: audienceBy và classifiedAt mặc định an toàn', () => {
  const ctx = makeStore();
  writeFacts(ctx, [
    mkFact({ id: 'a', text: 'A' }),
    mkFact({ id: 'b', text: 'B', audienceBy: 'lym', classifiedAt: 55, audience: 'family', sensitivity: 'normal' }),
    mkFact({ id: 'c', text: 'C', audienceBy: 'admin', classifiedAt: 'hôm qua' }),
    mkFact({ id: 'd', text: 'D', audienceBy: 'owner', classifiedAt: 7, audience: 'anyone', sensitivity: 'normal' })
  ]);
  const [a, b, c, d] = factsOf(ctx);
  assert.equal('audienceBy' in a, false);
  assert.equal(a.classifiedAt, 0);
  assert.equal(b.audienceBy, 'lym');
  assert.equal(b.classifiedAt, 55);
  assert.equal(b.audience, 'family');
  assert.equal('audienceBy' in c, false);
  assert.equal(c.classifiedAt, 0);
  assert.equal(d.audienceBy, 'owner');
  assert.equal(d.audience, 'anyone');
});

test('applyAudienceLabels: ghi nhãn, audienceBy lym, classifiedAt', () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng' }), mkFact({ id: 'b', text: 'Anh nợ thẻ' })]);
  const before = Date.now();
  const res = ctx.store.applyAudienceLabels(
    ctx.charId,
    new Map([
      ['a', { audience: 'family', sensitivity: 'normal' }],
      ['b', { audience: 'owner', sensitivity: 'high' }],
      ['zzz', { audience: 'anyone', sensitivity: 'normal' }]
    ])
  );
  assert.equal(res.applied, 2);
  const [a, b] = factsOf(ctx);
  assert.equal(a.audience, 'family');
  assert.equal(a.sensitivity, 'normal');
  assert.equal(a.audienceBy, 'lym');
  assert.ok(a.classifiedAt >= before);
  assert.equal(b.audience, 'owner');
  assert.equal(b.sensitivity, 'high');
  assert.equal(b.audienceBy, 'lym');
});

test('applyAudienceLabels: mức lạ → owner/high; nhãn cũ với chữ đã đổi thì bỏ qua', () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích mèo' }), mkFact({ id: 'b', text: 'Anh nợ thẻ' })]);
  const res = ctx.store.applyAudienceLabels(
    ctx.charId,
    new Map([
      ['a', { audience: 'public', sensitivity: 'low' }],
      ['b', { audience: 'family', sensitivity: 'normal', text: 'Anh thích chó' }]
    ])
  );
  assert.equal(res.applied, 1);
  const [a, b] = factsOf(ctx);
  assert.equal(a.audience, 'owner');
  assert.equal(a.sensitivity, 'high');
  assert.equal(b.audience, 'owner');
  assert.equal('audienceBy' in b, false);
  assert.equal(b.classifiedAt, 0);
});

test('applyAudienceLabels: nhân vật đã xoá thì không ghi sang nhân vật khác', () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích mèo' })]);
  const res = ctx.store.applyAudienceLabels('char_khong_co', new Map([['a', { audience: 'family', sensitivity: 'normal' }]]));
  assert.equal(res.applied, 0);
  assert.equal(factsOf(ctx)[0].audience, 'owner');
});

test('setFactAudience: anh mở mẩu high → normal, audienceBy owner; applyAudienceLabels sau đó không đổi', () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng', sensitivity: 'high' })]);
  ctx.store.setFactAudience(ctx.charId, 'a', 'family');
  let a = factsOf(ctx)[0];
  assert.equal(a.audience, 'family');
  assert.equal(a.sensitivity, 'normal');
  assert.equal(a.audienceBy, 'owner');
  const res = ctx.store.applyAudienceLabels(ctx.charId, new Map([['a', { audience: 'owner', sensitivity: 'high' }]]));
  assert.equal(res.applied, 0);
  a = factsOf(ctx)[0];
  assert.equal(a.audience, 'family');
  assert.equal(a.audienceBy, 'owner');
});

test('setFactAudience: anh đóng lại về owner → high; mức lạ thì không đổi gì', () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng', audience: 'family', sensitivity: 'normal', audienceBy: 'lym', classifiedAt: 5 })]);
  ctx.store.setFactAudience(ctx.charId, 'a', 'owner');
  let a = factsOf(ctx)[0];
  assert.equal(a.audience, 'owner');
  assert.equal(a.sensitivity, 'high');
  assert.equal(a.audienceBy, 'owner');
  const view = ctx.store.setFactAudience(ctx.charId, 'a', 'everyone');
  assert.equal(view.error, 'bad_audience');
  a = factsOf(ctx)[0];
  assert.equal(a.audience, 'owner');
});

test('sửa chữ một mẩu Lym đã dán nhãn → về owner, chưa phân loại; mẩu anh đặt tay giữ nhãn', () => {
  const ctx = makeStore();
  writeFacts(ctx, [
    mkFact({ id: 'a', text: 'Anh thích đá bóng', audience: 'family', sensitivity: 'normal', audienceBy: 'lym', classifiedAt: 5 }),
    mkFact({ id: 'b', text: 'Anh thích mèo', audience: 'anyone', sensitivity: 'normal', audienceBy: 'owner', classifiedAt: 5 })
  ]);
  ctx.store.applyFactOps({
    charId: ctx.charId,
    ops: [{ op: 'UPDATE', id: 's1', text: 'Anh thích đá bóng, hay nợ tiền cá độ' }],
    shortIdMap: { s1: 'a' }
  });
  ctx.store.updateCharacterFactById('b', 'Anh thích mèo và chó', ctx.charId, ctx.cfg);
  const [a, b] = factsOf(ctx);
  assert.equal(a.audience, 'owner');
  assert.equal(a.sensitivity, 'high');
  assert.equal('audienceBy' in a, false);
  assert.equal(a.classifiedAt, 0);
  assert.equal(b.audience, 'anyone');
  assert.equal(b.audienceBy, 'owner');
});

test('mẩu anh đặt tay bị khoá với lượt trích nền: UPDATE và DELETE đều bỏ qua', () => {
  const ctx = makeStore();
  writeFacts(ctx, [
    mkFact({ id: 'a', text: 'Anh thích mèo', source: 'auto', audience: 'anyone', sensitivity: 'normal', audienceBy: 'owner', classifiedAt: 5 }),
    mkFact({ id: 'b', text: 'Anh thích chó', source: 'auto', audience: 'family', sensitivity: 'normal', audienceBy: 'owner', classifiedAt: 5 })
  ]);
  const res = ctx.store.applyFactOps({
    charId: ctx.charId,
    ops: [
      { op: 'UPDATE', id: 's1', text: 'Anh đang nợ thẻ tín dụng' },
      { op: 'DELETE', id: 's2' }
    ],
    shortIdMap: { s1: 'a', s2: 'b' }
  });
  assert.equal(res.applied, 0);
  const [a, b] = factsOf(ctx);
  assert.equal(a.text, 'Anh thích mèo');
  assert.equal(a.audience, 'anyone');
  assert.equal(a.audienceBy, 'owner');
  assert.equal(b.text, 'Anh thích chó');
  assert.equal(b.audience, 'family');
});

test('mẩu anh đặt tay bị khoá với lượt nén trí nhớ: UPDATE và DELETE đều bỏ qua', () => {
  const ctx = makeStore();
  writeFacts(ctx, [
    mkFact({ id: 'a', text: 'Anh thích mèo', source: 'auto', audience: 'anyone', sensitivity: 'normal', audienceBy: 'owner', classifiedAt: 5 }),
    mkFact({ id: 'b', text: 'Anh thích chó', source: 'auto', audience: 'family', sensitivity: 'normal', audienceBy: 'owner', classifiedAt: 5 }),
    mkFact({ id: 'c', text: 'Anh thích cá', source: 'auto' })
  ]);
  const res = ctx.store.applyConsolidationResult(
    {
      charId: ctx.charId,
      factIdSnapshot: ['a', 'b', 'c'],
      factOps: [
        { op: 'UPDATE', index: 0, text: 'Anh đang nợ thẻ tín dụng' },
        { op: 'DELETE', index: 1 },
        { op: 'UPDATE', index: 2, text: 'Anh thích cá kho' }
      ]
    },
    ctx.cfg
  );
  assert.equal(res.opsApplied, 1);
  const [a, b, c] = factsOf(ctx);
  assert.equal(a.text, 'Anh thích mèo');
  assert.equal(a.audience, 'anyone');
  assert.equal(a.audienceBy, 'owner');
  assert.equal(b.text, 'Anh thích chó');
  assert.equal(b.audience, 'family');
  assert.equal(c.text, 'Anh thích cá kho');
});

test('anh sửa tay mẩu anh đã đặt nhãn: vẫn sửa được, nhãn giữ', () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích mèo', audience: 'anyone', sensitivity: 'normal', audienceBy: 'owner', classifiedAt: 5 })]);
  ctx.store.updateCharacterFactById('a', 'Anh rất thích mèo', ctx.charId, ctx.cfg);
  const a = factsOf(ctx)[0];
  assert.equal(a.text, 'Anh rất thích mèo');
  assert.equal(a.audience, 'anyone');
  assert.equal(a.audienceBy, 'owner');
});

test('classifyAttempts: lưu khi > 0, giá trị lạ thì bỏ; ghi nhãn thì xoá', () => {
  const ctx = makeStore();
  writeFacts(ctx, [
    mkFact({ id: 'a', text: 'A', classifyAttempts: 2 }),
    mkFact({ id: 'b', text: 'B', classifyAttempts: 'x' }),
    mkFact({ id: 'c', text: 'C', classifyAttempts: 0 })
  ]);
  let [a, b, c] = factsOf(ctx);
  assert.equal(a.classifyAttempts, 2);
  assert.equal('classifyAttempts' in b, false);
  assert.equal('classifyAttempts' in c, false);
  ctx.store.noteClassifyMisses(ctx.charId, ['a', 'b', 'zzz']);
  [a, b] = factsOf(ctx);
  assert.equal(a.classifyAttempts, 3);
  assert.equal(b.classifyAttempts, 1);
  ctx.store.applyAudienceLabels(ctx.charId, new Map([['a', { audience: 'family', sensitivity: 'normal' }]]));
  assert.equal('classifyAttempts' in factsOf(ctx)[0], false);
});

// ---- background runner (main wiring) ----

function runnerFor(ctx, { people = true, llmCaller } = {}) {
  const events = [];
  const runner = createPrivacyRunner({
    store: ctx.store,
    hasPeople: () => people,
    getCfg: () => ctx.cfg,
    llmCaller,
    log: (counts) => events.push(counts)
  });
  return { runner, events };
}

test('runner: chưa có người nào trong "Người thân" → không gọi model', async () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng' })]);
  const { llmCaller, calls } = fakeModel();
  const { runner } = runnerFor(ctx, { people: false, llmCaller });
  const res = await runner.run(ctx.charId);
  assert.equal(res.skipped, 'no_people');
  assert.equal(calls.length, 0);
  assert.equal(factsOf(ctx)[0].audience, 'owner');
});

test('runner: chỉ gửi mẩu chưa phân loại, không gửi mẩu anh đặt tay; ghi nhãn; log chỉ số đếm', async () => {
  const ctx = makeStore();
  writeFacts(ctx, [
    mkFact({ id: 'a', text: 'Anh thích đá bóng' }),
    mkFact({ id: 'b', text: 'Anh nợ thẻ tín dụng' }),
    mkFact({ id: 'c', text: 'Anh thích mèo', audienceBy: 'owner', audience: 'owner' }),
    mkFact({ id: 'd', text: 'Anh làm kế toán', audienceBy: 'lym', audience: 'anyone', sensitivity: 'normal', classifiedAt: 9 })
  ]);
  const { llmCaller, calls } = fakeModel();
  const { runner, events } = runnerFor(ctx, { llmCaller });
  const res = await runner.run(ctx.charId);
  assert.equal(res.ok, true);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].map((r) => r.text), ['Anh thích đá bóng']);
  const [a, b, c, d] = factsOf(ctx);
  assert.equal(a.audience, 'family');
  assert.equal(a.audienceBy, 'lym');
  assert.equal(b.audience, 'owner');
  assert.equal(b.audienceBy, 'lym');
  assert.ok(b.classifiedAt > 0);
  assert.equal(c.audienceBy, 'owner');
  assert.equal('classifiedAt' in c && c.classifiedAt, 0);
  assert.equal(d.classifiedAt, 9);
  assert.deepEqual(events, [{ owner: 1, family: 1, anyone: 0 }]);
  // Nothing left: a second run makes no call.
  const again = await runner.run(ctx.charId);
  assert.equal(again.skipped, 'nothing_pending');
  assert.equal(calls.length, 1);
});

test('runner: không chạy song song hai lần; lượt gọi tới giữa chừng thì chạy lại một lần sau', async () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng' })]);
  let release;
  const gate = new Promise((r) => {
    release = r;
  });
  let inFlight = 0;
  let maxInFlight = 0;
  let calls = 0;
  const llmCaller = async ({ messages }) => {
    calls += 1;
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await gate;
    inFlight -= 1;
    const user = messages[messages.length - 1].content;
    const ids = [...user.matchAll(/^(f\d+): /gm)].map((m) => m[1]);
    return { ok: true, content: JSON.stringify(ids.map((id) => ({ id, muc: 'family' }))) };
  };
  const { runner } = runnerFor(ctx, { llmCaller });
  const p1 = runner.run(ctx.charId);
  const p2 = runner.run(ctx.charId);
  assert.equal(runner.isRunning(), true);
  release();
  await Promise.all([p1, p2]);
  await runner.idle();
  assert.equal(maxInFlight, 1);
  assert.equal(calls, 1);
  assert.equal(factsOf(ctx)[0].audience, 'family');
});

test('runner: model bỏ sót một mẩu 3 lần → owner/high do Lym chọn, không gửi lại nữa', async () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng' })]);
  let calls = 0;
  const { runner } = runnerFor(ctx, {
    llmCaller: async () => {
      calls += 1;
      return { ok: true, content: '[]' };
    }
  });
  await runner.run(ctx.charId);
  assert.equal(factsOf(ctx)[0].classifyAttempts, 1);
  assert.equal(factsOf(ctx)[0].classifiedAt, 0);
  await runner.run(ctx.charId);
  assert.equal(factsOf(ctx)[0].classifyAttempts, 2);
  await runner.run(ctx.charId);
  const a = factsOf(ctx)[0];
  assert.equal(a.audience, 'owner');
  assert.equal(a.sensitivity, 'high');
  assert.equal(a.audienceBy, 'lym');
  assert.ok(a.classifiedAt > 0);
  assert.equal(calls, 3);
  const again = await runner.run(ctx.charId);
  assert.equal(again.skipped, 'nothing_pending');
  assert.equal(calls, 3);
});

test('runner: model lỗi → không tính là bỏ sót', async () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng' })]);
  const { runner } = runnerFor(ctx, { llmCaller: async () => ({ ok: false, reason: 'models_busy' }) });
  await runner.run(ctx.charId);
  assert.equal('classifyAttempts' in factsOf(ctx)[0], false);
});

test('runner: model lỗi → mẩu vẫn owner, chưa phân loại', async () => {
  const ctx = makeStore();
  writeFacts(ctx, [mkFact({ id: 'a', text: 'Anh thích đá bóng' })]);
  const { runner } = runnerFor(ctx, {
    llmCaller: async () => {
      throw new Error('boom');
    }
  });
  const res = await runner.run(ctx.charId);
  assert.equal(res.ok, true);
  const a = factsOf(ctx)[0];
  assert.equal(a.audience, 'owner');
  assert.equal(a.classifiedAt, 0);
});
