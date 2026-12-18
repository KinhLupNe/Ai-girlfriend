import { SileroVadEngine } from './sileroVadEngine.js';

export function downsampleToFloat32(float32Input, inputSampleRate = 48000, targetSampleRate = 16000) {
  if (!float32Input || float32Input.length === 0) {
    return new Float32Array(0);
  }
  const inRate = Math.max(8000, Number(inputSampleRate) || 48000);
  const outRate = Math.max(8000, Number(targetSampleRate) || 16000);
  if (inRate === outRate) {
    return float32Input instanceof Float32Array ? float32Input : new Float32Array(float32Input);
  }
  const ratio = inRate / outRate;
  const outLength = Math.max(1, Math.floor(float32Input.length / ratio));
  const samples = new Float32Array(outLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outLength) {
    const nextOffsetBuffer = Math.min(float32Input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += float32Input[i];
      count += 1;
    }
    samples[offsetResult] =
      count > 0 ? accum / count : float32Input[Math.min(offsetBuffer, float32Input.length - 1)];
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return samples;
}

export function float32ToInt16Pcm(float32Samples) {
  if (!float32Samples || float32Samples.length === 0) {
    return new Int16Array(0);
  }
  const out = new Int16Array(float32Samples.length);
  for (let i = 0; i < float32Samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, float32Samples[i]));
    out[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
  }
  return out;
}

export function downsampleToInt16Pcm(float32Input, inputSampleRate = 48000, targetSampleRate = 16000) {
  return float32ToInt16Pcm(downsampleToFloat32(float32Input, inputSampleRate, targetSampleRate));
}

export function createLiveVadGate({
  sensitivity = 0.55,
  silenceMs = 750,
  maxPreRollChunks = 3
} = {}) {
  const sens = Math.max(0.1, Math.min(0.95, Number(sensitivity) || 0.55));
  const threshold = Math.max(0.18, Math.min(0.85, 1 - sens * 0.72));
  const rmsFallbackThresh = Math.max(0.012, (1 - sens) * 0.08);
  const tailMs = Math.max(300, Math.min(2500, Number(silenceMs) || 750));
  const preRollLimit = Math.max(1, Math.min(8, Number(maxPreRollChunks) || 3));

  let inSpeech = false;
  let lastSpeechMs = 0;
  let preRoll = [];

  return {
    threshold,
    step({ chunkBase64 = '', speechProb = 0, rms = 0, nowMs = Date.now(), useSilero = true } = {}) {
      const isSpeech = useSilero ? speechProb >= threshold : rms >= rmsFallbackThresh;

      if (!inSpeech) {
        if (chunkBase64) {
          preRoll.push(chunkBase64);
          if (preRoll.length > preRollLimit + 1) {
            preRoll.shift();
          }
        }
        if (isSpeech) {
          inSpeech = true;
          lastSpeechMs = nowMs;
          const sendChunks = [...preRoll];
          preRoll = [];
          return { sendChunks, sendStreamEnd: false, speaking: true };
        }
        return { sendChunks: [], sendStreamEnd: false, speaking: false };
      }

      if (isSpeech) {
        lastSpeechMs = nowMs;
        return {
          sendChunks: chunkBase64 ? [chunkBase64] : [],
          sendStreamEnd: false,
          speaking: true
        };
      }

      if (nowMs - lastSpeechMs >= tailMs) {
        inSpeech = false;
        preRoll = [];
        return { sendChunks: [], sendStreamEnd: true, speaking: false };
      }

      return {
        sendChunks: chunkBase64 ? [chunkBase64] : [],
        sendStreamEnd: false,
        speaking: true
      };
    },
    reset() {
      inSpeech = false;
      lastSpeechMs = 0;
      preRoll = [];
    }
  };
}

