import { SileroVadEngine } from './sileroVadEngine.js';

const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_MS = 320;
const MIN_UTTERANCE_MS = 280;
const MAX_UTTERANCE_MS = 20000;
const SPEECH_START_HOLD_FRAMES = 2;
const SYSTEM_AUDIO_HOLD_MS = 450;

function downsampleFloat32(samples, inRate, outRate) {
  if (inRate === outRate) return samples;
  const ratio = inRate / outRate;
  const newLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < samples.length; i++) {
      accum += samples[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function encodeWav16kMono(floatSamples) {
  const buffer = new ArrayBuffer(44 + floatSamples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + floatSamples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, floatSamples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < floatSamples.length; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

function concatFloatArrays(chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export class VadController {
  constructor({ api, onSpeechStart, onSpeechEnd, onBargeIn, onVolume, onError } = {}) {
    this.api = api || null;
    this.onSpeechStart = onSpeechStart || (() => {});
    this.onSpeechEnd = onSpeechEnd || (() => {});
    this.onBargeIn = onBargeIn || (() => {});
    this.onVolume = onVolume || (() => {});
    this.onError = onError || (() => {});

    this.mode = 'off'; // 'off' | 'ptt' | 'vad'
    this.deviceId = '';
    this.sensitivity = 0.55;
    this.silenceMs = 750;
    this.vadEngine = 'silero';
    this.vadSystemAudioMode = 'adaptive';
    this.bargeInEnabled = true;
    this.bargeInHoldMs = 160;

    this.silero = new SileroVadEngine();

    this.stream = null;
    this.audioCtx = null;
    this.sourceNode = null;
    this.filterNode = null;
    this.processorNode = null;

    this.loopbackStream = null;
    this.loopbackSource = null;
    this.loopbackAnalyser = null;
    this.loopbackBuffer = null;
    this.systemRms = 0;
    this.lastSystemAudioTs = 0;

    this.aiSpeaking = false;
    this.transcribing = false;
    this.isSpeaking = false;
    this.pttRecording = false;
    this.speechStartFrames = 0;

    this.noiseFloor = 0.008;
    this.lastVoiceTs = 0;
    this.speechStartTs = 0;
    this.bargeInSpeechMs = 0;
    this.bargeInFiredForSegment = false;

    this.preRollChunks = [];
    this.preRollSamples = 0;
    this.speechChunks = [];
    this.speechSamples = 0;
  }

  async configure(opts = {}) {
    const nextMode = opts.micMode || 'off';
    const nextDevice = opts.micDeviceId || '';
    const nextEngine = opts.vadEngine === 'rms' ? 'rms' : 'silero';
    const nextSysMode = ['adaptive', 'pause', 'off'].includes(opts.vadSystemAudioMode)
      ? opts.vadSystemAudioMode
      : 'adaptive';
    const deviceChanged = nextDevice !== this.deviceId;
    const modeChanged = nextMode !== this.mode;
    const sysModeChanged = nextSysMode !== this.vadSystemAudioMode;

    this.mode = nextMode;
    this.deviceId = nextDevice;
    this.sensitivity = Number(opts.vadSensitivity ?? 0.55);
    this.silenceMs = Number(opts.vadSilenceMs ?? 750);
    this.vadEngine = nextEngine;
    this.vadSystemAudioMode = nextSysMode;
    this.bargeInEnabled = opts.bargeInEnabled !== false;
    this.bargeInHoldMs = Number(opts.bargeInHoldMs ?? 160);

    if (this.mode === 'off') {
      this.stopStream();
      return;
    }

    if (this.mode === 'vad') {
      if (this.vadEngine === 'silero' && this.api && !this.silero.isReady()) {
        this.silero.init(this.api).catch(() => {});
      }
      if (!this.stream || deviceChanged) {
        await this.startStream();
      } else if (sysModeChanged) {
        if (this.vadSystemAudioMode === 'off') {
          this._stopLoopbackMonitor();
        } else {
          await this._startLoopbackMonitor();
        }
      }
    } else if (this.mode === 'ptt') {
      if (modeChanged && this.stream && !this.pttRecording) {
        this.stopStream();
      }
    }
  }

  setAiSpeaking(speaking) {
    this.aiSpeaking = Boolean(speaking);
    if (!this.aiSpeaking) {
      this.bargeInSpeechMs = 0;
    }
  }

  setTranscribing(active) {
    this.transcribing = Boolean(active);
    if (!this.transcribing) {
      this.speechStartFrames = 0;
    }
  }

  async startStream() {
    this.stopStream();
    try {
      const audioConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      };
      if (this.deviceId) {
        audioConstraints.deviceId = { exact: this.deviceId };
      }

      this.stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);

      // Highpass filter removes low rumble/fan hum while keeping full speech band for Whisper
      this.filterNode = this.audioCtx.createBiquadFilter();
      this.filterNode.type = 'highpass';
      this.filterNode.frequency.value = 85;
      this.filterNode.Q.value = 0.7;

      const bufferSize = 2048;
      this.processorNode = this.audioCtx.createScriptProcessor(bufferSize, 1, 1);
      const silentGain = this.audioCtx.createGain();
      silentGain.gain.value = 0;

      this.processorNode.onaudioprocess = (ev) => {
        const rawInput = ev.inputBuffer.getChannelData(0);
        const filtered = new Float32Array(rawInput.length);
        filtered.set(rawInput);
        this._processFrame(filtered);
      };

      this.sourceNode.connect(this.filterNode);
      this.filterNode.connect(this.processorNode);
      this.processorNode.connect(silentGain);
      silentGain.connect(this.audioCtx.destination);

      if (this.mode === 'vad' && this.vadSystemAudioMode !== 'off') {
        await this._startLoopbackMonitor();
      }
    } catch (err) {
      this.stopStream();
      this.onError(err?.message || 'Không mở được micro.');
    }
  }

  async _startLoopbackMonitor() {
    this._stopLoopbackMonitor();
    if (!this.audioCtx || !navigator?.mediaDevices?.getDisplayMedia) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: 1, height: 1, frameRate: 1 },
        audio: true
      });
      stream.getVideoTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      if (stream.getAudioTracks().length === 0 || !this.audioCtx) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        return;
      }
      this.loopbackStream = stream;
      this.loopbackSource = this.audioCtx.createMediaStreamSource(stream);
      this.loopbackAnalyser = this.audioCtx.createAnalyser();
      this.loopbackAnalyser.fftSize = 1024;
      this.loopbackBuffer = new Float32Array(this.loopbackAnalyser.fftSize);
      this.loopbackSource.connect(this.loopbackAnalyser);
    } catch {
      this._stopLoopbackMonitor();
    }
  }

  _stopLoopbackMonitor() {
    this.systemRms = 0;
    this.lastSystemAudioTs = 0;
    if (this.loopbackSource) {
      try {
        this.loopbackSource.disconnect();
      } catch {}
      this.loopbackSource = null;
    }
    this.loopbackAnalyser = null;
    this.loopbackBuffer = null;
    if (this.loopbackStream) {
      this.loopbackStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      this.loopbackStream = null;
    }
  }

  _sampleSystemAudioRms(now) {
    if (!this.loopbackAnalyser || !this.loopbackBuffer) {
      const sysActive = this.systemRms >= 0.008 || now - this.lastSystemAudioTs < SYSTEM_AUDIO_HOLD_MS;
      return { systemRms: this.systemRms, sysActive };
    }
    this.loopbackAnalyser.getFloatTimeDomainData(this.loopbackBuffer);
    let sumSq = 0;
    for (let i = 0; i < this.loopbackBuffer.length; i += 1) {
      const v = this.loopbackBuffer[i];
      sumSq += v * v;
    }
    const instantRms = Math.sqrt(sumSq / this.loopbackBuffer.length);
    this.systemRms = this.systemRms * 0.55 + instantRms * 0.45;
    if (this.systemRms >= 0.008) {
      this.lastSystemAudioTs = now;
    }
    const sysActive = this.systemRms >= 0.008 || now - this.lastSystemAudioTs < SYSTEM_AUDIO_HOLD_MS;
    return { systemRms: this.systemRms, sysActive };
  }

  stopStream() {
    this._stopLoopbackMonitor();
    this.isSpeaking = false;
    this.transcribing = false;
    this.pttRecording = false;
    this.bargeInSpeechMs = 0;
    this.speechStartFrames = 0;
    this.preRollChunks = [];
    this.preRollSamples = 0;
    this.speechChunks = [];
    this.speechSamples = 0;
    this.onVolume(0);

    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {}
      this.processorNode.onaudioprocess = null;
      this.processorNode = null;
    }
    if (this.filterNode) {
      try {
        this.filterNode.disconnect();
      } catch {}
      this.filterNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {}
      this.sourceNode = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  async startPushToTalk() {
    if (!this.stream) {
      await this.startStream();
    }
    if (!this.stream) return false;
    if (this.aiSpeaking && this.bargeInEnabled) {
      this.onBargeIn();
    }
    this.pttRecording = true;
    this.isSpeaking = true;
    this.speechChunks = [];
    this.speechSamples = 0;
    this.speechStartTs = performance.now();
    this.onSpeechStart();
    return true;
  }

  stopPushToTalk() {
    if (!this.pttRecording) return;
    this.pttRecording = false;
    this.isSpeaking = false;
    this._finalizeUtterance();
    if (this.mode === 'ptt') {
      this.stopStream();
    }
  }

  _getThreshold() {
    // sensitivity 0.1 (least sensitive) -> high multiplier, 0.95 (most sensitive) -> low multiplier
    const baseMin = 0.008 + (1 - this.sensitivity) * 0.045;
    const adaptive = this.noiseFloor * (2.2 + (1 - this.sensitivity) * 3.0);
    return Math.max(baseMin, adaptive);
  }

  _processFrame(frame) {
    if (!this.audioCtx) return;
    const sampleRate = this.audioCtx.sampleRate || 48000;

    let sumSq = 0;
    for (let i = 0; i < frame.length; i++) {
      sumSq += frame[i] * frame[i];
    }
    const rms = Math.sqrt(sumSq / frame.length);
    const visualLevel = Math.min(1, rms * 10);
    this.onVolume(visualLevel);

    if (this.mode === 'ptt') {
      if (this.pttRecording) {
        this.speechChunks.push(frame);
        this.speechSamples += frame.length;
      }
      return;
    }

    if (this.mode !== 'vad') return;

    const now = performance.now();
    const threshold = this._getThreshold();
    const useSilero = this.vadEngine === 'silero' && this.silero.isReady();
    let speechProb = 0;
    if (useSilero) {
      const ds16k = downsampleFloat32(frame, sampleRate, TARGET_SAMPLE_RATE);
      this.silero.feedSamples16k(ds16k);
      speechProb = this.silero.getLastProb();
    }
    const sileroStartProb = Math.max(0.25, Math.min(0.85, 0.8 - this.sensitivity * 0.45));
    const { systemRms, sysActive } =
      this.vadSystemAudioMode !== 'off'
        ? this._sampleSystemAudioRms(now)
        : { systemRms: 0, sysActive: false };

    // Update pre-roll ring buffer
    this.preRollChunks.push(frame);
    this.preRollSamples += frame.length;
    const maxPreRoll = Math.round((sampleRate * PRE_ROLL_MS) / 1000);
    while (this.preRollSamples > maxPreRoll && this.preRollChunks.length > 1) {
      const removed = this.preRollChunks.shift();
      this.preRollSamples -= removed.length;
    }

    if (!this.isSpeaking) {
      if (this.transcribing) {
        this.speechStartFrames = 0;
        if (rms < threshold) {
          this.noiseFloor = this.noiseFloor * 0.97 + rms * 0.03;
        }
        return;
      }

      if (this.aiSpeaking) {
        if (!this.bargeInEnabled) return;
        const frameMs = (frame.length / sampleRate) * 1000;
        const bargeThreshold = threshold * 1.15;
        const bargeVoiceOk = useSilero
          ? rms >= bargeThreshold && speechProb >= sileroStartProb
          : rms >= bargeThreshold;
        if (bargeVoiceOk) {
          this.bargeInSpeechMs += frameMs;
          if (this.bargeInSpeechMs >= this.bargeInHoldMs) {
            this.bargeInSpeechMs = 0;
            this.speechStartFrames = 0;
            this._beginSpeechSegment(now, true);
          }
        } else {
          this.bargeInSpeechMs = Math.max(0, this.bargeInSpeechMs - frameMs * 0.6);
        }
        return;
      }

      if (this.vadSystemAudioMode === 'pause' && sysActive) {
        this.speechStartFrames = 0;
        return;
      }

      let isSpeechCandidate = false;
      let neededHoldFrames = SPEECH_START_HOLD_FRAMES;

      if (this.vadSystemAudioMode === 'adaptive' && sysActive) {
        const adaptiveRms = Math.max(threshold * 2.2, threshold + systemRms * 1.8);
        const adaptiveProb = Math.min(0.9, sileroStartProb + 0.25);
        neededHoldFrames = 4;
        isSpeechCandidate = useSilero
          ? rms >= adaptiveRms * 0.85 && speechProb >= adaptiveProb
          : rms >= adaptiveRms;
      } else {
        isSpeechCandidate = useSilero
          ? speechProb >= sileroStartProb && rms >= Math.max(0.004, threshold * 0.45)
          : rms >= threshold;
      }

      if (isSpeechCandidate) {
        this.speechStartFrames += 1;
        if (this.speechStartFrames >= neededHoldFrames) {
          this.speechStartFrames = 0;
          this._beginSpeechSegment(now, false);
        }
      } else {
        this.speechStartFrames = 0;
        if (!sysActive) {
          // Slowly adapt noise floor when quiet and no speaker output
          this.noiseFloor = this.noiseFloor * 0.97 + rms * 0.03;
        }
      }
    } else {
      this.speechChunks.push(frame);
      this.speechSamples += frame.length;

      if (now - this.speechStartTs >= MAX_UTTERANCE_MS) {
        this.isSpeaking = false;
        this.speechStartFrames = 0;
        if (useSilero) this.silero.reset();
        this._finalizeUtterance();
        return;
      }

      const keepSpeaking = useSilero
        ? speechProb >= sileroStartProb * 0.65 || rms >= threshold * 0.78
        : rms >= threshold * 0.78;
      if (keepSpeaking) {
        this.lastVoiceTs = now;
      } else if (now - this.lastVoiceTs >= this.silenceMs) {
        this.isSpeaking = false;
        this.speechStartFrames = 0;
        if (useSilero) this.silero.reset();
        this._finalizeUtterance();
      }
    }
  }

  _beginSpeechSegment(now, triggeredBargeIn) {
    this.isSpeaking = true;
    this.speechStartTs = now;
    this.lastVoiceTs = now;
    this.bargeInFiredForSegment = triggeredBargeIn;
    this.speechChunks = [...this.preRollChunks];
    this.speechSamples = this.preRollSamples;

    if (triggeredBargeIn) {
      this.onBargeIn();
    }
    this.onSpeechStart();
  }

  _finalizeUtterance() {
    if (!this.audioCtx || this.speechChunks.length === 0) return;
    const sampleRate = this.audioCtx.sampleRate || 48000;
    const durationMs = (this.speechSamples / sampleRate) * 1000;
    const raw = concatFloatArrays(this.speechChunks);
    this.speechChunks = [];
    this.speechSamples = 0;

    if (durationMs < MIN_UTTERANCE_MS) {
      this.onSpeechEnd(null);
      return;
    }

    const downsampled = downsampleFloat32(raw, sampleRate, TARGET_SAMPLE_RATE);
    const wavBytes = encodeWav16kMono(downsampled);
    this.onSpeechEnd(wavBytes);
  }
}
