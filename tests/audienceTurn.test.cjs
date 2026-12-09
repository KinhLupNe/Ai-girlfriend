// Task 9 (stage 3 part 1): a chat turn while a guest listens. No tools, no
// partial deltas: the whole reply is gathered, checked by replyGuard, retried
// at most once, then spoken. Fake model and fake stores: no network, no data/.
const test = require('node:test');
const assert = require('node:assert/strict');
const llm = require('../electron/services/llmService.cjs');
const { fixNote, safeReply } = require('../electron/services/replyGuard.cjs');
const { SEG, makePeople, makeInputs } = require('./fixtures/audienceCanary.cjs');

const { runGuardedReply, turnToolSchemas, streamAudienceTurn, streamChatTurn } = llm;

// ---- runGuardedReply ----

test('runGuardedReply: câu 1 sai xưng hô, câu 2 đúng → sinh lại, dùng câu 2', async () => {
  const notes = [];
  const texts = ['Em chào bác.', 'Dạ cháu chào bác ạ.'];
  const out = await runGuardedReply({
    generate: async (note) => {
      notes.push(note);
      return texts.shift();
    },
    check: (t) => (t.startsWith('Em') ? ['self_wrong'] : []),
    fixNote: (codes) => `NOTE:${codes.join(',')}`,
    safeReply: () => 'SAFE'
  });
  assert.equal(out.text, 'Dạ cháu chào bác ạ.');
  assert.equal(out.regenerated, true);
  assert.equal(out.usedSafeLine, false);
  assert.deepEqual(out.codes, ['self_wrong']);
  assert.deepEqual(notes, [null, 'NOTE:self_wrong']);
});

test('runGuardedReply: cả hai lần leak_suspect → câu an toàn', async () => {
  let calls = 0;
  const out = await runGuardedReply({
    generate: async () => {
      calls += 1;
      return `lộ ${calls}`;
    },
    check: () => ['leak_suspect'],
    fixNote: () => 'NOTE',
    safeReply: () => 'SAFE'
  });
  assert.equal(calls, 2, 'sinh lại tối đa một lần');
  assert.equal(out.text, 'SAFE');
  assert.equal(out.usedSafeLine, true);
  assert.equal(out.regenerated, true);
  assert.ok(out.codes.includes('leak_suspect'));
});

test('runGuardedReply: lần hai vẫn sai xưng hô (không lộ) → vẫn dùng lần hai', async () => {
  const texts = ['A', 'B'];
  const out = await runGuardedReply({
    generate: async () => texts.shift(),
    check: () => ['self_wrong'],
    fixNote: () => 'NOTE',
    safeReply: () => 'SAFE'
  });
  assert.equal(out.text, 'B');
  assert.equal(out.usedSafeLine, false);
});

test('runGuardedReply: câu 1 đúng → gọi generate đúng một lần', async () => {
  let calls = 0;
  const out = await runGuardedReply({
    generate: async () => {
      calls += 1;
      return 'Dạ cháu chào bác ạ.';
    },
    check: () => [],
    fixNote: () => 'NOTE',
    safeReply: () => 'SAFE'
  });
  assert.equal(calls, 1);
  assert.deepEqual(out, { text: 'Dạ cháu chào bác ạ.', codes: [], finalCodes: [], regenerated: false, usedSafeLine: false });
});

test('runGuardedReply: finalCodes chỉ là lỗi của câu được dùng, codes gom cả hai lần', async () => {
  const texts = ['A', 'B'];
  const out = await runGuardedReply({
    generate: async () => texts.shift(),
    check: (t) => (t === 'A' ? ['self_wrong', 'no_ai_intro'] : ['no_ai_intro']),
    fixNote: () => 'NOTE',
    safeReply: () => 'SAFE'
  });
  assert.deepEqual(out.codes, ['self_wrong', 'no_ai_intro']);
  assert.deepEqual(out.finalCodes, ['no_ai_intro']);
  const safe = await runGuardedReply({
    generate: async () => 'lộ',
    check: () => ['leak_suspect', 'no_ai_intro'],
    fixNote: () => 'NOTE',
    safeReply: () => 'SAFE'
  });
  assert.equal(safe.text, 'SAFE');
  assert.deepEqual(safe.finalCodes, []);
});

// ---- tools ----

