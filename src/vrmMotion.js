// 2.3j (18/12/2026): các con số cho nhân vật cử động tự nhiên, rút từ AIRI (moeru-ai/airi),
// ChatVRM (pixiv) và Amica (semperai). Hàm thuần, không cần three.js, để test được.
// Thân và tay lấy từ file hoạt họa idle_loop.vrma; ở đây chỉ còn mặt, mắt, miệng, đầu.

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

// ---- Miệng ----
// Các app kia giữ miệng dưới khoảng 0,5 (AIRI ~0,49, ChatVRM 0,5; có cảm xúc thì thấp hơn).
export const MOUTH_CAP = 0.5;
export const MOUTH_CAP_EMOTION = 0.3;
// Mở nhanh, khép chậm hơn (AIRI: 50 và 30 mỗi giây), giữ 0,16 giây trước khi khép.
export const MOUTH_RISE_RATE = 50;
export const MOUTH_FALL_RATE = 30;
export const MOUTH_HOLD_S = 0.16;
// Dưới ngưỡng này là im (tiếng thở, đuôi câu).
const MOUTH_SILENCE = 0.08;

// level: độ to 0..1 do bộ phát tiếng tính. Đường cong chữ S kiểu ChatVRM rồi nhân trần.
export function mouthTarget(level, emotionActive = false) {
  const lv = Number(level) || 0;
  if (lv < MOUTH_SILENCE) return 0;
  const s = 1 / (1 + Math.exp(-9 * (lv - 0.45)));
  return s * (emotionActive ? MOUTH_CAP_EMOTION : MOUTH_CAP);
}

export function createMouthState() {
  return { value: 0, held: 0, lastActive: -Infinity };
}

export function stepMouth(state, target, dt, now) {
  const next = { ...state };
  let goal = target;
  if (target > 0) {
    next.held = target;
    next.lastActive = now;
  } else if (now - state.lastActive < MOUTH_HOLD_S) {
    goal = state.held;
  }
  const rate = goal > state.value ? MOUTH_RISE_RATE : MOUTH_FALL_RATE;
  next.value = smooth(state.value, goal, rate, dt);
  if (next.value < 0.01) next.value = 0;
  return next;
}

// ---- Chớp mắt ----
export const BLINK_DURATION = 0.15;

export function nextBlinkDelay(rand = Math.random()) {
  return 2 + clamp(rand, 0, 1) * 4;
}

// progress 0..1 trong một lần chớp.
export function blinkValue(progress) {
  if (progress <= 0 || progress >= 1) return 0;
  return Math.sin(progress * Math.PI);
}

// Nét mặt đang làm mắt nhắm (cười, thư giãn) hay mở to (ngạc nhiên): không chớp chồng lên.
export function blinkSuppressed(weights = {}) {
  return (weights.happy || 0) > 0.3 || (weights.relaxed || 0) > 0.3 || (weights.surprised || 0) > 0.3;
}

// ---- Hướng nhìn ----
export const LOOK_MAX_YAW = 20 * DEG;
export const LOOK_MAX_PITCH = 12 * DEG;
// Đầu quay 40% góc, mắt lo phần còn lại (ChatVRM).
export const HEAD_SHARE = 0.4;
// Chuột đứng yên lâu thì về nhìn camera (nhìn anh).
export const LOOK_IDLE_RETURN_S = 3;
export const LOOK_RATE = 4;

// nx, ny: vị trí chuột -1..1 (ny dương là chuột ở dưới).
export function lookAngles(nx, ny) {
  return {
    yaw: clamp(Number(nx) || 0, -1, 1) * LOOK_MAX_YAW,
    pitch: clamp(Number(ny) || 0, -1, 1) * LOOK_MAX_PITCH
  };
}

// Chuột vừa động: theo chuột. Đứng yên quá 3 giây: nhìn quanh (glance), trừ lúc đang nói
// chuyện thì nhìn anh (camera). Tắt "nhìn theo chuột": luôn nhìn anh.
export function lookGoal(cursor, secondsSinceMove, enabled, { glance = null, talking = false, listening = false } = {}) {
  // Anh đang nói với Lym: Lym nhìn anh (anh chốt 18/12).
  if (listening) return { yaw: 0, pitch: 0 };
  // enabled: công tắc "nhìn theo chuột". Tắt thì không theo chuột, nhưng vẫn nhìn quanh.
  if (enabled && secondsSinceMove <= LOOK_IDLE_RETURN_S) return lookAngles(cursor?.x, cursor?.y);
  if (talking || !glance) return { yaw: 0, pitch: 0 };
  return { yaw: glance.yaw, pitch: glance.pitch };
}

