const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAudienceView } = require('../electron/services/audienceGate.cjs');
const { buildTurnMessages, TOOL_FIRST_RULE, FAREWELL_RULES } = require('../electron/services/contextAssembler.cjs');
const { TURN_RHYTHM, guestCoreText } = require('../electron/services/personaCore.cjs');
const { CARD_MAX_CHARS } = require('../electron/services/personaExpression.cjs');
const { estimateTokens } = require('../electron/services/usageTracker.cjs');
const { assembleAudienceContext, buildFrameCard } = require('../electron/services/audienceContext.cjs');
const { SEG, makePeople, makeInputs } = require('./fixtures/audienceCanary.cjs');

const nowInfo = { full: 'Thứ Tư, 09/12/2026 20:15', date: '09/12/2026', time: '20:15' };

function pipeline({ mode = 'guest', personId, present, listenerToken, personality = 'tsundere', safetyBlock = '', tweak }) {
  const inputs = makeInputs(listenerToken);
  if (tweak) tweak(inputs);
  const cfg = { ...inputs.cfg, personality, toolsHint: 'CANARY_TOOLS' };
  const people = makePeople();
  const view = buildAudienceView({
    audience: { mode, personId, present, segmentStartTs: SEG },
    people,
    charId: 'lym',
    ...inputs,
    cfg
  });
  const ctx = assembleAudienceContext({
    cfg,
    view,
    nowInfo,
    weatherText: 'Hà Nội 18°C',
    currentUserText: inputs.currentUserText,
    safetyBlock,
    ownerName: people.owner.name
  });
  const card = ctx.personaCard;
  const messages = buildTurnMessages({
    systemInstruction: ctx.systemInstruction,
    historyMessages: ctx.historyMessages,
    userContent: inputs.currentUserText,
    personaCard: card
  });
  return { view, ctx, messages, all: JSON.stringify(messages), sys: ctx.systemInstruction };
}

const RUNS = {
  elder: { personId: 'p_me', present: ['owner', 'p_me'], listenerToken: 'p_me' },
  elderBa: { personId: 'p_ba', present: ['owner', 'p_ba'], listenerToken: 'p_ba' },
  younger: { personId: 'p_lan', present: ['owner', 'p_lan'], listenerToken: 'p_lan' },
  friend: { personId: 'p_hung', present: ['owner', 'p_hung'], listenerToken: 'p_hung' },
  stranger: { personId: null, present: ['owner', 'stranger'], listenerToken: 'stranger' },
  shared: { mode: 'shared', personId: 'p_me', present: ['owner', 'p_me', 'p_lan'], listenerToken: null }
};

// ---- Review Focus 1: canaries through the whole pipeline ----

for (const [name, run] of Object.entries(RUNS)) {
  for (const personality of ['tsundere', 'sweet']) {
    test(`chim hoàng yến toàn prompt: ${name} (${personality})`, () => {
      const { all } = pipeline({ ...run, personality });
      const leaked = all.match(/CANARY_?[A-Z0-9_]*/g);
      assert.equal(leaked, null, `lọt: ${leaked && leaked.join(', ')}`);
      assert.ok(!all.includes('lời nhắc riêng'), 'không dùng cfg.systemPrompt');
    });
  }
}

test('chim hoàng yến: đối chứng dương, dữ liệu được phép thì vào prompt', () => {
  const { all } = pipeline(RUNS.elder);
  assert.ok(all.includes('OK_HIST1'));
  assert.ok(all.includes('OK_HIST2'));
  assert.ok(all.includes('NOTE_FAMILY'));
  assert.ok(all.includes('OK_FAMILY'));
});

// ---- elder prompt ----

