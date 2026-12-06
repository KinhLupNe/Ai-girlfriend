export class AudioQueue {
  constructor({ api, stage, onSpeakingChange, onAllFinished, onFirstAudio } = {}) {
    this.api = api;
    this.stage = stage;
    this.onSpeakingChange = onSpeakingChange || (() => {});
    this.onAllFinished = onAllFinished || (() => {});
    this.onFirstAudio = onFirstAudio || (() => {});

    this.audioCtx = null;
    this.currentSource = null;
    this.lipSyncRaf = null;

    this.epoch = 0;
    this.activeTurnId = null;
    this.ttsEnabled = true;
    this.queue = [];
    this.draining = false;
    this.isPlaying = false;
    this.spokenChunks = [];
    this.streamDoneForTurn = false;
    this.firstAudioReported = false;
  }

  setTtsEnabled(enabled) {
    this.ttsEnabled = Boolean(enabled);
    if (!this.ttsEnabled) {
      this.stopAndClear();
    }
  }

  startTurn(turnId) {
    this.stopAndClear();
    this.activeTurnId = turnId;
    this.streamDoneForTurn = false;
    this.firstAudioReported = false;
    this.spokenChunks = [];
  }

  markStreamDone(turnId) {
    if (turnId !== this.activeTurnId) return;
    this.streamDoneForTurn = true;
    if (!this.draining && this.queue.length === 0 && !this.isPlaying) {
      this.onAllFinished(turnId);
    }
  }

  enqueue(turnId, text, emotion) {
    const clean = String(text || '').trim();
    if (!clean || turnId !== this.activeTurnId) return;
    if (!this.ttsEnabled) return;

    const myEpoch = this.epoch;
    // Start TTS synthesis immediately in parallel while previous sentence plays
    const synthPromise = this.api
      .synthesizeSpeech({ text: clean, emotion, turnId })
      .catch((err) => ({ ok: false, error: err?.message || 'TTS error' }));

    this.queue.push({ turnId, epoch: myEpoch, text: clean, synthPromise });
    this._drain();
  }

  async _ensureAudioContext() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
  }

  async _drain() {
    if (this.draining) return;
    this.draining = true;

    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift();
        if (item.epoch !== this.epoch || item.turnId !== this.activeTurnId) {
          continue;
        }

        const res = await item.synthPromise;
        if (item.epoch !== this.epoch || item.turnId !== this.activeTurnId) {
          continue;
        }
        if (!res?.ok || !res.base64) {
          continue;
        }

        if (!this.firstAudioReported) {
          this.firstAudioReported = true;
          this.onFirstAudio(item.turnId);
        }

        this.spokenChunks.push(item.text);
        await this._playBase64(res.base64, item.epoch, item.turnId);
      }
    } finally {
      this.draining = false;
      if (this.isPlaying) {
        this._setPlaying(false);
      }
      if (this.streamDoneForTurn && this.queue.length === 0) {
        this.onAllFinished(this.activeTurnId);
      }
    }
  }

  _setPlaying(playing) {
    if (this.isPlaying !== playing) {
      this.isPlaying = playing;
      this.onSpeakingChange(playing);
    }
  }

  async _playBase64(base64, expectedEpoch, expectedTurnId) {
    await this._ensureAudioContext();
    if (expectedEpoch !== this.epoch || expectedTurnId !== this.activeTurnId) return;

    const binStr = atob(base64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }

    const audioBuffer = await this.audioCtx.decodeAudioData(bytes.buffer.slice(0));
    if (expectedEpoch !== this.epoch || expectedTurnId !== this.activeTurnId) return;

    await new Promise((resolve) => {
      const source = this.audioCtx.createBufferSource();
      source.buffer = audioBuffer;

      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      source.connect(analyser);
      analyser.connect(this.audioCtx.destination);
      this.currentSource = source;
      this._setPlaying(true);

      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        if (this.lipSyncRaf) {
          cancelAnimationFrame(this.lipSyncRaf);
          this.lipSyncRaf = null;
        }
        if (this.currentSource === source) {
          this.currentSource = null;
        }
        this.stage?.setLipSyncLevel(0);
        resolve();
      };

      const tickLip = () => {
        if (finished || expectedEpoch !== this.epoch) return;
        analyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / dataArray.length);
        const level = Math.min(1, Math.max(0, (rms - 0.015) * 6.5));
        this.stage?.setLipSyncLevel(level);
        this.lipSyncRaf = requestAnimationFrame(tickLip);
      };

      source.onended = cleanup;
      try {
        source.start();
        tickLip();
      } catch {
        cleanup();
      }
    });
  }

  async playSingleDirect(base64) {
    this.stopAndClear();
    const myEpoch = ++this.epoch;
    this.activeTurnId = `preview-${myEpoch}`;
    await this._playBase64(base64, myEpoch, this.activeTurnId);
    this._setPlaying(false);
  }

  stopAndClear() {
    this.epoch += 1;
    this.queue = [];
    this.streamDoneForTurn = false;

    if (this.lipSyncRaf) {
      cancelAnimationFrame(this.lipSyncRaf);
      this.lipSyncRaf = null;
    }

    if (this.currentSource) {
      const src = this.currentSource;
      this.currentSource = null;
      try {
        src.onended = null;
        src.stop();
      } catch {
        // ignore stop errors
      }
    }

    this.stage?.setLipSyncLevel(0);
    this._setPlaying(false);
    return this.spokenChunks.join(' ').trim();
  }
}
