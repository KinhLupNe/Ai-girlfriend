import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { poseRotation, vrmMetaVersion } from './vrmPose.js';

const EMOTION_MAP = {
  tsundere: { angry: 0.28, happy: 0.14, relaxed: 0.1 },
  teasing: { happy: 0.45, relaxed: 0.3 },
  excited: { happy: 0.85, surprised: 0.18 },
  happy: { happy: 0.78 },
  angry: { angry: 0.72 },
  sad: { sad: 0.72 },
  shy: { surprised: 0.25, relaxed: 0.35, happy: 0.25 },
  neutral: {}
};

const EXPRESSION_KEYS = ['happy', 'angry', 'sad', 'relaxed', 'surprised'];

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

    this.modelPivot = new THREE.Group();
    this.modelPivot.rotation.order = 'YXZ';
    this.scene.add(this.modelPivot);

    this.baseCamera = { focusY: 1.24, dist: 1.85 };
    this.transform = { zoom: 1.0, rotY: 0, rotX: 0, offsetX: 0, offsetY: 0 };

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this._frameAccum = 0;

    // Blinking state
    this.nextBlinkAt = 2.5;
    this.blinkProgress = -1;

    // Emotion & lip-sync state
    this.targetEmotion = 'neutral';
    this.emotionExpiry = 0;
    this.baselineWeights = {};
    this.moodEnergy = 0.55;
    this.currentExprWeights = { happy: 0, angry: 0, sad: 0, relaxed: 0, surprised: 0 };
    this.lipSyncLevel = 0;
    this.smoothedLip = 0;

    // Procedural gesture & look-at state
    this.gesture = null;
    this.gestureIndex = 0;
    this.lookAtAnchor = new THREE.Object3D();
    this.lookAtAnchor.position.set(0, 1.32, 1.4);
    this.scene.add(this.lookAtAnchor);
    this.lookAtEnabled = true;
    this.targetLook = { x: 0, y: 0 };
    this.currentLook = { x: 0, y: 0 };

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

      // Apply arms-down pose immediately before framing
      this._applyProceduralPose(0);
      vrm.update(0);

      this._frameWaistUp(vrm);
      vrm.scene.position.set(0, -this.baseCamera.focusY, 0);
      this._applyCameraAndPivot();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async loadVrmaFromBuffer(uint8OrArrayBuffer) {
    if (!this.currentVrm || !this.mixer) {
      throw new Error('Hãy nạp nhân vật VRM trước.');
    }
    const blob = new Blob([uint8OrArrayBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);

    try {
      const gltf = await this.loader.loadAsync(url);
      const vrmAnimations = gltf.userData.vrmAnimations;
      if (!vrmAnimations || vrmAnimations.length === 0) {
        throw new Error('File .vrma không chứa hoạt họa hợp lệ.');
      }

      const clip = createVRMAnimationClip(vrmAnimations[0], this.currentVrm);
      this.mixer.stopAllAction();
      this.activeAction = this.mixer.clipAction(clip);
      this.activeAction.reset();
      this.activeAction.setLoop(THREE.LoopOnce, 1);
      this.activeAction.clampWhenFinished = false;
      this.vrmaOverrideActive = true;

      const onFinish = () => {
        this.vrmaOverrideActive = false;
        this.mixer?.removeEventListener('finished', onFinish);
      };
      this.mixer.addEventListener('finished', onFinish);
      this.activeAction.play();
    } finally {
      URL.revokeObjectURL(url);
    }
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
    return { ...this.transform };
  }

  resetTransform() {
    return this.setTransform({ zoom: 1.0, rotY: 0, rotX: 0, offsetX: 0, offsetY: 0 });
  }

  setEmotion(emotion = 'neutral', holdSeconds = 7) {
    const key = EMOTION_MAP[emotion] ? emotion : 'neutral';
    this.targetEmotion = key;
    this.emotionExpiry = this.elapsed + holdSeconds;
  }

  setMoodBaseline(mood = {}) {
    this.baselineWeights =
      mood?.baselineWeights && typeof mood.baselineWeights === 'object'
        ? { ...mood.baselineWeights }
        : {};
    if (mood?.energy !== undefined) {
      this.moodEnergy = THREE.MathUtils.clamp(Number(mood.energy) || 0.55, 0, 1);
    }
  }

  setLipSyncLevel(level) {
    this.lipSyncLevel = THREE.MathUtils.clamp(level || 0, 0, 1);
  }

  setLookAtEnabled(enabled) {
    this.lookAtEnabled = Boolean(enabled);
  }

  setLookAtTarget(nx, ny) {
    this.targetLook = {
      x: THREE.MathUtils.clamp(Number(nx) || 0, -1, 1),
      y: THREE.MathUtils.clamp(Number(ny) || 0, -1, 1)
    };
  }

  _updateLookAt(dt) {
    const goalX = this.lookAtEnabled ? this.targetLook.x : 0;
    const goalY = this.lookAtEnabled ? this.targetLook.y : 0;
    const rate = Math.min(1, dt * 8);
    this.currentLook.x = THREE.MathUtils.lerp(this.currentLook.x, goalX, rate);
    this.currentLook.y = THREE.MathUtils.lerp(this.currentLook.y, goalY, rate);

    this.lookAtAnchor.position.set(
      this.currentLook.x * 0.95,
      this.baseCamera.focusY + 0.04 - this.currentLook.y * 0.55,
      1.4
    );
  }

  playGesture(kind, duration = 2.5) {
    const valid = ['wave', 'tilt', 'bounce', 'sassy_shake', 'nod'];
    const picked = valid.includes(kind) ? kind : 'nod';
    this.gesture = {
      kind: picked,
      start: this.elapsed,
      duration: Math.max(1, Math.min(8, Number(duration) || 2.5))
    };
    return picked;
  }

  playRandomGesture() {
    const kinds = ['wave', 'tilt', 'bounce', 'sassy_shake', 'nod'];
    const kind = kinds[this.gestureIndex % kinds.length];
    this.gestureIndex += 1;
    this.gesture = {
      kind,
      start: this.elapsed,
      duration: 2.5
    };
    if (kind === 'wave' || kind === 'bounce') {
      this.setEmotion('excited', 3);
    } else if (kind === 'sassy_shake') {
      this.setEmotion('tsundere', 3);
    } else {
      this.setEmotion('teasing', 3);
    }
    return kind;
  }

  _setBoneRot(name, x, y, z) {
    const node = this.currentVrm?.humanoid?.getNormalizedBoneNode(name);
    if (node) {
      // VRM 0.x quay ngược trục X, Z so với VRM 1.0: không lật thì tay giơ lên.
      node.rotation.set(...poseRotation(x, y, z, vrmMetaVersion(this.currentVrm)));
    }
  }

  _applyProceduralPose(t) {
    if (!this.currentVrm?.humanoid) return;

    const tempo = 0.85 + this.moodEnergy * 0.35;
    const breath = Math.sin(t * 1.85 * tempo);
    const sway = Math.sin(t * 0.85 * tempo);
    const subtle = Math.cos(t * 1.15 * tempo);

    // Base natural idle pose (arms down, relaxed shoulders & elbows)
    let spineX = 0.02 + breath * 0.015;
    let spineZ = sway * 0.018;
    let headX = Math.sin(t * 0.7) * 0.025 + this.currentLook.y * 0.14;
    let headY = Math.sin(t * 0.45) * 0.05 + this.currentLook.x * 0.24;
    let headZ = sway * 0.03;

    let lUpperZ = -1.18 + breath * 0.02;
    let lUpperX = 0.06 + subtle * 0.02;
    let lLowerZ = -0.22;
    let lLowerY = 0.18;

    let rUpperZ = 1.18 - breath * 0.02;
    let rUpperX = 0.06 - subtle * 0.02;
    let rLowerZ = 0.22;
    let rLowerY = -0.18;

    let hipsY = breath * 0.008;

    // Layer active procedural gesture
    if (this.gesture) {
      const progress = (t - this.gesture.start) / this.gesture.duration;
      if (progress >= 1) {
        this.gesture = null;
      } else {
        const env = Math.sin(progress * Math.PI); // Smooth 0 -> 1 -> 0 envelope
        switch (this.gesture.kind) {
          case 'wave': {
            const waveOsc = Math.sin(progress * Math.PI * 5);
            rUpperZ = THREE.MathUtils.lerp(rUpperZ, -0.55, env);
            rUpperX = THREE.MathUtils.lerp(rUpperX, 0.25, env);
            rLowerZ = THREE.MathUtils.lerp(rLowerZ, 1.35 + waveOsc * 0.28, env);
            headZ += 0.08 * env;
            break;
          }
          case 'tilt': {
            headZ += 0.22 * env;
            headY += 0.1 * env;
            spineZ += 0.04 * env;
            break;
          }
          case 'bounce': {
            const hop = Math.abs(Math.sin(progress * Math.PI * 3));
            hipsY += hop * 0.04 * env;
            lUpperZ = THREE.MathUtils.lerp(lUpperZ, -0.85, env);
            rUpperZ = THREE.MathUtils.lerp(rUpperZ, 0.85, env);
            break;
          }
          case 'sassy_shake': {
            headY += Math.sin(progress * Math.PI * 4) * 0.18 * env;
            spineX -= 0.04 * env;
            lUpperZ = THREE.MathUtils.lerp(lUpperZ, -0.95, env);
            lLowerZ = THREE.MathUtils.lerp(lLowerZ, -0.75, env);
            break;
          }
          case 'nod': {
            headX += Math.sin(progress * Math.PI * 4) * 0.14 * env;
            break;
          }
        }
      }
    }

    this._setBoneRot('spine', spineX, 0, spineZ);
    this._setBoneRot('chest', breath * 0.02, 0, -spineZ * 0.4);
    this._setBoneRot('neck', headX * 0.4, headY * 0.4, headZ * 0.4);
    this._setBoneRot('head', headX, headY, headZ);

    this._setBoneRot('leftUpperArm', lUpperX, 0.08, lUpperZ);
    this._setBoneRot('leftLowerArm', 0.08, lLowerY, lLowerZ);
    this._setBoneRot('rightUpperArm', rUpperX, -0.08, rUpperZ);
    this._setBoneRot('rightLowerArm', 0.08, rLowerY, rLowerZ);

    const hipsNode = this.currentVrm.humanoid.getNormalizedBoneNode('hips');
    if (hipsNode) {
      hipsNode.rotation.set(...poseRotation(0, sway * 0.03, sway * 0.015, vrmMetaVersion(this.currentVrm)));
      hipsNode.position.y = hipsNode.userData.baseY ?? hipsNode.position.y;
      if (hipsNode.userData.baseY === undefined) {
        hipsNode.userData.baseY = hipsNode.position.y;
      }
      hipsNode.position.y = hipsNode.userData.baseY + hipsY;
    }
  }

  _updateExpressions(dt) {
    const em = this.currentVrm?.expressionManager;
    if (!em) return;

    // Decay transient emotion back to persistent PAD baseline after expiry
    const targetMap =
      this.elapsed <= this.emotionExpiry
        ? EMOTION_MAP[this.targetEmotion] || {}
        : this.baselineWeights || {};

    const lerpRate = Math.min(1, dt * 6);
    for (const key of EXPRESSION_KEYS) {
      const targetVal = targetMap[key] || 0;
      this.currentExprWeights[key] = THREE.MathUtils.lerp(
        this.currentExprWeights[key],
        targetVal,
        lerpRate
      );
      em.setValue(key, this.currentExprWeights[key]);
    }

    // Natural eye blinking
    if (this.blinkProgress < 0 && this.elapsed >= this.nextBlinkAt) {
      this.blinkProgress = 0;
    }
    let blinkVal = 0;
    if (this.blinkProgress >= 0) {
      this.blinkProgress += dt / 0.16;
      if (this.blinkProgress >= 1) {
        this.blinkProgress = -1;
        this.nextBlinkAt = this.elapsed + 2.4 + Math.random() * 3.4;
      } else {
        blinkVal = Math.sin(this.blinkProgress * Math.PI);
      }
    }
    em.setValue('blink', blinkVal);

    // Lip-sync mouth movement
    this.smoothedLip = THREE.MathUtils.lerp(
      this.smoothedLip,
      this.lipSyncLevel,
      Math.min(1, dt * 22)
    );
    const aa = this.smoothedLip;
    const ih = this.smoothedLip * (0.3 + 0.25 * Math.sin(this.elapsed * 18));
    const ou = this.smoothedLip * (0.2 + 0.2 * Math.cos(this.elapsed * 14));
    em.setValue('aa', THREE.MathUtils.clamp(aa, 0, 0.95));
    em.setValue('ih', THREE.MathUtils.clamp(ih, 0, 0.5));
    em.setValue('ou', THREE.MathUtils.clamp(ou, 0, 0.45));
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
      if (this.vrmaOverrideActive && this.mixer) {
        this.mixer.update(dt);
      } else {
        this._applyProceduralPose(this.elapsed);
      }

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
