// Lym has her own small world (stage 2.2I addendum, research report
// docs/bo-nao/01-nghien-cuu/ca-tinh-rieng/reports/Cá tính riêng của Lym.md):
// she shares one small piece of herself when it fits, opinions first, never a
// human life she does not have, never "kể khổ" to be rescued.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../electron/services/personaCore.cjs');
const { personaForTurn } = require('../electron/services/personaExpression.cjs');
const { createMoodService } = require('../electron/services/moodService.cjs');
const proactive = require('../electron/services/proactiveService.cjs');
const { makeTempDir } = require('./helpers.cjs');

const T0 = new Date(2026, 11, 8, 15).getTime();
const mood = (over = {}) => ({
  relation: { state: 'normal' },
  session: { isNew: false, turns: 3, fired: [] },
  relationshipTier: { id: 'close' },
  totalTurns: 3,
  recentSnippets: [],
  ...over
});
const cfg = { personality: 'sweet', characterName: 'Lym' };

test('kho mẩu của Lym: 15–25 mục mức chủng loại, đủ loại, mơ mộng luôn có khung "giá mà / em tưởng tượng"', () => {
  const items = core.ownSnippets('sweet');
  assert.ok(items.length >= 15 && items.length <= 25, String(items.length));
  for (const loai of ['y_kien', 'dieu_de_y', 'suy_nghi', 'tat', 'mo_mong']) assert.ok(items.some((s) => s.loai === loai), loai);
  for (const s of items.filter((x) => x.loai === 'mo_mong')) assert.match(s.noi_dung, /giá mà|tưởng tượng|nếu em/i);
  for (const s of items) assert.doesNotMatch(s.noi_dung, /em (vừa |đã )?(ăn|uống|đi chợ|ngủ dậy)/i, s.noi_dung);
  assert.deepEqual(core.ownSnippets('tsundere'), []);
});

test('chọn mẩu: khớp chuyện đang nói trước, rồi ý kiến đã lưu, rồi mục chung; không lặp mục vừa dùng', () => {
  const rain = core.pickSnippet({ personality: 'sweet', userText: 'ngoài trời mưa to quá', opinions: [], recentIds: [], turnIndex: 1 });
  assert.match(rain.noi_dung, /mưa/);
  const op = core.pickSnippet({ personality: 'sweet', userText: 'em nghe bài gì đấy', opinions: [{ id: 'o1', text: 'Em thích bài Ngày mai em đi', kind: 'opinion' }], recentIds: [], turnIndex: 1 });
  assert.equal(op.id, 'opinion:o1');
  const used = core.pickSnippet({ personality: 'sweet', userText: 'ngoài trời mưa to quá', opinions: [], recentIds: [rain.id], turnIndex: 1 });
  assert.notEqual(used?.id, rain.id);
});

test('chọn mẩu: không khớp gì thì cứ khoảng ba lượt mới đưa một mẩu chung', () => {
  const picks = [0, 1, 2, 3, 4, 5].map((i) => core.pickSnippet({ personality: 'sweet', userText: 'ừ', opinions: [], recentIds: [], turnIndex: i }));
  assert.equal(picks.filter(Boolean).length, 2);
});

test('persona: lượt chat thường có luật nhịp lượt (mọi preset) và có thể có một mẩu của em', () => {
  const p = personaForTurn({ cfg, mood: mood(), userText: 'hôm nay trời mưa, anh ngồi code cả chiều', nowTs: T0 });
  assert.match(p.situationBlock, /NHỊP LƯỢT/);
  assert.match(p.situationBlock, /nhiều nhất một câu hỏi/);
  assert.match(p.situationBlock, /CHUYỆN CỦA EM/);
  assert.ok(p.snippetId);
  const t = personaForTurn({ cfg: { personality: 'tsundere' }, mood: mood(), userText: 'ừ', nowTs: T0 });
  assert.match(t.situationBlock, /NHỊP LƯỢT/);
});

test('persona: không đưa chuyện của em khi đang giận, khi anh vừa buồn hay khủng hoảng, ở lượt chào', () => {
  const upset = personaForTurn({ cfg, mood: mood({ relation: { state: 'sulking' } }), userText: 'trời mưa', nowTs: T0 });
  assert.doesNotMatch(upset.situationBlock, /CHUYỆN CỦA EM/);
  const down = personaForTurn({ cfg, mood: mood({ session: { isNew: false, turns: 3, fired: [], lastUserState: 'buon' } }), userText: 'trời mưa', nowTs: T0 });
  assert.doesNotMatch(down.situationBlock, /CHUYỆN CỦA EM/);
  const greet = personaForTurn({ cfg, mood: mood(), userText: '', isGreeting: true, nowTs: T0 });
  assert.doesNotMatch(greet.situationBlock, /CHUYỆN CỦA EM|NHỊP LƯỢT/);
});

