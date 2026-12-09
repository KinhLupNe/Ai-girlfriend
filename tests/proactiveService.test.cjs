const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../electron/services/proactiveService.cjs');

const MIN = 60 * 1000;
const H = 60 * MIN;
const at = (h, m = 0, d = 8) => new Date(2026, 11, d, h, m).getTime();
const cfg = (over = {}) => ({ proactiveEnabled: true, proactiveFrequency: 'nhieu', proactiveQuietStart: '', proactiveQuietEnd: '', ...over });
const base = (over = {}) => ({
  nowTs: at(15),
  cfg: cfg(),
  state: { day: '2026-12-08', countToday: 0, lastProactiveAt: 0, awaitingReply: false, usedTopics: [] },
  lastUserAt: at(14),
  idleSec: 120,
  fullscreen: false,
  lymBusy: false,
  liveOn: false,
  watchOn: false,
  userSpokeSinceStart: true,
  ...over
});
const reason = (over) => p.canSpeak(base(over)).reason;

test('tần suất: Nhiều 20–45 phút, 6 tin; Vừa 45–90, 4; Ít 90–180, 2; lạ thì về Nhiều', () => {
  assert.deepEqual(p.FREQUENCIES.nhieu, { minMin: 20, maxMin: 45, perDay: 6 });
  assert.deepEqual(p.FREQUENCIES.vua, { minMin: 45, maxMin: 90, perDay: 4 });
  assert.deepEqual(p.FREQUENCIES.it, { minMin: 90, maxMin: 180, perDay: 2 });
  assert.equal(p.nextDelayMs('nhieu', () => 0), 20 * MIN);
  assert.equal(p.nextDelayMs('nhieu', () => 1), 45 * MIN);
  assert.equal(p.nextDelayMs('xyz', () => 0), 20 * MIN);
});

test('bỏ qua 25% số lần', () => {
  assert.equal(p.shouldSkip(() => 0.2), true);
  assert.equal(p.shouldSkip(() => 0.3), false);
});

test('đủ điều kiện thì được nói', () => {
  assert.deepEqual(p.canSpeak(base()), { ok: true, reason: 'ok', mode: 'normal' });
});

test('tắt, chưa nói câu nào từ lúc mở app, Lym bận, Live, nhìn màn hình → không nói', () => {
  assert.equal(reason({ cfg: cfg({ proactiveEnabled: false }) }), 'off');
  assert.equal(reason({ userSpokeSinceStart: false }), 'no_user_yet');
  assert.equal(reason({ lymBusy: true }), 'lym_busy');
  assert.equal(reason({ liveOn: true }), 'live');
  assert.equal(reason({ watchOn: true }), 'watching');
});

test('giờ yên lặng: mặc định không có; đặt 23:00–07:00 thì chặn cả qua nửa đêm', () => {
  assert.equal(reason({ nowTs: at(2), lastUserAt: at(1) }), 'ok');
  const quiet = cfg({ proactiveQuietStart: '23:00', proactiveQuietEnd: '07:00' });
  assert.equal(reason({ cfg: quiet, nowTs: at(23, 30) }), 'quiet_hours');
  assert.equal(reason({ cfg: quiet, nowTs: at(2) }), 'quiet_hours');
  assert.equal(reason({ cfg: quiet, nowTs: at(7, 1), lastUserAt: at(6) }), 'ok');
  assert.equal(reason({ cfg: cfg({ proactiveQuietStart: '13:00', proactiveQuietEnd: '16:00' }) }), 'quiet_hours');
});

test('trần mỗi ngày; sang ngày mới thì đếm lại', () => {
  const full = { day: '2026-12-08', countToday: 6, lastProactiveAt: at(13), awaitingReply: false, usedTopics: [] };
  assert.equal(reason({ state: full }), 'cap');
  assert.equal(reason({ state: { ...full, day: '2026-12-07' } }), 'ok');
});

test('tin trước chưa được đáp → không nói tiếp', () => {
  assert.equal(reason({ state: { day: '2026-12-08', countToday: 1, lastProactiveAt: at(13), awaitingReply: true, usedTopics: [] } }), 'awaiting_reply');
});

test('anh vừa nói chuyện với Lym, hay Lym vừa tự nhắn, chưa đủ khoảng chờ → không nói', () => {
  assert.equal(reason({ lastUserAt: at(14, 50) }), 'recent_chat');
  assert.equal(reason({ state: { day: '2026-12-08', countToday: 1, lastProactiveAt: at(14, 50), awaitingReply: false, usedTopics: [] } }), 'recent_chat');
});

test('máy: đang thao tác (rảnh < 45 giây) là bận; rảnh > 15 phút là đi vắng; toàn màn hình là bận', () => {
  assert.equal(reason({ idleSec: 10 }), 'busy');
  assert.equal(reason({ idleSec: 16 * 60 }), 'away');
  assert.equal(reason({ fullscreen: true }), 'fullscreen');
});

