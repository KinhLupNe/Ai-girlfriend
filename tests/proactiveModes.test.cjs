// Stage 2.2I addendum: two-way proactivity. He can put Lym off ("hẹn sau"),
// ask her to stop for today, invite a chat, or ask her to keep him company
// while he works; Lym adapts her pace to how he answers.
const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../electron/services/proactiveService.cjs');

const MIN = 60 * 1000;
const H = 60 * MIN;
const at = (h, m = 0, d = 8) => new Date(2026, 11, d, h, m).getTime();
const cfg = (over = {}) => ({ proactiveEnabled: true, proactiveFrequency: 'nhieu', proactiveQuietStart: '', proactiveQuietEnd: '', proactiveAdaptive: true, ...over });
const ap = (state, cues = [], params) => (params ? { state, cues, params } : { state, cues });
const machine = (over = {}) => ({ idleSec: 120, fullscreen: false, lymBusy: false, liveOn: false, watchOn: false, typingRecently: false, userSpokeSinceStart: true, ...over });
const check = (state, nowTs, lastUserAt, over = {}) => p.canSpeak({ nowTs, cfg: over.cfg || cfg(), state, lastUserAt, ...machine(over) });

test('hẹn sau không nói giờ: im 60 phút, không nhắn lại', () => {
  const s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau']), nowTs: at(15) });
  assert.equal(p.modeOf(s, at(15, 30), cfg()), 'snoozed');
  assert.equal(check(s, at(15, 30), at(15)).reason, 'snoozed');
  assert.equal(s.callbackAt, 0);
  assert.equal(p.modeOf(s, at(16, 1), cfg()), 'normal');
});

test('hẹn sau 120 phút: im tới giờ đó rồi được nhắn lại, không phải chờ khoảng tần suất', () => {
  const s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { minutes: 120 } }), nowTs: at(15) });
  assert.equal(check(s, at(16), at(15)).reason, 'snoozed');
  const r = check(s, at(17, 1), at(15));
  assert.deepEqual([r.ok, r.mode], [true, 'callback']);
});

test('hẹn theo giờ "21:00": tính tới 21:00 hôm nay; giờ đã qua thì là ngày mai', () => {
  const s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { at: '21:00' } }), nowTs: at(15) });
  assert.equal(s.callbackAt, at(21));
  const late = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { at: '08:00' } }), nowTs: at(15) });
  assert.equal(late.callbackAt, at(8, 0, 9));
});

test('anh tự quay lại nói chuyện trước giờ hẹn thì bỏ hẹn', () => {
  let s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { minutes: 120 } }), nowTs: at(15) });
  s = p.applyUserSignals(s, { appraisal: ap('vui', []), nowTs: at(16) });
  assert.equal(s.callbackAt, 0);
  assert.equal(s.snoozeUntil, 0);
});

test('đừng nhắn nữa: im tới hết hôm nay; mai lại bình thường; anh tự rủ thì bỏ', () => {
  const s = p.applyUserSignals(p.emptyState(), { appraisal: ap('buc_boi', ['dung_nhan']), nowTs: at(15) });
  assert.equal(check(s, at(22), at(15)).reason, 'stopped_today');
  assert.equal(p.modeOf(s, at(9, 0, 9), cfg()), 'normal');
  const invited = p.applyUserSignals(s, { appraisal: ap('vui', ['ru_noi_chuyen']), nowTs: at(16) });
  assert.equal(p.modeOf(invited, at(16, 1), cfg()), 'chat');
});

test('rủ nói chuyện: anh im 2–10 phút thì Lym nối một câu; mỗi lần im chỉ một câu; im lâu hơn thì thôi', () => {
  const s = p.applyUserSignals(p.emptyState(), { appraisal: ap('vui', ['ru_noi_chuyen']), nowTs: at(15) });
  assert.equal(check(s, at(15, 1), at(15)).reason, 'chat_wait');
  const r = check(s, at(15, 3), at(15), { idleSec: 20 });
  assert.deepEqual([r.ok, r.mode], [true, 'followup']);
  const after = p.afterProactive(s, { nowTs: at(15, 3), topicKeys: [], mode: 'followup' });
  assert.equal(check(after, at(15, 6), at(15)).reason, 'followed_up');
  assert.equal(check(s, at(15, 11), at(15)).ok, false);
  assert.equal(after.awaitingReply, false);
});

test('đang trò chuyện mà anh nói tiếp thì kéo dài; tạm biệt hay hẹn sau thì thôi', () => {
  let s = p.applyUserSignals(p.emptyState(), { appraisal: ap('vui', ['ru_noi_chuyen']), nowTs: at(15) });
  s = p.applyUserSignals(s, { appraisal: ap('vui', []), nowTs: at(15, 50) });
  assert.equal(p.modeOf(s, at(16, 30), cfg()), 'chat');
  const bye = p.applyUserSignals(s, { appraisal: ap('binh_thuong', ['tam_biet']), nowTs: at(16) });
  assert.equal(p.modeOf(bye, at(16, 1), cfg()), 'normal');
});

