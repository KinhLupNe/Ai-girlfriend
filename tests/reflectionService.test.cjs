// Lym reflects on the relationship (stage 2.2I, after Generative Agents):
// insights must cite real episodes, and only those he approves reach the prompt.
const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('../electron/services/reflectionService.cjs');
const { makeTempDir } = require('./helpers.cjs');

const H = 3600 * 1000;
const NOW = new Date(2026, 11, 8, 20).getTime();
const ep = (id, importance, hoursAgo, summary = `chuyện ${id}`) => ({ id, importance, ts: NOW - hoursAgo * H, summary, date: '' });

test('khi nào ngẫm: đủ 15 điểm quan trọng mới và đã qua 24 giờ; đủ 6 cái chờ duyệt thì thôi', () => {
  const eps = [ep('a', 5, 30), ep('b', 5, 20), ep('c', 5, 10)];
  const empty = r.emptyInsights();
  assert.equal(r.shouldReflect({ episodes: eps, store: empty, nowTs: NOW }), true);
  assert.equal(r.shouldReflect({ episodes: eps.slice(0, 2), store: empty, nowTs: NOW }), false, 'chưa đủ 15 điểm');
  assert.equal(r.shouldReflect({ episodes: eps, store: { ...empty, lastRunAt: NOW - 2 * H, sinceTs: 0 }, nowTs: NOW }), false, 'chưa đủ 24 giờ');
  assert.equal(r.shouldReflect({ episodes: eps, store: { ...empty, sinceTs: NOW - 15 * H }, nowTs: NOW }), false, 'chỉ tính sự kiện mới');
  const pending = Array.from({ length: 6 }, (_, i) => ({ id: `i${i}`, text: 't', because: ['a'], status: 'pending' }));
  assert.equal(r.shouldReflect({ episodes: eps, store: { ...empty, items: pending }, nowTs: NOW }), false, 'đủ 6 cái chờ duyệt');
});

test('dựng lời nhờ model: có id ngắn của sự kiện, nhận định đã có, đòi trích căn cứ', () => {
  const { messages, idMap } = r.buildReflectionMessages({
    charName: 'Lym',
    episodes: [ep('ep_long_1', 4, 30, 'Anh đi phỏng vấn'), ep('ep_long_2', 3, 5, 'Anh gọi em là Mèo lúc em dỗi')],
    existing: ['Anh hay kể chuyện công việc lúc tối'],
    currentSelf: 'Em đang vui'
  });
  const text = messages.map((m) => m.content).join('\n');
  assert.match(text, /\[e1\].*Anh đi phỏng vấn/);
  assert.match(text, /Anh hay kể chuyện công việc lúc tối/);
  assert.match(text, /because/);
  assert.equal(idMap.e2, 'ep_long_2');
});

test('đọc nhận định: đổi id ngắn sang id thật, bỏ cái không có căn cứ hợp lệ, tối đa 3; JSON hỏng thì null', () => {
  const idMap = { e1: 'ep_a', e2: 'ep_b' };
  const out = r.parseInsights(
    JSON.stringify({
      insights: [
        { text: 'Anh hay gọi em là Mèo khi em dỗi', because: ['e2', 'e9'] },
        { text: 'Bịa ra', because: ['e7'] },
        { text: 'Không căn cứ', because: [] },
        { text: '', because: ['e1'] },
        { text: 'A', because: ['e1'] },
        { text: 'B', because: ['e1'] },
        { text: 'C', because: ['e1'] }
      ]
    }),
    idMap
  );
  assert.deepEqual(out.map((x) => x.text), ['Anh hay gọi em là Mèo khi em dỗi', 'A', 'B']);
  assert.deepEqual(out[0].because, ['ep_b']);
  assert.equal(r.parseInsights('không phải json', idMap), null);
  assert.deepEqual(r.parseInsights('{"insights":[]}', idMap), []);
});

test('thêm nhận định mới: nằm chờ duyệt, ghi lần ngẫm; chưa duyệt thì không vào prompt', () => {
  let s = r.addPending(r.emptyInsights(), [{ text: 'X', because: ['ep_a'] }], NOW);
  assert.equal(s.items[0].status, 'pending');
  assert.equal(s.lastRunAt, NOW);
  assert.equal(s.sinceTs, NOW);
  assert.deepEqual(r.approvedForPrompt(s), []);
});

