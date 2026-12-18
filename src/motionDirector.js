// 2.3k (18/12/2026): nối luật chọn động tác (motionLibrary.js) với cửa sổ nhân vật.
// Nhận tín hiệu sau mỗi lượt (cảm xúc, tình huống, lời anh bảo), lời gọi của Live,
// nút "Xem thử" trong Cài đặt, và hẹn giờ đứng chờ phụ lúc anh im lâu.
import {
  SLOTS,
  REACTION_GAP_MS,
  slotSource,
  createDirectorState,
  markPlayed,
  chooseReaction,
  choosePerform,
  matchPerformRequest,
  shouldIdleVariant
} from './motionLibrary.js';

export function createMotionDirector({ api, stage, getConfig, isBusy = () => false, now = () => Date.now() }) {
  const state = createDirectorState();
  state.lastActivityAt = now();
  const slotsOf = () => (getConfig() || {}).motionSlots || {};
  const available = (slot) => Boolean(slotSource(slot, slotsOf(), 0));
  // Công tắc "Nhân vật tự đổi biểu cảm / cử chỉ" (Công cụ) tắt luôn động tác tự phát.
  const enabled = () => (getConfig() || {}).toolsVrmEnabled !== false;

  async function guestListening() {
    try {
      const a = await api.audienceGet?.();
      return Boolean(a && a.mode && a.mode !== 'solo');
    } catch {
      return false;
    }
  }

  async function play(slot) {
    const src = slotSource(slot, slotsOf());
    if (!src || !stage.currentVrm) return false;
    try {
      const bytes = await api.readMotion(src.path ? { slot, path: src.path } : { slot, builtin: src.builtin });
      const def = SLOTS[slot] || {};
      const seconds = await stage.playMotion(bytes, {
        key: src.path || src.builtin,
        repeat: src.repeat,
        fadeOut: def.fadeOut,
        shrink: def.shrink
      });
      markPlayed(state, slot, now(), seconds * 1000);
      return true;
    } catch (err) {
      api.recordError?.({ module: 'vrm', message: `Không chạy được động tác ${slot}: ${err.message}` });
      return false;
    }
  }

  // Sau mỗi lượt Lym trả lời (chế độ thường).
  async function onTurn({ emotion = 'neutral', situationIds = [], perform = null, userText = '', isGreeting = false } = {}) {
    state.lastActivityAt = now();
    if (!enabled()) return false;
    const guest = await guestListening();
    const wanted = perform || matchPerformRequest(userText);
    const performSlot = choosePerform({ slot: wanted, guest, state, available });
    if (performSlot) return play(performSlot);
    const slot = chooseReaction({ emotion, situationIds, isGreeting, guest, now: now(), state, available });
    return slot ? play(slot) : false;
  }

  // Live: model gọi vrm_action có dong_tac. Biểu diễn chỉ khi không có khách;
  // phản ứng ngắn vẫn giữ luật thưa.
  async function onLiveMotion(slot) {
    state.lastActivityAt = now();
    if (!enabled() || !SLOTS[slot] || !available(slot)) return false;
    const guest = await guestListening();
    if (SLOTS[slot].group === 'C') {
      return choosePerform({ slot, guest, state, available }) ? play(slot) : false;
    }
    if (SLOTS[slot].group !== 'B' || now() < state.performingUntil) return false;
    if (now() - state.lastAt < REACTION_GAP_MS) return false;
    return play(slot);
  }

  function noteActivity() {
    state.lastActivityAt = now();
  }

  function tickIdle() {
    if (!enabled() || !available('dung_cho_phu')) return false;
    if (!shouldIdleVariant({ now: now(), state, busy: isBusy() || stage.isPlayingMotion })) return false;
    play('dung_cho_phu');
    return true;
  }

  return { onTurn, onLiveMotion, noteActivity, tickIdle, play, state };
}
