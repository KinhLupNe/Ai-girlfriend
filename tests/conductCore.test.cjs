const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PHEP_CHUNG,
  CONDUCT,
  TIER_LINES,
  tierOf,
  buildConductBlock,
  CONDUCT_TOKEN_CAP
} = require('../electron/services/conductCore.cjs');
const { FRAMES, fillFrameText } = require('../electron/services/relationFrames.cjs');
const { estimateTokens } = require('../electron/services/usageTracker.cjs');

const GROUPS = ['elder', 'senior', 'younger', 'friend', 'stranger'];
const ADDRESS = { elder: { self: 'cháu', other: 'bác' }, senior: { self: 'em', other: 'chị' }, younger: { self: 'chị', other: 'em' }, friend: { self: 'em', other: 'anh' }, stranger: { self: 'em', other: 'anh' } };
// PHEP_CHUNG names the owner with {owner}; the block holds the filled line.
const PHEP_FILLED = PHEP_CHUNG.map((l) => fillFrameText(l, { owner: 'Minh' }));
const build = (frame, extra = {}) =>
  buildConductBlock({ frame, address: ADDRESS[frame], ownerRef: 'Minh', characterName: 'Lym', ...extra });

test('PHEP_CHUNG có đúng 6 dòng', () => {
  assert.equal(PHEP_CHUNG.length, 6);
  for (const l of PHEP_CHUNG) assert.ok(typeof l === 'string' && l.length > 0);
});

// Friends, seniors and strangers are called "anh" too, so a bare "anh" meaning
// the owner would point at the wrong person (task 7 fix round 2).
test('phép chung và cách thể hiện không dùng chữ "anh" trơn để chỉ anh', () => {
  assert.ok(PHEP_CHUNG.some((l) => l.includes('thân mật với {owner}')));
  assert.ok(PHEP_CHUNG.some((l) => l.includes('thể diện cho {owner}')));
  for (const l of PHEP_CHUNG) assert.ok(!/(cho|với) anh(?![\p{L}])/u.test(l), l);
  for (const p of ['sweet', 'tsundere', 'funny']) {
    assert.ok(!/(quen|của|bạn) anh(?![\p{L}])/u.test(FRAMES.stranger.expression[p]), p);
    assert.ok(!/(quen|của|bạn) anh(?![\p{L}])/u.test(FRAMES.friend.expression[p]), p);
  }
  for (const g of GROUPS) {
    const block = build(g, { personality: 'tsundere' });
    assert.ok(block.includes('thân mật với anh Minh'), g);
    assert.ok(!/thân mật với anh\./.test(block), g);
  }
  const stranger = build('stranger', { personality: 'sweet' });
  assert.ok(stranger.includes('quen anh Minh thế nào') && stranger.includes('riêng của anh Minh'));
});

test('mỗi nhóm có >= 3 values, >= 6 luật, >= 2 câu mẫu', () => {
  assert.deepEqual(Object.keys(CONDUCT).sort(), [...GROUPS].sort());
  for (const g of GROUPS) {
    const c = CONDUCT[g];
    assert.ok(c.values.length >= 3, `${g}.values`);
    assert.ok(Object.keys(c.rules).length >= 6, `${g}.rules`);
    assert.ok(c.samples.length >= 2, `${g}.samples`);
    for (const [id, r] of Object.entries(c.rules)) {
      assert.equal(r.length, 2, `${g}.${id}`);
      assert.ok(r[0] && r[1], `${g}.${id}`);
    }
  }
});

test('elder có đủ id luật theo thiết kế', () => {
  const ids = ['chao_lan_dau', 'hoi_ve_em', 'duoc_khen', 'moi_an', 'om_dau', 'buon_phien', 'dan_do', 'cuoi_xin', 'che_anh', 'hoi_rieng_anh', 'khong_ung', 'chi_la_may', 'chao_ve'];
  for (const id of ids) assert.ok(CONDUCT.elder.rules[id], id);
  assert.deepEqual(CONDUCT.elder.keywordRules.le_tet, ['tết', 'năm mới', 'giỗ', 'chúc', 'tet', 'nam moi', 'gio']);
});

test('friend có tan_tinh; younger có tam_su và nho_va', () => {
  assert.ok(CONDUCT.friend.rules.tan_tinh);
  assert.ok(CONDUCT.younger.rules.tam_su);
  assert.ok(CONDUCT.younger.rules.nho_va);
});