// Nhìn quanh lúc rảnh (theo Live2D của AIRI: điểm nhìn ngẫu nhiên mỗi 0,8–4,8 giây, đầu
// theo một phần). Gần nửa số lần quay về nhìn anh, để không như đang lơ đễnh.
export function nextGlance(r1 = Math.random(), r2 = Math.random(), r3 = Math.random(), r4 = Math.random()) {
  const wait = 0.8 + clamp(r4, 0, 1) * 4;
  if (clamp(r1, 0, 1) < 0.45) return { yaw: 0, pitch: 0, wait };
  return {
    yaw: (clamp(r2, 0, 1) * 2 - 1) * LOOK_MAX_YAW,
    pitch: (clamp(r3, 0, 1) * 2 - 1) * LOOK_MAX_PITCH * 0.6,
    wait
  };
}

export function stepLook(current, goal, dt) {
  return {
    yaw: smooth(current.yaw, goal.yaw, LOOK_RATE, dt),
    pitch: smooth(current.pitch, goal.pitch, LOOK_RATE, dt)
  };
}

// Liếc nhẹ: lệch ±5° ngang, ±3° dọc, rồi chờ 0,8–4 giây.
export function nextSaccade(r1 = Math.random(), r2 = Math.random(), r3 = Math.random()) {
  return {
    yaw: (clamp(r1, 0, 1) * 2 - 1) * 5 * DEG,
    pitch: (clamp(r2, 0, 1) * 2 - 1) * 3 * DEG,
    wait: 0.8 + clamp(r3, 0, 1) * 3.2
  };
}

// ---- Đầu cử động nhẹ (bản rút gọn ý MAGIC của AIRI) ----
// Điểm đích ngẫu nhiên đổi liên tục, đầu đi tới bằng lò xo tắt dần nên mượt, không lặp.
// Lúc nói: nhịp nhanh hơn, biên độ lớn hơn (gật, nghiêng theo câu); lúc im: rất nhẹ.
export const MICRO_MAX = 0.1;
const MICRO_AMP = {
  idle: { x: 0.02, y: 0.025, z: 0.015 },
  talk: { x: 0.07, y: 0.05, z: 0.04 }
};
const lerp = (a, b, t) => a + (b - a) * t;

export function createMicroMotion() {
  const zero = () => ({ x: 0, y: 0, z: 0 });
  return { energy: 0, cur: zero(), vel: zero(), target: zero(), t: 0, nextAt: 0 };
}

// talking: Lym đang phát tiếng. Độ "đang nói" lên trong khoảng 0,15 giây, xuống khoảng 0,9 giây.
export function stepMicroMotion(state, dt, talking, rand = Math.random) {
  const st = { ...state, cur: { ...state.cur }, vel: { ...state.vel }, target: { ...state.target } };
  const rate = talking ? 1 / 0.15 : 1 / 0.9;
  st.energy += ((talking ? 1 : 0) - st.energy) * (1 - Math.exp(-rate * dt));
  st.t += dt;
  if (st.t >= st.nextAt) {
    for (const k of ['x', 'y', 'z']) {
      const amp = lerp(MICRO_AMP.idle[k], MICRO_AMP.talk[k], st.energy);
      st.target[k] = (rand() * 2 - 1) * amp;
    }
    st.nextAt = st.t + lerp(1.2 + rand() * 1.2, 0.35 + rand() * 0.45, st.energy);
  }
  const omega = lerp(3, 7, st.energy);
  // Chia nhỏ bước để lò xo không vọt khi khung hình chậm.
  let left = Math.max(0, dt);
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 60);
    for (const k of ['x', 'y', 'z']) {
      st.vel[k] += (omega * omega * (st.target[k] - st.cur[k]) - 2 * omega * st.vel[k]) * h;
      st.cur[k] = clamp(st.cur[k] + st.vel[k] * h, -MICRO_MAX, MICRO_MAX);
    }
    left -= h;
  }
  return st;
}

export function microOffset(state) {
  return {
    x: clamp(state.cur.x, -MICRO_MAX, MICRO_MAX),
    y: clamp(state.cur.y, -MICRO_MAX, MICRO_MAX),
    z: clamp(state.cur.z, -MICRO_MAX, MICRO_MAX)
  };
}

// ---- Dáng lắng nghe (anh chốt 18/12): anh nói thì Lym dừng động tác, nhìn anh, đầu hơi
// nghiêng và cúi nhẹ về phía anh. f: 0..1, tăng giảm mượt ở vrmStage.
export function listenOffset(f) {
  const k = clamp(Number(f) || 0, 0, 1);
  return { x: 0.035 * k, y: 0, z: 0.07 * k };
}

// ---- Cảm xúc ----
// Mỗi cảm xúc một nét chính, mức 0,6–0,75 (AIRI hạ còn 0,7–0,8 vì "cười quá đà").
// Không pha vui với ngạc nhiên: một bên nhắm mắt, một bên mở to.
export const EMOTION_WEIGHTS = {
  neutral: {},
  happy: { happy: 0.7 },
  excited: { happy: 0.75 },
  sad: { sad: 0.65 },
  angry: { angry: 0.6 },
  shy: { relaxed: 0.5, happy: 0.25 },
  teasing: { happy: 0.45, relaxed: 0.2 },
  tsundere: { angry: 0.3, relaxed: 0.2 },
  surprised: { surprised: 0.6 }
};
export const EMOTION_HOLD_S = 4;
const EMOTION_RATE = 7; // khoảng 0,4 giây là gần tới đích

