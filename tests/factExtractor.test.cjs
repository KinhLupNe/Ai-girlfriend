const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const {
  parseExtractionJson,
  shouldExtract,
  buildExtractionMessages,
  extractConversation
} = require('../electron/services/factExtractor.cjs');
const { createSelfMemoryStore } = require('../electron/services/selfMemoryStore.cjs');
const { makeStore, mkFact } = require('./helpers.cjs');

function setup({ facts = [], messages = [] } = {}) {
  const ctx = makeStore();
  fs.writeFileSync(ctx.memFile, JSON.stringify({ facts, episodes: [] }));
  ctx.convId = ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg).conversationId;
  if (messages.length > 0) ctx.store.appendConversationMessages(messages, ctx.charId, ctx.convId, ctx.cfg);
  ctx.self = createSelfMemoryStore({ dataDir: ctx.dataDir });
  return ctx;
}

const TURN = (user, ai, ts) => [
  { role: 'user', content: user, time: '20:00', date: '08/12/2026', ts },
  { role: 'assistant', content: ai, time: '20:00', date: '08/12/2026', ts }
];

function caller(content) {
  const fn = async (args) => {
    fn.calls.push(args);
    return content;
  };
  fn.calls = [];
  return fn;
}

const NOW = Date.parse('2026-12-08T13:00:00Z');

test('parseExtractionJson chịu ```json và chữ thừa', () => {
  const raw = 'Đây nhé:\n```json\n{"user_ops":[{"op":"ADD","text":"Anh thích mèo"}],"self_ops":[]}\n```\nhết';
  const out = parseExtractionJson(raw);
  assert.equal(out.user_ops.length, 1);
  assert.deepEqual(out.self_ops, []);
});

test('parseExtractionJson thiếu mảng thì coi là rỗng', () => {
  assert.deepEqual(parseExtractionJson('{"user_ops":[]}'), { user_ops: [], self_ops: [], nothing_new: false });
});

test('parseExtractionJson trả null khi rác', () => {
  assert.equal(parseExtractionJson('xin lỗi em không hiểu'), null);
  assert.equal(parseExtractionJson(''), null);
});

test('shouldExtract', () => {
  assert.equal(shouldExtract({ unextractedUserTurns: 2, hasHints: false, isFarewell: false, idleMs: 0 }), false);
  assert.equal(shouldExtract({ unextractedUserTurns: 3, hasHints: false, isFarewell: false, idleMs: 0 }), true);
  assert.equal(shouldExtract({ unextractedUserTurns: 1, hasHints: true, isFarewell: false, idleMs: 0 }), true);
  assert.equal(shouldExtract({ unextractedUserTurns: 1, hasHints: false, isFarewell: true, idleMs: 0 }), true);
  assert.equal(shouldExtract({ unextractedUserTurns: 1, hasHints: false, isFarewell: false, idleMs: 600000 }), true);
  assert.equal(shouldExtract({ unextractedUserTurns: 0, hasHints: false, isFarewell: true, idleMs: 0 }), false);
});

test('buildExtractionMessages có ngày hôm nay, id ngắn và gợi ý', () => {
  const msgs = buildExtractionMessages({
    charName: 'Lym',
    todayStr: '2026-12-08',
    weekdayStr: 'Thứ Ba',
    rollingSummary: '',
    contextLines: [],
    transcript: [{ role: 'user', content: 'mai nhắc anh gọi mẹ', time: '20:00' }],
    factsWithShortIds: [{ sid: 'f1', text: 'Anh tên Long', category: 'profile', locked: true }],
    selfWithShortIds: [{ sid: 's1', kind: 'nickname', text: 'Anh gọi em là Mèo', date: '', status: 'active', locked: false }],
    hints: ['Anh muốn được nhắc gọi mẹ']
  });
  const all = msgs.map((m) => m.content).join('\n');
  assert.ok(all.includes('2026-12-08'));
  assert.ok(all.includes('[f1]'));
  assert.ok(all.includes('[s1]'));
  assert.ok(all.includes('Anh muốn được nhắc gọi mẹ'));
  assert.ok(all.includes('user_ops'));
});

