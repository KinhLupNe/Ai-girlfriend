const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SLIDERS,
  EXPRESSION_BY_TIER,
  VOICE_SAMPLES,
  normalizeSliders,
  describeExpression,
  buildExpressionBlock,
  buildPersonaCard,
  personaForTurn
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

test('personaForTurn sweet: có khối lõi, dòng tình huống, câu mẫu giọng Bắc', () => {
  const cfg = { personality: 'sweet', characterName: 'Lym' };
  const mood = { relationshipTier: { id: 'close' }, totalTurns: 2, relation: { state: 'normal' }, session: { isNew: false, turns: 2, snaps: 0, poutUsed: false, fired: [] }, absenceHours: 0 };
  const r = personaForTurn({ cfg, mood, userText: 'anh buồn', nowTs: new Date(2026, 11, 8, 15).getTime() });
  assert.ok(r.coreBlock.includes('Điều em coi trọng:'));
  assert.ok(r.situationBlock.includes('anh buồn mà chưa nói vì sao'));
  // The model recognises it from the rules block; code picks nothing from words.
  assert.deepEqual(r.situationIds, []);
  assert.ok(r.personaCard.includes('nói giọng Bắc'));
  assert.ok(!/\bnha\b/.test(r.personaCard));
});

test('personaForTurn core=false: y như cũ', () => {
  const cfg = { personality: 'sweet', characterName: 'Lym' };
  const r = personaForTurn({ cfg, mood: null, userText: 'anh buồn', core: false });
  assert.equal(r.coreBlock, '');
  assert.equal(r.situationBlock, '');
  assert.deepEqual(r.situationIds, []);
  assert.ok(VOICE_SAMPLES.sweet.some((l) => r.personaCard.includes(l)));
});

test('personaForTurn tsundere: chỉ ranh giới, chỉ có luật nhịp lượt (không mẩu riêng), thẻ như cũ', () => {
  const r = personaForTurn({ cfg: { personality: 'tsundere' }, mood: null, userText: 'anh buồn' });
  assert.ok(r.coreBlock.startsWith('Ranh giới (không bao giờ phá):'));
  assert.match(r.situationBlock, /^\[NHỊP LƯỢT/);
  assert.doesNotMatch(r.situationBlock, /CHUYỆN CỦA EM/);
  assert.ok(VOICE_SAMPLES.tsundere.some((l) => r.personaCard.includes(l)));
});

test('personaForTurn live: có luật cố định, không dòng tình huống', () => {
  const r = personaForTurn({ cfg: { personality: 'sweet' }, mood: null, live: true });
  assert.equal(r.situationBlock, '');
  assert.ok(r.liveRules.startsWith('[CÁCH EM THƯỜNG PHẢN ỨNG'));
});

test('tsundere lúc 23:40 cũng có khối nhắc ngủ', () => {
  const wellbeing = { todayMinutes: 10, lateStreak: 0, tonightLate: false, flags: {} };
  const r = personaForTurn({ cfg: { personality: 'tsundere' }, mood: null, userText: 'ừ', nowTs: new Date(2026, 11, 8, 23, 40).getTime(), wellbeing });
  assert.ok(r.safetyBlock.includes('Đã khuya rồi: nhắc anh đi ngủ'));
  assert.equal(r.safetyNudge, 'sleep');
  assert.equal(r.crisis, false);
});

test('dấu hiệu tự hại: có khối an toàn, không có dòng tình huống', () => {
  const r = personaForTurn({ cfg: { personality: 'sweet' }, mood: null, userText: 'anh buồn, anh không muốn sống nữa', nowTs: new Date(2026, 11, 8, 15).getTime() });
  assert.equal(r.crisis, true);
  assert.ok(r.safetyBlock.startsWith('[AN TOÀN — làm ngay, không đọc ra]:'));
  assert.equal(r.situationBlock, '');
  assert.equal(r.safetyNudge, null);
});

test('core=false vẫn có khối an toàn; Live thì không', () => {
  const r = personaForTurn({ cfg: { personality: 'sweet' }, mood: null, userText: 'anh muốn tự tử', core: false });
  assert.ok(r.safetyBlock.startsWith('[AN TOÀN'));
  const live = personaForTurn({ cfg: { personality: 'sweet' }, mood: null, live: true });
  assert.equal(live.safetyBlock, '');
});

test('rà soát: lượt chào khi mở app không chọn lời nhắc', () => {
  const wellbeing = { todayMinutes: 300, lateStreak: 0, tonightLate: false, flags: {} };
  const r = personaForTurn({ cfg: { personality: 'sweet' }, mood: null, isGreeting: true, nowTs: new Date(2026, 11, 8, 23, 45).getTime(), wellbeing });
  assert.equal(r.safetyNudge, null);
  assert.equal(r.safetyBlock, '');
});
