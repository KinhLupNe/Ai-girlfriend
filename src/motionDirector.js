// 2.3k (18/12/2026): nối luật chọn động tác (motionLibrary.js) với cửa sổ nhân vật.
// Nhận tín hiệu sau mỗi lượt (cảm xúc, tình huống, lời anh bảo), lời gọi của Live,
// nút "Xem thử" trong Cài đặt, và hẹn giờ đứng chờ phụ lúc anh im lâu.
import {
  SLOTS,
  REACTION_GAP_MS,
  SLOT_REPEAT_MS,
  slotSource,
  createDirectorState,
  markPlayed,
  chooseReaction,
  choosePerform,
  resolvePerform,
  idlePool,
  pickIdle,
  idleTick
} from './motionLibrary.js';

export function createMotionDirector({ api, stage, getConfig, isBusy = () => false, now = () => Date.now() }) {
  const state = createDirectorState();
  state.lastActivityAt = now();
  state.loading = false;
  // Động tác dừng (xong, bị thay, đổi model): hết khoá "đang biểu diễn" (rà soát 2.3k).
  stage.onMotionEnd = () => {
    state.performingUntil = 0;
  };
  const slotsOf = () => (getConfig() || {}).motionSlots || {};
  // File trong data/dong-tac (đọc lúc mở, đọc lại khi bấm Xem thử).
  let localFiles = [];
  const refreshLocal = () =>
    Promise.resolve(api.listLocalMotions?.())
      .then((list) => {
        localFiles = Array.isArray(list) ? list : [];
      })
      .catch(() => {});
  refreshLocal();
  const available = (slot) => Boolean(slotSource(slot, slotsOf(), 0, localFiles));
  // Công tắc "Nhân vật tự đổi biểu cảm / cử chỉ" (Công cụ) tắt luôn động tác tự phát.
  const enabled = () => (getConfig() || {}).toolsVrmEnabled !== false;

  // Không đọc được thì coi như có khách (an toàn: không biểu diễn), giống phía main.
  async function guestListening() {
    try {
      if (!api.audienceGet) return false;
      const a = await api.audienceGet();
      return Boolean(a && a.mode && a.mode !== 'solo');
    } catch {
      return true;
    }
  }

  // preview: nút "Xem thử" trong Cài đặt, không tính vào luật thưa.
  // source: chỉ định sẵn file (vòng rảnh chọn từ danh sách động tác rảnh).
  async function play(slot, { preview = false, source = null } = {}) {
    state.lastFileBySlot = state.lastFileBySlot || {};
    const src = source
      ? { slot, repeat: 1, ...source }
      : slotSource(slot, slotsOf(), Math.random(), localFiles, state.lastFileBySlot[slot]);
    if (!src || !stage.currentVrm || state.loading) return false;
    const key = src.path || (src.local ? `local:${src.local}` : src.builtin);
    state.lastFileBySlot[slot] = src.path || src.local || src.builtin;
    const token = state.playToken || 0;
    state.loading = true;
    try {
      // Clip đã dựng cho model này thì khỏi đọc lại file (bài nhảy vài MB).
      const bytes = stage.hasMotionClip?.(key)
        ? null
        : await api.readMotion(
            src.path ? { slot, path: src.path } : src.local ? { slot, local: src.local } : { slot, builtin: src.builtin }
          );
      // Anh bắt đầu nói trong lúc đang đọc file: bỏ động tác này.
      if (!preview && (state.playToken || 0) !== token) return false;
      const def = SLOTS[slot] || {};
      const seconds = await stage.playMotion(bytes, { key, repeat: src.repeat, fadeOut: def.fadeOut, shrink: def.shrink });
      if (!preview) markPlayed(state, slot, now(), seconds * 1000);
      return seconds > 0;
    } catch (err) {
      // Rà soát 2.3k: file hỏng hay bị xoá thì vẫn tính là đã thử, để không thử lại mỗi 15 giây.
      if (!preview) markPlayed(state, slot, now(), 0);
      api.recordError?.({ module: 'vrm', message: `Không chạy được động tác ${slot}: ${err.message}` });
      return false;
    } finally {
      state.loading = false;
    }
  }

  // Sau mỗi lượt Lym trả lời (chế độ thường).
  async function onTurn({ emotion = 'neutral', situationIds = [], perform = null, userText = '', isGreeting = false, isFarewell = false } = {}) {
    state.lastActivityAt = now();
    if (!enabled()) return false;
    const guest = await guestListening();
    const wanted = resolvePerform(perform, userText);
    const performSlot = choosePerform({ slot: wanted, guest, state, available });
    if (performSlot) return play(performSlot);
    const slot = chooseReaction({ emotion, situationIds, isGreeting, isFarewell, guest, now: now(), state, available });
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
    if (now() - (state.lastBySlot[slot] ?? -Infinity) < SLOT_REPEAT_MS) return false;
    return play(slot);
  }

  function noteActivity() {
    state.lastActivityAt = now();
  }

  // Anh bắt đầu nói hoặc gõ (anh chốt 18/12): dừng động tác đang làm (kể cả đang đọc file),
  // về dáng đứng, và vòng rảnh đếm lại từ đầu.
  function onUserSpeaking() {
    state.lastActivityAt = now();
    state.stillSince = null;
    state.playToken = (state.playToken || 0) + 1;
    stage.stopMotion?.(0.4);
  }

  // Vòng rảnh: gọi mỗi giây. Đứng yên 5–10 giây rồi làm một động tác rảnh ngẫu nhiên.
  function tickIdle() {
    if (!enabled() || !stage.currentVrm || state.loading) return false;
    const go = idleTick(state, { now: now(), playing: stage.isPlayingMotion, busy: isBusy() });
    if (!go) return false;
    const pick = pickIdle(idlePool(localFiles, slotsOf()), state.lastIdleKey);
    if (!pick) return false;
    state.lastIdleKey = pick.path || pick.local || pick.builtin;
    play('dung_cho_phu', { source: { path: pick.path, local: pick.local, builtin: pick.builtin } });
    return true;
  }

  const preview = async (slot) => {
    await refreshLocal();
    return play(slot, { preview: true });
  };
  return { onTurn, onLiveMotion, noteActivity, onUserSpeaking, tickIdle, play, preview, state };
}
