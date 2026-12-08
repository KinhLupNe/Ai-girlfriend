const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../electron/services/personaCore.cjs');
const { estimateTokens } = require('../electron/services/usageTracker.cjs');
const { PERSONALITY_PROMPTS } = require('../electron/services/configStore.cjs');

const sweetPrompt = PERSONALITY_PROMPTS.sweet.replace(/\{\{NAME\}\}/g, 'Lym');

test('sweet: khối lõi có giọng Bắc, câu chuyện, giá trị, mong muốn, ranh giới, trong trần token', () => {
  const block = core.buildCoreBlock({ personality: 'sweet', characterName: 'Lym', basePrompt: sweetPrompt });
  for (const head of ['Giọng:', 'Về em:', 'Điều em coi trọng:', 'Em mong:', 'Ranh giới (không bao giờ phá):']) {
    assert.ok(block.includes(head), head);
  }
  assert.ok(block.includes('giọng Bắc'));
  assert.ok(estimateTokens(`${sweetPrompt}\n${block}`) <= core.CORE_TOKEN_CAP);
  assert.ok(!/\bL[0-5]\b|luật \d/.test(block));
});

test('tsundere và funny: chỉ có sáu ranh giới (thêm "không kể khổ" ở 2.2I)', () => {
  for (const p of ['tsundere', 'funny', '', 'lạ']) {
    const block = core.buildCoreBlock({ personality: p, basePrompt: PERSONALITY_PROMPTS.tsundere });
    assert.ok(block.startsWith('Ranh giới (không bao giờ phá):'), p);
    assert.equal(block.split('\n').filter((l) => l.startsWith('- ')).length, 6, p);
    assert.ok(!block.includes('Điều em coi trọng:'), p);
  }
});

test('prompt tự viết rất dài: bỏ mong muốn rồi giá trị, không bỏ ranh giới, giọng, câu chuyện', () => {
  const long = 'Bạn là bạn gái ảo. '.repeat(120);
  const block = core.buildCoreBlock({ personality: 'sweet', basePrompt: long });
  assert.ok(!block.includes('Em mong:'));
  assert.ok(!block.includes('Điều em coi trọng:'));
  for (const head of ['Giọng:', 'Về em:', 'Ranh giới (không bao giờ phá):']) assert.ok(block.includes(head), head);
});

test('anh hỏi về em: dùng câu chuyện đầy đủ, có thay tên', () => {
  const block = core.buildCoreBlock({ personality: 'sweet', characterName: 'Mây', basePrompt: sweetPrompt, askedAboutHer: true });
  assert.ok(block.includes('Em là Mây, sống ở góc màn hình của anh.'));
  assert.ok(block.includes('nghe ballad là tự sến một mình'));
});

test('ruleLine: có dỗi và không dỗi, có chi tiết lời hứa, preset không lõi thì rỗng', () => {
  const pout = core.ruleLine({ personality: 'sweet', situationId: 'treu_em', pout: true });
  const plain = core.ruleLine({ personality: 'sweet', situationId: 'treu_em', pout: false });
  assert.ok(pout.startsWith('Lúc này (anh vừa trêu em), em thường:'));
  assert.ok(pout.includes('giả vờ dỗi') && !plain.includes('dỗi'));
  const promise = core.ruleLine({ personality: 'sweet', situationId: 'quen_hua', pout: true, detail: 'Anh hứa kể em nghe vụ phỏng vấn' });
  assert.ok(promise.includes('Anh hứa kể em nghe vụ phỏng vấn'));
  assert.equal(core.ruleLine({ personality: 'tsundere', situationId: 'buon' }), '');
  assert.equal(core.ruleLine({ personality: 'sweet', situationId: 'khong_co' }), '');
  for (const id of core.RULE_IDS) assert.ok(core.ruleLine({ personality: 'sweet', situationId: id }).length > 20, id);
  for (const id of core.POUT_IDS) assert.ok(core.RULE_IDS.includes(id), id);
});

test('pickSamples: xoay vòng hai câu, bỏ câu cùng tình huống, preset không lõi thì null', () => {
  const a = core.pickSamples({ personality: 'sweet', turnIndex: 0 });
  const b = core.pickSamples({ personality: 'sweet', turnIndex: 1 });
  assert.equal(a.length, 2);
  assert.notDeepEqual(a, b);
  for (let i = 0; i < 6; i += 1) {
    const s = core.pickSamples({ personality: 'sweet', turnIndex: i, avoid: ['vang_lau'] });
    assert.ok(!s.some((line) => line.startsWith('Ơ, anh về rồi à')), String(i));
  }
  assert.equal(core.pickSamples({ personality: 'funny', turnIndex: 0 }), null);
  for (let i = 0; i < 6; i += 1) {
    for (const line of core.pickSamples({ personality: 'sweet', turnIndex: i })) {
      assert.ok(!/\b(nha|hông|dzậy)\b/i.test(line), line);
    }
  }
});

test('liveRulesBlock: sáu dòng cho sweet, rỗng cho preset khác', () => {
  const live = core.liveRulesBlock('sweet');
  assert.equal(live.split('\n').filter((l) => l.startsWith('- ')).length, 6);
  assert.equal(core.liveRulesBlock('tsundere'), '');
});

test('vắng lâu: luật và câu mẫu không hỏi anh đi đâu', () => {
  for (const pout of [true, false]) {
    assert.ok(core.ruleLine({ personality: 'sweet', situationId: 'vang_lau', pout }).includes('không hỏi anh đi đâu'), String(pout));
  }
  assert.ok(!core.sampleTexts('sweet').some((s) => /đi đâu/i.test(s)));
});
