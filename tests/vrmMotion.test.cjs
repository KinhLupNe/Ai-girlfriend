// 2.3j: chuyển động nhân vật tự nhiên (theo AIRI, ChatVRM, Amica). Hàm thuần, không cần three.js.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/vrmMotion.js');
const DEG = Math.PI / 180;

test('miệng: không vượt trần 0,5, có cảm xúc thì trần 0,3, âm nhỏ coi như im', async () => {
  const m = await load();
  assert.equal(m.MOUTH_CAP, 0.5);
  for (let lv = 0; lv <= 1.0001; lv += 0.05) {
    assert.ok(m.mouthTarget(lv, false) <= 0.5 + 1e-9);
    assert.ok(m.mouthTarget(lv, true) <= 0.3 + 1e-9);
  }
  assert.equal(m.mouthTarget(0.05, false), 0);
  assert.ok(m.mouthTarget(1, false) > 0.45);
  assert.ok(m.mouthTarget(0.5, false) < m.mouthTarget(0.9, false));
});

test('miệng: mở nhanh hơn khép, và giữ một chút trước khi khép', async () => {
  const m = await load();
  let s = m.createMouthState();
  s = m.stepMouth(s, 0.5, 0.05, 0);
  const opened = s.value;
  assert.ok(opened > 0.3, `mở sau 50 ms: ${opened}`);
  // Câu ngắt 0,1 s: vẫn giữ độ mở (chưa quá thời gian giữ).
  let t = 0.05;
  s = m.stepMouth(s, 0, 0.1, (t += 0.1));
  assert.ok(s.value > opened * 0.9, 'chưa khép khi mới im 0,1 s');
  // Im lâu: khép dần, chậm hơn lúc mở.
  const closeSteps = [];
  for (let i = 0; i < 5; i++) {
    s = m.stepMouth(s, 0, 0.05, (t += 0.05));
    closeSteps.push(s.value);
  }
  assert.ok(closeSteps[4] < 0.1);
  const dropFirst = opened - closeSteps[1];
  assert.ok(dropFirst < opened, 'có khép');
  assert.ok(m.MOUTH_RISE_RATE > m.MOUTH_FALL_RATE);
});

test('chớp mắt: cách nhau 2–6 giây, mỗi lần 0,15 giây, hình sin 0→1→0', async () => {
  const m = await load();
  assert.equal(m.nextBlinkDelay(0), 2);
  assert.equal(m.nextBlinkDelay(1), 6);
  assert.equal(m.BLINK_DURATION, 0.15);
  assert.equal(m.blinkValue(0), 0);
  assert.ok(Math.abs(m.blinkValue(0.5) - 1) < 1e-9);
  assert.ok(m.blinkValue(1) < 1e-9);
});

test('chớp mắt: không chớp khi nét mặt đang làm mắt nhắm hoặc mở to', async () => {
  const m = await load();
  assert.equal(m.blinkSuppressed({ happy: 0.7 }), true);
  assert.equal(m.blinkSuppressed({ relaxed: 0.5 }), true);
  assert.equal(m.blinkSuppressed({ surprised: 0.4 }), true);
  assert.equal(m.blinkSuppressed({ happy: 0.1, relaxed: 0.1 }), false);
  assert.equal(m.blinkSuppressed({ sad: 0.65 }), false);
});

test('hướng nhìn: góc luôn trong giới hạn, đầu gánh 40%, mắt phần còn lại', async () => {
  const m = await load();
  for (const [x, y] of [[1, 1], [-1, -1], [5, -9], [0, 0]]) {
    const a = m.lookAngles(x, y);
    assert.ok(Math.abs(a.yaw) <= m.LOOK_MAX_YAW + 1e-9);
    assert.ok(Math.abs(a.pitch) <= m.LOOK_MAX_PITCH + 1e-9);
  }
  assert.ok(Math.abs(m.LOOK_MAX_YAW - 20 * DEG) < 1e-9);
  assert.ok(Math.abs(m.LOOK_MAX_PITCH - 12 * DEG) < 1e-9);
  assert.equal(m.HEAD_SHARE, 0.4);
});