test('khối elder có đủ 6 dòng phép chung, không có Tết khi câu không có từ khoá', () => {
  const block = build('elder', { guestText: 'Dạo này bác khỏe' });
  for (const l of PHEP_FILLED) assert.ok(block.includes(l), l);
  assert.ok(!block.includes('Tết'));
  assert.ok(block.startsWith('[PHÉP LỊCH SỰ — luôn giữ]'));
});

test('có từ khoá thì có dòng Tết (có hoặc không dấu)', () => {
  assert.ok(build('elder', { guestText: 'chúc Tết cháu' }).includes('Tết'));
  assert.ok(build('elder', { guestText: 'nam moi vui ve' }).includes('Tết'));
  assert.ok(!build('elder', { guestText: 'mấy giờ rồi' }).includes('Tết'));
});

test('khối chỉ có luật của đúng nhóm', () => {
  const block = build('elder', { guestText: 'chúc Tết' });
  assert.ok(!block.includes('Khi em tâm sự'));
  assert.ok(!block.includes('nho_va') && !block.includes('nhờ vả'));
  assert.ok(build('younger').includes('tâm sự'));
  assert.ok(!build('younger').includes('cưới xin'));
});

test('khối không quá 520 token với mọi nhóm, kể cả có dòng Tết', () => {
  assert.equal(CONDUCT_TOKEN_CAP, 520);
  for (const g of GROUPS) {
    for (const closeness of [15, 45, 80]) {
      for (const guestText of ['', 'chúc Tết cháu năm mới']) {
        const block = build(g, { closeness, guestText, personality: 'sweet' });
        assert.ok(estimateTokens(block) <= 520, `${g} ${closeness} ${estimateTokens(block)}`);
        for (const l of PHEP_FILLED) assert.ok(block.includes(l));
        assert.ok(block.includes('- Khi '));
      }
    }
  }
});

test('khối đã điền xưng hô, không còn dấu {', () => {
  for (const g of GROUPS) {
    const block = build(g, { guestText: 'chúc Tết' });
    assert.ok(!block.includes('{') && !block.includes('}'), g);
  }
  const b = build('elder');
  assert.ok(b.includes('bác'));
  assert.ok(b.includes('anh Minh'));
});

test('tierOf theo ngưỡng 30 và 60', () => {
  assert.equal(tierOf(0), 'moi_quen');
  assert.equal(tierOf(29), 'moi_quen');
  assert.equal(tierOf(30), 'da_quen');
  assert.equal(tierOf(59), 'da_quen');
  assert.equal(tierOf(60), 'than');
  assert.equal(tierOf(undefined), 'moi_quen');
});

test('dòng thân vẫn giữ xưng hô; khối có dòng độ thân khi vừa trần', () => {
  assert.ok(TIER_LINES.than.includes('giữ xưng hô'));
  assert.ok(build('elder', { closeness: 80 }).includes('giữ xưng hô'));
});

test('thêm một dòng cách thể hiện theo preset nếu có; preset lạ thì bỏ qua', () => {
  const a = build('senior', { personality: 'sweet' });
  const b = build('senior', { personality: 'khong_co' });
  const c = build('senior');
  assert.equal(b, c);
  assert.ok(a.includes(FRAMES.senior.expression.sweet));
  assert.ok(!c.includes(FRAMES.senior.expression.sweet));
});

test('câu trích trong luật dùng đúng xưng hô đã điền', () => {
  const elder = build('elder');
  assert.ok(elder.includes('cháu nhớ rồi'));
  assert.ok(!elder.includes('em nhớ rồi'));
  assert.ok(build('younger').includes('chị là Lym'));
  const friend = build('friend');
  assert.ok(friend.includes('em mách anh Minh bây giờ đấy'));
  assert.ok(friend.includes('anh cứ đùa'));
});

test('không còn dấu { ở bất kỳ khối nào', () => {
  for (const g of GROUPS) {
    for (const guestText of ['', 'chúc Tết']) {
      const block = build(g, { guestText, personality: 'sweet', closeness: 80 });
      assert.ok(!/[{}]/.test(block), g);
    }
  }
});

test('khung lạ, khoá kế thừa, address rỗng không làm hỏng', () => {
  const b = buildConductBlock({ frame: 'constructor', address: null });
  assert.ok(b.includes('[PHÉP LỊCH SỰ'));
  assert.ok(!/[{}]/.test(b));
  assert.doesNotThrow(() => buildConductBlock({ frame: 'elder', personality: 'constructor' }));
  assert.ok(buildConductBlock({ frame: 'elder' }).includes('cháu'));
});