test('extractConversation: ADD fact + ADD lời hứa có ngày, tiến con trỏ, ghi log', async () => {
  const ctx = setup({
    messages: [
      ...TURN('anh mới chuyển sang làm ca đêm', 'vậy hả anh', NOW - 3000),
      ...TURN('mai 8h tối nhắc anh gọi mẹ nhé', 'dạ em nhớ rồi', NOW - 2000),
      ...TURN('ok em', 'hihi', NOW - 1000)
    ]
  });
  const llm = caller(
    JSON.stringify({
      user_ops: [{ op: 'ADD', text: 'Anh làm ca đêm', category: 'profile', importance: 4 }],
      self_ops: [{ op: 'ADD', kind: 'promise', text: 'Nhắc anh gọi mẹ lúc 20h', date: '2026-12-09' }]
    })
  );
  const res = await extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: llm,
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW
  });
  assert.equal(res.ok, true);
  assert.equal(res.userOpsApplied, 1);
  assert.equal(res.selfOpsApplied, 1);
  const view = ctx.store.getCharacterMemoryView(ctx.charId, ctx.convId, ctx.cfg);
  assert.equal(view.facts[0].text, 'Anh làm ca đêm');
  const promise = ctx.self.read(ctx.charId).items[0];
  assert.equal(promise.kind, 'promise');
  assert.equal(promise.date, '2026-12-09');
  const slice = ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg);
  assert.equal(slice.messages.length, 0, 'con trỏ đã tiến qua mọi tin');
  const log = ctx.store.readMemoryLog(ctx.charId);
  assert.equal(log[0].kind, 'extract');
  assert.equal(log[0].userOps, 1);
  assert.equal(log[0].selfOps, 1);
  assert.equal(log[0].reason, 'turns');
});

test('extractConversation: JSON hỏng → con trỏ giữ nguyên, hint giữ nguyên, log có error', async () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  ctx.store.queueMemoryHint(ctx.charId, ctx.convId, 'Anh thích mèo');
  const res = await extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: caller('không phải json'),
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'hint',
    now: () => NOW
  });
  assert.equal(res.ok, false);
  const slice = ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg);
  assert.equal(slice.messages.length, 2);
  assert.deepEqual(slice.hints, ['Anh thích mèo']);
  assert.ok(ctx.store.readMemoryLog(ctx.charId)[0].error);
});

test('extractConversation: model bận → {ok:false, reason:"models_busy"}, con trỏ giữ nguyên', async () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  const res = await extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: async () => ({ ok: false, reason: 'models_busy', errors: ['a', 'b'] }),
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW
  });
  assert.equal(res.reason, 'models_busy');
  assert.equal(ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).messages.length, 2);
  assert.equal(ctx.store.readMemoryLog(ctx.charId)[0].error, 'models_busy');
});

test('extractConversation: shareLongTermMemory=false → không gọi llmCaller, không ghi fact', async () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  ctx.store.updateConversationMeta({ characterId: ctx.charId, conversationId: ctx.convId, shareLongTermMemory: false }, ctx.cfg);
  const llm = caller('{"user_ops":[{"op":"ADD","text":"Anh thích mèo"}],"self_ops":[]}');
  const res = await extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: llm,
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW
  });
  assert.equal(llm.calls.length, 0);
  assert.equal(res.reason, 'memory_off');
  assert.equal(ctx.store.getCharacterMemoryView(ctx.charId, ctx.convId, ctx.cfg).facts.length, 0);
  assert.equal(ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).messages.length, 0);
});

test('xóa lịch sử rồi trích → chỉ lấy tin ts > con trỏ, không lỗi', async () => {
  const ctx = setup({ messages: TURN('tin cũ', 'ừ', NOW - 5000) });
  const llm = caller('{"user_ops":[],"self_ops":[]}');
  const opts = { charId: ctx.charId, convId: ctx.convId, cfg: ctx.cfg, llmCaller: llm, store: ctx.store, selfStore: ctx.self, reason: 'turns', now: () => NOW };
  await extractConversation(opts);
  ctx.store.clearConversationMessages(ctx.charId, ctx.convId, ctx.cfg);
  const res = await extractConversation(opts);
  assert.equal(res.reason, 'nothing_new');
  ctx.store.appendConversationMessages(TURN('tin mới', 'dạ', NOW + 1000), ctx.charId, ctx.convId, ctx.cfg);
  const slice = ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg);
  assert.deepEqual(slice.messages.map((m) => m.content), ['tin mới', 'dạ']);
});

test('lần trích đầu tiên trên đoạn chat cũ chỉ lấy 10 tin gần nhất', () => {
  const msgs = [];
  for (let i = 0; i < 20; i += 1) msgs.push(...TURN(`hỏi ${i}`, `đáp ${i}`, NOW - 100000 + i * 1000));
  const ctx = setup({ messages: msgs });
  const slice = ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg);
  assert.equal(slice.messages.length, 10);
  assert.equal(slice.messages[0].content, 'hỏi 15');
  assert.equal(slice.contextMessages.length, 2);
  assert.equal(slice.unextractedUserTurns, 5);
});