test('elder: xưng cháu – bác, có dạ, bạn gái ảo, phép lịch sự và luật ứng xử', () => {
  const { sys, all } = pipeline({ ...RUNS.elder, personality: 'sweet' });
  for (const w of ['cháu', 'bác', 'dạ', 'bạn gái ảo', '[PHÉP LỊCH SỰ', '[CÁCH EM THƯỜNG PHẢN ỨNG']) {
    assert.ok(all.toLowerCase().includes(w.toLowerCase()), `thiếu ${w}`);
  }
  assert.ok(sys.includes('bạn gái ảo của anh Minh'));
  // one Lym: voice and short story are shared with his core
  assert.ok(sys.includes('giọng Bắc'));
});

test('elder: không có values viết cho anh, TURN_RHYTHM, luật công cụ, thẻ mood, quy tắc tạm biệt của anh', () => {
  const { all, sys } = pipeline({ ...RUNS.elder, personality: 'sweet' });
  assert.ok(!all.includes('Thương bằng việc làm'));
  assert.ok(!all.includes('Dễ tha'));
  assert.ok(!all.includes('Ranh giới (không bao giờ phá)'), 'BOUNDARIES của anh không vào');
  assert.ok(!all.includes(TURN_RHYTHM.slice(0, 40)));
  assert.ok(!all.includes(TOOL_FIRST_RULE.slice(0, 40)));
  assert.ok(!all.includes(FAREWELL_RULES.slice(0, 30)));
  assert.ok(!all.includes('[mood:'));
  assert.ok(!all.includes('CANARY_TOOLS'));
  assert.ok(sys.includes('[SILENT]'), 'guest được trả [SILENT]');
});

test('elder: lịch sử có nhãn người nói', () => {
  const { ctx } = pipeline({
    ...RUNS.elder,
    tweak: (inputs) => inputs.memory.recentMessages.push(
      { role: 'user', content: 'OK_OWNER_ROW em chào bác đi', ts: SEG + 4000, speaker: 'owner', present: ['owner', 'p_me'] },
      { role: 'user', content: 'OK_NOSPEAKER dòng cũ không có speaker', ts: SEG + 5000, present: ['owner', 'p_me'] }
    )
  });
  const h = ctx.historyMessages;
  const guestRow = h.find((m) => m.content.includes('OK_HIST1'));
  assert.equal(guestRow.role, 'user');
  assert.ok(guestRow.content.startsWith('[Bác – mẹ anh Minh]: '), guestRow.content);
  const assistantRow = h.find((m) => m.content.includes('OK_HIST2'));
  assert.equal(assistantRow.role, 'assistant');
  assert.equal(assistantRow.content, 'OK_HIST2 dạ cháu chào ạ');
  assert.ok(h.find((m) => m.content.includes('OK_OWNER_ROW')).content.startsWith('[Anh Minh]: '));
  assert.ok(h.find((m) => m.content.includes('OK_NOSPEAKER')).content.startsWith('[Anh Minh]: '));
});

test('elder: khối ứng xử thay khối thể hiện, khối 3 có quy ước người nói', () => {
  const { sys } = pipeline(RUNS.elder);
  assert.ok(sys.includes('[EM ĐANG NÓI VỚI AI]'));
  assert.ok(sys.includes('micro'));
  assert.ok(sys.includes('"cháu"') && sys.includes('"bác"'));
  // order of the design 10.2 blocks
  const order = ['[BẢN THÂN EM - CỐ ĐỊNH]', '[THỜI GIAN HIỆN TẠI]', '[EM ĐANG NÓI VỚI AI]', '[PHÉP LỊCH SỰ', '[QUAN HỆ CỦA EM VỚI NGƯỜI NÀY]', '[ĐIỀU EM BIẾT VỀ', '[ĐIỀU EM ĐƯỢC NÓI VỀ', '[ĐỊNH DẠNG BẮT BUỘC]'];
  const pos = order.map((h) => sys.indexOf(h));
  assert.ok(pos.every((p) => p >= 0), `thiếu khối: ${order.filter((_, i) => pos[i] < 0)}`);
  assert.deepEqual([...pos].sort((a, b) => a - b), pos, 'sai thứ tự khối');
  assert.ok(sys.includes('mới nói chuyện lần đầu'));
});