test('bầu bạn: 2–10 phút một câu, không cần máy rảnh, không cần anh đáp; tự tắt sau 3 giờ', () => {
  let s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['ngoi_cung']), nowTs: at(15) });
  assert.equal(p.modeOf(s, at(15, 1), cfg()), 'buddy');
  assert.equal(check(s, at(15, 1), at(15), { idleSec: 3 }).reason, 'buddy_wait');
  const r = check(s, at(15, 11), at(15), { idleSec: 3 });
  assert.deepEqual([r.ok, r.mode], [true, 'buddy']);
  s = p.afterProactive(s, { nowTs: at(15, 11), topicKeys: [], mode: 'buddy' });
  assert.equal(s.awaitingReply, false);
  assert.equal(check(s, at(15, 22), at(15), { idleSec: 3 }).ok, true, 'không cần anh đáp');
  assert.equal(check(s, at(15, 22), at(15), { fullscreen: true }).reason, 'fullscreen');
  assert.equal(check(s, at(15, 22), at(15), { typingRecently: true }).reason, 'typing');
  assert.equal(p.modeOf(s, at(18, 1), cfg()), 'normal');
  assert.equal(p.modeOf(p.emptyState(), at(15), cfg({ proactiveBuddy: true })), 'buddy', 'công tắc Cài đặt bật bầu bạn');
});

test('bầu bạn không tính vào trần 6 tin/ngày nhưng có trần riêng mỗi giờ', () => {
  let s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['ngoi_cung']), nowTs: at(15) });
  s = { ...s, day: '2026-12-08', countToday: 6 };
  assert.equal(check(s, at(15, 11), at(15), { idleSec: 3 }).ok, true);
  for (let i = 0; i < p.BUDDY_MAX_PER_HOUR; i += 1) s = p.afterProactive(s, { nowTs: at(15, 12 + i), topicKeys: [], mode: 'buddy' });
  assert.equal(check(s, at(15, 59), at(15), { idleSec: 3 }).reason, 'buddy_cap');
});

test('tự chỉnh nhịp: anh đáp vui thì điểm tăng, khoảng chờ ngắn lại; gắt hay hẹn sau thì giảm', () => {
  const waiting = { ...p.emptyState(), awaitingReply: true, engagement: 0.5 };
  const happy = p.applyUserSignals(waiting, { appraisal: ap('vui', ['am_ap']), nowTs: at(15) });
  const grumpy = p.applyUserSignals(waiting, { appraisal: ap('buc_boi', ['gat']), nowTs: at(15) });
  assert.ok(happy.engagement > 0.5);
  assert.ok(grumpy.engagement < 0.5);
  const fast = p.nextDelayFor(happy, cfg(), at(15), () => 0.5);
  const slow = p.nextDelayFor(grumpy, cfg(), at(15), () => 0.5);
  assert.ok(fast < slow);
  const off = p.applyUserSignals(waiting, { appraisal: ap('vui', ['am_ap']), nowTs: at(15), adaptive: false });
  assert.equal(off.engagement, 0.5, 'tắt tự chỉnh thì giữ nguyên');
});

test('tin chủ động bị bỏ qua quá 3 giờ: tính là bỏ qua, điểm giảm, được nhắn lại', () => {
  const s = { ...p.emptyState(), awaitingReply: true, lastProactiveAt: at(11), engagement: 0.5 };
  assert.deepEqual(p.expireIgnored(s, at(13)), s);
  const e = p.expireIgnored(s, at(14, 30));
  assert.equal(e.awaitingReply, false);
  assert.ok(e.engagement < 0.5);
});

test('khoảng hỏi tiếp theo kiểu: trò chuyện 1 phút, bầu bạn 2–10 phút, có hẹn thì đúng lúc hẹn', () => {
  const chat = p.applyUserSignals(p.emptyState(), { appraisal: ap('vui', ['ru_noi_chuyen']), nowTs: at(15) });
  assert.equal(p.nextDelayFor(chat, cfg(), at(15), () => 0.5), MIN);
  const buddy = p.applyUserSignals(p.emptyState(), { appraisal: ap('vui', ['ngoi_cung']), nowTs: at(15) });
  const d = p.nextDelayFor(buddy, cfg(), at(15), () => 0.5);
  assert.ok(d >= 2 * MIN && d <= 10 * MIN);
  const later = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { minutes: 30 } }), nowTs: at(15) });
  assert.ok(p.nextDelayFor(later, cfg(), at(15), () => 0.5) <= 31 * MIN);
});

test('khối prompt theo kiểu: hẹn lại, nối mạch, bầu bạn đều có lời dặn riêng và vẫn được im', () => {
  assert.match(p.buildProactiveBlock([], 'callback'), /hẹn/);
  assert.match(p.buildProactiveBlock([], 'followup'), /nối/);
  assert.match(p.buildProactiveBlock([], 'buddy'), /làm việc/);
  for (const m of ['callback', 'followup', 'buddy', 'normal']) assert.match(p.buildProactiveBlock([], m), /\[SILENT\]/);
});