test('duyệt, sửa, bỏ; id lạ không làm gì; chỉ cái đã duyệt vào prompt, tối đa 5 mới nhất', () => {
  let s = r.addPending(r.emptyInsights(), [{ text: 'X', because: ['ep_a'] }, { text: 'Y', because: ['ep_b'] }], NOW);
  const [x, y] = s.items;
  s = r.approve(s, x.id, NOW + 1).store;
  assert.deepEqual(r.approvedForPrompt(s), ['X']);
  s = r.edit(s, x.id, 'X sửa', NOW + 2).store;
  assert.deepEqual(r.approvedForPrompt(s), ['X sửa']);
  assert.deepEqual(s.items.find((i) => i.id === x.id).because, ['ep_a']);
  s = r.reject(s, y.id).store;
  assert.equal(s.items.length, 1);
  assert.equal(r.approve(s, 'nope', NOW).ok, false);
  let many = r.emptyInsights();
  for (let i = 0; i < 7; i += 1) {
    many = r.addPending(many, [{ text: `T${i}`, because: ['ep_a'] }], NOW + i);
    many = r.approve(many, many.items.at(-1).id, NOW + i).store;
  }
  assert.deepEqual(r.approvedForPrompt(many), ['T6', 'T5', 'T4', 'T3', 'T2']);
});

test('đã duyệt đủ 12 thì không duyệt thêm (anh xóa bớt trước)', () => {
  let s = r.emptyInsights();
  for (let i = 0; i < 13; i += 1) s = { ...s, items: [...s.items, { id: `i${i}`, text: `T${i}`, because: ['a'], status: i < 12 ? 'approved' : 'pending', createdAt: i, updatedAt: i }] };
  const res = r.approve(s, 'i12', NOW);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'full');
});

test('chạy ngẫm: model trả JSON hỏng thì không ghi gì, không dời mốc; trả đúng thì ghi chờ duyệt', async () => {
  const store = r.createInsightStore({ dataDir: makeTempDir() });
  const deps = (content) => ({
    charId: 'c',
    store,
    loadEpisodes: () => [ep('ep_a', 5, 30, 'Anh đi phỏng vấn'), ep('ep_b', 5, 20), ep('ep_c', 5, 10)],
    loadCurrentSelf: () => '',
    llmCaller: async () => ({ ok: true, content, model: 'm' }),
    now: () => NOW
  });
  const bad = await r.runReflection(deps('rác'));
  assert.equal(bad.ok, false);
  assert.equal(store.read('c').lastRunAt, 0);
  const good = await r.runReflection(deps('{"insights":[{"text":"Anh lo cho chuyện công việc","because":["e1"]}]}'));
  assert.equal(good.ok, true);
  assert.equal(good.added, 1);
  const saved = store.read('c');
  assert.equal(saved.items[0].status, 'pending');
  assert.deepEqual(saved.items[0].because, ['ep_a']);
  assert.equal(saved.lastRunAt, NOW);
});

test('nhận định trích sự kiện đã bị đẩy ra khỏi nhật ký thì bị bỏ (chỉ id trong lần gửi mới hợp lệ)', () => {
  const { idMap } = r.buildReflectionMessages({ charName: 'Lym', episodes: [ep('ep_a', 4, 30)], existing: [], currentSelf: '' });
  assert.deepEqual(r.parseInsights('{"insights":[{"text":"Z","because":["e2"]}]}', idMap), []);
});

test('nút trong Cài đặt: duyệt, sửa, bỏ ghi thẳng vào kho; hành động lạ hay id lạ không đổi gì', () => {
  const store = r.createInsightStore({ dataDir: makeTempDir() });
  store.write('c', r.addPending(r.emptyInsights(), [{ text: 'X', because: ['ep_a'] }, { text: 'Y', because: ['ep_b'] }], NOW));
  const [x, y] = store.read('c').items;
  assert.equal(r.applyInsightAction({ store, charId: 'c', action: 'approve', id: x.id, nowTs: NOW }).ok, true);
  assert.equal(store.read('c').items[0].status, 'approved');
  r.applyInsightAction({ store, charId: 'c', action: 'edit', id: x.id, text: 'X mới', nowTs: NOW });
  assert.equal(store.read('c').items[0].text, 'X mới');
  r.applyInsightAction({ store, charId: 'c', action: 'reject', id: y.id });
  assert.equal(store.read('c').items.length, 1);
  assert.equal(r.applyInsightAction({ store, charId: 'c', action: 'nuke', id: x.id }).ok, false);
  assert.equal(r.applyInsightAction({ store, charId: 'c', action: 'approve', id: 'nope' }).ok, false);
  assert.equal(store.read('c').items.length, 1);
});