test('self_ops UPDATE/DELETE không đụng mục anh tự thêm', async () => {
  const ctx = setup({ messages: TURN('xong rồi nha', 'dạ', NOW - 1000) });
  const userItem = ctx.self.addItem(ctx.charId, { kind: 'promise', text: 'Đi xem phim thứ 7', source: 'user' });
  const autoItem = ctx.self.addItem(ctx.charId, { kind: 'promise', text: 'Nhắc anh uống thuốc', source: 'auto' });
  const res = await extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: caller(
      JSON.stringify({
        user_ops: [],
        self_ops: [
          { op: 'DELETE', id: 's1' },
          { op: 'UPDATE', id: 's2', status: 'done' }
        ]
      })
    ),
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW
  });
  assert.equal(res.selfOpsApplied, 1);
  const items = ctx.self.read(ctx.charId).items;
  assert.equal(items.find((i) => i.id === userItem.id).status, 'active');
  assert.equal(items.find((i) => i.id === autoItem.id).status, 'done');
});

test('xóa nhân vật trong lúc LLM đang chạy → không ghi sang nhân vật khác, không tạo lại thư mục', async () => {
  const path = require('path');
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  const other = ctx.store.createCharacter({ name: 'B' }, ctx.cfg);
  const otherId = other.character?.id || other.id;
  const charDir = path.join(ctx.dataDir, 'characters', ctx.charId);
  const res = await extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: async () => {
      ctx.store.switchCharacter(otherId, ctx.cfg);
      ctx.store.deleteCharacter(ctx.charId, ctx.cfg);
      return { ok: true, content: '{"user_ops":[{"op":"ADD","text":"Anh thích mèo"}],"self_ops":[{"op":"ADD","kind":"promise","text":"Em hứa nhắc anh"}]}', model: 'm' };
    },
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'character_missing');
  assert.equal(ctx.store.getCharacterMemoryView(otherId, null, ctx.cfg).facts.length, 0);
  assert.ok(!fs.existsSync(charDir), 'không tạo lại thư mục nhân vật đã xóa');
});

test('batch trả JSON hỏng 3 lần liên tiếp → bỏ qua batch, con trỏ tiến lên, log skipped_batch', async () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  const run = () =>
    extractConversation({
      charId: ctx.charId,
      convId: ctx.convId,
      cfg: ctx.cfg,
      llmCaller: async () => ({ ok: true, content: 'không phải json', model: 'm' }),
      store: ctx.store,
      selfStore: ctx.self,
      reason: 'retry',
      now: () => NOW
    });
  await run();
  await run();
  assert.equal(ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).messages.length, 2, 'lần 1-2 giữ con trỏ');
  const third = await run();
  assert.equal(third.reason, 'skipped_batch');
  assert.equal(ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).messages.length, 0);
  assert.equal(ctx.store.readMemoryLog(ctx.charId)[0].error, 'skipped_batch');
});

test('extractionRetryDelay giãn dần 5 → 15 → 60 phút', () => {
  const { extractionRetryDelay } = require('../electron/services/factExtractor.cjs');
  assert.equal(extractionRetryDelay(1), 5 * 60000);
  assert.equal(extractionRetryDelay(2), 15 * 60000);
  assert.equal(extractionRetryDelay(3), 60 * 60000);
  assert.equal(extractionRetryDelay(9), 60 * 60000);
});

test('đoạn chat MỚI tạo sau nâng cấp: lần trích đầu lấy từ tin đầu tiên, không bỏ sót', () => {
  const ctx = setup();
  const created = ctx.store.createConversation({ characterId: ctx.charId, title: 'mới' }, ctx.cfg);
  const convId = created.activeConversationId;
  const msgs = [];
  for (let i = 0; i < 8; i += 1) msgs.push(...TURN(`tin ${i}`, `đáp ${i}`, NOW - 100000 + i * 1000));
  ctx.store.appendConversationMessages(msgs, ctx.charId, convId, ctx.cfg);
  const slice = ctx.store.getExtractionSlice(ctx.charId, convId, ctx.cfg);
  assert.equal(slice.messages[0].content, 'tin 0');
});