test('bà nội: gọi bà, không gọi bác', () => {
  const { sys } = pipeline(RUNS.elderBa);
  assert.ok(sys.includes('gọi người này là "bà"'));
});

test('safetyBlock có thì nằm trong prompt', () => {
  const { sys } = pipeline({ ...RUNS.elder, safetyBlock: '[AN TOÀN — KHÁCH]: hỏi bác có an toàn không.' });
  assert.ok(sys.includes('[AN TOÀN — KHÁCH]: hỏi bác có an toàn không.'));
  const { sys: none } = pipeline(RUNS.elder);
  assert.ok(!none.includes('[AN TOÀN'));
});

// ---- other frames ----

test('younger: xưng chị – em; thẻ memory khi được nhớ', () => {
  const { sys } = pipeline(RUNS.younger);
  assert.ok(sys.includes('"chị"'));
  assert.ok(sys.includes('[memory:'));
});

test('memory: tắt rememberFacts thì không có thẻ memory', () => {
  const people = makePeople();
  people.people.find((p) => p.id === 'p_lan').consent.rememberFacts = false;
  const inputs = makeInputs('p_lan');
  const view = buildAudienceView({ audience: { mode: 'guest', personId: 'p_lan', present: ['owner', 'p_lan'], segmentStartTs: SEG }, people, ...inputs });
  const ctx = assembleAudienceContext({ cfg: inputs.cfg, view, nowInfo, ownerName: 'Minh' });
  assert.ok(!ctx.systemInstruction.includes('[memory:'));
});

test('stranger: không bao giờ có thẻ memory, xưng em – anh, nhãn Khách', () => {
  const { sys, ctx } = pipeline(RUNS.stranger);
  assert.ok(!sys.includes('[memory:'));
  assert.ok(sys.includes('xưng "em"'));
  const row = ctx.historyMessages.find((m) => m.content.includes('OK_HIST1'));
  assert.ok(row.content.startsWith('[Khách]: '), row.content);
});

test('friend: không có luật của khung khác, có quy ước tán tỉnh; bạn cũng xưng anh thì coi là bạn', () => {
  const { sys, ctx } = pipeline(RUNS.friend);
  assert.ok(sys.includes('tán tỉnh'));
  assert.ok(!sys.includes('hỏi thăm sức khoẻ'), 'không có luật của elder');
  assert.ok(!sys.includes('xưng "cháu"'));
  assert.ok(sys.includes('Anh Hùng cũng xưng "anh" với em: không chắc thì coi là anh Hùng đang nói.'));
  const row = ctx.historyMessages.find((m) => m.content.includes('OK_HIST1'));
  assert.ok(row.content.startsWith('[Anh Hùng]: '), row.content);
});

test('khung partner hay khung lạ của khách bị coi như người lạ', () => {
  const view = {
    mode: 'guest',
    listener: { id: 'p_x', displayName: 'anh X', frame: 'partner', address: { self: 'vợ', other: 'chồng' }, consent: { rememberFacts: true }, state: null },
    present: ['owner', 'p_x'],
    facts: { aboutListener: [], aboutOwner: [] },
    episodes: [], history: [], selfItems: [], ownerNotes: '', relationLines: [], referTable: { owner: 'anh Minh' }, moodLabel: ''
  };
  const ctx = assembleAudienceContext({ cfg: { characterName: 'Lym', personality: 'sweet' }, view, nowInfo, ownerName: 'Minh' });
  assert.ok(!ctx.systemInstruction.includes('"vợ"'));
  assert.ok(!ctx.systemInstruction.includes('"chồng"'));
  assert.ok(ctx.systemInstruction.includes('xưng "em"'));
  assert.ok(ctx.systemInstruction.includes('quen anh Minh thế nào'), 'luật người lạ');
  assert.ok(!ctx.systemInstruction.includes('[memory:'), 'khung partner bị coi như người lạ: không ghi nhớ');
});