test('lời dặn trong câu trả lời: đang trò chuyện thì giữ mạch, cân bằng chuyện anh và chuyện em; bầu bạn thì trả lời ngắn; thường thì không có', () => {
  assert.match(p.conversationHint('chat'), /giữ mạch/);
  assert.match(p.conversationHint('chat'), /chuyện của em/);
  assert.match(p.conversationHint('buddy', { buddyUntil: at(18) }, at(15)), /làm việc/);
  assert.equal(p.conversationHint('normal'), '');
});

// ---- Rà soát phần bổ sung ----
test('rà soát: "ok em" ngay sau khi hẹn (trong 10 phút) hay câu tạm biệt không làm mất hẹn', () => {
  let s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { at: '21:00' } }), nowTs: at(15) });
  s = p.applyUserSignals(s, { appraisal: ap('vui', []), nowTs: at(15, 2) });
  assert.equal(s.callbackAt, at(21));
  s = p.applyUserSignals(s, { appraisal: ap('binh_thuong', ['tam_biet']), nowTs: at(15, 30) });
  assert.equal(s.callbackAt, at(21));
  s = p.applyUserSignals(s, { appraisal: ap('vui', []), nowTs: at(16) });
  assert.equal(s.callbackAt, 0, 'quay lại thật sự sau đó thì bỏ hẹn');
});

test('rà soát: hẹn quá 2 giờ mà chưa nhắn được (anh đi vắng) thì bỏ, không hỏi sáng hôm sau', () => {
  const s = p.applyUserSignals(p.emptyState(), { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { minutes: 60 } }), nowTs: at(15) });
  assert.equal(p.modeOf(s, at(16, 30), cfg()), 'callback');
  assert.equal(p.modeOf(s, at(18, 30), cfg()), 'normal');
});

test('rà soát: đã bảo "đừng nhắn" rồi sau đó hẹn giờ cụ thể thì hẹn vẫn có hiệu lực', () => {
  let s = p.applyUserSignals(p.emptyState(), { appraisal: ap('buc_boi', ['dung_nhan']), nowTs: at(9) });
  s = p.applyUserSignals(s, { appraisal: ap('binh_thuong', ['hen_sau'], { hen_sau: { minutes: 120 } }), nowTs: at(19) });
  assert.equal(p.modeOf(s, at(21, 5), cfg()), 'callback');
});

test('rà soát: "đừng nhắn" lúc 23:50 vẫn im ít nhất 8 tiếng, không chỉ tới nửa đêm', () => {
  const s = p.applyUserSignals(p.emptyState(), { appraisal: ap('buc_boi', ['dung_nhan']), nowTs: at(23, 50) });
  assert.equal(p.modeOf(s, at(0, 30, 9), cfg()), 'stopped');
  assert.equal(p.modeOf(s, at(8, 0, 9), cfg()), 'normal');
});

test('rà soát: tắt "tự bắt chuyện" thì công tắc bầu bạn trong Cài đặt cũng không chạy', () => {
  assert.equal(p.modeOf(p.emptyState(), at(15), cfg({ proactiveEnabled: false, proactiveBuddy: true })), 'normal');
  const r = check(p.emptyState(), at(15, 30), at(15), { cfg: cfg({ proactiveEnabled: false, proactiveBuddy: true }), idleSec: 3 });
  assert.equal(r.reason, 'off');
});

test('rà soát: lời dặn "trả lời ngắn" chỉ khi anh bảo ngồi cùng bằng lời, không phải lúc nào bật công tắc cũng dặn', () => {
  assert.equal(p.conversationHint(p.modeOf(p.emptyState(), at(20), cfg({ proactiveBuddy: true })), p.emptyState(), at(20)), '');
  const voice = p.applyUserSignals(p.emptyState(), { appraisal: ap('vui', ['ngoi_cung']), nowTs: at(15) });
  assert.match(p.conversationHint('buddy', voice, at(15, 5)), /làm việc/);
});

test('rà soát: điểm nhịp về 0 vẫn là 0, không bị đặt lại 0.5', () => {
  let s = { ...p.emptyState(), engagement: 0.1, awaitingReply: true };
  s = p.applyUserSignals(s, { appraisal: ap('buc_boi', ['gat']), nowTs: at(15) });
  assert.equal(s.engagement, 0);
  const again = p.applyUserSignals({ ...s, awaitingReply: true }, { appraisal: ap('binh_thuong', []), nowTs: at(16) });
  assert.ok(Math.abs(again.engagement - 0.05) < 1e-9);
  assert.ok(p.nextDelayFor(s, cfg(), at(15), () => 0.5) > p.nextDelayFor({ ...s, engagement: 0.5 }, cfg(), at(15), () => 0.5));
});