test('xóa lịch sử chat thì xóa luôn gợi ý ghi nhớ đang chờ', () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  ctx.store.queueMemoryHint(ctx.charId, ctx.convId, 'Anh thích mèo', ctx.cfg);
  ctx.store.clearConversationMessages(ctx.charId, ctx.convId, ctx.cfg);
  assert.deepEqual(ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).hints, []);
});

// ---- Giai đoạn 2, Task 1: không coi lượt trích rỗng hay sai mẫu là đã đọc ----
const runOnce = (ctx, content) =>
  extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: async () => ({ ok: true, content, model: 'm' }),
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW
  });
const pending = (ctx) => ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).messages.length;

test('trích: trả rỗng mà không nói rõ "nothing_new" thì chưa tính là đã đọc', async () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  const res = await runOnce(ctx, '{"user_ops":[],"self_ops":[]}');
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'empty_without_flag');
  assert.equal(pending(ctx), 2);
});

test('trích: "nothing_new": true thì tính là đã đọc', async () => {
  const ctx = setup({ messages: TURN('ừ', 'dạ', NOW - 1000) });
  const res = await runOnce(ctx, '{"nothing_new":true,"user_ops":[],"self_ops":[]}');
  assert.equal(res.ok, true);
  assert.equal(pending(ctx), 0);
});

test('trích: có thao tác mà bị loại hết (kind sai, thiếu chữ) thì chưa tính là đã đọc', async () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  const res = await runOnce(ctx, JSON.stringify({ user_ops: [{ op: 'ADD' }], self_ops: [{ op: 'ADD', kind: 'xyz', text: 'a' }] }));
  assert.equal(res.ok, false);
  assert.equal(pending(ctx), 2);
});

test('trích: trả rỗng 3 lần liền thì bỏ qua lô (không kẹt mãi)', async () => {
  const ctx = setup({ messages: TURN('anh thích mèo', 'em cũng vậy', NOW - 1000) });
  await runOnce(ctx, '{"user_ops":[],"self_ops":[]}');
  await runOnce(ctx, '{"user_ops":[],"self_ops":[]}');
  const third = await runOnce(ctx, '{"user_ops":[],"self_ops":[]}');
  assert.equal(third.reason, 'skipped_batch');
  assert.equal(pending(ctx), 0);
});

test('trích: lời dặn model nói rõ cách trả "nothing_new"', () => {
  const msgs = buildExtractionMessages({ charName: 'Lym', todayStr: '2026-12-08', transcript: [], factsWithShortIds: [], selfWithShortIds: [], hints: [], contextLines: [] });
  assert.match(msgs[0].content + msgs[1].content, /"nothing_new":true/);
});

test('trích: lô quá dài so với ngân sách thì chỉ đánh dấu đã đọc tới tin cuối thực sự gửi đi', async () => {
  const long = 'chuyện dài '.repeat(900);
  const msgs = [];
  for (let i = 0; i < 5; i += 1) msgs.push(...TURN(`${long} ${i}`, 'ừ', NOW - 10000 + i * 1000));
  const ctx = setup({ messages: msgs });
  let sent = '';
  const res = await extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: async ({ messages }) => {
      sent = messages.map((m) => m.content).join('\n');
      return { ok: true, content: '{"nothing_new":true}', model: 'm' };
    },
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW,
    tokenBudget: 1500
  });
  assert.equal(res.ok, true);
  const sentUser = (sent.match(/chuyện dài/g) || []).length;
  assert.ok(sentUser > 0 && sentUser < 5 * 400, 'gửi được một phần, bắt đầu từ tin cũ nhất');
  assert.ok(sent.includes('Anh: chuyện dài'), 'tin cũ nhất phải được gửi');
  assert.ok(pending(ctx) > 0, 'phần chưa gửi vẫn chờ lần sau');
});

