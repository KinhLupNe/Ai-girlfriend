// 2.3k: Lym tự dùng động tác .vrma. Hàm thuần: chọn ô động tác, luật thưa, lời anh bảo.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/motionLibrary.js');
const MIN = 60_000;
const all = () => true;

test('bảng ô: đủ 3 nhóm, file mặc định chỉ là file CC0 đi kèm app', async () => {
  const m = await load();
  for (const id of ['dung_cho_phu', 'vui', 'khoe', 'treu', 'co_vu', 'giat_minh', 'chao', 'nhay', 'xoay', 'khoe_do', 'tap', 'xin_loi']) {
    assert.ok(m.SLOTS[id], id);
    assert.ok(['A', 'B', 'C'].includes(m.SLOTS[id].group), id);
    for (const d of m.SLOTS[id].defaults || []) assert.match(d.file, /^cc0\/\d{3}_[a-z_]+\.vrma$/, id);
  }
  assert.equal(m.SLOTS.nhay.group, 'C');
  assert.ok(m.SLOTS.nhay.shrink > 0 && m.SLOTS.nhay.shrink < 1);
});

test('nguồn file: anh đã chọn file thì dùng file đó, không thì file CC0, không có gì thì null', async () => {
  const m = await load();
  assert.deepEqual(m.slotSource('vui', { vui: 'D:\\a\\03.vrma' }), { slot: 'vui', path: 'D:\\a\\03.vrma', repeat: 1 });
  assert.deepEqual(m.slotSource('co_vu', {}), { slot: 'co_vu', builtin: 'cc0/007_gekirei.vrma', repeat: 1 });
  assert.deepEqual(m.slotSource('tap', {}), { slot: 'tap', builtin: 'cc0/003_humidai.vrma', repeat: 4 });
  assert.equal(m.slotSource('vui', {}), null);
  assert.equal(m.slotSource('khong-co', {}), null);
  // Đứng chờ phụ có hai file: chọn theo số ngẫu nhiên.
  assert.equal(m.slotSource('dung_cho_phu', {}, 0).builtin, 'cc0/005_smartphone.vrma');
  assert.equal(m.slotSource('dung_cho_phu', {}, 0.99).builtin, 'cc0/006_drinkwater.vrma');
});

test('phản ứng: cần cả cảm xúc lẫn tình huống cùng hướng', async () => {
  const m = await load();
  const st = m.createDirectorState();
  assert.equal(m.chooseReaction({ emotion: 'happy', situationIds: ['khen_em'], now: 10 * MIN, state: st, available: all }), 'vui');
  assert.equal(m.chooseReaction({ emotion: 'happy', situationIds: [], now: 10 * MIN, state: st, available: all }), null);
  assert.equal(m.chooseReaction({ emotion: 'neutral', situationIds: ['khen_em'], now: 10 * MIN, state: st, available: all }), null);
  assert.equal(m.chooseReaction({ emotion: 'teasing', situationIds: ['treu_em'], now: 10 * MIN, state: st, available: all }), 'treu');
  assert.equal(m.chooseReaction({ emotion: 'excited', situationIds: ['khoe'], now: 10 * MIN, state: st, available: all }), 'khoe');
  assert.equal(m.chooseReaction({ emotion: 'sad', situationIds: ['met'], now: 10 * MIN, state: st, available: all }), 'co_vu');
  // Anh buồn và muốn yên (buon_im), hoặc Lym đang giận: không cổ vũ.
  assert.equal(m.chooseReaction({ emotion: 'sad', situationIds: ['buon_im'], now: 10 * MIN, state: st, available: all }), null);
  assert.equal(m.chooseReaction({ emotion: 'angry', situationIds: ['buon'], now: 10 * MIN, state: st, available: all }), null);
});

test('phản ứng: thưa (2,5 phút giữa hai lần, 10 phút mỗi ô), ô chưa có file thì bỏ', async () => {
  const m = await load();
  const st = m.createDirectorState();
  const ask = (now, extra = {}) =>
    m.chooseReaction({ emotion: 'happy', situationIds: ['khen_em'], now, state: st, available: all, ...extra });
  assert.equal(ask(10 * MIN), 'vui');
  m.markPlayed(st, 'vui', 10 * MIN);
  assert.equal(ask(11 * MIN), null, 'chưa đủ 2,5 phút');
  assert.equal(m.chooseReaction({ emotion: 'sad', situationIds: ['met'], now: 13 * MIN, state: st, available: all }), 'co_vu');
  assert.equal(ask(13 * MIN), null, 'ô vui chưa đủ 10 phút');
  assert.equal(ask(21 * MIN), 'vui');
  assert.equal(ask(21 * MIN, { available: (s) => s !== 'vui' }), null);
});

test('phản ứng: đang biểu diễn thì không chen, có khách thì không biểu diễn', async () => {
  const m = await load();
  const st = m.createDirectorState();
  st.performingUntil = 10 * MIN + 30_000;
  assert.equal(m.chooseReaction({ emotion: 'happy', situationIds: ['khen_em'], now: 10 * MIN, state: st, available: all }), null);
  const st2 = m.createDirectorState();
  assert.equal(m.choosePerform({ slot: 'nhay', guest: true, state: st2, available: all }), null);
  assert.equal(m.choosePerform({ slot: 'nhay', guest: false, state: st2, available: all }), 'nhay');
  assert.equal(m.choosePerform({ slot: 'vui', guest: false, state: st2, available: all }), null, 'chỉ nhóm C');
  assert.equal(m.choosePerform({ slot: 'nhay', guest: false, state: st2, available: () => false }), null);
});