test('mẩu đã dùng được ghi lại 24 giờ để không lặp', () => {
  const svc = createMoodService({ dataDir: makeTempDir() });
  svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'ừ', snippetId: 'mua_acoustic', nowTs: T0 });
  assert.deepEqual(svc.getMood('c', 'sweet', T0 + 60000).recentSnippets, ['mua_acoustic']);
  assert.deepEqual(svc.getMood('c', 'sweet', T0 + 25 * 3600 * 1000).recentSnippets, []);
});

test('ranh giới: cấm kể khổ để được thương; chỉ nói như thật điều em thật sự biết', () => {
  const b = core.BOUNDARIES.join(' ');
  assert.match(b, /cô đơn/);
  assert.match(b, /bị xoá|bị xóa/);
  assert.match(b, /thật sự biết/);
});

test('ý kiến bền: giá trị "Thật lòng" có câu không đổi ý chỉ vì anh phản đối, không chê gu anh', () => {
  const block = core.buildCoreBlock({ personality: 'sweet', characterName: 'Lym' });
  assert.match(block, /không đổi ý chỉ vì anh phản đối/);
  assert.match(block, /không chê gu anh/);
});

test('tin chủ động có loại "chuyện của em" lấy từ kho thật, không bịa không dữ liệu', () => {
  const topics = proactive.pickTopics({ nowTs: T0, ownItems: core.ownSnippets('sweet').map((s) => ({ id: s.id, text: s.noi_dung })), usedTopics: [] });
  assert.equal(topics.filter((t) => t.kind === 'own').length, 1);
  assert.doesNotMatch(proactive.buildProactiveBlock([], 'normal'), /kể một chuyện nhỏ của em/);
});

test('thử thật: mẩu của Lym không được chứa chữ giọng Nam (nha, hông, dzậy) để khỏi mồi model nói theo', () => {
  for (const s of core.ownSnippets('sweet')) assert.doesNotMatch(s.noi_dung, /\b(nha|hông|dzậy)\b/i, s.id);
  const pick = core.pickSnippet({ personality: 'sweet', userText: 'anh họp xong rồi nói chuyện với em nhé', opinions: [], recentIds: [], turnIndex: 1 });
  assert.notEqual(pick?.id, 'nghi_nhe_nha');
});

test('rà soát: anh chào tạm biệt thì không hỏi thêm, không góp chuyện của em (chống níu kéo)', () => {
  assert.match(core.TURN_RHYTHM, /chào tạm biệt/);
  assert.match(core.snippetBlock(core.ownSnippets('sweet')[0]), /tạm biệt/);
});

test('thử thật: "chẳng ai cần anh" không được kéo ra mẩu về "AI"; "kể cả" không kéo ra mẩu tò mò', () => {
  const a = core.pickSnippet({ personality: 'sweet', userText: 'chắc anh biến mất luôn cho rồi, chẳng ai cần anh', opinions: [], recentIds: [], turnIndex: 1 });
  assert.notEqual(a?.id, 'nghi_ai_khac');
  const b = core.pickSnippet({ personality: 'sweet', userText: 'kể cả hôm nay anh cũng đi làm', opinions: [], recentIds: [], turnIndex: 1 });
  assert.notEqual(b?.id, 'tat_to_mo');
});

test('bổ sung 3: đang trò chuyện (anh đã rủ) thì lượt nào cũng có một mẩu của em, kể cả lượt không khớp gì hay anh vừa chán; khủng hoảng thì không', () => {
  const always = core.pickSnippet({ personality: 'sweet', userText: 'ừ', opinions: [], recentIds: [], turnIndex: 1, always: true });
  assert.ok(always);
  const buon = mood({ session: { isNew: false, turns: 3, fired: [], lastUserState: 'buon' }, totalTurns: 1 });
  const chat = personaForTurn({ cfg, mood: buon, userText: 'ừ', nowTs: T0, chatMode: true });
  assert.match(chat.situationBlock, /CHUYỆN CỦA EM/);
  assert.ok(chat.snippetId);
  const normal = personaForTurn({ cfg, mood: buon, userText: 'ừ', nowTs: T0 });
  assert.doesNotMatch(normal.situationBlock, /CHUYỆN CỦA EM/);
  const crisis = mood({ session: { isNew: false, turns: 3, fired: [], lastUserState: 'khung_hoang' } });
  assert.doesNotMatch(personaForTurn({ cfg, mood: crisis, userText: 'ừ', nowTs: T0, chatMode: true }).situationBlock, /CHUYỆN CỦA EM/);
});
