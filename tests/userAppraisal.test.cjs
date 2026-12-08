const test = require('node:test');
const assert = require('node:assert/strict');
const ua = require('../electron/services/userAppraisal.cjs');

test('đọc nhãn: trạng thái và tình huống, bỏ dấu, khoảng trắng, chữ hoa', () => {
  assert.deepEqual(ua.parseAppraisal('Em đây. [anh:buon|bi_che]'), { state: 'buon', cues: ['bi_che'] });
  assert.deepEqual(ua.parseAppraisal('[ANH: Khủng hoảng | ]'), { state: 'khung_hoang', cues: [] });
  assert.deepEqual(ua.parseAppraisal('[anh:binh_thuong|xin_loi, tam_biet]'), {
    state: 'binh_thuong',
    cues: ['xin_loi', 'tam_biet']
  });
  assert.deepEqual(ua.parseAppraisal('[anh:vui]'), { state: 'vui', cues: [] });
});

test('đọc nhãn: không có nhãn hoặc nhãn lạ thì null; tình huống lạ bị bỏ', () => {
  assert.equal(ua.parseAppraisal('Em đây anh ơi.'), null);
  assert.equal(ua.parseAppraisal('[anh:xyz|]'), null);
  assert.deepEqual(ua.parseAppraisal('[anh:met|abc,khoe]'), { state: 'met', cues: ['khoe'] });
});

test('bỏ nhãn khỏi câu trả lời', () => {
  assert.equal(ua.stripAppraisal('Thương anh lắm. [anh:vui|am_ap]'), 'Thương anh lắm.');
  assert.equal(ua.stripAppraisal('Thương anh. [anh: buồn ]\n'), 'Thương anh.');
});

test('tín hiệu: khủng hoảng là đang buồn và bật thẻ; xin lỗi, tạm biệt, gắt, xúc phạm', () => {
  const crisis = ua.signalsOf({ state: 'khung_hoang', cues: [] });
  assert.equal(crisis.crisis, true);
  assert.equal(crisis.distressed, true);
  const s = ua.signalsOf({ state: 'binh_thuong', cues: ['xin_loi', 'tam_biet', 'gat', 'xuc_pham'] });
  assert.deepEqual(
    [s.apology, s.farewell, s.snapped, s.hostile, s.crisis, s.distressed],
    [true, true, true, true, false, false]
  );
  assert.equal(ua.signalsOf({ state: 'vui', cues: [] }).warm, true);
  assert.equal(ua.signalsOf({ state: 'binh_thuong', cues: ['am_ap'] }).warm, true);
  assert.equal(ua.signalsOf({ state: 'met', cues: [] }).distressed, true);
  assert.equal(ua.signalsOf({ state: 'binh_thuong', cues: ['tu_che'] }).distressed, true);
});

test('tín hiệu: tình huống của lõi lấy từ trạng thái và tình huống model thấy', () => {
  assert.deepEqual(ua.signalsOf({ state: 'buon', cues: ['bi_che'] }).situationIds, ['buon', 'bi_che']);
  assert.deepEqual(ua.signalsOf({ state: 'met', cues: ['treu_em'] }).situationIds, ['met', 'treu_em']);
  assert.deepEqual(ua.signalsOf({ state: 'binh_thuong', cues: ['xin_loi', 'gat'] }).situationIds, ['lam_lanh', 'gat']);
});

test('dòng hướng dẫn chấm nói rõ khủng hoảng gồm cả nói vòng, gõ sai; không tính nói quá', () => {
  const line = ua.APPRAISAL_INSTRUCTION;
  assert.match(line, /\[anh:/);
  assert.match(line, /khung_hoang/);
  assert.match(line, /gõ sai/);
  assert.match(line, /mệt muốn chết/);
  for (const cue of ua.CUES) assert.ok(line.includes(cue), cue);
});
