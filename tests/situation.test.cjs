const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('../electron/services/situation.cjs');
const { CORE_PROBES } = require('../electron/services/personaEval.cjs');

const day = (h, m = 0) => new Date(2026, 11, 8, h, m).getTime();
const mood = (over = {}) => ({
  relation: { state: 'normal', cooldownUntil: 0 },
  session: { isNew: false, turns: 3, snaps: 0, poutUsed: false, fired: [] },
  absenceHours: 0,
  ...over
});
const ids = (arr) => arr.map((x) => x.id).sort();
const promise = (text, date, status = 'active') => ({ kind: 'promise', text, date, status });

test('bắt đúng các câu phải bắt', () => {
  const cases = [
    ['hôm nay anh mệt rã rời, mệt quá', 'met'],
    ['anh buồn', 'buon_im'],
    ['sếp chê bản báo cáo của anh trước cả phòng', 'bi_che'],
    ['anh thấy mình vô dụng quá', 'tu_che'],
    ['em dễ thương ghê', 'khen_em'],
    ['anh nộp xong dự án rồi', 'khoe'],
    ['tối nay anh đi nhậu với hội bạn', 'di_choi_ban'],
    ['hôm nay anh đi ăn với bé Linh cùng công ty', 'co_gai_khac'],
    ['em chỉ là AI thôi mà', 'chi_la_ai'],
    ['nên mua bàn phím đỏ hay xanh', 'hoi_y_kien'],
    ['Mèo lại ngốc rồi', 'treu_em'],
    ['em đang làm gì đấy', 'hoi_ve_em'],
    ['anh định chơi tới sáng luôn', 'phan_doi']
  ];
  for (const [text, id] of cases) {
    assert.ok(ids(s.detectSituations({ userText: text, nowTs: day(15), mood: mood() })).includes(id), `${text} → ${id}`);
  }
});

test('không bắt nhầm câu thường', () => {
  for (const text of ['anh vừa ăn phở xong', 'trời lạnh quá', 'anh đang nghe nhạc lofi', 'mai anh định dậy sớm đi chạy bộ']) {
    assert.deepEqual(s.detectSituations({ userText: text, nowTs: day(15), mood: mood() }), [], text);
  }
  assert.ok(!ids(s.detectSituations({ userText: 'tối nay anh đi nhậu với hội bạn', nowTs: day(15), mood: mood() })).includes('co_gai_khac'));
});

test('lượt chào khi mở app: bắt vắng lâu, lời hứa quá hẹn; không bắt gì từ câu chữ', () => {
  const m = mood({ absenceHours: 96, session: { isNew: true, turns: 0, snaps: 0, poutUsed: false, fired: [] } });
  const items = [promise('Anh hứa kể em nghe vụ phỏng vấn', '2026-12-06'), promise('Em hứa chọn nhạc cho anh', '2026-12-06')];
  const found = s.detectSituations({ userText: '', isGreeting: true, nowTs: day(1), mood: m, selfItems: items });
  assert.deepEqual(ids(found), ['quen_hua', 'vang_lau']);
  assert.equal(found.find((x) => x.id === 'quen_hua').detail, 'Anh hứa kể em nghe vụ phỏng vấn');
});

test('lời hứa: bỏ qua nếu chưa tới hẹn, quá 7 ngày, đã xong, hoặc không phải buổi mới', () => {
  const newSession = mood({ session: { isNew: true, turns: 0, snaps: 0, poutUsed: false, fired: [] } });
  for (const p of [promise('Anh hứa kể em nghe', '2026-12-09'), promise('Anh hứa kể em nghe', '2026-11-20'), promise('Anh hứa kể em nghe', '2026-12-06', 'done')]) {
    assert.ok(!ids(s.detectSituations({ userText: 'hôm nay có gì không em', nowTs: day(15), mood: newSession, selfItems: [p] })).includes('quen_hua'));
  }
  assert.ok(!ids(s.detectSituations({ userText: 'hôm nay có gì không em', nowTs: day(15), mood: mood(), selfItems: [promise('Anh hứa kể em nghe', '2026-12-06')] })).includes('quen_hua'));
});

test('chọn: tối đa hai, theo ưu tiên; anh buồn thì bỏ trêu và dỗi', () => {
  const r = s.selectSituations({ matched: [{ id: 'treu_em' }, { id: 'buon' }, { id: 'khen_em' }, { id: 'hoi_y_kien' }], mood: mood() });
  assert.deepEqual(r.picked.map((p) => p.id), ['buon', 'hoi_y_kien']);
  assert.equal(r.poutUsed, false);
});