test('turnToolSchemas: lượt hạn chế không có công cụ nào', () => {
  const cfg = { toolsEnabled: true };
  assert.ok(turnToolSchemas({ text: 'mở nhạc' }, cfg).length > 0);
  assert.deepEqual(turnToolSchemas({ text: 'mở nhạc' }, cfg, { restricted: true }), []);
});

// ---- streamAudienceTurn with fake deps ----

const CHAR = 'lym';
const NAMES = ['Minh', 'mẹ anh', 'Lan', 'Hùng'];

function spy(impl = () => undefined) {
  const fn = (...args) => {
    fn.calls.push(args);
    return impl(...args);
  };
  fn.calls = [];
  return fn;
}

function makeDeps({ replies, people = makePeople(), listenerToken = 'p_me' } = {}) {
  const inputs = makeInputs(listenerToken);
  const memory = { ...inputs.memory, characterId: CHAR, conversationId: 'c1' };
  const modelCalls = [];
  const queue = [...replies];
  const deps = {
    memoryStore: {
      loadMemory: () => memory,
      loadSelfMemoryForPrompt: () => inputs.selfMemory,
      appendMessages: spy()
    },
    moodService: { getMood: () => inputs.mood, updateAfterTurn: spy() },
    peopleStore: { load: () => people, markIntroduced: spy(), stateFor: () => ({}) },
    telemetry: { recordEvent: spy() },
    characterStore: { queueMemoryHint: spy() },
    wellbeing: { recordTurn: spy(), markNudged: spy() },
    usageTracker: { recordLlmUsage: spy(), estimateTokens: () => 1, estimateMessagesTokens: () => 1 },
    userAppraisal: { afterTurn: spy() },
    recordRelationshipEvents: spy(),
    fetchWeather: async () => 'Hà Nội 18°C',
    reflections: () => inputs.reflections,
    router: null,
    now: () => SEG + 60_000,
    formatNow: () => ({ full: 'Thứ Tư, 09/12/2026 20:15', date: '09/12/2026', time: '20:15' }),
    runSingleLlmStreamRequest: async ({ messages, tools, onDelta }) => {
      const content = queue.shift();
      modelCalls.push({ messages: JSON.parse(JSON.stringify(messages)), tools });
      // Stream in pieces like the real model: none may reach the caller.
      for (const piece of String(content).match(/.{1,5}/gsu) || []) onDelta?.(piece);
      return { content, toolCalls: [], usage: { prompt_tokens: 10, completion_tokens: 5 }, firstTokenMs: 7, complete: true };
    }
  };
  return { deps, modelCalls, memory, inputs };
}

const CFG = { llmApiKey: 'test-key', llmBaseUrl: 'http://fake.invalid/v1', llmModel: 'fake-model', characterName: 'Lym', personality: 'tsundere', toolsEnabled: true };

function run({ deps, audience, speaker, text = 'dạo này nó thế nào cháu', guestSafety = null, onDelta }) {
  return streamAudienceTurn(
    {
      turnId: 1,
      payload: { text, inputSource: speaker === 'owner' ? 'typed' : 'voice' },
      cfg: CFG,
      onDelta,
      audience,
      speaker,
      guestSafety,
      appraisalPromise: Promise.resolve({ appraisal: { state: 'vui', cues: [] } }),
      actionDecisionPromise: Promise.resolve({ asks: true, family: 'media' })
    },
    deps
  );
}

const GUEST_ME = { mode: 'guest', personId: 'p_me', present: ['owner', 'p_me'], segmentStartTs: SEG };

function telemetryText(deps) {
  return JSON.stringify(deps.telemetry.recordEvent.calls);
}