export function emotionWeights(name) {
  return EMOTION_WEIGHTS[name] ? { ...EMOTION_WEIGHTS[name] } : {};
}

export function easeToward(current, target, dt) {
  return smooth(current, target, EMOTION_RATE, dt);
}

// Nét mặt nền theo tâm trạng: chỉ thoáng qua, tối đa 0,15 mỗi nét.
export function scaleBaseline(weights, max = 0.15) {
  const out = {};
  if (!weights || typeof weights !== 'object') return out;
  for (const [k, v] of Object.entries(weights)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) out[k] = Math.min(max, n);
  }
  return out;
}

// ---- Cử chỉ đầu ----
// Chỉ còn cử chỉ bằng đầu, chồng lên file hoạt họa. Vẫy tay và nhún tự viết đã bỏ (làm gãy tay).
const HEAD_GESTURES = ['nod', 'tilt', 'sassy_shake'];
const GESTURE_ALIASES = { wave: 'nod', bounce: 'tilt' };

export function normalizeGesture(kind) {
  if (HEAD_GESTURES.includes(kind)) return kind;
  return GESTURE_ALIASES[kind] || 'nod';
}

// Độ lệch xoay đầu (radian, quy ước VRM 1.0) tại progress 0..1; về 0 ở hai đầu.
export function gestureHeadOffset(kind, progress) {
  const p = clamp(Number(progress) || 0, 0, 1);
  const env = Math.sin(p * Math.PI);
  switch (normalizeGesture(kind)) {
    case 'nod':
      return { x: Math.sin(p * Math.PI * 4) * 0.12 * env, y: 0, z: 0 };
    case 'tilt':
      return { x: 0, y: 0.06 * env, z: 0.18 * env };
    case 'sassy_shake':
      return { x: 0, y: Math.sin(p * Math.PI * 4) * 0.16 * env, z: 0 };
    default:
      return { x: 0, y: 0, z: 0 };
  }
}

// ---- Tư thế dự phòng (khi không nạp được file hoạt họa) ----
// Quy ước VRM 1.0: mặt nhìn +Z, tay trái theo +X. Quay quanh Z âm thì tay trái buông xuống;
// quay quanh Y âm thì cẳng tay trái gập ra trước. Trước 18/12 dấu Y bị ngược nên khuỷu tay bẻ ra sau.
export function fallbackArmPose(breath = 0) {
  const b = Number(breath) || 0;
  return {
    leftUpperArm: [0.05, 0, -1.2 + b * 0.02],
    leftLowerArm: [0, -0.28, 0],
    rightUpperArm: [0.05, 0, 1.2 - b * 0.02],
    rightLowerArm: [0, 0.28, 0]
  };
}

// ---- File hoạt họa ----
// Neo hông của clip vào chỗ model đứng, tránh nhân vật trôi sang ngang khi file quay lệch tâm.
// Chỉ dời ngang (x) và trước sau (z) theo khung đầu, như AIRI. KHÔNG dời độ cao: thư viện đã quy
// độ cao hông của clip về đúng model, và nhiều động tác bắt đầu lúc đang ngồi (chào của VRoid).
// Trước 18/12 dời cả độ cao theo khung đầu, nên động tác bắt đầu ngồi xổm bị nhấc lên giữa
// khung, đứng dậy thì đầu vượt khỏi khung.
export function reanchorPositionValues(values, rest) {
  const out = Array.from(values);
  if (out.length < 3 || !rest) return out;
  const dx = rest.x - out[0];
  const dz = rest.z - out[2];
  for (let i = 0; i + 2 < out.length; i += 3) {
    out[i] += dx;
    out[i + 2] += dz;
  }
  return out;
}

// 19/12: file đứng chờ (idle_loop.vrma) không có rãnh xoay đầu. Không có hoạt họa nào giữ đầu
// thì đầu kẹt ở góc cuối động tác trước, và three.js trả đầu về "tư thế gốc" ghi lúc động tác
// bắt đầu (có cả góc liếc), lâu dần đầu ngoẹo. Thêm rãnh đứng yên ở tư thế thẳng (chuẩn hoá:
// quaternion đơn vị) cho xương nào file chưa điều khiển.
export function restHoldTracks(trackNames, nodeNames, duration) {
  const have = new Set(trackNames || []);
  const end = Number(duration) > 0 ? Number(duration) : 1;
  return (nodeNames || [])
    .filter((n) => n && !have.has(`${n}.quaternion`))
    .map((n) => ({ name: `${n}.quaternion`, times: [0, end], values: [0, 0, 0, 1, 0, 0, 0, 1] }));
}
