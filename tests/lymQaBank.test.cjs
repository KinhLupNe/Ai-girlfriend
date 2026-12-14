// 2.2N Task 0 (14/12/2026): kho hỏi đáp về Lym kiểu Gunrock. Kho nằm ngoài prompt;
// anh hỏi đúng chuyện về em thì chèn 1 câu trả lời đã được anh duyệt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const qa = require('../electron/services/lymQaBank.cjs');
const { estimateTokens } = require('../electron/services/usageTracker.cjs');

const entry = (over = {}) => ({
  id: 'ngai_01',
  mat: 'dieu_ngai',
  cau_hoi: ['em sợ gì nhất', 'em ngại gì'],
  tra_loi: 'Em ngại nhất là anh nói "không sao" cho xong chuyện.',
  ly_do: '',
  tu_khoa: ['em sợ', 'em ngại', 'sợ gì'],
  than_toi_thieu: 0,
  nguon: 'nhap_duyet',
  duyet: 'dat',
  ...over
});

test('13 mặt cố định', () => {
  assert.equal(qa.FACETS.length, 13);
  for (const id of ['nguon_goc', 'nhin_minh', 'dieu_ngai', 'biet_khong_biet', 'nguoi_nha']) {
    assert.ok(qa.FACETS.includes(id), id);
  }
});

test('kiểm mục: hợp lệ thì qua; thiếu trường, mặt lạ, duyệt lạ thì báo lỗi', () => {
  assert.equal(qa.validateEntry(entry()).ok, true);
  assert.equal(qa.validateEntry(entry({ mat: 'la_hoat' })).ok, false);
  assert.equal(qa.validateEntry(entry({ tra_loi: '' })).ok, false);
  assert.equal(qa.validateEntry(entry({ cau_hoi: [] })).ok, false);
  assert.equal(qa.validateEntry(entry({ duyet: 'ok' })).ok, false);
  assert.equal(qa.validateEntry(entry({ nguon: 'bia' })).ok, false);
});

test('kiểm mục: chặn ngày giờ, câu kể khổ và chữ tự khen', () => {
  assert.equal(qa.validateEntry(entry({ tra_loi: 'Em ra đời ngày 12/3 năm 2025.' })).ok, false);
  assert.equal(qa.validateEntry(entry({ tra_loi: 'Em sợ bị xoá lắm.' })).ok, false);
  assert.equal(qa.validateEntry(entry({ tra_loi: 'Em chỉ có anh thôi.' })).ok, false);
  assert.equal(qa.validateEntry(entry({ tra_loi: 'Em dịu dàng và luôn quan tâm anh.' })).ok, false);
});

