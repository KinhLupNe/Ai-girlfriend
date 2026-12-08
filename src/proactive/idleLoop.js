// Lym's idle loop (stage 2.2I), after Amica Life: wait a random while, skip
// about a quarter of the time, never interrupt her own turn. The main process
// decides whether she may speak (clock, machine idle, fullscreen, daily cap),
// gathers topics, runs the turn, and says how long to wait before asking again.

const FIRST_DELAY_MS = 20 * 60 * 1000;
const BUSY_RETRY_MS = 2 * 60 * 1000;
const SKIP_CHANCE = 0.25;

export class IdleLoop {
  constructor({
    api,
    turnManager,
    isLiveOn = () => false,
    isWatchOn = () => false,
    rand = Math.random,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id)
  } = {}) {
    this.api = api;
    this.turnManager = turnManager;
    this.isLiveOn = isLiveOn;
    this.isWatchOn = isWatchOn;
    this.rand = rand;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.stopped = false;
    this.timer = null;
    this.lastDelayMs = FIRST_DELAY_MS;
    this.lastMode = 'normal';
  }

  start() {
    this.stop();
    this.stopped = false;
    this._schedule(FIRST_DELAY_MS);
  }

  stop() {
    this.stopped = true;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
  }

  // Main says when to ask next (he invited a chat, set a time, asked for company).
  reschedule(ms, mode = 'normal') {
    if (this.stopped || !(Number(ms) > 0)) return;
    this.lastDelayMs = Number(ms);
    this.lastMode = mode || 'normal';
    this._schedule(Number(ms));
  }

  _schedule(ms) {
    if (this.timer) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.tick();
    }, ms);
  }

  async tick() {
    if (this.stopped) return;
    // The random skip is only for her own unprompted messages: a callback he
    // asked for, a chat follow-up or company must not be delayed by it.
    if (this.lastMode === 'normal' && Number(this.rand()) < SKIP_CHANCE) {
      this._schedule(this.lastDelayMs);
      return;
    }
    if (this.turnManager?.isBusy?.()) {
      this._schedule(BUSY_RETRY_MS);
      return;
    }
    let res = null;
    try {
      res = await this.api?.tryProactive?.({
        lymBusy: Boolean(this.turnManager?.isBusy?.()),
        liveOn: Boolean(this.isLiveOn()),
        watchOn: Boolean(this.isWatchOn())
      });
    } catch {
      res = null;
    }
    if (res?.spoke && res.turn?.reply) {
      this.turnManager.presentProactiveTurn({
        reply: res.turn.reply,
        emotion: res.turn.emotion || 'neutral',
        badge: res.turn.badge,
        // Main's id for this turn: voice and screen land on the right trace (2.3c).
        turnId: res.turn.turnId
      });
    }
    if (Number(res?.nextDelayMs) > 0) this.lastDelayMs = Number(res.nextDelayMs);
    if (res?.mode) this.lastMode = res.mode;
    if (!this.stopped) this._schedule(this.lastDelayMs);
  }

}