test('hướng nhìn: chuột đứng yên lâu thì về nhìn camera', async () => {
  const m = await load();
  assert.deepEqual(m.lookGoal({ x: 0.8, y: -0.5 }, 1.0, true), m.lookAngles(0.8, -0.5));
  assert.deepEqual(m.lookGoal({ x: 0.8, y: -0.5 }, m.LOOK_IDLE_RETURN_S + 0.1, true), { yaw: 0, pitch: 0 });
  assert.deepEqual(m.lookGoal({ x: 0.8, y: -0.5 }, 0, false), { yaw: 0, pitch: 0 });
});

test('liếc mắt: lệch tối đa ±5° ngang, ±3° dọc, chờ 0,8–4 giây', async () => {
  const m = await load();
  for (const r of [[0, 0, 0], [1, 1, 1], [0.5, 0.2, 0.9]]) {
    const s = m.nextSaccade(r[0], r[1], r[2]);
    assert.ok(Math.abs(s.yaw) <= 5 * DEG + 1e-9);
    assert.ok(Math.abs(s.pitch) <= 3 * DEG + 1e-9);
    assert.ok(s.wait >= 0.8 && s.wait <= 4);
  }
});

test('cảm xúc: mỗi cảm xúc tổng ≤ 0,8, không pha vui với ngạc nhiên, lạ thì về bình thường', async () => {
  const m = await load();
  for (const [name, w] of Object.entries(m.EMOTION_WEIGHTS)) {
    const total = Object.values(w).reduce((a, b) => a + b, 0);
    assert.ok(total <= 0.8 + 1e-9, `${name}: ${total}`);
    assert.ok(!(w.happy && w.surprised), name);
  }
  assert.deepEqual(m.emotionWeights('khong-co'), {});
  assert.equal(m.EMOTION_HOLD_S, 4);
});

test('cảm xúc: chuyển mượt (khoảng 0,4 giây đạt gần hết)', async () => {
  const m = await load();
  assert.ok(m.easeToward(0, 1, 0.05) < 0.5);
  assert.ok(m.easeToward(0, 1, 0.45) > 0.9);
});

test('nét mặt nền theo tâm trạng bị giới hạn 0,15 mỗi nét', async () => {
  const m = await load();
  assert.deepEqual(m.scaleBaseline({ happy: 0.22, relaxed: 0.14, sad: 0.4 }), { happy: 0.15, relaxed: 0.14, sad: 0.15 });
  assert.deepEqual(m.scaleBaseline(null), {});
});

test('cử chỉ đầu: chỉ xoay đầu, nhỏ, về 0 ở đầu và cuối; vẫy tay, nhún đổi sang cử chỉ đầu', async () => {
  const m = await load();
  for (const kind of ['nod', 'tilt', 'sassy_shake']) {
    for (const p of [0, 1]) {
      const o = m.gestureHeadOffset(kind, p);
      assert.ok(Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) < 1e-9, `${kind} ${p}`);
    }
    for (let p = 0; p <= 1; p += 0.05) {
      const o = m.gestureHeadOffset(kind, p);
      assert.ok(Math.abs(o.x) <= 0.25 && Math.abs(o.y) <= 0.25 && Math.abs(o.z) <= 0.25);
    }
  }
  assert.equal(m.normalizeGesture('wave'), 'nod');
  assert.equal(m.normalizeGesture('bounce'), 'tilt');
  assert.equal(m.normalizeGesture('la'), 'nod');
});

test('tư thế dự phòng: cẳng tay gập ra trước (không bẻ ngược), không gập ngang', async () => {
  const m = await load();
  const pose = m.fallbackArmPose(0);
  // Quy ước VRM 1.0 (mặt nhìn +Z, tay trái nằm theo +X): quay quanh Y âm thì cẳng tay trái
  // đi về +Z (ra trước); tay phải ngược dấu. VRM 0.x: poseRotation giữ nguyên dấu trục Y.
  assert.ok(pose.leftLowerArm[1] < 0, 'cẳng tay trái gập ra trước');
  assert.ok(pose.rightLowerArm[1] > 0, 'cẳng tay phải gập ra trước');
  assert.ok(Math.abs(pose.leftLowerArm[2]) <= 0.1 && Math.abs(pose.rightLowerArm[2]) <= 0.1);
  assert.ok(pose.leftUpperArm[2] < -1 && pose.rightUpperArm[2] > 1, 'tay buông xuống');
});

