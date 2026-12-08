// Lym answers in 1–3 short messages, one per line (bổ sung 3, 09/12/2026).
// The chat window and the bubble over her show them one after another, like
// someone texting: the first at once, each next one after a short pause that
// grows with the length of the one before, with "đang gõ…" in between.
export const MAX_TINS = 3;
const BASE_DELAY_MS = 700;
const PER_CHAR_MS = 30;
const MAX_DELAY_MS = 2500;

export function splitTins(text = '', max = MAX_TINS) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 1), lines.slice(max - 1).join(' ')];
}

export function tinDelayMs(prevTin = '') {
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS + PER_CHAR_MS * String(prevTin).length);
}

export class TinRevealer {
  constructor({ onRender = () => {}, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (h) => clearTimeout(h) } = {}) {
    this.onRender = onRender;
    this.now = now;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.tins = [];
    this.shown = 0;
    this.lastRevealAt = 0;
    this.timer = null;
  }

  get done() {
    return this.shown >= this.tins.length;
  }

  // The whole visible text so far (it grows while the reply streams in).
  update(text) {
    this.tins = splitTins(text);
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
    while (this.shown < this.tins.length) {
      const due = this.lastRevealAt + tinDelayMs(this.tins[this.shown - 1]);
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
