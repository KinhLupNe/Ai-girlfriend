// Sửa lag Duplex (18/12/2026): chụp màn hình ở tiến trình chính chặn app ~0,5 s mỗi
// lần. Giờ giao diện cắt khung từ luồng video và chỉ gửi khi màn hình đổi.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../src/vision/screenStream.js');

const rgba = (n, v) => Uint8ClampedArray.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 255 : v));

test('độ khác ảnh nhỏ: giống nhau 0%, khác hết 100%, đổi một phần thì theo tỉ lệ', async () => {
  const { grayDiffPercent } = await load();
  assert.equal(grayDiffPercent(rgba(100, 50), rgba(100, 50)), 0);
  assert.equal(grayDiffPercent(rgba(100, 0), rgba(100, 255)), 100);
  const half = rgba(100, 50);
  for (let i = 0; i < 50 * 4; i += 4) half[i] = half[i + 1] = half[i + 2] = 200;
  assert.equal(grayDiffPercent(rgba(100, 50), half), 50);
  assert.equal(grayDiffPercent(null, rgba(4, 1)), 100, 'chưa có khung trước thì coi như đổi hết');
  assert.equal(grayDiffPercent(rgba(100, 50), rgba(100, 60)), 0, 'nhiễu nhỏ không tính');
});

test('liếc màn hình (18/12): khung đầu luôn gửi; tự liếc chỉ khi đổi lớn (từ 30%) và cách lần trước ít nhất 75 giây', async () => {
  const { shouldSendFrame, AMBIENT_MIN_DIFF, AMBIENT_GAP_MS } = await load();
  assert.equal(AMBIENT_MIN_DIFF, 30);
  assert.equal(AMBIENT_GAP_MS, 75000);
  assert.equal(shouldSendFrame({ diff: 0, lastSentAt: null, now: 0 }), true);
  assert.equal(shouldSendFrame({ diff: 25, lastSentAt: 0, now: 200000 }), false, 'đi vài bước trong game không tính');
  assert.equal(shouldSendFrame({ diff: 80, lastSentAt: 0, now: 30000 }), false, 'đổi lớn nhưng chưa đủ 75 giây');
  assert.equal(shouldSendFrame({ diff: 35, lastSentAt: 0, now: 75000 }), true);
  assert.equal(shouldSendFrame({ diff: 0, lastSentAt: 0, now: 600000 }), false, 'không còn khung nhắc lại định kỳ');
});

test('liếc khi anh nói: gửi ngay khung mới nhất, nhưng không quá 1 lần mỗi 3 giây', async () => {
  const { shouldGlance, GLANCE_GAP_MS } = await load();
  assert.equal(GLANCE_GAP_MS, 3000);
  assert.equal(shouldGlance({ lastGlanceAt: null, now: 0 }), true);
  assert.equal(shouldGlance({ lastGlanceAt: 0, now: 2000 }), false);
  assert.equal(shouldGlance({ lastGlanceAt: 0, now: 3000 }), true);
});

test('cỡ khung gửi: cạnh dài tối đa 1280, giữ tỉ lệ, không phóng to', async () => {
  const { fitWithin } = await load();
  assert.deepEqual(fitWithin(1920, 1080, 1280), { width: 1280, height: 720 });
  assert.deepEqual(fitWithin(1080, 1920, 1280), { width: 720, height: 1280 });
  assert.deepEqual(fitWithin(800, 600, 1280), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(0, 0, 1280), { width: 0, height: 0 });
});