export function decodeInt16PcmToFloat32(uint8Bytes) {
  if (!uint8Bytes || uint8Bytes.length < 2) {
    return new Float32Array(0);
  }
  const sampleCount = Math.floor(uint8Bytes.length / 2);
  const out = new Float32Array(sampleCount);
  const view = new DataView(uint8Bytes.buffer, uint8Bytes.byteOffset, sampleCount * 2);
  for (let i = 0; i < sampleCount; i += 1) {
    const val = view.getInt16(i * 2, true);
    out[i] = val < 0 ? val / 32768 : val / 32767;
  }
  return out;
}

function uint8ToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(base64) {
  const binStr = atob(base64);
  const len = binStr.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = binStr.charCodeAt(i);
  }
  return out;
}

// 2.3h Live Duplex: Google gửi tiếng nhanh hơn thời gian thực 2–3 giây. Chỉ đặt
// lịch trước tối đa maxLeadSec, phần còn lại giữ trong hàng chờ để bỏ được khi anh
// chen thật. Trả số gói lấy ra từ đầu hàng chờ để đặt lịch ngay.
export function takeSchedulable({ durations = [], now = 0, nextPlayTime = 0, maxLeadSec = 0.3 } = {}) {
  let t = Math.max(Number(nextPlayTime) || 0, now);
  let n = 0;
  while (n < durations.length && t - now < maxLeadSec) {
    t += Number(durations[n]) || 0;
    n += 1;
  }
  return n;
}

const DUPLEX_MAX_LEAD_SEC = 0.3;

export class LiveAudioClient {
  constructor({ api, stage, onSpeakingChange, onMicVolume, onVadStateChange, onError } = {}) {
    this.api = api;
    this.stage = stage;
    this.onSpeakingChange = onSpeakingChange || (() => {});
    this.onMicVolume = onMicVolume || (() => {});
    this.onVadStateChange = onVadStateChange || (() => {});
    this.onError = onError || (() => {});

    this.micStream = null;
    this.micCtx = null;
    this.micSource = null;
    this.micProcessor = null;
    this.micSinkGain = null;
    this.muted = false;

    this.sileroVad = new SileroVadEngine();
    this.vadGateEnabled = true;
    this.vadGate = null;
    this.vadSpeaking = false;

    this.playCtx = null;
    this.analyser = null;
    this.analyserData = null;
    this.activeSources = new Set();
    this.nextPlayTime = 0;
    this.lipSyncRaf = null;
    this.isSpeaking = false;

    // 2.3h: 'live' (đặt lịch ngay như cũ) | 'duplex' (hàng chờ nông).
    this.playbackMode = 'live';
    this.pending = [];
    this.pumpTimer = null;
    this.sendAudioOverride = null;
  }

  setPlaybackMode(mode) {
    this.playbackMode = mode === 'duplex' ? 'duplex' : 'live';
    if (this.playbackMode === 'live') this.dropPending();
  }

  // Bỏ phần tiếng chưa đặt lịch (anh chen thật trong Duplex). Phần đang phát
  // (tối đa ~0,3 giây) vẫn phát nốt, không cắt ngang.
  dropPending() {
    this.pending = [];
    clearInterval(this.pumpTimer);
    this.pumpTimer = null;
  }

  _sendMicChunk(b64) {
    if (this.sendAudioOverride) this.sendAudioOverride(b64);
    else this.api?.liveSendAudio?.(b64);
  }

  _setSpeaking(speaking) {
    if (this.isSpeaking !== speaking) {
      this.isSpeaking = speaking;
      this.onSpeakingChange(speaking);
    }
  }