test('neo hông: chỉ dời ngang và trước sau về chỗ model đứng; độ cao giữ nguyên (thư viện đã quy đổi)', async () => {
  const m = await load();
  // Động tác bắt đầu lệch ngang 0,15 và đang ngồi xổm (hông thấp 0,5), rồi đứng lên 0,9.
  const values = [-0.15, 0.5, 0.02, -0.1, 0.9, 0.05];
  const out = m.reanchorPositionValues(values, { x: 0, y: 0.9, z: 0 });
  assert.ok(Math.abs(out[0]) < 1e-9 && Math.abs(out[2]) < 1e-9, 'khung đầu về đúng chỗ model đứng');
  assert.ok(Math.abs(out[1] - 0.5) < 1e-9, 'đang ngồi thì vẫn thấp, không bị nhấc lên giữa khung');
  assert.ok(Math.abs(out[4] - 0.9) < 1e-9, 'đứng lên thì đúng chiều cao hông model, không vượt khỏi khung');
  assert.ok(Math.abs(out[3] - 0.05) < 1e-9);
  assert.ok(Math.abs(out[5] - 0.03) < 1e-9);
});

test('rà soát: mô tả công cụ cử chỉ không còn hứa vẫy tay hay nhún người', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'electron', 'services', 'toolRegistry.cjs'), 'utf-8');
  assert.equal(/vẫy tay|nhún người/.test(src), false);
});

test('nhìn quanh khi rảnh: hay quay về nhìn anh, còn lại nhìn điểm ngẫu nhiên trong giới hạn, chờ 0,8–4,8 giây', async () => {
  const m = await load();
  assert.deepEqual({ yaw: m.nextGlance(0, 0.9, 0.9, 0).yaw, pitch: m.nextGlance(0, 0.9, 0.9, 0).pitch }, { yaw: 0, pitch: 0 });
  for (const r of [[0.9, 0, 0, 0], [0.9, 1, 1, 1], [0.6, 0.3, 0.7, 0.5]]) {
    const g = m.nextGlance(...r);
    assert.ok(Math.abs(g.yaw) <= m.LOOK_MAX_YAW + 1e-9);
    assert.ok(Math.abs(g.pitch) <= m.LOOK_MAX_PITCH * 0.6 + 1e-9);
    assert.ok(g.wait >= 0.8 && g.wait <= 4.8);
  }
});

test('hướng nhìn: chuột vừa động thì theo chuột; đứng yên thì nhìn quanh; đang nói chuyện thì nhìn anh', async () => {
  const m = await load();
  const glance = { yaw: 0.2, pitch: -0.1 };
  assert.deepEqual(m.lookGoal({ x: 0.5, y: 0 }, 1, true, { glance }), m.lookAngles(0.5, 0));
  assert.deepEqual(m.lookGoal({ x: 0.5, y: 0 }, 10, true, { glance }), glance);
  assert.deepEqual(m.lookGoal({ x: 0.5, y: 0 }, 10, true, { glance, talking: true }), { yaw: 0, pitch: 0 });
  // Tắt "nhìn theo chuột": không theo chuột nhưng vẫn nhìn quanh.
  assert.deepEqual(m.lookGoal({ x: 0.5, y: 0 }, 1, false, { glance }), glance);
});

test('đầu cử động nhẹ: luôn trong giới hạn, mượt (không giật), lúc nói mạnh hơn lúc im', async () => {
  const m = await load();
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const run = (talk) => {
    let st = m.createMicroMotion();
    let prev = null;
    let maxStep = 0;
    let sumAbs = 0;
    for (let i = 0; i < 900; i++) {
      st = m.stepMicroMotion(st, 1 / 30, talk, rand);
      const o = m.microOffset(st);
      for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(o[k]) <= m.MICRO_MAX + 1e-9, `${k} ${o[k]}`);
      if (prev) maxStep = Math.max(maxStep, Math.abs(o.x - prev.x), Math.abs(o.y - prev.y), Math.abs(o.z - prev.z));
      if (i > 120) sumAbs += Math.abs(o.x) + Math.abs(o.y);
      prev = o;
    }
    return { maxStep, sumAbs };
  };
  const quiet = run(false);
  const talking = run(true);
  assert.ok(quiet.maxStep < 0.01, `bước lúc im ${quiet.maxStep}`);
  assert.ok(talking.maxStep < 0.02, `bước lúc nói ${talking.maxStep}`);
  assert.ok(talking.sumAbs > quiet.sumAbs * 1.5, 'lúc nói cử động nhiều hơn');
});

