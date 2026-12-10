// Lym answers in 1–3 short messages, one per line (bổ sung 3, 09/12/2026).
// The chat window and the bubble over her show them one after another, like
// someone texting: the first at once, each next one after a short pause that
// grows with the length of the one before, with "đang gõ…" in between.
export const MAX_TINS = 3;
// Voice off: time to read the previous message plus a random "typing" pause.
const READ_BASE_MS = 300;
const READ_PER_CHAR_MS = 25;
const READ_MAX_MS = 1500;
const PAUSE_MIN_MS = 700;
const PAUSE_SPAN_MS = 1800;
// Voice on: the next message waits for the voice; if the voice says
// nothing for this long (failed, cut), show it anyway.
export const VOICE_STALL_MS = 12000;

export function splitTins(text = '', max = MAX_TINS) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 1), lines.slice(max - 1).join(' ')];
}

export function tinDelayMs(prevTin = '', rand = Math.random) {
  const read = Math.min(READ_MAX_MS, READ_BASE_MS + READ_PER_CHAR_MS * String(prevTin).length);
  const pause = PAUSE_MIN_MS + Math.min(0.999999, Math.max(0, Number(rand()) || 0)) * PAUSE_SPAN_MS;
  return Math.round(read + pause);
}

export class TinRevealer {
  constructor({
    onRender = () => {},
    now = () => Date.now(),
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (h) => clearTimeout(h),
    rand = Math.random
  } = {}) {
    this.rand = rand;
    this.voicePaced = false;
    this.allowed = 1;
    this.delays = [];
    this.onRender = onRender;
    this.now = now;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.tins = [];
    this.shown = 0;
    this.lastRevealAt = 0;
    this.timer = null;
    this.cutAt = null;
  }

  get done() {
    return this.shown >= this.tins.length;
  }

  // The whole visible text so far (it grows while the reply streams in).
  update(text) {
    this.tins = splitTins(text);
    if (this.cutAt != null) {
      this.tins = this.tins.slice(0, this.cutAt);
      this.shown = Math.min(this.shown, this.tins.length);
      this._render();
      return;
    }
    this._tick();
  }

  // 2.3f: he spoke over her: only the first n messages (the ones she said)
  // stay; the rest are dropped, even when their text arrives later.
  cut(count) {
    this._clear();
    this.cutAt = Math.max(0, Math.floor(Number(count) || 0));
    this.tins = this.tins.slice(0, this.cutAt);
    this.shown = this.tins.length;
    this._render();
  }

  // Voice on: the next message shows when the voice reaches it (allow).
  setVoicePaced(on) {
    this.voicePaced = Boolean(on);
  }

  allow(count) {
    this.allowed = Math.max(this.allowed, Number(count) || 0);
    this.lastRevealAt = this.now();
    this._tick();
  }

  // Show everything now (turn switched, history redrawn).
  flush() {
    this._clear();
    this.shown = this.tins.length;
    this._render();
  }

  dispose() {
    this._clear();
  }

  _clear() {
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
  }

  _tick() {
    this._clear();
    const t = this.now();
    if (this.shown === 0 && this.tins.length > 0) {
      this.shown = 1;
      this.lastRevealAt = t;
    }
    if (this.voicePaced) {
      if (this.allowed > this.shown && this.shown < this.tins.length) {
        this.shown = Math.min(this.tins.length, this.allowed);
        this.lastRevealAt = t;
      }
      if (this.shown < this.tins.length) {
        const due = this.lastRevealAt + VOICE_STALL_MS;
        if (t >= due) {
          this.shown += 1;
          this.allowed = Math.max(this.allowed, this.shown);
          this.lastRevealAt = t;
        }
        if (this.shown < this.tins.length) this.timer = this.setTimer(() => this._tick(), Math.max(1, this.lastRevealAt + VOICE_STALL_MS - t));
      }
      this._render();
      return;
    }
    while (this.shown < this.tins.length) {
      // One random pause per gap, drawn once so redraws do not reshuffle it.
      if (this.delays[this.shown] == null) this.delays[this.shown] = tinDelayMs(this.tins[this.shown - 1], this.rand);
      const due = this.lastRevealAt + this.delays[this.shown];
      if (t < due) {
        this.timer = this.setTimer(() => this._tick(), due - t);
        break;
      }
      this.shown += 1;
      this.lastRevealAt = t;
    }
    this._render();
  }

  _render() {
    this.onRender(this.tins.slice(0, this.shown), { typing: this.shown < this.tins.length });
  }
}