test('rà soát: cắt theo ngân sách không tách câu anh với câu Lym cùng một lượt (chung ts)', async () => {
  const long = 'chuyện dài '.repeat(140);
  const msgs = [];
  for (let i = 0; i < 5; i += 1) {
    const ts = NOW - 10000 + i * 1000;
    msgs.push({ role: 'user', content: `${long} ${i}`, time: '20:00', date: '08/12/2026', ts });
    msgs.push({ role: 'assistant', content: `Em hứa sẽ nhớ ${i}. ${long}`, time: '20:00', date: '08/12/2026', ts });
  }
  const ctx = setup({ messages: msgs });
  let sent = '';
  for (const budget of [1100, 1300, 1500, 1700, 1900]) {
    const c = setup({ messages: msgs });
    await extractConversation({
      charId: c.charId,
      convId: c.convId,
      cfg: c.cfg,
      llmCaller: async ({ messages }) => {
        sent = messages.map((m) => m.content).join('\n');
        return { ok: true, content: '{"nothing_new":true}', model: 'm' };
      },
      store: c.store,
      selfStore: c.self,
      reason: 'turns',
      now: () => NOW,
      tokenBudget: budget
    });
    const left = c.store.getExtractionSlice(c.charId, c.convId, c.cfg).messages;
    for (let i = 0; i < 5; i += 1) {
      const mark = `Em hứa sẽ nhớ ${i}.`;
      assert.ok(sent.includes(mark) || left.some((m) => String(m.content).startsWith(mark)), `budget ${budget}: câu Lym số ${i} bị mất`);
    }
  }
  assert.ok(ctx);
});

// Stage 2.2L task 3 (Review Focus 4): a guest's line never reaches the chain
// that writes facts about HIM.
const GUEST_TURN = (ts) => [
  { role: 'user', content: 'bác đau lưng lắm', time: '20:05', date: '08/12/2026', ts, speaker: 'p_me', present: ['owner', 'p_me'] },
  { role: 'assistant', content: 'dạ bác nhớ chườm nóng cho đỡ đau lưng nha', time: '20:05', date: '08/12/2026', ts, present: ['owner', 'p_me'] }
];

async function runExtract(ctx, llm) {
  return extractConversation({
    charId: ctx.charId,
    convId: ctx.convId,
    cfg: ctx.cfg,
    llmCaller: llm,
    store: ctx.store,
    selfStore: ctx.self,
    reason: 'turns',
    now: () => NOW
  });
}

test('2.2L: lời khách không lọt vào bản chép trích fact', async () => {
  const ctx = setup({
    messages: [...TURN('mai anh đi khám răng', 'em nhắc anh nhé', NOW - 3000), ...GUEST_TURN(NOW - 2000), ...TURN('ừ', 'dạ', NOW - 1000)]
  });
  const llm = caller('{"nothing_new":true,"user_ops":[],"self_ops":[]}');
  const res = await runExtract(ctx, llm);
  assert.equal(res.ok, true);
  const sent = llm.calls[0].messages.map((m) => m.content).join('\n');
  assert.doesNotMatch(sent, /đau lưng/);
  assert.match(sent, /mai anh đi khám răng/);
  assert.equal(ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).messages.length, 0, 'con trỏ đi qua cả dòng của khách');
});

test('2.2L: lời khách ở ngữ cảnh ngay trước cũng không lọt vào', async () => {
  const ctx = setup({ messages: GUEST_TURN(NOW - 2000) });
  ctx.store.setExtractionCursor(ctx.charId, ctx.convId, NOW - 2000, ctx.cfg);
  ctx.store.appendConversationMessages(TURN('mai anh đi khám răng', 'em nhắc anh nhé', NOW - 1000), ctx.charId, ctx.convId, ctx.cfg);
  const llm = caller('{"nothing_new":true,"user_ops":[],"self_ops":[]}');
  await runExtract(ctx, llm);
  const sent = llm.calls[0].messages.map((m) => m.content).join('\n');
  assert.doesNotMatch(sent, /đau lưng/);
  assert.match(sent, /mai anh đi khám răng/);
});

test('2.2L: lô chỉ có lời khách → không gọi model, con trỏ vẫn tiến', async () => {
  const ctx = setup({ messages: GUEST_TURN(NOW - 1000) });
  const llm = caller('{"user_ops":[{"op":"ADD","text":"Anh đau lưng"}],"self_ops":[]}');
  const res = await runExtract(ctx, llm);
  assert.equal(llm.calls.length, 0);
  assert.equal(res.skipped, true);
  assert.equal(ctx.store.getExtractionSlice(ctx.charId, ctx.convId, ctx.cfg).messages.length, 0);
  assert.equal(ctx.store.getCharacterMemoryView(ctx.charId, ctx.convId, ctx.cfg).facts.length, 0);
});