test('độ "đang nói": lên nhanh (khoảng 0,15 s), xuống chậm (khoảng 0,9 s)', async () => {
  const m = await load();
  let st = m.createMicroMotion();
  st = m.stepMicroMotion(st, 0.15, true, () => 0.5);
  assert.ok(st.energy > 0.55, `lên ${st.energy}`);
  st = m.stepMicroMotion(st, 2, true, () => 0.5);
  st = m.stepMicroMotion(st, 0.15, false, () => 0.5);
  assert.ok(st.energy > 0.75, `xuống chậm ${st.energy}`);
});

test('dáng lắng nghe: anh đang nói thì Lym nhìn anh, đầu hơi nghiêng và cúi nhẹ, có giới hạn', async () => {
  const m = await load();
  const glance = { yaw: 0.3, pitch: 0.1 };
  assert.deepEqual(m.lookGoal({ x: 0, y: 0 }, 10, true, { glance, listening: true }), { yaw: 0, pitch: 0 });
  assert.deepEqual(m.listenOffset(0), { x: 0, y: 0, z: 0 });
  const full = m.listenOffset(1);
  assert.ok(full.z > 0.04 && full.z <= 0.1, `nghiêng ${full.z}`);
  assert.ok(full.x > 0 && full.x <= 0.06, `cúi ${full.x}`);
  const half = m.listenOffset(0.5);
  assert.ok(half.z < full.z && half.z > 0);
});

test('dáng đứng chờ giữ đầu thẳng: thêm rãnh xoay đứng yên cho xương mà file không điều khiển', async () => {
  const m = await load();
  const out = m.restHoldTracks(['Neck.quaternion', 'Hips.position'], ['Neck', 'Head'], 2.5);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'Head.quaternion');
  assert.deepEqual(out[0].times, [0, 2.5]);
  assert.deepEqual(out[0].values, [0, 0, 0, 1, 0, 0, 0, 1]);
  assert.deepEqual(m.restHoldTracks(['Head.quaternion', 'Neck.quaternion'], ['Neck', 'Head'], 2), []);
  assert.deepEqual(m.restHoldTracks([], [null, 'Head'], 0)[0].times, [0, 1]);
});

test('đầu không ngoẹo dần: nhiều động tác liên tiếp xong thì đầu về thẳng (three.js thật)', async () => {
  const THREE = await import('three');
  const m = await load();
  const root = new THREE.Object3D();
  const head = new THREE.Object3D();
  head.name = 'Head';
  root.add(head);
  const mixer = new THREE.AnimationMixer(root);
  const turned = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.5, 0.2));
  const motion = new THREE.AnimationClip('m', 1, [
    new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 1], [0, 0, 0, 1, ...turned.toArray()])
  ]);
  // File đứng chờ không có rãnh đầu; thêm rãnh giữ đầu thẳng như vrmStage làm.
  const extra = m.restHoldTracks([], ['Head'], 2).map((t) => new THREE.QuaternionKeyframeTrack(t.name, t.times, t.values));
  const idle = mixer.clipAction(new THREE.AnimationClip('idle', 2, extra));
  idle.setLoop(THREE.LoopRepeat, Infinity).play();
  for (let k = 0; k < 5; k++) {
    // Đầu đang liếc lúc bắt đầu động tác (lớp cử chỉ đầu cộng sau hoạt họa).
    head.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3, 0.15)));
    const a = mixer.clipAction(motion);
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.crossFadeFrom(idle, 0.3, false);
    a.play();
    for (let i = 0; i < 40; i++) mixer.update(1 / 30);
    idle.enabled = true;
    idle.reset().play();
    a.crossFadeTo(idle, 0.3, false);
    for (let i = 0; i < 30; i++) mixer.update(1 / 30);
    a.stop();
    mixer.update(1 / 30);
  }
  assert.ok(head.quaternion.angleTo(new THREE.Quaternion()) < 1e-3, `đầu lệch ${head.quaternion.angleTo(new THREE.Quaternion())} rad`);
});