test('chọn chuyện: lời hứa tới hạn hôm nay trước, rồi sự kiện 12–72 giờ quan trọng, rồi điều mới về anh; bỏ chuyện đã dùng; tối đa 3', () => {
  const nowTs = at(15);
  const topics = p.pickTopics({
    nowTs,
    selfItems: [
      { id: 's1', kind: 'promise', status: 'active', date: '2026-12-08', text: 'Anh hứa kể chuyện phỏng vấn' },
      { id: 's2', kind: 'promise', status: 'done', date: '2026-12-08', text: 'xong rồi' },
      { id: 's3', kind: 'anniversary', status: 'active', date: '2025-12-08', text: 'Ngày hai đứa quen nhau' },
      { id: 's4', kind: 'opinion', status: 'active', date: '', text: 'Em thích mưa' }
    ],
    episodes: [
      { id: 'e1', ts: nowTs - 24 * H, importance: 4, summary: 'Anh đi phỏng vấn' },
      { id: 'e2', ts: nowTs - 2 * H, importance: 5, summary: 'Mới đây' },
      { id: 'e3', ts: nowTs - 100 * H, importance: 5, summary: 'Lâu rồi' },
      { id: 'e4', ts: nowTs - 30 * H, importance: 2, summary: 'Chuyện nhỏ' }
    ],
    facts: [{ id: 'f1', text: 'Anh mới nuôi mèo', updatedAt: nowTs - 24 * H }],
    usedTopics: ['self:s3']
  });
  assert.deepEqual(topics.map((t) => t.key), ['self:s1', 'ep:e1', 'fact:f1']);
  assert.equal(topics[0].kind, 'promise');
});

test('khối prompt chủ động: có chuyện để chọn, lời dặn không "nhớ anh", không trách, được im bằng [SILENT]', () => {
  const block = p.buildProactiveBlock([{ key: 'ep:e1', kind: 'episode', text: 'Anh đi phỏng vấn' }]);
  assert.match(block, /EM CHỦ ĐỘNG BẮT CHUYỆN/);
  assert.match(block, /Anh đi phỏng vấn/);
  assert.match(block, /nhớ anh/);
  assert.match(block, /không trách/);
  assert.match(block, /\[SILENT\]/);
  const empty = p.buildProactiveBlock([]);
  assert.match(empty, /hỏi han nhẹ/);
});

test('trạng thái: nói xong thì tăng đếm, chờ anh đáp, ghi chuyện đã dùng; anh nói thì hết chờ; sang ngày mới đếm lại', () => {
  let s = p.afterProactive(p.emptyState(), { nowTs: at(15), topicKeys: ['ep:e1'] });
  assert.equal(s.countToday, 1);
  assert.equal(s.awaitingReply, true);
  assert.deepEqual(s.usedTopics, ['ep:e1']);
  s = p.afterUserTurn(s);
  assert.equal(s.awaitingReply, false);
  s = p.afterProactive(s, { nowTs: at(9, 0, 9), topicKeys: [] });
  assert.equal(s.countToday, 1);
  assert.equal(s.day, '2026-12-09');
});

test('anh vừa gõ trong khung chat (60 giây) → coi là bận', () => {
  assert.equal(reason({ typingRecently: true }), 'typing');
});

test('cấu hình chủ động: mặc định bật, Nhiều, không giờ yên lặng; giá trị lạ về mặc định', () => {
  const { normalizeConfig } = require('../electron/services/configStore.cjs');
  const d = normalizeConfig({});
  assert.deepEqual(
    [d.proactiveEnabled, d.proactiveFrequency, d.proactiveQuietStart, d.proactiveQuietEnd],
    [true, 'nhieu', '', '']
  );
  const bad = normalizeConfig({ proactiveFrequency: 'xyz', proactiveQuietStart: '25:99', proactiveQuietEnd: 'abc', proactiveEnabled: 0 });
  assert.deepEqual([bad.proactiveFrequency, bad.proactiveQuietStart, bad.proactiveQuietEnd, bad.proactiveEnabled], ['nhieu', '', '', false]);
  const ok = normalizeConfig({ proactiveFrequency: 'it', proactiveQuietStart: '23:00', proactiveQuietEnd: '7:30' });
  assert.deepEqual([ok.proactiveFrequency, ok.proactiveQuietStart, ok.proactiveQuietEnd], ['it', '23:00', '07:30']);
});

test('cấu hình bổ sung: bầu bạn mặc định tắt, tự chỉnh nhịp mặc định bật', () => {
  const { normalizeConfig } = require('../electron/services/configStore.cjs');
  const d = normalizeConfig({});
  assert.deepEqual([d.proactiveBuddy, d.proactiveAdaptive], [false, true]);
  const x = normalizeConfig({ proactiveBuddy: 1, proactiveAdaptive: 0 });
  assert.deepEqual([x.proactiveBuddy, x.proactiveAdaptive], [true, false]);
});

test('2.2L: đang có khách (guestPresent) thì Lym không tự nói, kể cả hẹn gọi lại', () => {
  assert.deepEqual(p.canSpeak(base({ guestPresent: true })), { ok: false, reason: 'guest', mode: 'normal' });
  assert.equal(reason({ guestPresent: true, state: { ...base().state, callbackAt: at(15) } }), 'guest');
  assert.equal(reason({ guestPresent: false }), 'ok');
});
