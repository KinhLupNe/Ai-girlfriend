const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SLIDERS,
  EXPRESSION_BY_TIER,
  VOICE_SAMPLES,
  normalizeSliders,
  describeExpression,
  buildExpressionBlock,
  buildPersonaCard
} = require('../electron/services/personaExpression.cjs');

const PRESETS = ['tsundere', 'sweet', 'funny'];
const TIERS = ['new', 'friendly', 'close', 'devoted'];

test('normalizeSliders: mặc định theo preset, kẹp 0–100, preset lạ dùng tsundere', () => {
  assert.deepEqual(normalizeSliders({}, 'sweet'), { openness: 70, teasing: 20 });
  assert.deepEqual(normalizeSliders({ openness: 150, teasing: -5 }, 'tsundere'), { openness: 100, teasing: 0 });
  assert.deepEqual(normalizeSliders({}, 'la-lam'), DEFAULT_SLIDERS.tsundere);
  assert.deepEqual(normalizeSliders({ openness: '42.6', teasing: null }, 'funny'), { openness: 43, teasing: 80 });
});

test('cách thể hiện đổi theo mức thân và theo thanh trượt', () => {
  const s = DEFAULT_SLIDERS.tsundere;
  assert.notEqual(
    describeExpression({ personality: 'tsundere', tierId: 'new', sliders: s }),
    describeExpression({ personality: 'tsundere', tierId: 'devoted', sliders: s })
  );
  assert.notEqual(
    describeExpression({ personality: 'tsundere', tierId: 'close', sliders: { openness: 10, teasing: 50 } }),
    describeExpression({ personality: 'tsundere', tierId: 'close', sliders: { openness: 90, teasing: 50 } })
  );
  assert.notEqual(
    describeExpression({ personality: 'tsundere', tierId: 'close', sliders: { openness: 50, teasing: 5 } }),
    describeExpression({ personality: 'tsundere', tierId: 'close', sliders: { openness: 50, teasing: 95 } })
  );
});

test('buildExpressionBlock có tiêu đề', () => {
  const b = buildExpressionBlock({ personality: 'sweet', tierId: 'friendly', sliders: DEFAULT_SLIDERS.sweet });
  assert.ok(b.startsWith('[CÁCH EM THỂ HIỆN LÚC NÀY]:'));
});

test('thẻ nhắc vai: có tên, đúng 2 câu mẫu của preset, ≤ 600 ký tự', () => {
  const card = buildPersonaCard({
    personality: 'funny',
    characterName: 'Mây',
    tierId: 'close',
    sliders: DEFAULT_SLIDERS.funny
  });
  assert.ok(card.startsWith('[NHẮC VAI — chỉ để em giữ giọng, không đọc ra, không nhắc tới]:'));
  assert.ok(card.includes('Mây'));
  assert.ok(card.length <= 600, `dài ${card.length}`);
  assert.equal(VOICE_SAMPLES.funny.filter((line) => card.includes(line)).length, 2);
});

test('thẻ nhắc vai với personality rỗng/lạ dùng tsundere, không lỗi', () => {
  const card = buildPersonaCard({ personality: '', characterName: 'Lym', tierId: 'unknown', sliders: {} });
  assert.ok(VOICE_SAMPLES.tsundere.some((line) => card.includes(line)));
  assert.ok(card.length <= 600);
});

test('đủ 3 preset × 4 mức: có nội dung, thẻ ≤ 600 ký tự, 3 câu mẫu mỗi preset', () => {
  for (const p of PRESETS) {
    assert.equal(VOICE_SAMPLES[p].length, 3, p);
    for (const t of TIERS) {
      assert.ok(String(EXPRESSION_BY_TIER[p][t] || '').length > 10, `${p}/${t}`);
      assert.ok(describeExpression({ personality: p, tierId: t, sliders: DEFAULT_SLIDERS[p] }).length > 10);
      const card = buildPersonaCard({ personality: p, characterName: 'Nguyễn Thị Lymmmmmm', tierId: t, sliders: DEFAULT_SLIDERS[p] });
      assert.ok(card.length <= 600, `${p}/${t}: ${card.length}`);
    }
  }
});

test('personaForTurn: lấy preset, tên, thanh trượt từ cfg và mức thân từ mood', () => {
  const { personaForTurn } = require('../electron/services/personaExpression.cjs');
  const out = personaForTurn({
    cfg: { personality: 'sweet', characterName: 'Mây', expressionOpenness: 10, expressionTeasing: 90 },
    mood: { relationshipTier: { id: 'devoted' } }
  });
  assert.ok(out.personaCard.includes('Mây'));
  assert.ok(out.personaCard.includes(EXPRESSION_BY_TIER.sweet.devoted));
  assert.ok(out.expressionBlock.includes('Ít nói ra cảm xúc thật'));
  assert.ok(out.expressionBlock.includes('Hay trêu chọc'));
  const fallback = personaForTurn({});
  assert.ok(fallback.personaCard.includes(EXPRESSION_BY_TIER.tsundere.friendly));
});
