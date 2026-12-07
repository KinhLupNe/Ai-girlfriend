const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const {
  parseConsolidationJson,
  consolidateConversation
} = require('../electron/services/memoryConsolidator.cjs');
const { extractConversation } = require('../electron/services/factExtractor.cjs');
const { createSelfMemoryStore } = require('../electron/services/selfMemoryStore.cjs');
const { makeStore, mkFact } = require('./helpers.cjs');

const NOW = Date.parse('2026-12-08T13:00:00Z');

function turns(n, startTs) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.push({ role: 'user', content: `anh kể chuyện ${i}`, time: '20:00', ts: startTs + i * 1000 });
    out.push({ role: 'assistant', content: `em nghe ${i}`, time: '20:00', ts: startTs + i * 1000 });
  }
  return out;
}

test('parseConsolidationJson đọc current_self', () => {
  const out = parseConsolidationJson(
    '{"rolling_summary":"tóm tắt","episode":null,"current_self":"Em đang vui vì anh hay kể chuyện."}'
  );
  assert.equal(out.current_self, 'Em đang vui vì anh hay kể chuyện.');
  assert.equal(parseConsolidationJson('{"rolling_summary":"x"}').current_self, '');
});

test('consolidateConversation không còn đổi facts, có ghi currentSelf', async () => {
  const ctx = makeStore();
  fs.writeFileSync(ctx.memFile, JSON.stringify({ facts: [mkFact({ id: 'a', text: 'Anh thích mèo' })], episodes: [] }));
  const convId = ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg).conversationId;
  ctx.store.appendConversationMessages(turns(10, NOW - 100000), ctx.charId, convId, ctx.cfg);
  const self = createSelfMemoryStore({ dataDir: ctx.dataDir });
  const calls = [];
  const res = await consolidateConversation({
    charId: ctx.charId,
    convId,
    cfg: ctx.cfg,
    force: true,
    store: ctx.store,
    selfStore: self,
    llmCaller: async ({ messages }) => {
      calls.push(messages);
      return JSON.stringify({
        rolling_summary: 'Hai người tán gẫu.',
        episode: null,
        fact_ops: [{ op: 'DELETE', index: 0 }],
        current_self: 'Em thấy vui vì anh hay kể chuyện.'
      });
    }
  });
  assert.equal(res.ok, true);
  const view = ctx.store.getCharacterMemoryView(ctx.charId, convId, ctx.cfg);
  assert.deepEqual(view.facts.map((f) => f.text), ['Anh thích mèo']);
  assert.equal(view.localSummary, 'Hai người tán gẫu.');
  assert.equal(self.read(ctx.charId).currentSelf.text, 'Em thấy vui vì anh hay kể chuyện.');
  const prompt = calls[0].map((m) => m.content).join('\n');
  assert.ok(!prompt.includes('fact_ops'), 'prompt không còn yêu cầu fact_ops');
  assert.ok(prompt.includes('current_self'));
  assert.equal(ctx.store.readMemoryLog(ctx.charId)[0].kind, 'consolidate');
});

test('extractConversation dùng charId lúc bắt đầu', async () => {
  const ctx = makeStore();
  const charA = ctx.charId;
  const convA = ctx.store.getCharacterMemoryView(charA, null, ctx.cfg).conversationId;
  ctx.store.appendConversationMessages(turns(1, NOW - 1000), charA, convA, ctx.cfg);
  const charB = ctx.store.createCharacter({ name: 'B' }, ctx.cfg).character.id;
  ctx.store.switchCharacter(charA, ctx.cfg);
  assert.equal(ctx.store.getActiveCharacter(ctx.cfg).id, charA);
  const self = createSelfMemoryStore({ dataDir: ctx.dataDir });
  const res = await extractConversation({
    charId: null,
    convId: null,
    cfg: ctx.cfg,
    store: ctx.store,
    selfStore: self,
    reason: 'turns',
    now: () => NOW,
    llmCaller: async () => {
      ctx.store.switchCharacter(charB, ctx.cfg);
      return '{"user_ops":[{"op":"ADD","text":"Anh thích kể chuyện"}],"self_ops":[]}';
    }
  });
  assert.equal(res.ok, true);
  assert.equal(ctx.store.getCharacterMemoryView(charA, null, ctx.cfg).facts.length, 1);
  assert.equal(ctx.store.getCharacterMemoryView(charB, null, ctx.cfg).facts.length, 0);
});

test('consolidateConversation: nhân vật bị xóa khi LLM đang chạy → không ghi gì, không tạo lại thư mục', async () => {
  const path = require('path');
  const ctx = makeStore();
  const convId = ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg).conversationId;
  ctx.store.appendConversationMessages(turns(10, NOW - 100000), ctx.charId, convId, ctx.cfg);
  const other = ctx.store.createCharacter({ name: 'B' }, ctx.cfg);
  const otherId = other.character?.id || other.id;
  const self = createSelfMemoryStore({ dataDir: ctx.dataDir });
  const res = await consolidateConversation({
    charId: ctx.charId,
    convId,
    cfg: ctx.cfg,
    force: true,
    store: ctx.store,
    selfStore: self,
    llmCaller: async () => {
      ctx.store.switchCharacter(otherId, ctx.cfg);
      ctx.store.deleteCharacter(ctx.charId, ctx.cfg);
      return JSON.stringify({ rolling_summary: 'x', episode: { summary: 'Hai người đi chơi', moodTag: 'vui' }, current_self: 'Em vui.' });
    }
  });
  assert.equal(res.ok, false);
  assert.ok(!fs.existsSync(path.join(ctx.dataDir, 'characters', ctx.charId)));
  assert.equal(ctx.store.getCharacterMemoryView(otherId, null, ctx.cfg).episodes.length, 0);
});
