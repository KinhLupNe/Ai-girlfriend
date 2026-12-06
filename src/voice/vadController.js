const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_MS = 320;
const MIN_UTTERANCE_MS = 280;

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
  constructor({ onSpeechStart, onSpeechEnd, onBargeIn, onVolume, onError } = {}) {
    this.onSpeechStart = onSpeechStart || (() => {});
    this.onSpeechEnd = onSpeechEnd || (() => {});
    this.onBargeIn = onBargeIn || (() => {});
    this.onVolume = onVolume || (() => {});
    this.onError = onError || (() => {});

    this.mode = 'off'; // 'off' | 'ptt' | 'vad'
    this.deviceId = '';
    this.sensitivity = 0.55;
    this.silenceMs = 750;
    this.bargeInEnabled = true;
    this.bargeInHoldMs = 160;

    this.stream = null;
    this.audioCtx = null;
    this.sourceNode = null;
    this.filterNode = null;
    this.processorNode = null;

    this.aiSpeaking = false;
    this.isSpeaking = false;
    this.pttRecording = false;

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
    const deviceChanged = nextDevice !== this.deviceId;
    const modeChanged = nextMode !== this.mode;

    this.mode = nextMode;
    this.deviceId = nextDevice;
    this.sensitivity = Number(opts.vadSensitivity ?? 0.55);
    this.silenceMs = Number(opts.vadSilenceMs ?? 750);
    this.bargeInEnabled = opts.bargeInEnabled !== false;
    this.bargeInHoldMs = Number(opts.bargeInHoldMs ?? 160);

    if (this.mode === 'off') {
      this.stopStream();
      return;
    }

    if (this.mode === 'vad') {
      if (!this.stream || deviceChanged) {
        await this.startStream();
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
      this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);

      // Voice-band bandpass filter to attenuate low rumble & high hiss
      this.filterNode = this.audioCtx.createBiquadFilter();
      this.filterNode.type = 'bandpass';
      this.filterNode.frequency.value = 1100;
      this.filterNode.Q.value = 0.65;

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
    } catch (err) {
      this.stopStream();
      this.onError(err?.message || 'Không mở được micro.');
    }
  }

  stopStream() {
    this.isSpeaking = false;
    this.pttRecording = false;
    this.bargeInSpeechMs = 0;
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

    // Update pre-roll ring buffer
    this.preRollChunks.push(frame);
    this.preRollSamples += frame.length;
    const maxPreRoll = Math.round((sampleRate * PRE_ROLL_MS) / 1000);
    while (this.preRollSamples > maxPreRoll && this.preRollChunks.length > 1) {
      const removed = this.preRollChunks.shift();
      this.preRollSamples -= removed.length;
    }

    if (!this.isSpeaking) {
      if (this.aiSpeaking) {
        if (!this.bargeInEnabled) return;
        const frameMs = (frame.length / sampleRate) * 1000;
        const bargeThreshold = threshold * 1.15;
        if (rms >= bargeThreshold) {
          this.bargeInSpeechMs += frameMs;
          if (this.bargeInSpeechMs >= this.bargeInHoldMs) {
            this.bargeInSpeechMs = 0;
            this._beginSpeechSegment(now, true);
          }
        } else {
          this.bargeInSpeechMs = Math.max(0, this.bargeInSpeechMs - frameMs * 0.6);
        }
        return;
      }

      if (rms >= threshold) {
        this._beginSpeechSegment(now, false);
      } else {
        // Slowly adapt noise floor when quiet
        this.noiseFloor = this.noiseFloor * 0.97 + rms * 0.03;
      }
    } else {
      this.speechChunks.push(frame);
      this.speechSamples += frame.length;

      if (rms >= threshold * 0.78) {
        this.lastVoiceTs = now;
      } else if (now - this.lastVoiceTs >= this.silenceMs) {
        this.isSpeaking = false;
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