test('chào lúc mở app: một lần mỗi lần mở, không khi có khách', async () => {
  const m = await load();
  const st = m.createDirectorState();
  assert.equal(m.chooseReaction({ isGreeting: true, guest: true, now: 1, state: st, available: all }), null);
  assert.equal(m.chooseReaction({ isGreeting: true, now: 1, state: st, available: all }), 'chao');
  m.markPlayed(st, 'chao', 1);
  assert.equal(m.chooseReaction({ isGreeting: true, now: 60 * MIN, state: st, available: all }), null);
});

test('lời anh bảo biểu diễn (luật dự phòng khi không có Decision)', async () => {
  const m = await load();
  assert.equal(m.matchPerformRequest('em nhảy cho anh xem đi'), 'nhay');
  assert.equal(m.matchPerformRequest('múa một bài đi em'), 'nhay');
  assert.equal(m.matchPerformRequest('xoay một vòng cho anh xem'), 'xoay');
  assert.equal(m.matchPerformRequest('cho anh xem bộ đồ mới nào'), 'khoe_do');
  assert.equal(m.matchPerformRequest('tập thể dục với anh đi'), 'tap');
  assert.equal(m.matchPerformRequest('quỳ xuống xin lỗi đi'), 'xin_loi');
  // Chỉ kể chuyện, không bảo Lym làm.
  assert.equal(m.matchPerformRequest('hôm qua anh đi nhảy với bạn'), null);
  assert.equal(m.matchPerformRequest('giá nhà nhảy vọt'), null);
  assert.equal(m.matchPerformRequest(''), null);
});

test('đứng chờ phụ: anh im ít nhất 2 phút, cách lần trước ít nhất 4 phút, không lúc đang bận', async () => {
  const m = await load();
  const st = m.createDirectorState();
  st.lastActivityAt = 0;
  assert.equal(m.shouldIdleVariant({ now: 1 * MIN, state: st, busy: false }), false);
  assert.equal(m.shouldIdleVariant({ now: 3 * MIN, state: st, busy: true }), false);
  assert.equal(m.shouldIdleVariant({ now: 3 * MIN, state: st, busy: false }), true);
  m.markPlayed(st, 'dung_cho_phu', 3 * MIN);
  assert.equal(m.shouldIdleVariant({ now: 5 * MIN, state: st, busy: false }), false);
  assert.equal(m.shouldIdleVariant({ now: 7.5 * MIN, state: st, busy: false }), true);
});

test('Live: tên ô hợp lệ cho công cụ vrm_action', async () => {
  const m = await load();
  assert.ok(m.LIVE_MOTION_SLOTS.includes('nhay'));
  assert.ok(m.LIVE_MOTION_SLOTS.includes('giat_minh'));
  assert.ok(!m.LIVE_MOTION_SLOTS.includes('dung_cho_phu'));
  assert.ok(!m.LIVE_MOTION_SLOTS.includes('chao'));
});

test('rà soát: luật từ khoá chỉ bắt câu anh bảo Lym làm, không bắt câu kể chuyện', async () => {
  const m = await load();
  for (const t of [
    'sáng nay anh tập thể dục rồi',
    'con mèo nhảy đi đâu rồi',
    'nó nhảy điên lên',
    'bạn anh nhảy thử bài mới',
    'vốn xoay vòng chậm quá',
    'anh khoe đồ với tụi bạn',
    'hôm qua nó quỳ xuống xin lỗi'
  ]) {
    assert.equal(m.matchPerformRequest(t), null, t);
  }
  assert.equal(m.matchPerformRequest('nhảy đi em'), 'nhay');
  assert.equal(m.matchPerformRequest('em xoay một vòng đi'), 'xoay');
  assert.equal(m.matchPerformRequest('em quỳ xuống xin lỗi đi'), 'xin_loi');
});

test('rà soát: Decision đã trả lời "none" thì không dùng luật từ khoá', async () => {
  const m = await load();
  assert.equal(m.resolvePerform('none', 'nhảy cho anh xem đi'), null);
  assert.equal(m.resolvePerform('xoay', 'nhảy cho anh xem đi'), 'xoay');
  assert.equal(m.resolvePerform(null, 'nhảy cho anh xem đi'), 'nhay');
  assert.equal(m.resolvePerform(undefined, 'chào em'), null);
});

test('file trong data/dong-tac làm mặc định: anh chọn > file trên máy > file CC0 đi kèm', async () => {
  const m = await load();
  const local = ['vroid/03-chu-V.vrma', 'nhay/aitsutsumi-dance-hall.vrma', 'vroid/07-nhun-chan.vrma'];
  assert.deepEqual(m.slotSource('vui', {}, 0, local), { slot: 'vui', local: 'vroid/03-chu-V.vrma', repeat: 1 });
  assert.deepEqual(m.slotSource('nhay', {}, 0, local), { slot: 'nhay', local: 'nhay/aitsutsumi-dance-hall.vrma', repeat: 1 });
  assert.equal(m.slotSource('vui', { vui: 'D:\\x.vrma' }, 0, local).path, 'D:\\x.vrma');
  // File trên máy chưa có thì như cũ.
  assert.equal(m.slotSource('khoe', {}, 0, local), null);
  assert.equal(m.slotSource('co_vu', {}, 0, local).builtin, 'cc0/007_gekirei.vrma');
  // Tập thể dục giữ bước bậc CC0 lặp 4 lần (lặp được), không dùng file VRoid.
  assert.equal(m.slotSource('tap', {}, 0, local).builtin, 'cc0/003_humidai.vrma');
  for (const id of Object.keys(m.SLOTS)) {
    const l = m.SLOTS[id].local;
    if (l) assert.match(l, /^(vroid|nhay|cc0)\/[a-zA-Z0-9_-]+\.vrma$/, id);
  }
});
