const test = require('node:test');
const assert = require('node:assert/strict');
const { makeStore } = require('./helpers.cjs');

function convOf(store, cfg, charId) {
  return store.getCharacter(charId, cfg).activeConversationId;
}

test('addEpisode ghi sự kiện quan hệ có nhãn cảm xúc', () => {
  const { store, cfg, charId } = makeStore();
  const convId = convOf(store, cfg, charId);
  const before = store.getCharacterMemoryView(charId, convId, cfg).episodes.length;
  const res = store.addEpisode(charId, convId, { summary: 'Anh xin lỗi em và hai đứa đã làm lành.', moodTag: 'làm lành', importance: 3 }, cfg);
  assert.equal(res.ok, true);
  assert.equal(res.added, true);
  const eps = store.getCharacterMemoryView(charId, convId, cfg).episodes;
  assert.equal(eps.length, before + 1);
  const ep = eps[eps.length - 1];
  assert.equal(ep.moodTag, 'làm lành');
  assert.equal(ep.conversationId, convId);
});

test('addEpisode không ghi khi đoạn chat tắt chia sẻ trí nhớ dài hạn', () => {
  const { store, cfg, charId } = makeStore();
  const created = store.createConversation({ characterId: charId, title: 'riêng', shareLongTermMemory: false }, cfg);
  const convId = created.conversation?.id || created.id || created.conversationId;
  assert.ok(convId, JSON.stringify(Object.keys(created)));
  const res = store.addEpisode(charId, convId, { summary: 'Em dỗi anh.', moodTag: 'dỗi' }, cfg);
  assert.equal(res.added, false);
});

test('addEpisode bỏ qua sự kiện rỗng', () => {
  const { store, cfg, charId } = makeStore();
  const res = store.addEpisode(charId, convOf(store, cfg, charId), { summary: '   ' }, cfg);
  assert.equal(res.added, false);
});

test('recordRelationshipEvents chỉ ghi sự kiện có nội dung', () => {
  const { recordRelationshipEvents } = require('../electron/services/relationshipEvents.cjs');
  const { store, cfg, charId } = makeStore();
  const convId = convOf(store, cfg, charId);
  const before = store.getCharacterMemoryView(charId, convId, cfg).episodes.length;
  const added = recordRelationshipEvents({
    store,
    charId,
    convId,
    globalCfg: cfg,
    events: [
      { type: 'reconciled', summary: 'Anh xin lỗi em và hai đứa đã làm lành.', moodTag: 'làm lành', importance: 3 },
      { type: 'sulk_timeout', summary: '' },
      null
    ]
  });
  assert.equal(added, 1);
  assert.equal(store.getCharacterMemoryView(charId, convId, cfg).episodes.length, before + 1);
});
