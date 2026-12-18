// 2.3h: phát tiếng Duplex. Google gửi tiếng nhanh hơn thời gian thực 2–3 giây;
// app giữ hàng chờ và chỉ đặt lịch trước ~0,3 giây, để khi anh chen thật thì
// bỏ được phần chưa phát. Live thường giữ cách cũ.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/voice/liveAudioClient.js');

test('đặt lịch phát: chỉ lấy đủ để đi trước tối đa 0,3 giây', async () => {
  const { takeSchedulable } = await load();
  // Chưa phát gì: lấy tới khi vượt 0,3 giây (mỗi gói 0,04 giây).
  const many = Array(20).fill(0.04);
  assert.equal(takeSchedulable({ durations: many, now: 10, nextPlayTime: 0, maxLeadSec: 0.3 }), 8);
  // Đang đi trước 0,28 giây: lấy thêm 1 gói rồi dừng.
  assert.equal(takeSchedulable({ durations: many, now: 10, nextPlayTime: 10.28, maxLeadSec: 0.3 }), 1);
  // Đã đi trước đủ: không lấy.
  assert.equal(takeSchedulable({ durations: many, now: 10, nextPlayTime: 10.35, maxLeadSec: 0.3 }), 0);
  assert.equal(takeSchedulable({ durations: [], now: 0, nextPlayTime: 0, maxLeadSec: 0.3 }), 0);
});

test('LiveAudioClient có chế độ Duplex: gửi mic qua hàm riêng, không cổng VAD; bỏ được hàng chờ', async () => {
  const { LiveAudioClient } = await load();
  const c = new LiveAudioClient({ api: {} });
  assert.equal(typeof c.setPlaybackMode, 'function');
  assert.equal(typeof c.dropPending, 'function');
  c.setPlaybackMode('duplex');
  assert.equal(c.playbackMode, 'duplex');
  c.pending.push({ duration: 0.04 }, { duration: 0.04 });
  c.dropPending();
  assert.equal(c.pending.length, 0);
  c.setPlaybackMode('live');
  assert.equal(c.playbackMode, 'live');
});