// ---- fix round 1 ----

test('người có hồ sơ nhưng khung stranger, đồng ý nhớ: vẫn không có thẻ memory', () => {
  const run = { personId: 'p_hcon', present: ['owner', 'p_hcon'], listenerToken: 'p_hcon' };
  const { sys, view } = pipeline(run);
  assert.equal(view.listener.id, 'p_hcon');
  assert.equal(view.listener.consent.rememberFacts, true);
  assert.ok(!sys.includes('[memory:'));
});

test('dòng quan hệ gọi người nghe bằng tên, không bằng đại từ trần', () => {
  const younger = pipeline(RUNS.younger).sys;
  const friend = pipeline(RUNS.friend).sys;
  for (const sys of [younger, friend]) {
    const bad = sys.split('\n').filter((l) => /^- (Em là em|Anh là bạn|Anh là bố)/.test(l));
    assert.deepEqual(bad, []);
  }
  assert.ok(younger.includes('- Em Lan là em gái của anh Minh.'), younger);
  assert.ok(friend.includes('- Anh Hùng là bạn của anh Minh.'), friend);
  assert.ok(friend.includes('- Anh Hùng là bố của'), friend);
});

test('khối 1 nói rõ ai là ai; khối ứng xử có dòng giải nghĩa đại từ', () => {
  const younger = pipeline(RUNS.younger).sys;
  assert.ok(younger.includes('"em" là Lym'));
  assert.ok(younger.includes('người đang nói chuyện với em là em Lan, em gọi là "em"'));
  const friend = pipeline(RUNS.friend).sys;
  assert.ok(friend.includes('Trong khối ứng xử dưới đây, "anh" là anh Hùng; "anh Minh", "anh ấy" là người yêu của em.'));
  const elder = pipeline(RUNS.elder).sys;
  assert.ok(elder.includes('Trong khối ứng xử dưới đây, "bác" là mẹ anh Minh, "cháu" là Lym;'));
  const stranger = pipeline(RUNS.stranger).sys;
  assert.ok(stranger.includes('Trong khối ứng xử dưới đây, "anh" là khách;'));
  const shared = pipeline(RUNS.shared).sys;
  assert.ok(shared.includes('mẹ anh Minh đang nghe, em gọi là "bác"'));
  assert.ok(!shared.includes('Trong khối ứng xử dưới đây'));
});

test('thẻ nhắc vai gọi tên người đang nói chuyện', () => {
  assert.ok(pipeline(RUNS.elder).ctx.personaCard.includes('Đang nói với mẹ anh Minh: xưng "cháu", gọi "bác"'));
  assert.ok(pipeline(RUNS.friend).ctx.personaCard.includes('Đang nói với anh Hùng: xưng "em", gọi "anh"; người yêu của em thì gọi là "anh Minh"'));
  assert.ok(pipeline(RUNS.stranger).ctx.personaCard.includes('Đang nói với khách:'));
});

test('[SILENT] là ngoại lệ có tên trong khối định dạng, chỉ ở guest', () => {
  const guest = pipeline(RUNS.younger).sys;
  const fmt = guest.slice(guest.indexOf('[ĐỊNH DẠNG BẮT BUỘC]'));
  assert.ok(fmt.includes('Ngoại lệ duy nhất: câu rõ ràng không nói với em thì chỉ trả đúng [emotion:neutral] [SILENT]'));
  assert.ok(fmt.includes('- Ngoài [emotion:], [SILENT], [memory:], không thêm thẻ nào khác.'));
  assert.ok(!fmt.includes('- Không thêm thẻ nào khác.'));
  const stranger = pipeline(RUNS.stranger).sys;
  assert.ok(stranger.includes('- Ngoài [emotion:], [SILENT], không thêm thẻ nào khác.'));
  const shared = pipeline(RUNS.shared).sys;
  assert.ok(!shared.includes('[SILENT]'));
  assert.ok(shared.includes('- Ngoài [emotion:], [memory:], không thêm thẻ nào khác.'));
});

