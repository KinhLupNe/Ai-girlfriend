import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { poseRotation, vrmMetaVersion } from './vrmPose.js';
import {
  BLINK_DURATION,
  EMOTION_HOLD_S,
  HEAD_SHARE,
  blinkSuppressed,
  blinkValue,
  createMicroMotion,
  createMouthState,
  easeToward,
  emotionWeights,
  fallbackArmPose,
  gestureHeadOffset,
  lookGoal,
  microOffset,
  mouthTarget,
  nextBlinkDelay,
  nextGlance,
  listenOffset,
  nextSaccade,
  normalizeGesture,
  reanchorPositionValues,
  restHoldTracks,
  scaleBaseline,
  stepLook,
  stepMicroMotion,
  stepMouth
} from './vrmMotion.js';

// 2.3j: thân và tay theo file hoạt họa idle_loop.vrma (như AIRI, ChatVRM, Amica);
// code chỉ lo mặt, mắt, miệng và cử chỉ đầu. Con số nằm ở vrmMotion.js.
const EXPRESSION_KEYS = ['happy', 'angry', 'sad', 'relaxed', 'surprised'];
const IDLE_FADE_S = 0.5;

export class VrmStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.05, 100);
    this.camera.position.set(0, 1.32, 1.85);
    this.camera.lookAt(0, 1.24, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);

    // Anime-friendly lighting
    const ambient = new THREE.AmbientLight(0xffffff, 1.25);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff4f8, 1.45);
    keyLight.position.set(1.2, 2.2, 2.4);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc4b5fd, 0.75);
    rimLight.position.set(-1.6, 1.6, -1.4);
    this.scene.add(rimLight);

    this.loader = new GLTFLoader();
    this.loader.register((parser) => new VRMLoaderPlugin(parser));
    this.loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

    this.currentVrm = null;
    this.mixer = null;
    this.activeAction = null;
    this.vrmaOverrideActive = false;
    // Hoạt họa đứng chờ dùng chung cho mọi model (nạp một lần), và action của model hiện tại.
    this.idleVrmAnimation = null;
    this.idleAction = null;
    // 2.3k: clip động tác đã dựng cho model hiện tại, và cờ tắt đầu quay theo chuột.
    this._motionClips = new Map();
    this.motionLookOff = false;
    // Đầu chuyển mượt giữa "theo chuột" và "không theo" (rà soát 2.3k: không giật đầu).
    this._lookShareFactor = 1;

    this.modelPivot = new THREE.Group();
    this.modelPivot.rotation.order = 'YXZ';
    this.scene.add(this.modelPivot);

    this.baseCamera = { focusY: 1.24, dist: 1.85 };
    this.transform = { zoom: 1.0, rotY: 0, rotX: 0, offsetX: 0, offsetY: 0 };

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this._frameAccum = 0;

    // Blinking state
    this.nextBlinkAt = nextBlinkDelay();
    this.blinkProgress = -1;

    // Emotion & lip-sync state
    this.targetEmotion = 'neutral';
    this.emotionExpiry = 0;
    this.baselineWeights = {};
    this.moodEnergy = 0.55;
    this.currentExprWeights = { happy: 0, angry: 0, sad: 0, relaxed: 0, surprised: 0 };
    this.lipSyncLevel = 0;
    this.mouthState = createMouthState();

    // Head gesture & look-at state
    this.gesture = null;
    this.gestureIndex = 0;
    this.lookAtAnchor = new THREE.Object3D();
    this.lookAtAnchor.position.set(0, 1.32, 1.4);
    this.scene.add(this.lookAtAnchor);
    this.lookAtEnabled = true;
    this.cursor = { x: 0, y: 0 };
    this.lastCursorMoveAt = -Infinity;
    this.look = { yaw: 0, pitch: 0 };
    this.saccade = { yaw: 0, pitch: 0, nextAt: 1 };
    // Nhìn quanh lúc rảnh và đầu cử động nhẹ (đọc AIRI 18/12).
    this.glance = { yaw: 0, pitch: 0, nextAt: 3 };
    this.micro = createMicroMotion();
    this._lastVoiceAt = -Infinity;
    // Dáng lắng nghe khi anh đang nói hoặc đang gõ.
    this.listening = false;
    this._listenF = 0;
    this._tmpEuler = new THREE.Euler();
    this._tmpQuat = new THREE.Quaternion();

    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._animate();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  async loadVrmFromBuffer(uint8OrArrayBuffer) {
    const blob = new Blob([uint8OrArrayBuffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);

    try {
      const gltf = await this.loader.loadAsync(url);
      const vrm = gltf.userData.vrm;
      if (!vrm) {
        throw new Error('File không chứa dữ liệu VRM hợp lệ.');
      }

      if (this.currentVrm) {
        this.modelPivot.remove(this.currentVrm.scene);
        VRMUtils.deepDispose(this.currentVrm.scene);
        this.currentVrm = null;
      }

      if (this.mixer) {
        this.mixer.stopAllAction();
        this.mixer = null;
      }
      this.activeAction = null;
      this.vrmaOverrideActive = false;

      VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse((obj) => {
        obj.frustumCulled = false;
      });

      this.modelPivot.position.set(0, 0, 0);
      this.modelPivot.rotation.set(0, 0, 0);
      vrm.scene.position.set(0, 0, 0);

      this.currentVrm = vrm;
      this.modelPivot.add(vrm.scene);
      if (vrm.lookAt) {
        vrm.lookAt.target = this.lookAtAnchor;
      }
      this.mixer = new THREE.AnimationMixer(vrm.scene);
      this.idleAction = null;
      this._headBase = null;
      this._activeFinishHandler = null;
      this._motionClips = new Map();
      this.motionLookOff = false;
      this.onMotionEnd?.();
      if (this._zoomBeforeShrink !== undefined) {
        this.transform = { ...this.transform, zoom: this._zoomBeforeShrink };
        this._zoomBeforeShrink = undefined;
      }

      // Tư thế đầu tiên trước khi căn khung: theo file hoạt họa, thiếu file thì tư thế dự phòng.
      if (this._startIdle(0)) {
        this.mixer.update(0);
      } else {
        this._applyFallbackPose(0);
      }
      vrm.update(0);

      this._frameWaistUp(vrm);
      vrm.scene.position.set(0, -this.baseCamera.focusY, 0);
      this._applyCameraAndPivot();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // File .vrma anh tự nạp qua menu: chạy một lần rồi về dáng đứng chờ.
  async loadVrmaFromBuffer(uint8OrArrayBuffer) {
    return this.playMotion(uint8OrArrayBuffer);
  }

  // 2.3k: phát một động tác .vrma. opts: key (để dùng lại clip), repeat, fadeIn, fadeOut,
  // shrink (thu nhỏ nhân vật lúc chạy, ví dụ lúc nhảy). Trả về số giây động tác chạy.
  async playMotion(uint8OrArrayBuffer, opts = {}) {
    if (!this.currentVrm || !this.mixer) {
      throw new Error('Hãy nạp nhân vật VRM trước.');
    }
    const fadeIn = Number(opts.fadeIn) > 0 ? Number(opts.fadeIn) : IDLE_FADE_S;
    const fadeOut = Number(opts.fadeOut) > 0 ? Number(opts.fadeOut) : IDLE_FADE_S;
    const repeat = Math.max(1, Math.min(10, Math.round(Number(opts.repeat) || 1)));
    const vrm = this.currentVrm;

    let clip = opts.key ? this._motionClips.get(opts.key) : null;
    if (!clip) {
      if (!uint8OrArrayBuffer) throw new Error('Thiếu dữ liệu động tác.');
      const blob = new Blob([uint8OrArrayBuffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      try {
        const gltf = await this.loader.loadAsync(url);
        const vrmAnimations = gltf.userData.vrmAnimations;
        if (!vrmAnimations || vrmAnimations.length === 0) {
          throw new Error('File .vrma không chứa hoạt họa hợp lệ.');
        }
        clip = createVRMAnimationClip(vrmAnimations[0], vrm);
        this._reanchorHips(clip, vrm);
      } finally {
        URL.revokeObjectURL(url);
      }
      // Model đổi trong lúc đang đọc file: bỏ, clip này dựng cho model cũ.
      if (this.currentVrm !== vrm) return 0;
      if (opts.key) this._motionClips.set(opts.key, clip);
    }

    const mixer = this.mixer;
    const prev = this.activeAction;
    // Rà soát 2.3k: đúng động tác này đang chạy thì để nó chạy tiếp, không giật về khung đầu.
    if (prev && prev === mixer.existingAction(clip) && prev.isRunning()) return 0;
    // Động tác cũ bị thay giữa chừng: báo đã dừng (bên điều khiển đặt lại khoá cho động tác mới).
    if (prev && prev.isRunning()) this.onMotionEnd?.();
    if (this._activeFinishHandler) mixer.removeEventListener('finished', this._activeFinishHandler);
    const action = mixer.clipAction(clip);
    this.activeAction = action;
    action.reset();
    action.setLoop(repeat > 1 ? THREE.LoopRepeat : THREE.LoopOnce, repeat);
    // Giữ khung cuối để chuyển mượt về hoạt họa đứng chờ.
    action.clampWhenFinished = true;
    this.vrmaOverrideActive = true;
    // Đang làm động tác thì đầu tạm không quay theo chuột (xoay người không bị vặn cổ).
    this.motionLookOff = true;
    this._applyShrink(Number(opts.shrink) > 0 && Number(opts.shrink) < 1 ? Number(opts.shrink) : 1);
    // Rà soát 2.3j: đang chạy dở một file khác thì chuyển mượt từ file đó (không cắt ngang,
    // không để tổng trọng số hụt làm tay bật về chữ T); không thì chuyển từ dáng đứng chờ.
    const from = prev && prev !== action && prev.isRunning() ? prev : this.idleAction;
    if (from) {
      from.enabled = true;
      action.crossFadeFrom(from, fadeIn, false);
      if (from === prev) this._stopLater(prev, mixer, fadeIn);
    }

    const onFinish = (e) => {
      if (e.action !== action) return;
      mixer.removeEventListener('finished', onFinish);
      if (this._activeFinishHandler === onFinish) this._activeFinishHandler = null;
      if (this.activeAction !== action || this.mixer !== mixer) return;
      this.vrmaOverrideActive = false;
      this.activeAction = null;
      this.motionLookOff = false;
      this._applyShrink(1);
      this.onMotionEnd?.();
      // Hoạt họa đứng chờ tới trễ (lúc mở app) thì giờ mới bắt đầu.
      if (!this.idleAction && this.idleVrmAnimation) this._startIdle(0);
      if (this.idleAction) {
        this.idleAction.enabled = true;
        this.idleAction.reset().play();
        action.crossFadeTo(this.idleAction, fadeOut, false);
        this._stopLater(action, mixer, fadeOut);
      } else {
        action.stop();
      }
    };
    this._activeFinishHandler = onFinish;
    mixer.addEventListener('finished', onFinish);
    this._clearHeadLayer();
    action.play();
    return clip.duration * repeat;
  }

  hasMotionClip(key) {
    return Boolean(key && this._motionClips.has(key));
  }

  get isPlayingMotion() {
    return Boolean(this.vrmaOverrideActive);
  }

  // Thu nhỏ tạm (không lưu): factor 1 là trả lại cỡ anh đã chỉnh.
  _applyShrink(factor) {
    if (factor < 1) {
      if (this._zoomBeforeShrink === undefined) this._zoomBeforeShrink = this.transform.zoom;
      this.transform = { ...this.transform, zoom: this._zoomBeforeShrink * factor };
    } else if (this._zoomBeforeShrink !== undefined) {
      this.transform = { ...this.transform, zoom: this._zoomBeforeShrink };
      this._zoomBeforeShrink = undefined;
    } else {
      return;
    }
    this._applyCameraAndPivot();
  }

  // Dừng hẳn một action sau khi đã chuyển mượt xong, để nó không nằm mãi trong mixer.
  _stopLater(action, mixer, fadeSeconds = IDLE_FADE_S) {
    setTimeout(() => {
      if (this.mixer === mixer && this.activeAction !== action) action.stop();
    }, fadeSeconds * 1000 + 100);
  }

  // Nạp hoạt họa đứng chờ (idle_loop.vrma) một lần; model đang hiện thì chạy luôn.
  async setIdleAnimationFromBuffer(uint8OrArrayBuffer) {
    const blob = new Blob([uint8OrArrayBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    try {
      const gltf = await this.loader.loadAsync(url);
      const anim = gltf.userData.vrmAnimations?.[0];
      if (!anim) throw new Error('File hoạt họa đứng chờ không hợp lệ.');
      this.idleVrmAnimation = anim;
      // Đang chạy file .vrma của anh thì để file đó chạy xong rồi mới vào dáng đứng chờ.
      if (this.currentVrm && this.mixer && !this.idleAction && !this.vrmaOverrideActive) {
        this._startIdle(IDLE_FADE_S);
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Neo hông của clip vào tư thế gốc của model (như AIRI): khung đầu trùng hông model.
  _reanchorHips(clip, vrm) {
    const hips = vrm.humanoid?.getNormalizedBoneNode('hips');
    const restPos = vrm.humanoid?.normalizedRestPose?.hips?.position;
    if (!hips || !Array.isArray(restPos)) return;
    const track = clip.tracks.find((t) => t.name === `${hips.name}.position`);
    if (!track) return;
    const rest = { x: restPos[0], y: restPos[1], z: restPos[2] };
    track.values = Float32Array.from(reanchorPositionValues(track.values, rest));
  }

  _startIdle(fadeSeconds = 0) {
    const vrm = this.currentVrm;
    if (!this.idleVrmAnimation || !vrm || !this.mixer) return false;
    const clip = createVRMAnimationClip(this.idleVrmAnimation, vrm);
    // Neo hông của clip vào hông model, tránh nhân vật bị nhấc lên hay lún xuống (như AIRI).
    this._reanchorHips(clip, vrm);
    // 19/12: file đứng chờ không điều khiển xương đầu; thêm rãnh giữ đầu thẳng để đầu không kẹt
    // ở góc cuối động tác trước rồi ngoẹo dần.
    const nodeNames = ['neck', 'head'].map((b) => vrm.humanoid?.getNormalizedBoneNode(b)?.name);
    for (const t of restHoldTracks(clip.tracks.map((k) => k.name), nodeNames, clip.duration)) {
      clip.tracks.push(new THREE.QuaternionKeyframeTrack(t.name, t.times, t.values));
    }
    const action = this.mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.reset();
    if (fadeSeconds > 0) action.fadeIn(fadeSeconds);
    this._clearHeadLayer();
    action.play();
    this.idleAction = action;
    return true;
  }

  _frameWaistUp(vrm) {
    const headNode = vrm.humanoid?.getNormalizedBoneNode('head');
    const hipsNode = vrm.humanoid?.getNormalizedBoneNode('hips');
    const chestNode =
      vrm.humanoid?.getNormalizedBoneNode('upperChest') ||
      vrm.humanoid?.getNormalizedBoneNode('chest') ||
      hipsNode;

    if (headNode && chestNode) {
      const headPos = new THREE.Vector3();
      const chestPos = new THREE.Vector3();
      headNode.getWorldPosition(headPos);
      chestNode.getWorldPosition(chestPos);

      const box = new THREE.Box3().setFromObject(vrm.scene);
      const totalHeight = Math.max(0.8, box.max.y - box.min.y);
      const focusY = THREE.MathUtils.lerp(chestPos.y, headPos.y, 0.45);
      const dist = Math.max(1.15, totalHeight * 1.12);

      this.baseCamera = { focusY, dist };
      return;
    }

    const box = new THREE.Box3().setFromObject(vrm.scene);
    const size = box.getSize(new THREE.Vector3());
    const focusY = box.min.y + size.y * 0.72;
    const dist = Math.max(1.3, size.y * 1.12);
    this.baseCamera = { focusY, dist };
  }

  _applyCameraAndPivot() {
    const { zoom, rotY, rotX, offsetX, offsetY } = this.transform;
    this.modelPivot.position.set(offsetX, this.baseCamera.focusY + offsetY, 0);
    this.modelPivot.rotation.set(
      THREE.MathUtils.degToRad(rotX),
      THREE.MathUtils.degToRad(rotY),
      0
    );
    const dist = this.baseCamera.dist / zoom;
    this.camera.position.set(0, this.baseCamera.focusY + 0.03, dist);
    this.camera.lookAt(0, this.baseCamera.focusY - 0.02, 0);
  }

  setTransform(partial = {}) {
    // Anh tự chỉnh lúc đang thu nhỏ tạm (đang nhảy): lấy cỡ anh chỉnh, bỏ thu nhỏ.
    if (this._zoomBeforeShrink !== undefined) {
      if (partial.zoom === undefined) partial = { ...partial, zoom: this._zoomBeforeShrink };
      this._zoomBeforeShrink = undefined;
    }
    const next = { ...this.transform, ...partial };
    this.transform = {
      zoom: THREE.MathUtils.clamp(Number(next.zoom) || 1.0, 0.1, 5.0),
      rotY: THREE.MathUtils.clamp(Number(next.rotY) || 0, -360, 360),
      rotX: THREE.MathUtils.clamp(Number(next.rotX) || 0, -90, 90),
      offsetX: THREE.MathUtils.clamp(Number(next.offsetX) || 0, -3.0, 3.0),
      offsetY: THREE.MathUtils.clamp(Number(next.offsetY) || 0, -3.0, 3.0)
    };
    this._applyCameraAndPivot();
    return this.getTransform();
  }

  getTransform() {
    if (this._zoomBeforeShrink !== undefined) return { ...this.transform, zoom: this._zoomBeforeShrink };
    return { ...this.transform };
  }

  resetTransform() {
    return this.setTransform({ zoom: 1.0, rotY: 0, rotX: 0, offsetX: 0, offsetY: 0 });
  }

  setEmotion(emotion = 'neutral', holdSeconds = EMOTION_HOLD_S) {
    const known = Object.keys(emotionWeights(emotion)).length > 0 || emotion === 'neutral';
    this.targetEmotion = known ? emotion : 'neutral';
    const hold = Math.min(EMOTION_HOLD_S, Math.max(1, Number(holdSeconds) || EMOTION_HOLD_S));
    this.emotionExpiry = this.elapsed + hold;
  }

  setMoodBaseline(mood = {}) {
    this.baselineWeights = scaleBaseline(mood?.baselineWeights);
    if (mood?.energy !== undefined) {
      this.moodEnergy = THREE.MathUtils.clamp(Number(mood.energy) || 0.55, 0, 1);
    }
  }

  setLipSyncLevel(level) {
    this.lipSyncLevel = THREE.MathUtils.clamp(level || 0, 0, 1);
    if (this.lipSyncLevel > 0.05) this._lastVoiceAt = this.elapsed;
  }

  setListening(on) {
    this.listening = Boolean(on);
  }

  // Anh bắt đầu nói: dừng động tác đang làm, chuyển mượt về dáng đứng chờ.
  stopMotion(fadeSeconds = 0.4) {
    const action = this.activeAction;
    if (!action || !this.vrmaOverrideActive || !this.mixer) return false;
    const mixer = this.mixer;
    if (this._activeFinishHandler) mixer.removeEventListener('finished', this._activeFinishHandler);
    this._activeFinishHandler = null;
    this.vrmaOverrideActive = false;
    this.activeAction = null;
    this.motionLookOff = false;
    this._applyShrink(1);
    this.onMotionEnd?.();
    if (this.idleAction) {
      this.idleAction.enabled = true;
      this._clearHeadLayer();
      this.idleAction.reset().play();
      action.crossFadeTo(this.idleAction, fadeSeconds, false);
      this._stopLater(action, mixer, fadeSeconds);
    } else {
      action.stop();
    }
    return true;
  }

  // Lym đang nói (có tiếng trong 1,5 giây gần nhất).
  get _talking() {
    return this.elapsed - this._lastVoiceAt < 1.5;
  }

  setLookAtEnabled(enabled) {
    this.lookAtEnabled = Boolean(enabled);
  }

  setLookAtTarget(nx, ny) {
    const x = THREE.MathUtils.clamp(Number(nx) || 0, -1, 1);
    const y = THREE.MathUtils.clamp(Number(ny) || 0, -1, 1);
    if (Math.abs(x - this.cursor.x) > 0.01 || Math.abs(y - this.cursor.y) > 0.01) {
      this.lastCursorMoveAt = this.elapsed;
    }
    this.cursor = { x, y };
  }

  // Mắt nhìn camera (nhìn anh), lệch theo chuột có giới hạn, liếc nhẹ; đầu gánh 40% góc.
  _updateLookAt(dt) {
    if (this.elapsed >= this.glance.nextAt) {
      const g = nextGlance();
      this.glance = { yaw: g.yaw, pitch: g.pitch, nextAt: this.elapsed + g.wait };
    }
    const goal = lookGoal(this.cursor, this.elapsed - this.lastCursorMoveAt, this.lookAtEnabled, {
      glance: this.glance,
      talking: this._talking,
      listening: this.listening
    });
    this.look = stepLook(this.look, goal, dt);
    if (this.elapsed >= this.saccade.nextAt) {
      const sac = nextSaccade();
      this.saccade = { yaw: sac.yaw, pitch: sac.pitch, nextAt: this.elapsed + sac.wait };
    }
    const cam = this.camera.position;
    const d = Math.max(0.5, cam.z);
    this.lookAtAnchor.position.set(
      cam.x + Math.tan(this.look.yaw + this.saccade.yaw) * d,
      cam.y - Math.tan(this.look.pitch + this.saccade.pitch) * d,
      cam.z
    );
  }

  playGesture(kind, duration = 2.5) {
    const picked = normalizeGesture(kind);
    this.gesture = {
      kind: picked,
      start: this.elapsed,
      duration: Math.max(1, Math.min(4, Number(duration) || 2.5))
    };
    return picked;
  }

  playRandomGesture() {
    const kinds = ['nod', 'tilt', 'sassy_shake'];
    const kind = kinds[this.gestureIndex % kinds.length];
    this.gestureIndex += 1;
    this.playGesture(kind, 2.5);
    this.setEmotion(kind === 'sassy_shake' ? 'tsundere' : kind === 'tilt' ? 'shy' : 'happy', 3);
    return kind;
  }

  // Bỏ phần liếc, nghiêng, cử động nhẹ khỏi đầu và cổ trước khi bắt đầu một hoạt họa: three.js
  // ghi tư thế lúc đó làm tư thế gốc, để lẫn góc liếc vào thì đầu lệch dần (19/12).
  _clearHeadLayer() {
    if (!this._headBase || !this.currentVrm?.humanoid) return;
    ['neck', 'head'].forEach((b, i) => {
      const node = this.currentVrm.humanoid.getNormalizedBoneNode(b);
      if (node) node.quaternion.copy(this._headBase[i]);
    });
  }

  // Chồng một góc xoay nhỏ lên xương sau khi hoạt họa đã đặt tư thế (không ghi đè).
  _addBoneRot(name, x, y, z) {
    const node = this.currentVrm?.humanoid?.getNormalizedBoneNode(name);
    if (!node) return;
    this._tmpEuler.set(...poseRotation(x, y, z, vrmMetaVersion(this.currentVrm)));
    this._tmpQuat.setFromEuler(this._tmpEuler);
    node.quaternion.multiply(this._tmpQuat);
  }

  _setBoneRot(name, x, y, z) {
    const node = this.currentVrm?.humanoid?.getNormalizedBoneNode(name);
    if (node) {
      // VRM 0.x quay ngược trục X, Z so với VRM 1.0.
      node.rotation.set(...poseRotation(x, y, z, vrmMetaVersion(this.currentVrm)));
    }
  }

  // Chỉ dùng khi không nạp được file hoạt họa: thở nhẹ, tay buông, khuỷu gập ra trước.
  _applyFallbackPose(t) {
    if (!this.currentVrm?.humanoid) return;
    const tempo = 0.85 + this.moodEnergy * 0.35;
    const breath = Math.sin(t * 1.85 * tempo);
    const sway = Math.sin(t * 0.85 * tempo);
    this._setBoneRot('spine', 0.02 + breath * 0.012, 0, sway * 0.012);
    this._setBoneRot('chest', breath * 0.015, 0, 0);
    this._setBoneRot('neck', 0, 0, 0);
    this._setBoneRot('head', 0, 0, sway * 0.015);
    const arms = fallbackArmPose(breath);
    for (const [bone, rot] of Object.entries(arms)) this._setBoneRot(bone, ...rot);
  }

  // Cử chỉ đầu và phần quay đầu theo hướng nhìn, chia cho cổ 40%, đầu 60%.
  _applyHeadLayer() {
    const lookShare = HEAD_SHARE * this._lookShareFactor;
    // Đầu cử động nhẹ: lúc đang làm động tác chỉ giữ 30% để không lệch động tác.
    const micro = microOffset(this.micro);
    const microScale = 0.3 + 0.7 * this._lookShareFactor;
    const listen = listenOffset(this._listenF);
    let x = this.look.pitch * lookShare + micro.x * microScale + listen.x;
    let y = this.look.yaw * lookShare + micro.y * microScale + listen.y;
    let z = micro.z * microScale + listen.z;
    if (this.gesture) {
      const progress = (this.elapsed - this.gesture.start) / this.gesture.duration;
      if (progress >= 1) {
        this.gesture = null;
      } else {
        const o = gestureHeadOffset(this.gesture.kind, progress);
        x += o.x;
        y += o.y;
        z += o.z;
      }
    }
    this._addBoneRot('neck', x * 0.4, y * 0.4, z * 0.4);
    this._addBoneRot('head', x * 0.6, y * 0.6, z * 0.6);
  }

  _updateExpressions(dt) {
    const em = this.currentVrm?.expressionManager;
    if (!em) return;

    const emotionActive = this.elapsed <= this.emotionExpiry && this.targetEmotion !== 'neutral';
    const targetMap = emotionActive ? emotionWeights(this.targetEmotion) : this.baselineWeights || {};
    for (const key of EXPRESSION_KEYS) {
      this.currentExprWeights[key] = easeToward(this.currentExprWeights[key], targetMap[key] || 0, dt);
      em.setValue(key, this.currentExprWeights[key]);
    }

    // Chớp mắt: không chớp chồng lên nét mặt đang làm mắt nhắm hay mở to.
    const suppressed = blinkSuppressed(this.currentExprWeights);
    if (this.blinkProgress < 0 && this.elapsed >= this.nextBlinkAt) {
      if (suppressed) this.nextBlinkAt = this.elapsed + 0.5;
      else this.blinkProgress = 0;
    }
    let blinkVal = 0;
    if (this.blinkProgress >= 0) {
      this.blinkProgress += dt / BLINK_DURATION;
      if (this.blinkProgress >= 1) {
        this.blinkProgress = -1;
        this.nextBlinkAt = this.elapsed + nextBlinkDelay();
      } else {
        blinkVal = blinkValue(this.blinkProgress);
      }
    }
    em.setValue('blink', blinkVal);

    // Miệng: chỉ hình "a", có trần; mở nhanh, khép chậm hơn.
    this.mouthState = stepMouth(this.mouthState, mouthTarget(this.lipSyncLevel, emotionActive), dt, this.elapsed);
    em.setValue('aa', this.mouthState.value);
    em.setValue('ih', 0);
    em.setValue('ou', 0);
  }

  _animate() {
    this._raf = requestAnimationFrame(() => this._animate());

    const rawDt = this.clock.getDelta();
    this._frameAccum += rawDt;
    if (this._frameAccum < 1 / 30) {
      return;
    }

    const dt = Math.min(this._frameAccum, 0.1);
    this._frameAccum = 0;
    this.elapsed += dt;

    if (this.currentVrm) {
      this._updateLookAt(dt);
      const useMixer = Boolean(this.mixer && (this.idleAction || this.vrmaOverrideActive));
      // Đầu và cổ về góc hoạt họa của khung trước (chưa cộng cử chỉ), để lớp cử chỉ đầu
      // không cộng dồn. Mixer chỉ ghi lại xương khi giá trị đổi, nên không đặt về 0 được
      // (rà soát 2.3j: cổ bị giật mỗi lúc rãnh cổ đứng yên một khung).
      const headBones = ['neck', 'head'].map((b) => this.currentVrm.humanoid?.getNormalizedBoneNode(b));
      headBones.forEach((node, i) => {
        if (!node) return;
        if (useMixer && this._headBase) node.quaternion.copy(this._headBase[i]);
        else node.quaternion.identity();
      });
      if (useMixer) {
        this.mixer.update(dt);
      } else {
        this._applyFallbackPose(this.elapsed);
      }
      if (useMixer) {
        if (!this._headBase) this._headBase = [new THREE.Quaternion(), new THREE.Quaternion()];
        headBones.forEach((node, i) => node && this._headBase[i].copy(node.quaternion));
      } else {
        this._headBase = null;
      }
      this._lookShareFactor += ((this.motionLookOff ? 0 : 1) - this._lookShareFactor) * (1 - Math.exp(-5 * dt));
      this.micro = stepMicroMotion(this.micro, dt, this._talking);
      this._listenF += ((this.listening ? 1 : 0) - this._listenF) * (1 - Math.exp(-4 * dt));
      this._applyHeadLayer();
      this._updateExpressions(dt);
      this.currentVrm.update(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    if (this.currentVrm) {
      this.modelPivot.remove(this.currentVrm.scene);
      VRMUtils.deepDispose(this.currentVrm.scene);
    }
    this.renderer.dispose();
  }
}