  async startMic(deviceId = '', options = {}) {
    this.stopMic();
    // 2.3h: Duplex gửi mic qua kênh riêng, gửi mọi khung (không cổng VAD).
    this.sendAudioOverride = typeof options.sendAudio === 'function' ? options.sendAudio : null;
    this.vadGateEnabled = options.vadGateEnabled !== false;
    this.vadGate = this.vadGateEnabled
      ? createLiveVadGate({
          sensitivity: options.vadSensitivity ?? 0.55,
          silenceMs: options.vadSilenceMs ?? 750,
          maxPreRollChunks: 3
        })
      : null;
    this.vadSpeaking = false;
    this.onVadStateChange(false);

    if (this.vadGateEnabled) {
      this.sileroVad.init(this.api).catch(() => {});
    }

    try {
      const baseAudio = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId ? { ...baseAudio, deviceId: { exact: deviceId } } : baseAudio
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: baseAudio });
      }

      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const zeroGain = ctx.createGain();
      zeroGain.gain.value = 0;

      processor.onaudioprocess = (ev) => {
        if (this.muted) return;
        const input = ev.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < input.length; i += 1) {
          sum += input[i] * input[i];
        }
        const rms = Math.sqrt(sum / Math.max(1, input.length));
        const lvl = Math.min(1, Math.max(0, (rms - 0.008) * 9));
        this.onMicVolume(lvl);

        const float16k = downsampleToFloat32(input, ctx.sampleRate, 16000);
        const pcm16 = float32ToInt16Pcm(float16k);
        if (pcm16.length === 0) return;

        const bytes = new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
        const chunkBase64 = uint8ToBase64(bytes);

        if (this.vadGateEnabled && this.vadGate) {
          const sileroReady = this.sileroVad.isReady();
          if (sileroReady) {
            this.sileroVad.feedSamples16k(float16k);
          }
          const gateRes = this.vadGate.step({
            chunkBase64,
            speechProb: sileroReady ? this.sileroVad.getLastProb() : 0,
            rms,
            nowMs: Date.now(),
            useSilero: sileroReady
          });

          if (gateRes.speaking !== this.vadSpeaking) {
            this.vadSpeaking = gateRes.speaking;
            this.onVadStateChange(this.vadSpeaking);
          }

          for (const b64 of gateRes.sendChunks) {
            this._sendMicChunk(b64);
          }
          if (gateRes.sendStreamEnd) {
            this.api?.liveSendAudioStreamEnd?.();
          }
          return;
        }

        this._sendMicChunk(chunkBase64);
      };

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(ctx.destination);

      this.micStream = stream;
      this.micCtx = ctx;
      this.micSource = source;
      this.micProcessor = processor;
      this.micSinkGain = zeroGain;
      this.muted = false;
      return true;
    } catch (err) {
      this.onError(err?.message || 'Không mở được micro cho Live Mode');
      return false;
    }
  }

  setMuted(muted) {
    const next = Boolean(muted);
    if (this.muted === next) return;
    this.muted = next;
    if (next) {
      this.vadGate?.reset();
      if (this.vadSpeaking) {
        this.vadSpeaking = false;
        this.onVadStateChange(false);
      }
      this.onMicVolume(0);
      // Duplex: không báo hết tiếng; tiến trình chính tự gửi tiếng câm.
      if (!this.sendAudioOverride) this.api?.liveSendAudioStreamEnd?.();
    }
  }

  stopMic() {
    this.vadGate?.reset();
    if (this.vadSpeaking) {
      this.vadSpeaking = false;
      this.onVadStateChange(false);
    }
    this.onMicVolume(0);
    if (this.micProcessor) {
      try {
        this.micProcessor.disconnect();
      } catch {}
      this.micProcessor.onaudioprocess = null;
      this.micProcessor = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {}
      this.micSource = null;
    }
    if (this.micSinkGain) {
      try {
        this.micSinkGain.disconnect();
      } catch {}
      this.micSinkGain = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      this.micStream = null;
    }
    if (this.micCtx) {
      try {
        this.micCtx.close();
      } catch {}
      this.micCtx = null;
    }
  }

  async _ensurePlayCtx() {
    if (!this.playCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      try {
        this.playCtx = new Ctx({ sampleRate: 24000 });
      } catch {
        this.playCtx = new Ctx();
      }
      this.analyser = this.playCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.connect(this.playCtx.destination);
    }
    if (this.playCtx.state === 'suspended') {
      await Promise.race([
        this.playCtx.resume(),
        new Promise((resolve) => setTimeout(resolve, 1200))
      ]);
    }
  }

  _startLipSyncLoop() {
    if (this.lipSyncRaf || !this.analyser || !this.analyserData) return;
    const tick = () => {
      if (this.activeSources.size === 0) {
        this.lipSyncRaf = null;
        this.stage?.setLipSyncLevel?.(0);
        this._setSpeaking(false);
        return;
      }
      this.analyser.getByteTimeDomainData(this.analyserData);
      let sum = 0;
      for (let i = 0; i < this.analyserData.length; i += 1) {
        const v = (this.analyserData[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / this.analyserData.length);
      const level = Math.min(1, Math.max(0, (rms - 0.015) * 6.5));
      this.stage?.setLipSyncLevel?.(level);
      this.lipSyncRaf = requestAnimationFrame(tick);
    };
    this.lipSyncRaf = requestAnimationFrame(tick);
  }

  async enqueuePcm24k(base64) {
    if (!base64) return;
    await this._ensurePlayCtx();
    const bytes = base64ToUint8(base64);
    const float32 = decodeInt16PcmToFloat32(bytes);
    if (float32.length === 0) return;

    const buffer = this.playCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    if (this.playbackMode === 'duplex') {
      this.pending.push({ buffer, duration: buffer.duration });
      this._pump();
      return;
    }
    this._scheduleBuffer(buffer);
  }

  // Duplex: đặt lịch phần đầu hàng chờ, giữ đi trước tối đa ~0,3 giây.
  _pump() {
    if (!this.playCtx) return;
    const n = takeSchedulable({
      durations: this.pending.map((p) => p.duration),
      now: this.playCtx.currentTime,
      nextPlayTime: this.nextPlayTime,
      maxLeadSec: DUPLEX_MAX_LEAD_SEC
    });
    for (const item of this.pending.splice(0, n)) this._scheduleBuffer(item.buffer);
    if (this.pending.length && !this.pumpTimer) {
      this.pumpTimer = setInterval(() => {
        this._pump();
        if (!this.pending.length) {
          clearInterval(this.pumpTimer);
          this.pumpTimer = null;
        }
      }, 50);
    }
  }

  _scheduleBuffer(buffer) {
    const src = this.playCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.analyser);

    const now = this.playCtx.currentTime;
    if (this.nextPlayTime < now + 0.01) {
      this.nextPlayTime = now + 0.015;
    }
    const startAt = this.nextPlayTime;
    this.nextPlayTime = startAt + buffer.duration;

    this.activeSources.add(src);
    this._setSpeaking(true);
    this._startLipSyncLoop();

    src.onended = () => {
      this.activeSources.delete(src);
      try {
        src.disconnect();
      } catch {}
      if (this.activeSources.size === 0) {
        this.nextPlayTime = 0;
        this.stage?.setLipSyncLevel?.(0);
        this._setSpeaking(false);
      }
    };

    try {
      src.start(startAt);
    } catch {
      this.activeSources.delete(src);
      if (this.activeSources.size === 0) {
        this._setSpeaking(false);
      }
    }
  }

  interruptPlayback() {
    this.dropPending();
    for (const src of Array.from(this.activeSources)) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {}
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
    if (this.lipSyncRaf) {
      cancelAnimationFrame(this.lipSyncRaf);
      this.lipSyncRaf = null;
    }
    this.stage?.setLipSyncLevel?.(0);
    this._setSpeaking(false);
  }

  destroy() {
    this.stopMic();
    this.interruptPlayback();
    if (this.playCtx) {
      try {
        this.playCtx.close();
      } catch {}
      this.playCtx = null;
      this.analyser = null;
      this.analyserData = null;
    }
  }
}