test('2.2L: gợi ý ghi nhớ xếp trong lô chỉ có lời khách không vào lượt trích sau của anh', async () => {
  const ctx = setup({ messages: GUEST_TURN(NOW - 2000) });
  // The chat model's newMemory from the guest turn, queued without a speaker.
  ctx.store.queueMemoryHint(ctx.charId, ctx.convId, 'Bác hay bị đau lưng', ctx.cfg);
  const first = caller('{"nothing_new":true,"user_ops":[],"self_ops":[]}');
  await runExtract(ctx, first);
  assert.equal(first.calls.length, 0);
  ctx.store.appendConversationMessages(TURN('mai anh đi khám răng', 'em nhắc anh nhé', NOW - 1000), ctx.charId, ctx.convId, ctx.cfg);
  const next = caller('{"nothing_new":true,"user_ops":[],"self_ops":[]}');
  await runExtract(ctx, next);
  const sent = next.calls[0].messages.map((m) => m.content).join('\n');
  assert.doesNotMatch(sent, /đau lưng/);
  assert.match(sent, /mai anh đi khám răng/);
});

test('2.2L: hội thoại chỉ có anh → bản chép trích fact giống hệt trước', () => {
  const rows = [
    { role: 'user', content: 'hôm nay anh mệt quá', time: '20:00', ts: 1 },
    { role: 'assistant', content: 'anh nghỉ chút đi', time: '20:00', ts: 1, speaker: 'owner', present: ['owner'] },
    { role: 'user', content: 'mai anh đi khám răng', time: '20:01', ts: 2, speaker: 'owner', present: ['owner'] },
    { role: 'assistant', content: 'em nhắc anh nhé', ts: 2 }
  ];
  const msgs = buildExtractionMessages({ charName: 'Lym', todayStr: '2026-12-08', weekdayStr: 'Thứ Ba', contextLines: [], transcript: rows });
  // Captured from the code before stage 2.2L task 3.
  assert.equal(
    msgs[1].content,
    '[HÔM NAY]: Thứ Ba, 2026-12-08\n\n[HỒ SƠ VỀ ANH LIÊN QUAN]:\n(chưa có)\n\n[KÝ ỨC CỦA LYM]:\n(chưa có)\n\n[ĐOẠN CHAT MỚI]:\n[20:00] Anh: hôm nay anh mệt quá\n[20:00] Lym: anh nghỉ chút đi\n[20:01] Anh: mai anh đi khám răng\nLym: em nhắc anh nhé'
  );
});

test('F2: cắt theo ngân sách mà phần gửi đi chỉ có lời khách → không gọi model, đánh dấu phần đó đã đọc, lượt sau mới gửi câu của anh', async () => {
  // Budget 700: the prompt with an empty transcript fits (~510), his long turn does not (~950).
  const long = 'bác kể chuyện dài '.repeat(300);
  const guestRows = [];
  for (let i = 0; i < 3; i += 1) {
    const ts = NOW - 10000 + i * 1000;
    guestRows.push(
      { role: 'user', content: `${long} ${i}`, time: '20:05', date: '08/12/2026', ts, speaker: 'p_me', present: ['owner', 'p_me'] },
      { role: 'assistant', content: 'dạ', time: '20:05', date: '08/12/2026', ts, present: ['owner', 'p_me'] }
    );
  }
  const ctx = setup({ messages: [...guestRows, ...TURN(`mai anh đi khám răng ${'anh kể chuyện dài '.repeat(300)}`, 'em nhắc anh nhé', NOW - 1000)] });
  const llm = caller('{"nothing_new":true,"user_ops":[],"self_ops":[]}');
  const first = await extractConversation({
    charId: ctx.charId, convId: ctx.convId, cfg: ctx.cfg, llmCaller: llm,
    store: ctx.store, selfStore: ctx.self, reason: 'turns', now: () => NOW, tokenBudget: 700
  });
  for (const call of llm.calls) {
    const sent = call.messages.map((m) => m.content).join('\n');
    assert.match(sent, /\[ĐOẠN CHAT MỚI\]:\n\S/, 'không bao giờ gửi bản chép rỗng');
  }
  assert.equal(llm.calls.length, 0, JSON.stringify(first));
  assert.ok(pending(ctx) > 0, 'câu của anh vẫn chờ');
  // Next run reaches his line.
  for (let k = 0; k < 4 && llm.calls.length === 0; k += 1) {
    await extractConversation({
      charId: ctx.charId, convId: ctx.convId, cfg: ctx.cfg, llmCaller: llm,
      store: ctx.store, selfStore: ctx.self, reason: 'turns', now: () => NOW, tokenBudget: 700
    });
  }
  assert.equal(llm.calls.length, 1);
  assert.match(llm.calls[0].messages.map((m) => m.content).join('\n'), /mai anh đi khám răng/);
});