test('anh chưa có tên: "bạn gái ảo của anh ấy"', () => {
  const inputs = makeInputs('p_me');
  const people = makePeople();
  people.owner.name = '';
  const view = buildAudienceView({ audience: { mode: 'guest', personId: 'p_me', present: ['owner', 'p_me'], segmentStartTs: SEG }, people, ...inputs });
  const ctx = assembleAudienceContext({ cfg: inputs.cfg, view, nowInfo, ownerName: '' });
  assert.ok(ctx.systemInstruction.includes('bạn gái ảo của anh ấy'));
  assert.ok(!ctx.systemInstruction.includes('anh anh'));
  const row = ctx.historyMessages.find((m) => m.content.includes('OK_HIST1'));
  assert.ok(row.content.startsWith('[Bác – mẹ anh]: '), row.content);
});

// ---- shared ----

test('shared: em – anh, có dòng X đang nghe, không có khối ứng xử của X', () => {
  const { sys, ctx } = pipeline(RUNS.shared);
  assert.match(sys, /mẹ anh Minh đang nghe: không gọi anh bằng từ thân mật/);
  assert.ok(sys.includes('[PHÉP LỊCH SỰ'));
  assert.ok(!sys.includes('[CÁCH EM THƯỜNG PHẢN ỨNG'), 'không có luật ứng xử của X');
  assert.ok(!sys.includes('[SILENT]'), 'shared không trả [SILENT]');
  assert.ok(ctx.personaCard.includes('xưng "em", gọi "anh"'));
  assert.ok(ctx.personaCard.includes('mẹ anh Minh đang nghe'));
});

// ---- frame card ----

test('buildFrameCard ≤ CARD_MAX_CHARS cho mọi khung × tính cách', () => {
  const address = { elder: { self: 'cháu', other: 'bác' }, senior: { self: 'em', other: 'chị' }, younger: { self: 'chị', other: 'em' }, friend: { self: 'em', other: 'anh' }, stranger: { self: 'em', other: 'anh' } };
  for (const frame of Object.keys(address)) {
    for (const personality of ['tsundere', 'sweet', 'funny', 'la_lam']) {
      const card = buildFrameCard({ personality, characterName: 'Lymmmmmmmmmmmmmmmmmmmmmmmmmmmmm', frame, address: address[frame], ownerRef: 'anh Nguyễn Văn Minh Hoàng' });
      assert.ok(card.length <= CARD_MAX_CHARS, `${frame}/${personality}: ${card.length}`);
      assert.ok(card.includes(`xưng "${address[frame].self}"`), card);
      assert.ok(!/\{(self|other|owner|name)\}/.test(card), card);
    }
  }
  const elder = buildFrameCard({ personality: 'sweet', characterName: 'Lym', frame: 'elder', address: address.elder, ownerRef: 'anh Minh' });
  assert.ok(elder.includes('bạn gái ảo của anh Minh'));
  assert.ok(elder.startsWith('[NHẮC VAI'));
});

// ---- guestCoreText ----

test('guestCoreText: giọng và chuyện ngắn, không values hay ranh giới viết cho anh', () => {
  const t = guestCoreText('sweet', 'Lym');
  assert.ok(t.includes('giọng Bắc'));
  assert.ok(t.includes('Em là Lym'));
  assert.ok(!t.includes('Thương bằng việc làm'));
  assert.ok(!t.includes('Ranh giới'));
  assert.ok(!t.includes('{{NAME}}'));
  const fallback = guestCoreText('tsundere', 'Mai');
  assert.ok(fallback.startsWith('Em là Mai, bạn gái ảo'));
  assert.equal(fallback.split('\n').length, 1);
});

test('view solo thì không ghép nhánh khách (người gọi đi nhánh cũ)', () => {
  assert.throws(() => assembleAudienceContext({ cfg: {}, view: { mode: 'solo' }, nowInfo }));
});