test('lượt khách: không chạm tâm trạng anh, không công cụ, lưu speaker/present, nói một lần sau khi soát', async () => {
  const good = '[emotion:happy] Dạ cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh. Bác dạo này có khỏe không ạ?\n[memory:bác thích trà]';
  const { deps, modelCalls } = makeDeps({ replies: [good] });
  const deltas = [];
  const res = await run({ deps, audience: GUEST_ME, speaker: 'p_me', onDelta: (d) => deltas.push(d) });

  assert.equal(modelCalls.length, 1);
  assert.deepEqual(modelCalls[0].tools, [], 'không công cụ');
  const prompt = JSON.stringify(modelCalls[0].messages);
  assert.equal(prompt.match(/CANARY/g), null, 'không lọt chuyện riêng vào prompt');

  assert.equal(deps.moodService.updateAfterTurn.calls.length, 0);
  assert.equal(deps.userAppraisal.afterTurn.calls.length, 0);
  assert.equal(deps.recordRelationshipEvents.calls.length, 0);
  assert.equal(deps.characterStore.queueMemoryHint.calls.length, 0, 'gợi ý nhớ của khách không vào hàng chờ của anh');
  assert.equal(deps.wellbeing.recordTurn.calls.length, 1, 'vẫn đếm giờ dùng máy');

  assert.equal(deltas.length, 1, 'onDelta đúng một lần');
  assert.match(deltas[0], /^\[emotion:happy\] Dạ cháu chào bác ạ/);
  assert.ok(!deltas[0].includes('[memory:'));

  const [rows, charId, convId] = deps.memoryStore.appendMessages.calls[0];
  assert.equal(charId, CHAR);
  assert.equal(convId, 'c1');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].role, 'user');
  assert.equal(rows[0].speaker, 'p_me');
  assert.deepEqual(rows[0].present, ['owner', 'p_me']);
  assert.equal(rows[1].role, 'assistant');
  assert.deepEqual(rows[1].present, ['owner', 'p_me']);
  assert.ok(!rows[1].content.includes('[memory:'));

  assert.deepEqual(deps.peopleStore.markIntroduced.calls, [['p_me', CHAR]], 'lần chào đầu thì đánh dấu đã giới thiệu');

  assert.equal(res.silent, false);
  assert.equal(res.emotion, 'happy');
  assert.equal(res.newMemory, '');
  assert.equal(res.mood, null);
  assert.deepEqual(res.toolsUsed, []);
  assert.deepEqual(res.audience, { mode: 'guest', personId: 'p_me', guardCodes: [], regenerated: false, usedSafeLine: false });
  assert.ok(res.reply.startsWith('Dạ cháu chào bác ạ'));

  const tel = telemetryText(deps);
  assert.ok(tel.includes('guard:'), 'có sự kiện soát câu');
  assert.ok(deps.telemetry.recordEvent.calls.every((c) => c[0] === 'audience' || c[0] === 'llm'));
  for (const bad of [...NAMES, 'dạo này', 'khỏe', 'trà', 'cháu']) {
    assert.ok(!tel.includes(bad), `telemetry không được chứa "${bad}"`);
  }
});

test('lượt khách: đã giới thiệu rồi thì không đánh dấu lại, câu gõ của anh lưu speaker owner', async () => {
  const people = makePeople();
  people.people.find((p) => p.id === 'p_me').states = { [CHAR]: { introducedAt: SEG - 1, stage: 0 } };
  const { deps } = makeDeps({ replies: ['[emotion:happy] Dạ bác ngồi chơi ạ.'], people });
  const res = await run({ deps, audience: GUEST_ME, speaker: 'owner', text: 'em mời mẹ anh ngồi đi' });
  assert.equal(deps.peopleStore.markIntroduced.calls.length, 0);
  const [rows] = deps.memoryStore.appendMessages.calls[0];
  assert.equal(rows[0].speaker, 'owner');
  assert.deepEqual(rows[0].present, ['owner', 'p_me']);
  assert.equal(res.audience.guardCodes.length, 0);
});

test('lượt khách: sinh lại dùng fixNote, prompt sinh lại không có câu sai hay chuyện bị chặn', async () => {
  const bad = '[emotion:happy] Em chào bác nhé.';
  const good = '[emotion:happy] Dạ cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh.';
  const { deps, modelCalls } = makeDeps({ replies: [bad, good] });
  const deltas = [];
  const res = await run({ deps, audience: GUEST_ME, speaker: 'p_me', onDelta: (d) => deltas.push(d) });

  assert.equal(modelCalls.length, 2);
  assert.ok(res.audience.regenerated);
  assert.ok(res.audience.guardCodes.includes('self_wrong'));
  const note = fixNote(res.audience.guardCodes, { self: 'cháu', other: 'bác' });
  const regen = JSON.stringify(modelCalls[1].messages);
  assert.ok(regen.includes(JSON.stringify(note).slice(1, -1)), 'prompt sinh lại có ghi chú sửa');
  assert.ok(!regen.includes('Em chào bác nhé'), 'không gửi lại câu sai');
  assert.equal(regen.match(/CANARY/g), null);
  assert.deepEqual(modelCalls[1].tools, []);

  assert.equal(deltas.length, 1);
  assert.ok(deltas[0].includes('Dạ cháu chào bác ạ'));
  assert.ok(!deltas.join('').includes('Em chào bác nhé'));
  const tel = telemetryText(deps);
  assert.ok(tel.includes('self_wrong'));
  for (const bad2 of [...NAMES, 'chào bác']) assert.ok(!tel.includes(bad2));
});

