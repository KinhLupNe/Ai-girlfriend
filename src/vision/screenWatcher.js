export class ScreenWatcher {
  constructor({ api, turnManager, onStatusChange } = {}) {
    this.api = api;
    this.turnManager = turnManager;
    this.onStatusChange = onStatusChange || (() => {});

    this.active = false;
    this.timer = null;
    this.inFlight = false;
    this.config = {};
    this.lastSceneSummary = '';
    this.lastSpokeAt = 0;
  }

  configure(cfg = {}) {
    const prevInterval = this.config.visionIntervalSec;
    this.config = cfg;
    if (this.active && prevInterval !== cfg.visionIntervalSec) {
      this._scheduleTimer();
    }
  }

  start({ announce = true } = {}) {
    this.stop({ silent: true });
    this.active = true;
    this.onStatusChange(true);
    this._scheduleTimer();

    if (announce) {
      const sec = Math.max(8, Number(this.config.visionIntervalSec) || 20);
      const modeLabel =
        this.config.visionMode === 'active' ? 'cổ vũ năng nổ' : 'chỉ khi cần mới nói';
      const srcName = this.config.visionSourceName || 'màn hình';
      const msg = `Đã bật chế độ quan sát ${srcName} (${modeLabel}, kiểm tra mỗi ${sec} giây) nha~`;
      this.turnManager.presentProactiveTurn({
        reply: msg,
        emotion: 'excited',
        badge: `${this.config.badgePrefix || 'Gatebox'} · excited`
      });
    }
  }

  stop({ silent = false } = {}) {
    const wasActive = this.active;
    this.active = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.onStatusChange(false);

    if (!silent && wasActive) {
      this.turnManager.presentProactiveTurn({
        reply: 'Tạm tắt quan sát màn hình rồi nhé. Cần em soi tiếp thì bấm lại nút tay cầm nha~',
        emotion: 'neutral',
        badge: `${this.config.badgePrefix || 'Gatebox'} · neutral`
      });
    }
  }

  _scheduleTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const sec = Math.max(8, Number(this.config.visionIntervalSec) || 20);
    this.timer = setInterval(() => this._tick(), sec * 1000);
  }

  async _tick() {
    if (!this.active || this.inFlight) return;
    if (this.turnManager.isBusy()) return;

    const effectiveMode =
      this.config.visionMode === 'active' ? 'active' : 'smart';

    this.inFlight = true;
    try {
      const res = await this.api.evaluateScreenWatch({
        sourceId: this.config.visionSourceId || '',
        lastSceneSummary: this.lastSceneSummary,
        mode: effectiveMode
      });

      if (!this.active || !res?.ok || res.skipped) return;

      if (res.scene_summary) {
        this.lastSceneSummary = res.scene_summary;
        this.turnManager.setSceneSummary(res.scene_summary);
      }

      if (!(res.should_speak || res.need_ask) || !res.reply) {
        return;
      }

      const cooldownMs = Math.max(10, Number(this.config.visionCooldownSec) || 50) * 1000;
      const elapsed = Date.now() - this.lastSpokeAt;
      const isUrgent = res.urgency === 'high';

      if (!isUrgent && elapsed < cooldownMs) {
        return;
      }

      if (!this.turnManager.isBusy()) {
        const badgePrefix = this.config.badgePrefix || 'Gatebox';
        const tag = res.need_ask ? 'hỏi anh' : res.emotion || 'neutral';
        const spoke = this.turnManager.presentProactiveTurn({
          reply: res.reply,
          emotion: res.emotion || 'neutral',
          badge: `${badgePrefix} · ${tag}`
        });
        if (spoke) {
          this.lastSpokeAt = Date.now();
        }
      }
    } catch (err) {
      this.api.recordError?.({ module: 'vision', message: err?.message || 'Watch tick error' });
    } finally {
      this.inFlight = false;
    }
  }
}
