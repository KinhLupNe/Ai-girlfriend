// Stage 2.2L, task 3: "who is it about / who said it / who may hear it" fields
// on every memory record, and guests' lines kept out of the chains that read
// the OWNER's words. Spec: nhan-cach-nhieu-vai-design §8.3, §8.4.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { isOwnerOnlyRow } = require('../electron/services/characterStore.cjs');
const { createSelfMemoryStore } = require('../electron/services/selfMemoryStore.cjs');
const { buildAppraisalMessages } = require('../electron/services/appraisalService.cjs');
const { buildDecisionInput } = require('../electron/services/decisionService.cjs');
const { makeStore, mkFact } = require('./helpers.cjs');

// His mother speaks while he is there; Lym answers her.
const GUEST_ROWS = [
  { role: 'user', content: 'bác đau lưng lắm', time: '20:05', ts: 5000, speaker: 'p_me', present: ['owner', 'p_me'] },
  { role: 'assistant', content: 'dạ bác nhớ chườm nóng cho đỡ đau lưng nha', time: '20:05', ts: 5000, present: ['owner', 'p_me'] }
];

// Owner-only rows: old ones without the new fields and new ones with them.
const OWNER_ROWS = [
  { role: 'user', content: 'hôm nay anh mệt quá', time: '20:00', ts: 1 },
  { role: 'assistant', content: 'anh nghỉ chút đi', time: '20:00', ts: 1, speaker: 'owner', present: ['owner'] },
  { role: 'user', content: 'mai anh đi khám răng', time: '20:01', ts: 2, speaker: 'owner', present: ['owner'] },
  { role: 'assistant', content: 'em nhắc anh nhé', ts: 2 }
];

function viewOf(ctx) {
  return ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg);
}

test('fact cũ không có trường mới → đủ trường, mặc định kín nhất', () => {
  const ctx = makeStore();
  fs.writeFileSync(
    ctx.memFile,
    JSON.stringify({
      facts: [{ id: 'a', text: 'Anh thích mèo', category: 'preference', importance: 3 }],
      episodes: [{ id: 'e1', summary: 'Hai người đi dạo', ts: 1 }]
    })
  );
  const view = viewOf(ctx);
  const f = view.facts[0];
  assert.equal(f.about, 'owner');
  assert.equal(f.saidBy, 'owner');
  assert.deepEqual(f.knownBy, ['owner']);
  assert.equal(f.audience, 'owner');
  assert.equal(f.sensitivity, 'high');
  assert.equal(f.heardIn, 'chat');
  assert.deepEqual(view.episodes[0].participants, ['owner']);
});

test('giá trị lạ rơi về phía kín', () => {
  const ctx = makeStore();
  fs.writeFileSync(
    ctx.memFile,
    JSON.stringify({
      facts: [
        mkFact({ id: 'a', text: 'Anh thích mèo', audience: 'everyone', sensitivity: 'low', heardIn: 'phone', about: '', saidBy: 42, knownBy: 'p_me' })
      ],
      episodes: [{ id: 'e1', summary: 'Hai người đi dạo', ts: 1, participants: 'p_me' }]
    })
  );
  const view = viewOf(ctx);
  const f = view.facts[0];
  assert.equal(f.audience, 'owner');
  assert.equal(f.sensitivity, 'high');
  assert.equal(f.heardIn, 'chat');
  assert.equal(f.about, 'owner');
  assert.equal(f.saidBy, 'owner');
  assert.deepEqual(f.knownBy, ['owner']);
  assert.deepEqual(view.episodes[0].participants, ['owner']);
});

test('giá trị hợp lệ giữ nguyên', () => {
  const ctx = makeStore();
  fs.writeFileSync(
    ctx.memFile,
    JSON.stringify({
      facts: [
        mkFact({
          id: 'a',
          text: 'Mẹ anh đau lưng',
          about: 'p_me',
          saidBy: 'p_me',
          knownBy: ['owner', 'p_me'],
          audience: 'family',
          sensitivity: 'normal',
          heardIn: 'guest'
        })
      ],
      episodes: [{ id: 'e1', summary: 'Mẹ anh ghé chơi', ts: 1, participants: ['owner', 'p_me'] }]
    })
  );
  const view = viewOf(ctx);
  const f = view.facts[0];
  assert.equal(f.about, 'p_me');
  assert.equal(f.saidBy, 'p_me');
  assert.deepEqual(f.knownBy, ['owner', 'p_me']);
  assert.equal(f.audience, 'family');
  assert.equal(f.sensitivity, 'normal');
  assert.equal(f.heardIn, 'guest');
  assert.deepEqual(view.episodes[0].participants, ['owner', 'p_me']);
  const anyone = mkFact({ id: 'b', text: 'Anh tên Minh', audience: 'anyone' });
  fs.writeFileSync(ctx.memFile, JSON.stringify({ facts: [anyone], episodes: [] }));
  assert.equal(viewOf(ctx).facts[0].audience, 'anyone');
});

test('knownBy 10 phần tử → còn 8', () => {
  const ctx = makeStore();
  const knownBy = Array.from({ length: 10 }, (_, i) => `p_${i}`);
  fs.writeFileSync(ctx.memFile, JSON.stringify({ facts: [mkFact({ id: 'a', text: 'Anh thích mèo', knownBy })], episodes: [] }));
  assert.equal(viewOf(ctx).facts[0].knownBy.length, 8);
});

