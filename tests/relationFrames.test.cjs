const test = require('node:test');
const assert = require('node:assert/strict');
const { FRAMES, frameOf, fillFrameText } = require('../electron/services/relationFrames.cjs');

const NAMES = ['partner', 'elder', 'senior', 'younger', 'friend', 'stranger'];
const PRESETS = ['sweet', 'tsundere', 'funny'];

test('có đủ 6 khung, mỗi khung đủ trường đúng kiểu', () => {
  assert.deepEqual(Object.keys(FRAMES).sort(), [...NAMES].sort());
  for (const name of NAMES) {
    const f = FRAMES[name];
    assert.ok(['low', 'mid', 'high'].includes(f.politeness), `${name}.politeness`);
    assert.ok(['slider', 'none', 'light', 'little'].includes(f.teasing), `${name}.teasing`);
    assert.ok(Number.isInteger(f.maxSentences) && f.maxSentences > 0, `${name}.maxSentences`);
    assert.ok(['all', 'family', 'anyone'].includes(f.memoryScope), `${name}.memoryScope`);
    assert.equal(typeof f.needsParticle, 'boolean', `${name}.needsParticle`);
    assert.ok(Array.isArray(f.bannedWords), `${name}.bannedWords`);
    assert.equal(typeof f.safeLine, 'string', `${name}.safeLine`);
    for (const p of PRESETS) {
      assert.ok(typeof f.expression[p] === 'string' && f.expression[p].length > 0, `${name}.expression.${p}`);
      assert.equal(f.samples[p].length, 2, `${name}.samples.${p}`);
    }
  }
});

test('tên khung lạ rơi về stranger', () => {
  assert.equal(frameOf('xyz'), FRAMES.stranger);
  assert.equal(frameOf(undefined), FRAMES.stranger);
  assert.equal(frameOf('toString'), FRAMES.stranger);
  assert.equal(frameOf('elder'), FRAMES.elder);
});

test('elder: bắt buộc dạ/ạ, cấm từ suồng sã; friend chỉ dùng trí nhớ "anyone"', () => {
  assert.equal(FRAMES.elder.needsParticle, true);
  for (const w of ['đồ ngốc', 'hừ', 'anh yêu']) assert.ok(FRAMES.elder.bannedWords.includes(w), w);
  assert.equal(fillFrameText(FRAMES.elder.safeLine, { self: 'cháu', other: 'bác' }),
    'Dạ chuyện này bác hỏi anh ấy giúp cháu nhé ạ.');
  assert.equal(FRAMES.friend.memoryScope, 'anyone');
  assert.equal(FRAMES.friend.maxSentences, 2);
  assert.equal(FRAMES.partner.memoryScope, 'all');
  assert.equal(FRAMES.stranger.memoryScope, 'anyone');
});

test('fillFrameText: điền cả 4 chỗ, tên trống thì "anh ấy"/"Lym", đầu câu viết hoa', () => {
  const t = '{other} ơi, {self} là {name}, bạn gái ảo của {owner}. {self} chào {other} ạ.';
  assert.equal(fillFrameText(t, { self: 'cháu', other: 'bác', owner: 'Minh', name: 'Lym' }),
    'Bác ơi, cháu là Lym, bạn gái ảo của anh Minh. Cháu chào bác ạ.');
  assert.equal(fillFrameText('bạn gái ảo của {owner}, tên {name}', { owner: '  ', name: '' }),
    'bạn gái ảo của anh ấy, tên Lym');
  assert.equal(fillFrameText('{unknown} giữ nguyên', {}), '{unknown} giữ nguyên');
});

test('câu mẫu có chỗ điền {owner}; mọi câu an toàn dùng {self}/{other}', () => {
  const all = NAMES.flatMap((n) => PRESETS.flatMap((p) => FRAMES[n].samples[p]));
  assert.ok(all.some((s) => s.includes('{owner}')));
  for (const name of NAMES) {
    const line = FRAMES[name].safeLine;
    assert.ok(line.includes('{self}') && line.includes('{other}'), `${name}.safeLine: ${line}`);
  }
  const elderToGrandpa = fillFrameText(FRAMES.elder.safeLine, { self: 'cháu', other: 'ông' });
  assert.ok(elderToGrandpa.includes('ông'));
  assert.ok(!elderToGrandpa.includes('bác'));
});

test('câu mẫu: điền đủ chỗ xong không còn ngoặc nhọn, không chứa từ cấm của khung', () => {
  for (const name of NAMES) {
    for (const p of PRESETS) {
      for (const s of [...FRAMES[name].samples[p], FRAMES[name].safeLine]) {
        const filled = fillFrameText(s, { self: 'X', other: 'Y', owner: 'Minh', name: 'Lym' });
        assert.ok(!/[{}]/.test(filled), `${name}.${p}: ${s}`);
        for (const w of FRAMES[name].bannedWords) {
          assert.ok(!s.toLowerCase().includes(w), `${name}.${p} có từ cấm "${w}"`);
        }
      }
    }
  }
});

test('khung là hằng số, không sửa được', () => {
  assert.ok(Object.isFrozen(FRAMES));
  assert.ok(Object.isFrozen(FRAMES.elder));
  assert.ok(Object.isFrozen(FRAMES.elder.bannedWords));
});