test('đọc kho: chỉ giữ mục đạt; dòng hỏng bỏ qua, ghi lỗi, không sập', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lym-qa-'));
  const file = path.join(dir, 'lym-qa.jsonl');
  fs.writeFileSync(
    file,
    [JSON.stringify(entry()), '{hỏng', JSON.stringify(entry({ id: 'x2', duyet: 'chua' })), JSON.stringify(entry({ id: 'x3', duyet: 'bo' }))].join('\n')
  );
  try {
    const bank = qa.loadBank(file);
    assert.deepEqual(bank.entries.map((e) => e.id), ['ngai_01']);
    assert.equal(bank.all.length, 3);
    assert.ok(bank.errors.length >= 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.deepEqual(qa.loadBank(path.join(os.tmpdir(), 'khong-co-file.jsonl')).entries, []);
});

const bank = [
  entry(),
  entry({
    id: 'goc_01',
    mat: 'nguon_goc',
    cau_hoi: ['em từ đâu ra', 'ai tạo ra em'],
    tra_loi: 'Em là AI anh cài trên máy anh, không có quê.',
    tu_khoa: ['em từ đâu', 'tạo ra em', 'quê em']
  }),
  entry({
    id: 'mo_01',
    mat: 'uoc_mo',
    cau_hoi: ['em mơ gì', 'em ước gì'],
    tra_loi: 'Giá mà em ra ngoài được, em muốn đi dạo một tối mưa.',
    tu_khoa: ['em mơ', 'em ước'],
    than_toi_thieu: 60
  }),
  entry({
    id: 'ghet_01',
    mat: 'thich_ghet',
    cau_hoi: ['em ghét gì'],
    tra_loi: 'Em ghét bị hỏi dồn năm câu một lúc.',
    ly_do: 'em muốn trả lời đàng hoàng từng câu',
    tu_khoa: ['em ghét']
  })
];

test('chọn: hỏi "em sợ gì nhất" thì lấy mục điều ngại', () => {
  assert.equal(qa.pickQa({ entries: bank, userText: 'Em sợ gì nhất vậy?' })?.id, 'ngai_01');
  assert.equal(qa.pickQa({ entries: bank, userText: 'ai tạo ra em thế' })?.id, 'goc_01');
});

test('chọn: câu thường không nói về em thì không chèn gì', () => {
  for (const t of ['hôm nay anh mệt quá', 'em mở youtube cho anh', 'anh sợ sếp mắng', 'ăn cơm chưa em']) {
    assert.equal(qa.pickQa({ entries: bank, userText: t }), null, t);
  }
});

test('chọn: mặt sâu chưa mở khi mức thân thấp', () => {
  assert.equal(qa.pickQa({ entries: bank, userText: 'em mơ gì', closeness: 30 }), null);
  assert.equal(qa.pickQa({ entries: bank, userText: 'em mơ gì', closeness: 70 })?.id, 'mo_01');
});

test('chọn: mục vừa dùng thì lượt sau không dùng lại', () => {
  assert.equal(qa.pickQa({ entries: bank, userText: 'em sợ gì nhất', recentIds: ['ngai_01'] }), null);
});

test('chọn: ý kiến Lym đã nói khi chat được ưu tiên hơn câu viết sẵn cùng chủ đề', () => {
  const opinions = [{ id: 'op1', kind: 'opinion', text: 'Em ghét nhạc quá ồn lúc khuya' }];
  const got = qa.pickQa({ entries: bank, userText: 'em ghét gì nhất, nhạc ồn hả', opinions });
  assert.equal(got?.id, 'opinion:op1');
  assert.equal(qa.pickQa({ entries: bank, userText: 'em ghét gì', opinions: [] })?.id, 'ghet_01');
});

test('khối chèn: một ý, có lý do, dặn nói bằng lời của em', () => {
  const block = qa.qaBlock(bank[3]);
  assert.match(block, /Em ghét bị hỏi dồn/);
  assert.match(block, /đàng hoàng từng câu/);
  assert.match(block, /lời của em/);
  assert.equal(qa.qaBlock(null), '');
});

test('khối "Lym là ai": ngắn, có tên, không chữ tự khen', () => {
  const b = qa.whoBlock('Lym');
  assert.match(b, /Lym/);
  assert.ok(estimateTokens(b) <= 160, `dài ${estimateTokens(b)} token`);
  assert.equal(/dịu dàng|luôn quan tâm|ngọt ngào/i.test(b), false);
});

test('kho thật trong repo: mọi mục đều hợp lệ, không trùng id, đủ 13 mặt', () => {
  const all = qa.loadBank(qa.DEFAULT_BANK_FILE).all;
  assert.ok(all.length >= 100, `chỉ có ${all.length} mục`);
  const ids = new Set();
  for (const e of all) {
    const v = qa.validateEntry(e);
    assert.equal(v.ok, true, `${e.id}: ${v.errors.join(', ')}`);
    assert.equal(ids.has(e.id), false, `trùng ${e.id}`);
    ids.add(e.id);
  }
  for (const f of qa.FACETS) assert.ok(all.some((e) => e.mat === f), `thiếu mặt ${f}`);
});

// ---- Nối vào lượt chat, sau công tắc naturalVoice ----
const { personaForTurn } = require('../electron/services/personaExpression.cjs');
const { normalizeConfig } = require('../electron/services/configStore.cjs');

const moodOf = (over = {}) => ({ closeness: 50, recentSnippets: [], totalTurns: 3, session: { isNew: false }, ...over });

test('công tắc naturalVoice mặc định tắt', () => {
  assert.equal(normalizeConfig({}).naturalVoice, false);
  assert.equal(normalizeConfig({ naturalVoice: true }).naturalVoice, true);
});

test('tắt naturalVoice: lượt chat y như cũ, không có khối "em là ai" hay câu hỏi đáp', () => {
  const p = personaForTurn({ cfg: { personality: 'sweet' }, mood: moodOf(), userText: 'em sợ gì nhất', qaEntries: bank });
  assert.equal(/EM LÀ AI|ĐIỀU EM BIẾT VỀ MÌNH/.test(`${p.coreBlock}\n${p.situationBlock}`), false);
});

test('bật naturalVoice: có khối "em là ai"; hỏi về em thì chèn đúng 1 câu và ghi id để chống lặp', () => {
  const p = personaForTurn({
    cfg: { personality: 'sweet', naturalVoice: true },
    mood: moodOf(),
    userText: 'em sợ gì nhất vậy',
    qaEntries: bank
  });
  assert.match(p.coreBlock, /EM LÀ AI/);
  assert.match(p.situationBlock, /ĐIỀU EM BIẾT VỀ MÌNH/);
  assert.match(p.situationBlock, /không sao/);
  assert.equal(p.snippetId, 'ngai_01');
  // một mẩu mỗi lượt: có câu hỏi đáp thì không thêm mẩu chuyện vu vơ
  assert.equal(/CHUYỆN CỦA EM/.test(p.situationBlock), false);
});

test('bật naturalVoice mà câu thường: không chèn câu hỏi đáp', () => {
  const p = personaForTurn({
    cfg: { personality: 'sweet', naturalVoice: true },
    mood: moodOf(),
    userText: 'hôm nay anh mệt quá',
    qaEntries: bank
  });
  assert.equal(/ĐIỀU EM BIẾT VỀ MÌNH/.test(p.situationBlock), false);
});

test('CSV duyệt: xuất rồi nạp lại giữ nguyên; cột "sua" thay câu trả lời, đổi nguồn thành anh viết', () => {
  const { toCsv, fromCsv } = require('../scripts/kho-hoi-dap.cjs');
  const csv = toCsv([entry({ duyet: 'chua', tra_loi: 'Câu có, dấu phẩy và "ngoặc".' })]);
  const back = fromCsv(csv);
  assert.equal(back[0].tra_loi, 'Câu có, dấu phẩy và "ngoặc".');
  assert.deepEqual(back[0].cau_hoi, ['em sợ gì nhất', 'em ngại gì']);
  const edited = csv.replace(',,chua', ',Em ngại anh nói dối cho xong chuyện.,dat');
  const got = fromCsv(edited)[0];
  assert.equal(got.tra_loi, 'Em ngại anh nói dối cho xong chuyện.');
  assert.equal(got.duyet, 'dat');
  assert.equal(got.nguon, 'anh_viet');
});