test('sửa chữ một fact không làm mất trường người nghe', () => {
  const ctx = makeStore();
  fs.writeFileSync(
    ctx.memFile,
    JSON.stringify({ facts: [mkFact({ id: 'a', text: 'Mẹ anh đau lưng', about: 'p_me', audience: 'family', sensitivity: 'normal' })], episodes: [] })
  );
  ctx.store.updateCharacterFactById('a', 'Mẹ anh hay đau lưng', ctx.charId, ctx.cfg);
  const f = viewOf(ctx).facts[0];
  assert.equal(f.text, 'Mẹ anh hay đau lưng');
  assert.equal(f.about, 'p_me');
  assert.equal(f.audience, 'family');
  assert.equal(f.sensitivity, 'normal');
});

test('ký ức của Lym có person, mặc định owner', () => {
  const ctx = makeStore();
  const self = createSelfMemoryStore({ dataDir: ctx.dataDir });
  const a = self.addItem(ctx.charId, { kind: 'promise', text: 'Nhắc anh gọi mẹ' });
  assert.equal(a.person, 'owner');
  const b = self.addItem(ctx.charId, { kind: 'promise', text: 'Hứa gửi bác bài thuốc', person: 'p_me' });
  assert.equal(b.person, 'p_me');
  // An old file without the field reads back as the owner's.
  const file = path.join(ctx.dataDir, 'characters', ctx.charId, 'self_memory.json');
  fs.writeFileSync(file, JSON.stringify({ version: 1, items: [{ id: 's1', kind: 'nickname', text: 'Gọi anh là Gấu' }] }));
  assert.equal(self.read(ctx.charId).items[0].person, 'owner');
});

test('tin nhắn có speaker/present lưu rồi đọc lại còn nguyên; tin cũ không bị ghi thêm', () => {
  const ctx = makeStore();
  const convId = viewOf(ctx).conversationId;
  ctx.store.appendConversationMessages(
    [
      { role: 'user', content: 'chào cháu', ts: 10, speaker: 'p_me', present: ['owner', 'p_me'] },
      { role: 'assistant', content: 'dạ cháu chào bác', ts: 10, present: ['owner', 'p_me'] },
      { role: 'user', content: 'anh về rồi', ts: 20 }
    ],
    ctx.charId,
    convId,
    ctx.cfg
  );
  const msgs = ctx.store.getConversation(ctx.charId, convId, ctx.cfg).messages;
  assert.equal(msgs[0].speaker, 'p_me');
  assert.deepEqual(msgs[0].present, ['owner', 'p_me']);
  assert.deepEqual(msgs[1].present, ['owner', 'p_me']);
  assert.equal('speaker' in msgs[2], false);
  assert.equal('present' in msgs[2], false);
});

test('isOwnerOnlyRow', () => {
  assert.equal(isOwnerOnlyRow({ role: 'user', content: 'x' }), true);
  assert.equal(isOwnerOnlyRow({ role: 'user', content: 'x', present: ['owner'] }), true);
  assert.equal(isOwnerOnlyRow({ role: 'user', content: 'x', speaker: 'owner', present: ['owner'] }), true);
  assert.equal(isOwnerOnlyRow({ role: 'user', content: 'x', present: ['owner', 'p_me'] }), false);
  assert.equal(isOwnerOnlyRow({ role: 'assistant', content: 'x', present: ['p_me'] }), false);
  // A guest speaker is never the owner's line, even without `present`.
  assert.equal(isOwnerOnlyRow({ role: 'user', content: 'x', speaker: 'p_me' }), false);
  // A broken `present` falls on the closed side.
  assert.equal(isOwnerOnlyRow({ role: 'user', content: 'x', present: 'p_me' }), false);
});

test('Review Focus 4: chấm câu không thấy lời khách', () => {
  const msgs = buildAppraisalMessages({ userText: 'ừ', history: [...OWNER_ROWS, ...GUEST_ROWS] });
  const all = msgs.map((m) => m.content).join('\n');
  assert.doesNotMatch(all, /đau lưng/);
  assert.match(all, /mai anh đi khám răng/);
});

test('Review Focus 4: quyết việc không thấy lời khách', () => {
  const input = buildDecisionInput({ history: [...OWNER_ROWS, ...GUEST_ROWS], userText: 'bật nhạc đi' });
  assert.doesNotMatch(input, /đau lưng/);
  assert.match(input, /mai anh đi khám răng/);
});

test('hội thoại chỉ có anh → chấm câu và quyết việc chép giống hệt trước', () => {
  // Strings captured from the code before stage 2.2L task 3.
  assert.equal(
    buildAppraisalMessages({ userText: 'ừ', history: OWNER_ROWS })[1].content,
    '[MẤY CÂU TRƯỚC]:\nAnh: hôm nay anh mệt quá\nEm: anh nghỉ chút đi\nAnh: mai anh đi khám răng\nEm: em nhắc anh nhé\n\n[CÂU VỪA RỒI CỦA ANH]: ừ'
  );
  assert.equal(
    buildDecisionInput({ history: OWNER_ROWS, userText: 'bật nhạc đi' }),
    'Anh: hôm nay anh mệt quá\nLym: anh nghỉ chút đi\nAnh: mai anh đi khám răng\nLym: em nhắc anh nhé\nAnh (câu cuối): bật nhạc đi'
  );
});
