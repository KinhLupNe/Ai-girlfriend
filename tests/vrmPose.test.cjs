// 10/12/2026: model VRM 0.x giơ tay lên thay vì xuôi tay. Xương chuẩn hoá của
// VRM 0.x quay ngược chiều trục X và Z so với VRM 1.0 (thư viện three-vrm-animation
// cũng lật hai trục này cho VRM 0.x), nên tư thế tự viết của Lym phải lật theo.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/vrmPose.js');

test('VRM 1.0: góc xoay giữ nguyên', async () => {
  const { poseRotation } = await load();
  assert.deepEqual(poseRotation(0.06, 0.08, -1.18, '1'), [0.06, 0.08, -1.18]);
});

test('VRM 0.x: lật trục X và Z, giữ Y, để tay hạ xuống chứ không giơ lên', async () => {
  const { poseRotation } = await load();
  assert.deepEqual(poseRotation(0.06, 0.08, -1.18, '0'), [-0.06, 0.08, 1.18]);
});

test('không rõ bản VRM thì coi như 1.0', async () => {
  const { poseRotation } = await load();
  assert.deepEqual(poseRotation(0.1, 0.2, 0.3, undefined), [0.1, 0.2, 0.3]);
});

test('đọc bản VRM từ model đã nạp', async () => {
  const { vrmMetaVersion } = await load();
  assert.equal(vrmMetaVersion({ meta: { metaVersion: '0' } }), '0');
  assert.equal(vrmMetaVersion({ meta: { metaVersion: '1' } }), '1');
  assert.equal(vrmMetaVersion(null), '1');
});