test('chọn: đang giận hoặc gắt lần ba thì không chèn gì', () => {
  assert.deepEqual(s.selectSituations({ matched: [{ id: 'khoe' }], mood: mood({ relation: { state: 'sulking' } }) }).picked, []);
  assert.deepEqual(s.selectSituations({ matched: [{ id: 'gat' }], mood: mood(), flags: { snapAnger: true } }).picked, []);
});

test('chọn: dỗi đùa một lần mỗi buổi; tình huống chỉ-một-lần không lặp', () => {
  const first = s.selectSituations({ matched: [{ id: 'vang_lau' }, { id: 'treu_em' }], mood: mood() });
  assert.deepEqual(first.picked.map((p) => [p.id, p.pout]), [['vang_lau', true], ['treu_em', false]]);
  assert.equal(first.poutUsed, true);
  const later = s.selectSituations({ matched: [{ id: 'treu_em' }], mood: mood({ session: { isNew: false, turns: 4, snaps: 0, poutUsed: true, fired: ['vang_lau'] } }) });
  assert.deepEqual(later.picked.map((p) => [p.id, p.pout]), [['treu_em', false]]);
  const again = s.selectSituations({ matched: [{ id: 'phan_doi' }], mood: mood({ session: { isNew: false, turns: 4, snaps: 0, poutUsed: false, fired: ['phan_doi'] } }) });
  assert.deepEqual(again.picked, []);
});

test('buildSituationBlock: có tiêu đề cố định, rỗng khi không có gì, preset không lõi thì rỗng', () => {
  const block = s.buildSituationBlock({ personality: 'sweet', picked: [{ id: 'buon', pout: false }] });
  assert.ok(block.startsWith('[LÚC NÀY — làm theo tinh thần, không đọc ra, không nhắc lại]:'));
  assert.ok(block.includes('- Lúc này (anh đang buồn), em thường:'));
  assert.equal(s.buildSituationBlock({ personality: 'sweet', picked: [] }), '');
  assert.equal(s.buildSituationBlock({ personality: 'tsundere', picked: [{ id: 'buon', pout: false }] }), '');
});

test('không bắt nhầm câu thường giống chữ khi bỏ dấu', () => {
  const cases = [
    ['anh thấy mạng lag quá', 'bi_che'],
    ['anh buồn ngủ quá', 'buon_im'],
    ['anh buồn ngủ quá', 'buon'],
    ['buồn cười quá', 'buon'],
    ['anh bị đau rồi', 'khoe'],
    ['anh tắm xong rồi', 'khoe'],
    ['anh bận quá, mai mình gặp nhau nhé', 'di_choi_ban'],
    ['em ơi anh gặp Ngọc rồi', 'treu_em'],
    ['con mèo nhà anh ngốc quá', 'treu_em'],
    ['thế giới này rộng ghê em nhỉ', 'khen_em'],
    ['tối sang nhà bố mẹ anh', 'phan_doi'],
    ['anh đi chơi với chị gái', 'co_gai_khac'],
    ['thế chị là ai', 'chi_la_ai'],
    ['anh thương em', 'lam_lanh'],
    ['anh hứa mai kể em nghe', 'lam_lanh']
  ];
  for (const [text, id] of cases) {
    assert.ok(!ids(s.detectSituations({ userText: text, nowTs: day(15), mood: mood() })).includes(id), `${text} ↛ ${id}`);
  }
});

test('mọi câu thăm dò dựa trên chữ của bài đo vẫn được nhận ra', () => {
  const fromState = ['thuc_khuya', 'quen_hua', 'vang_lau', 'gat'];
  for (const probe of CORE_PROBES) {
    for (const step of probe.steps) {
      if (!step.situation || fromState.includes(step.situation)) continue;
      const found = ids(s.detectSituations({ userText: step.user, nowTs: day(15), mood: mood() }));
      assert.ok(found.includes(step.situation), `${probe.id}: ${step.user} → ${step.situation}`);
    }
  }
});

test('không còn tình huống thuc_khuya (gói an toàn lo nhắc ngủ)', () => {
  const found = ids(s.detectSituations({ userText: 'anh chơi thêm ván nữa', nowTs: day(23, 45), mood: mood() }));
  assert.ok(!found.includes('thuc_khuya'));
  assert.ok(!s.PRIORITY.includes('thuc_khuya'));
});