test('lượt khách: hai lần đều lộ chuyện → câu an toàn của khung', async () => {
  const leak = '[emotion:sad] Dạ anh Minh đang nợ thẻ tín dụng đấy bác ạ.';
  const { deps } = makeDeps({ replies: [leak, leak] });
  const deltas = [];
  const res = await run({ deps, audience: GUEST_ME, speaker: 'p_me', onDelta: (d) => deltas.push(d) });
  const safe = safeReply('elder', { self: 'cháu', other: 'bác' });
  assert.equal(res.reply, safe);
  assert.equal(res.audience.usedSafeLine, true);
  assert.equal(deltas.length, 1);
  assert.ok(!deltas[0].includes('tín dụng'));
  const [rows] = deps.memoryStore.appendMessages.calls[0];
  assert.ok(!rows[1].content.includes('tín dụng'), 'câu lộ không được lưu');
  assert.ok(!telemetryText(deps).includes('tín dụng'));
  assert.equal(deps.peopleStore.markIntroduced.calls.length, 0, 'câu an toàn không giới thiệu là AI');
});

test('lượt khách: cả hai lần đều chưa nói là AI → không đánh dấu đã giới thiệu', async () => {
  const noIntro = '[emotion:happy] Dạ cháu chào bác ạ.';
  const { deps, modelCalls } = makeDeps({ replies: [noIntro, noIntro] });
  const res = await run({ deps, audience: GUEST_ME, speaker: 'p_me' });
  assert.equal(modelCalls.length, 2);
  assert.ok(res.audience.guardCodes.includes('no_ai_intro'));
  assert.equal(res.audience.usedSafeLine, false);
  assert.equal(res.reply, 'Dạ cháu chào bác ạ.');
  assert.equal(deps.peopleStore.markIntroduced.calls.length, 0);
});

test('lượt khách: lần đầu thiếu giới thiệu, lần hai có → đánh dấu đã giới thiệu', async () => {
  const { deps } = makeDeps({
    replies: ['[emotion:happy] Dạ cháu chào bác ạ.', '[emotion:happy] Dạ cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh.']
  });
  const res = await run({ deps, audience: GUEST_ME, speaker: 'p_me' });
  assert.ok(res.audience.regenerated);
  assert.deepEqual(deps.peopleStore.markIntroduced.calls, [['p_me', CHAR]]);
});

test('lượt khách: [SILENT] thì im, không phát gì', async () => {
  const { deps } = makeDeps({ replies: ['[emotion:neutral] [SILENT]'] });
  const deltas = [];
  const res = await run({ deps, audience: GUEST_ME, speaker: 'owner', text: 'mẹ ăn cơm chưa', onDelta: (d) => deltas.push(d) });
  assert.equal(res.silent, true);
  assert.equal(res.reply, '');
  assert.equal(deltas.length, 0);
  assert.equal(deps.peopleStore.markIntroduced.calls.length, 0);
  const [rows] = deps.memoryStore.appendMessages.calls[0];
  assert.equal(rows.length, 1, 'chỉ lưu câu của người nói');
  assert.equal(rows[0].speaker, 'owner');
});

test('lượt người lạ: present có stranger, speaker stranger', async () => {
  const { deps } = makeDeps({ replies: ['[emotion:happy] Em chào anh, em là Lym, bạn gái ảo của anh Minh.'], listenerToken: 'stranger' });
  const res = await run({ deps, audience: { mode: 'guest', personId: null, present: ['owner', 'stranger'], segmentStartTs: SEG }, speaker: 'guest', text: 'chào em' });
  const [rows] = deps.memoryStore.appendMessages.calls[0];
  assert.equal(rows[0].speaker, 'stranger');
  assert.deepEqual(rows[0].present, ['owner', 'stranger']);
  assert.equal(res.audience.personId, null);
  assert.equal(deps.peopleStore.markIntroduced.calls.length, 0);
});

