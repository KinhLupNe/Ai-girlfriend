// 2.3k: Lym tự dùng động tác .vrma. Hàm thuần: chọn ô động tác, luật thưa, lời anh bảo.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/motionLibrary.js');
const MIN = 60_000;
const all = () => true;

test('bảng ô: đủ 3 nhóm, file mặc định chỉ là file CC0 đi kèm app', async () => {
  const m = await load();
  for (const id of ['dung_cho_phu', 'vui', 'khoe', 'treu', 'co_vu', 'giat_minh', 'chao', 'ngai', 'buon', 'gian', 'tam_biet', 'nhay', 'xoay', 'khoe_do', 'tap', 'xin_loi']) {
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

test('vòng rảnh: đứng yên 5–10 giây rồi làm một động tác, chỉ khi anh không trò chuyện', async () => {
  const m = await load();
  const st = m.createDirectorState();
  st.lastActivityAt = 0;
  const S = 1000;
  // Vừa nói chuyện xong: chờ đủ 20 giây yên mới bắt đầu.
  assert.equal(m.idleTick(st, { now: 10 * S, playing: false, busy: false, rand: 0 }), false);
  // Bắt đầu đứng yên lúc 20 s, rand 0 → đứng 5 giây.
  assert.equal(m.idleTick(st, { now: 20 * S, playing: false, busy: false, rand: 0 }), false);
  assert.equal(m.idleTick(st, { now: 24 * S, playing: false, busy: false, rand: 0 }), false);
  assert.equal(m.idleTick(st, { now: 25 * S, playing: false, busy: false, rand: 0 }), true);
  // Đang làm động tác: không đếm; xong thì đứng yên lại 5–10 giây (rand 1 → 10 giây).
  assert.equal(m.idleTick(st, { now: 30 * S, playing: true, busy: false, rand: 1 }), false);
  assert.equal(m.idleTick(st, { now: 40 * S, playing: false, busy: false, rand: 1 }), false);
  assert.equal(m.idleTick(st, { now: 49 * S, playing: false, busy: false, rand: 1 }), false);
  assert.equal(m.idleTick(st, { now: 50 * S, playing: false, busy: false, rand: 1 }), true);
  // Anh đang nói chuyện (bận): không làm, đếm lại từ đầu.
  assert.equal(m.idleTick(st, { now: 70 * S, playing: false, busy: true, rand: 0 }), false);
  assert.equal(m.idleTick(st, { now: 71 * S, playing: false, busy: false, rand: 0 }), false);
  assert.equal(m.idleTick(st, { now: 76 * S, playing: false, busy: false, rand: 0 }), true);
});

test('vòng rảnh: danh sách động tác rảnh gồm file có sẵn, file trên máy, và thư mục dung-cho', async () => {
  const m = await load();
  const pool = m.idlePool(['cc0/001_motion_pose.vrma', 'vroid/06-tao-dang.vrma', 'dung-cho/lac-lu.vrma', 'vroid/02-chao-hoi.vrma'], {});
  const keys = pool.map((p) => p.builtin || p.local || p.path);
  assert.ok(keys.includes('cc0/005_smartphone.vrma'));
  assert.ok(keys.includes('cc0/006_drinkwater.vrma'));
  assert.ok(keys.includes('cc0/001_motion_pose.vrma'));
  assert.ok(keys.includes('vroid/06-tao-dang.vrma'));
  assert.ok(keys.includes('dung-cho/lac-lu.vrma'));
  assert.ok(!keys.includes('vroid/02-chao-hoi.vrma'), 'chào không phải động tác rảnh');
  assert.ok(!keys.includes('vroid/01-khoe-toan-than.vrma'), 'file chưa có thì không vào');
  const withCustom = m.idlePool([], { dung_cho_phu: 'D:\\x.vrma' });
  assert.ok(withCustom.some((p) => p.path === 'D:\\x.vrma'));
});

test('vòng rảnh: chọn ngẫu nhiên có trọng số, không lặp lại động tác vừa làm', async () => {
  const m = await load();
  const pool = m.idlePool(['cc0/001_motion_pose.vrma'], {});
  for (let r = 0; r < 1; r += 0.05) {
    const pick = m.pickIdle(pool, 'cc0/005_smartphone.vrma', r);
    assert.notEqual(pick.builtin || pick.local, 'cc0/005_smartphone.vrma');
  }
  assert.equal(m.pickIdle([], '', 0.5), null);
  const one = m.pickIdle([{ builtin: 'cc0/005_smartphone.vrma', w: 1 }], 'cc0/005_smartphone.vrma', 0.5);
  assert.equal(one.builtin, 'cc0/005_smartphone.vrma', 'chỉ có một thì vẫn làm');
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
    for (const f of [].concat(l || [])) assert.match(f, /^(vroid|nhay|cc0|layla)\/[a-zA-Z0-9_-]+\.vrma$/, id);
  }
});

test('gán động tác Layla: chào ưu tiên vẫy tay, nhảy và vui chọn ngẫu nhiên trong các file đang có', async () => {
  const m = await load();
  const local = ['layla/Wave.vrma', 'vroid/02-chao-hoi.vrma', 'nhay/aitsutsumi-dance-hall.vrma', 'nhay/layla-dance-1.vrma', 'nhay/layla-dance-3.vrma', 'vroid/03-chu-V.vrma', 'layla/Jump.vrma', 'layla/Surprised.vrma'];
  assert.equal(m.slotSource('chao', {}, 0.9, local).local, 'layla/Wave.vrma');
  assert.equal(m.slotSource('chao', {}, 0.9, ['vroid/02-chao-hoi.vrma']).local, 'vroid/02-chao-hoi.vrma');
  const dances = new Set();
  for (let r = 0; r < 1; r += 0.1) dances.add(m.slotSource('nhay', {}, r, local).local);
  assert.deepEqual([...dances].sort(), ['nhay/aitsutsumi-dance-hall.vrma', 'nhay/layla-dance-1.vrma', 'nhay/layla-dance-3.vrma']);
  const vui = new Set();
  for (let r = 0; r < 1; r += 0.1) vui.add(m.slotSource('vui', {}, r, local).local);
  assert.ok(vui.has('vroid/03-chu-V.vrma') && vui.has('layla/Jump.vrma'));
  // Giật mình: file Layla trên máy thay cho file CC0 đi kèm.
  assert.equal(m.slotSource('giat_minh', {}, 0, local).local, 'layla/Surprised.vrma');
  assert.equal(m.slotSource('giat_minh', {}, 0, []).builtin, 'cc0/008_gatan.vrma');
});

test('phản ứng mới: ngại khi được khen mà đang ngượng, buồn hoặc giận khi dỗi, vẫy tạm biệt khi anh chào đi', async () => {
  const m = await load();
  const ask = (o) => m.chooseReaction({ now: 100 * MIN, state: m.createDirectorState(), available: all, ...o });
  assert.equal(ask({ emotion: 'shy', situationIds: ['khen_em'] }), 'ngai');
  assert.equal(ask({ emotion: 'sad', situationIds: ['quen_hua'] }), 'buon');
  assert.equal(ask({ emotion: 'sad', situationIds: ['co_gai_khac'] }), 'buon');
  assert.equal(ask({ emotion: 'angry', situationIds: ['co_gai_khac'] }), 'gian');
  assert.equal(ask({ emotion: 'tsundere', situationIds: ['vang_lau'] }), 'gian');
  // Anh gắt: Lym dịu xuống, không giận lại.
  assert.equal(ask({ emotion: 'angry', situationIds: ['gat'] }), null);
  assert.equal(ask({ emotion: 'happy', isFarewell: true }), 'tam_biet');
  // Tạm biệt không bị luật 2,5 phút chặn (đã có phản ứng ngay trước đó).
  const st = m.createDirectorState();
  m.markPlayed(st, 'vui', 100 * MIN);
  assert.equal(m.chooseReaction({ isFarewell: true, now: 100 * MIN + 1000, state: st, available: all }), 'tam_biet');
});

test('nhiều file cho một ô: bốc ngẫu nhiên, tránh file vừa dùng; một file kiểu cũ vẫn chạy', async () => {
  const m = await load();
  const slots = { vui: ['D:\\a.vrma', 'D:\\b.vrma', 'D:\\c.vrma'] };
  const seen = new Set();
  for (let r = 0; r < 1; r += 0.1) seen.add(m.slotSource('vui', slots, r).path);
  assert.deepEqual([...seen].sort(), ['D:\\a.vrma', 'D:\\b.vrma', 'D:\\c.vrma']);
  for (let r = 0; r < 1; r += 0.1) assert.notEqual(m.slotSource('vui', slots, r, [], 'D:\\b.vrma').path, 'D:\\b.vrma');
  // Chỉ có một file thì vẫn dùng dù vừa dùng.
  assert.equal(m.slotSource('vui', { vui: ['D:\\a.vrma'] }, 0.5, [], 'D:\\a.vrma').path, 'D:\\a.vrma');
  // Cấu hình cũ: một chuỗi.
  assert.equal(m.slotSource('vui', { vui: 'D:\\x.vrma' }, 0.5).path, 'D:\\x.vrma');
  // Danh sách rỗng thì như chưa chọn.
  assert.equal(m.slotSource('co_vu', { co_vu: [] }, 0).builtin, 'cc0/007_gekirei.vrma');
  // Vòng rảnh: mọi file anh chọn cho ô rảnh đều vào danh sách.
  const pool = m.idlePool([], { dung_cho_phu: ['D:\\x.vrma', 'D:\\y.vrma'] });
  assert.ok(pool.some((p) => p.path === 'D:\\x.vrma') && pool.some((p) => p.path === 'D:\\y.vrma'));
  assert.deepEqual(m.slotFiles({ vui: 'D:\\x.vrma' }, 'vui'), ['D:\\x.vrma']);
  assert.deepEqual(m.slotFiles({}, 'vui'), []);
});
