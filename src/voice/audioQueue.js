// A pause between two of her messages, like someone typing the next one:
// random 1 to 2.5 seconds (anh muốn 09/12/2026: vài giây, không lâu).
// 11/12/2026 (2.3f): a short breath between two messages (0.2–0.4 s), she
// talks on; the chat still shows each message on its own.
export function randomTinPauseMs(rand = Math.random) {
  return Math.round(200 + Math.min(0.999999, Math.max(0, Number(rand()) || 0)) * 200);
}

export class AudioQueue {
  constructor({ api, stage, onSpeakingChange, onAllFinished, onFirstAudio, onTinStart, onTinAudible, providerOverride = '' } = {}) {
    this.api = api;
    // Called when a message (tin) starts: the screen shows it as she says it.
    this.onTinStart = onTinStart || (() => {});
    // 2.3f: called when a message really starts playing (its voice is ready).
    // Cut off later, only messages that reached this point count as said.
    this.onTinAudible = onTinAudible || (() => {});
    this.stage = stage;
    this.onSpeakingChange = onSpeakingChange || (() => {});
    this.onAllFinished = onAllFinished || (() => {});
    this.onFirstAudio = onFirstAudio || (() => {});
    this.providerOverride = String(providerOverride || '');

    this.audioCtx = null;
    this.currentSource = null;
    this.currentPlaybackCleanup = null;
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

  setProviderOverride(provider = '') {
    this.providerOverride = String(provider || '').trim();
  }

  startTurn(turnId) {
    this.stopAndClear();
    this.activeTurnId = turnId;
    this.lastTinIndex = null;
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

  enqueue(turnId, text, emotion, { tinIndex = null } = {}) {
    const clean = String(text || '').trim();
    if (!clean || turnId !== this.activeTurnId) return;
    if (!this.ttsEnabled) return;

    this.queue.push({ turnId, epoch: this.epoch, text: clean, emotion, tinIndex });
    if (this.draining) {
      this._startSynthesis(this._nextTextItem());
    } else {
      this._drain();
    }
  }

  // Silence between two messages; skipped when the turn is interrupted.
  enqueuePause(turnId, ms) {
    if (turnId !== this.activeTurnId || !this.ttsEnabled) return;
    this.queue.push({ turnId, epoch: this.epoch, pause: Math.max(0, Number(ms) || 0) });
    if (!this.draining) this._drain();
  }

  _nextTextItem() {
    return this.queue.find((q) => !q.pause) || null;
  }

  async _ensureAudioContext() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.audioCtx.state === 'suspended') {
      await Promise.race([
        this.audioCtx.resume(),
        new Promise((resolve) => setTimeout(resolve, 1500))
      ]);
    }
  }

  async _decodeBase64ToBuffer(base64) {
    await this._ensureAudioContext();
    const binStr = atob(base64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return this.audioCtx.decodeAudioData(bytes.buffer.slice(0));
  }

  _startSynthesis(item) {
    if (!item || item.pause || item.synthPromise) return;
    const expectedEpoch = item.epoch;
    item.synthPromise = this.api
      .synthesizeSpeech({
        text: item.text,
        emotion: item.emotion,
        turnId: item.turnId,
        providerOverride: this.providerOverride || undefined
      })
      .then(async (res) => {
        if (!res?.ok || !res.base64 || expectedEpoch !== this.epoch) {
          return res;
        }
        try {
          res.decodedBuffer = await this._decodeBase64ToBuffer(res.base64);
        } catch {
          // Fallback: _playBase64 will decode or handle playback error
        }
        return res;
      })
      .catch((err) => ({ ok: false, error: err?.message || 'TTS error' }));
  }

  async _drain() {
    if (this.draining) return;
    const myEpoch = this.epoch;
    this.draining = true;

    try {
      while (this.queue.length > 0) {
        if (myEpoch !== this.epoch) break;
        const item = this.queue.shift();
        if (item.epoch !== this.epoch || item.turnId !== this.activeTurnId) {
          continue;
        }

        if (item.pause) {
          // Prepare the next message's voice while she "types" it.
          this._startSynthesis(this._nextTextItem());
          await new Promise((r) => setTimeout(r, item.pause));
          continue;
        }
        if (Number.isInteger(item.tinIndex) && item.tinIndex !== this.lastTinIndex) {
          this.lastTinIndex = item.tinIndex;
          try {
            this.onTinStart(item.turnId, item.tinIndex);
          } catch {
            // the screen must never stop the voice
          }
        }

        // Synthesize current item, and prefetch immediate next item
        this._startSynthesis(item);
        this._startSynthesis(this._nextTextItem());

        const res = await item.synthPromise;
        if (myEpoch !== this.epoch || item.epoch !== this.epoch || item.turnId !== this.activeTurnId) {
          break;
        }
        if (!res?.ok || !res.base64) {
          if (res?.error && !res.aborted) {
            this.api.recordError?.({ module: 'tts', message: res.error });
          }
          continue;
        }

        // Prefetch next queued sentence if it arrived while current item synthesized
        this._startSynthesis(this._nextTextItem());

        if (!this.firstAudioReported) {
          this.firstAudioReported = true;
          this.onFirstAudio(item.turnId);
        }

        this.spokenChunks.push(item.text);
        if (Number.isInteger(item.tinIndex)) {
          try {
            this.onTinAudible(item.turnId, item.tinIndex);
          } catch {
            // counting must never stop the voice
          }
        }
        try {
          await this._playBase64(res.base64, item.epoch, item.turnId, res.decodedBuffer || null);
        } catch (err) {
          this.api.recordError?.({
            module: 'audio',
            message: err?.message || 'Audio playback error'
          });
        }
      }
    } finally {
      if (myEpoch === this.epoch) {
        this.draining = false;
        if (this.isPlaying) {
          this._setPlaying(false);
        }
        if (this.streamDoneForTurn && this.queue.length === 0) {
          this.onAllFinished(this.activeTurnId);
        }
      }
    }
  }

  _setPlaying(playing) {
    if (this.isPlaying !== playing) {
      this.isPlaying = playing;
      this.onSpeakingChange(playing);
    }
  }

  async _playBase64(base64, expectedEpoch, expectedTurnId, preDecodedBuffer = null) {
    await this._ensureAudioContext();
    if (expectedEpoch !== this.epoch || expectedTurnId !== this.activeTurnId) return;

    const audioBuffer = preDecodedBuffer || (await this._decodeBase64ToBuffer(base64));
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
        if (this.currentPlaybackCleanup === cleanup) {
          this.currentPlaybackCleanup = null;
        }
        this.stage?.setLipSyncLevel(0);
        resolve();
      };

      this.currentPlaybackCleanup = cleanup;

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
    this.draining = false;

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

    const cleanup = this.currentPlaybackCleanup;
    this.currentPlaybackCleanup = null;
    if (cleanup) {
      cleanup();
    }

    this.stage?.setLipSyncLevel(0);
    this._setPlaying(false);
    return this.spokenChunks.join(' ').trim();
  }
}