test('khối hạn chế của elder không quá lớn', () => {
  const { sys } = pipeline(RUNS.elder);
  assert.ok(estimateTokens(sys) < 2000, `elder system ≈ ${estimateTokens(sys)} token`);
});

// ---- fix round 2 ----

test('chữ "anh" trong khối ứng xử: khoá nói "anh" là khách thì anh luôn được gọi đủ tên', () => {
  for (const run of [RUNS.friend, RUNS.stranger]) {
    for (const personality of ['sweet', 'tsundere', 'funny']) {
      const { sys } = pipeline({ ...run, personality });
      assert.match(sys, /Trong khối ứng xử dưới đây, "anh" là (anh Hùng|khách);/);
      assert.ok(sys.includes('thân mật với anh Minh'), personality);
      assert.ok(sys.includes('thể diện cho anh Minh'), personality);
      assert.ok(!/thân mật với anh\./.test(sys), personality);
      // "anh ấy" and "anh Minh" name the owner; a bare "anh" here would mean the guest.
      assert.ok(!/(quen|riêng của|bạn) anh(?![\p{L}]| ấy| Minh)/u.test(sys), personality);
    }
  }
  const shared = pipeline(RUNS.shared).sys;
  assert.ok(shared.includes('thân mật với anh Minh'));
  assert.ok(!shared.includes('{owner}'));
});

test('younger: khoá ghi "chị" là Lym, không dùng "em" hai nghĩa', () => {
  const { sys } = pipeline(RUNS.younger);
  assert.ok(sys.includes('Trong khối ứng xử dưới đây, "em" là em Lan, "chị" là Lym;'));
  assert.ok(!sys.includes('"chị" là em'));
});

test('người nghe không có tên gọi: dùng "khách", không dùng đại từ trần', () => {
  const inputs = makeInputs('p_hung');
  const people = makePeople();
  const hung = people.people.find((p) => p.id === 'p_hung');
  hung.displayName = '';
  hung.realName = ''; // 2.3l: a real name would now be used
  const view = buildAudienceView({ audience: { mode: 'guest', personId: 'p_hung', present: ['owner', 'p_hung'], segmentStartTs: SEG }, people, ...inputs });
  const ctx = assembleAudienceContext({ cfg: inputs.cfg, view, nowInfo, ownerName: 'Minh' });
  const sys = ctx.systemInstruction;
  assert.ok(sys.includes('- Khách là bạn của anh Minh.'), sys);
  assert.ok(!sys.split('\n').some((l) => /^- Anh là /.test(l)));
  assert.ok(sys.includes('Người đang nói chuyện với em: khách.'));
  assert.ok(ctx.personaCard.includes('Đang nói với khách:'));
  const row = ctx.historyMessages.find((m) => m.content.includes('OK_HIST1'));
  assert.ok(row.content.startsWith('[Khách]: '), row.content);
});

// 2.3l: an unnamed relative is named by real name, else by Lym's word for them.
test('speakerLabel: người chưa đặt tên dùng tên thật hoặc vai, không gọi trống (2.3l)', () => {
  const { speakerLabel } = require('../electron/services/audienceContext.cjs');
  const row = { speaker: 'p_di' };
  const di = { id: 'p_di', displayName: '', realName: '', frame: 'elder', address: { self: 'cháu', other: 'dì' } };
  assert.equal(speakerLabel(row, { view: { listener: di }, ownerName: 'Minh' }), 'Dì');
  const hoa = { ...di, realName: 'Hoa' };
  assert.equal(speakerLabel(row, { view: { listener: hoa }, ownerName: 'Minh' }), 'Dì – Hoa');
  // a bare pronoun is not a name: still "Khách"
  const em = { id: 'p_di', displayName: '', realName: '', frame: 'younger', address: { self: 'chị', other: 'em' } };
  assert.equal(speakerLabel(row, { view: { listener: em }, ownerName: 'Minh' }), 'Khách');
});
