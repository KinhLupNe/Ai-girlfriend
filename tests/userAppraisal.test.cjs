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

test('nhãn mới: hẹn sau (có phút, có giờ, không có giờ), dừng nhắn, rủ nói chuyện, ngồi cùng', () => {
  assert.deepEqual(ua.parseAppraisal('[anh:binh_thuong|hen_sau=120]'), { state: 'binh_thuong', cues: ['hen_sau'], params: { hen_sau: { minutes: 120 } } });
  assert.deepEqual(ua.parseAppraisal('[anh:binh_thuong|hen_sau=21:00]').params, { hen_sau: { at: '21:00' } });
  assert.deepEqual(ua.parseAppraisal('[anh:binh_thuong|hen_sau]'), { state: 'binh_thuong', cues: ['hen_sau'] });
  assert.deepEqual(ua.parseAppraisal('[anh:buc_boi|dung_nhan]').cues, ['dung_nhan']);
  assert.deepEqual(ua.parseAppraisal('[anh:vui|ru_noi_chuyen, ngoi_cung]').cues, ['ru_noi_chuyen', 'ngoi_cung']);
  assert.deepEqual(ua.parseAppraisal('[anh:binh_thuong|hen_sau=abc]'), { state: 'binh_thuong', cues: ['hen_sau'] });
  assert.deepEqual(ua.parseAppraisal('[anh:binh_thuong|hen_sau=99999]').params, { hen_sau: { minutes: 720 } });
});

test('dòng hướng dẫn chấm có các tình huống mới và cách ghi giờ hẹn', () => {
  for (const cue of ['hen_sau', 'dung_nhan', 'ru_noi_chuyen', 'ngoi_cung']) assert.ok(ua.APPRAISAL_INSTRUCTION.includes(cue), cue);
  assert.match(ua.APPRAISAL_INSTRUCTION, /hen_sau=120/);
  assert.match(ua.APPRAISAL_INSTRUCTION, /hen_sau=21:00/);
});