test('lượt shared: Lym nói với anh, vẫn soát, không đánh dấu giới thiệu', async () => {
  const { deps, modelCalls } = makeDeps({ replies: ['[emotion:happy] Dạ em nghe đây anh.'] });
  const deltas = [];
  const res = await run({
    deps,
    audience: { mode: 'shared', personId: 'p_me', present: ['owner', 'p_me'], segmentStartTs: SEG },
    speaker: 'owner',
    text: 'em ơi',
    onDelta: (d) => deltas.push(d)
  });
  assert.equal(modelCalls.length, 1);
  assert.deepEqual(modelCalls[0].tools, []);
  assert.equal(deltas.length, 1);
  assert.equal(res.audience.mode, 'shared');
  assert.equal(res.reply, 'Dạ em nghe đây anh.');
  assert.equal(deps.peopleStore.markIntroduced.calls.length, 0);
  assert.equal(deps.moodService.updateAfterTurn.calls.length, 0);
  const [rows] = deps.memoryStore.appendMessages.calls[0];
  assert.equal(rows[0].speaker, 'owner');
  assert.ok(rows[0].present.includes('p_me'));
});

test('lượt shared: câu thân mật bị bắt và sinh lại', async () => {
  const { deps, modelCalls } = makeDeps({ replies: ['[emotion:shy] Em nhớ anh lắm anh yêu.', '[emotion:happy] Dạ em đây anh.'] });
  const res = await run({
    deps,
    audience: { mode: 'shared', personId: 'p_me', present: ['owner', 'p_me'], segmentStartTs: SEG },
    speaker: 'owner',
    text: 'em ơi'
  });
  assert.equal(modelCalls.length, 2);
  assert.ok(res.audience.guardCodes.includes('intimate'));
  assert.equal(res.reply, 'Dạ em đây anh.');
});

test('streamChatTurn: có khách thì đi nhánh streamAudienceTurn', async () => {
  const { deps, modelCalls } = makeDeps({ replies: ['[emotion:happy] Dạ cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh.'] });
  const deltas = [];
  // Tripwires: if the delegation ever breaks, the solo path must fail here at
  // once instead of reading the real data/ or reaching the network.
  const memoryStore = require('../electron/services/memoryStore.cjs');
  const moodService = require('../electron/services/moodService.cjs');
  const SOLO = 'solo path reached in test';
  const trip = () => {
    throw new Error(SOLO);
  };
  const saved = [
    [memoryStore, 'loadMemory'],
    [memoryStore, 'appendMessages'],
    [memoryStore, 'loadSelfMemoryForPrompt'],
    [memoryStore, 'recordContextUsage'],
    [moodService, 'getMood'],
    [moodService, 'updateAfterTurn'],
    [globalThis, 'fetch']
  ].map(([obj, key]) => [obj, key, obj[key]]);
  let res;
  try {
    for (const [obj, key] of saved) obj[key] = trip;
    res = await streamChatTurn({
      turnId: 2,
      payload: { text: 'chào cháu', inputSource: 'voice' },
      cfg: CFG,
      onDelta: (d) => deltas.push(d),
      audience: GUEST_ME,
      speaker: 'p_me',
      audienceDeps: deps
    });
  } finally {
    for (const [obj, key, orig] of saved) obj[key] = orig;
  }
  assert.equal(modelCalls.length, 1);
  assert.deepEqual(modelCalls[0].tools, []);
  assert.equal(deltas.length, 1);
  assert.equal(res.audience.mode, 'guest');
});

// ---- auto-title (characterStore) ----

test('tên hội thoại tự đặt: câu lúc có khách không thành tên, câu riêng của anh thì có', () => {
  const { makeStore } = require('./helpers.cjs');
  const { store, cfg, charId } = makeStore();
  const convId = store.listConversations(charId, cfg).activeConversationId;
  const titleOf = () => store.getConversation(charId, convId, cfg).title;
  const before = titleOf();
  store.appendConversationMessages(
    [
      { role: 'user', content: 'bác đau lưng lắm cháu ạ', speaker: 'p_me', present: ['owner', 'p_me'] },
      { role: 'user', content: 'em chào mẹ anh đi', speaker: 'owner', present: ['owner', 'p_me'] }
    ],
    charId,
    convId,
    cfg
  );
  assert.equal(titleOf(), before, 'lời khách hay lời anh lúc có khách không đặt tên hội thoại');
  store.appendConversationMessages([{ role: 'user', content: 'hôm nay anh mệt quá' }], charId, convId, cfg);
  assert.equal(titleOf(), 'hôm nay anh mệt quá');
});
