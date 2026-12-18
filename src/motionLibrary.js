// 2.3k (18/12/2026): Lym tự dùng động tác .vrma. Hàm thuần: bảng ô, chọn phản ứng,
// lời anh bảo biểu diễn, đứng chờ phụ. Phát động tác nằm ở vrmStage.playMotion.
// Số đo từng file và lý do chia nhóm: docs/superpowers/plans/2026-12-18-dong-tac-tu-nhien.md.

const SEC = 1000;
const MIN = 60 * SEC;

// Nhóm A: đứng chờ phụ. B: phản ứng ngắn Lym tự làm. C: biểu diễn khi anh bảo.
// defaults: chỉ file CC0 đi kèm app (public/animations/cc0). File VRoid và bài nhảy
// anh tự chọn trong Cài đặt (motionSlots), vì giấy phép không cho phân phối lại.
export const SLOTS = {
  dung_cho_phu: {
    group: 'A',
    label: 'Đứng chờ đổi dáng',
    defaults: [{ file: 'cc0/005_smartphone.vrma' }, { file: 'cc0/006_drinkwater.vrma' }]
  },
  vui: { group: 'B', label: 'Vui, được khen (chữ V)', defaults: [] },
  khoe: { group: 'B', label: 'Khoe, làm điệu', defaults: [] },
  treu: { group: 'B', label: 'Trêu anh (bắn tim)', defaults: [] },
  co_vu: { group: 'B', label: 'Cổ vũ khi anh buồn, mệt', defaults: [{ file: 'cc0/007_gekirei.vrma' }] },
  giat_minh: { group: 'B', label: 'Giật mình', defaults: [{ file: 'cc0/008_gatan.vrma' }] },
  chao: { group: 'B', label: 'Chào lúc anh mở app', defaults: [], fadeOut: 1 },
  nhay: { group: 'C', label: 'Nhảy (anh bảo)', defaults: [], fadeOut: 1, shrink: 0.75 },
  xoay: { group: 'C', label: 'Xoay một vòng (anh bảo)', defaults: [], fadeOut: 1 },
  khoe_do: { group: 'C', label: 'Khoe đồ (anh bảo)', defaults: [], fadeOut: 1 },
  tap: { group: 'C', label: 'Tập thể dục (anh bảo)', defaults: [{ file: 'cc0/003_humidai.vrma', repeat: 4 }] },
  xin_loi: { group: 'C', label: 'Quỳ xin lỗi (anh bảo đùa)', defaults: [{ file: 'cc0/002_dogeza.vrma' }] }
};

// Live: model gọi vrm_action với tham số dong_tac (không có đứng chờ và chào lúc mở app).
export const LIVE_MOTION_SLOTS = Object.keys(SLOTS).filter((id) => id !== 'dung_cho_phu' && id !== 'chao');
export const PERFORM_SLOTS = Object.keys(SLOTS).filter((id) => SLOTS[id].group === 'C');

// Luật thưa: phản ứng nhóm B cách nhau ít nhất 2,5 phút; mỗi ô không lặp trong 10 phút.
export const REACTION_GAP_MS = 2.5 * MIN;
export const SLOT_REPEAT_MS = 10 * MIN;
// Đứng chờ phụ: anh im ít nhất 2 phút, cách lần trước ít nhất 4 phút.
export const IDLE_QUIET_MS = 2 * MIN;
export const IDLE_GAP_MS = 4 * MIN;

export function slotSource(slot, motionSlots = {}, rand = Math.random()) {
  const def = SLOTS[slot];
  if (!def) return null;
  const custom = String((motionSlots && motionSlots[slot]) || '').trim();
  if (custom) return { slot, path: custom, repeat: 1 };
  const list = def.defaults || [];
  if (!list.length) return null;
  const pick = list[Math.min(list.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number(rand) || 0)) * list.length))];
  return { slot, builtin: pick.file, repeat: pick.repeat || 1 };
}

export function createDirectorState() {
  return { lastAt: -Infinity, lastBySlot: {}, performingUntil: 0, greeted: false, lastActivityAt: 0 };
}

export function markPlayed(state, slot, now, durationMs = 0) {
  state.lastBySlot[slot] = now;
  if (SLOTS[slot]?.group === 'B') state.lastAt = now;
  if (slot === 'chao') state.greeted = true;
  if (SLOTS[slot]?.group === 'C') state.performingUntil = now + Math.max(0, durationMs);
}

const DOWN = ['buon', 'met', 'bi_che', 'tu_che'];
const has = (list, id) => Array.isArray(list) && list.includes(id);

// Cả cảm xúc của Lym lẫn tình huống bộ não đọc ra phải cùng chỉ một hướng.
function reactionFor(emotion, situationIds) {
  if (has(situationIds, 'khen_em') && ['happy', 'excited'].includes(emotion)) return 'vui';
  if (has(situationIds, 'treu_em') && ['teasing', 'tsundere'].includes(emotion)) return 'treu';
  if (has(situationIds, 'khoe') && ['happy', 'excited', 'teasing'].includes(emotion)) return 'khoe';
  // Anh buồn, mệt: cổ vũ, trừ khi anh muốn yên (buon_im) hay Lym đang giận, đang trêu.
  if (DOWN.some((id) => has(situationIds, id)) && !has(situationIds, 'buon_im') && !['angry', 'teasing', 'tsundere'].includes(emotion)) {
    return 'co_vu';
  }
  return null;
}

export function chooseReaction({ emotion = 'neutral', situationIds = [], isGreeting = false, guest = false, now = Date.now(), state, available = () => true } = {}) {
  if (!state || now < state.performingUntil) return null;
  if (isGreeting) {
    if (guest || state.greeted || !available('chao')) return null;
    return 'chao';
  }
  const slot = reactionFor(emotion, situationIds);
  if (!slot || !available(slot)) return null;
  if (now - state.lastAt < REACTION_GAP_MS) return null;
  if (now - (state.lastBySlot[slot] ?? -Infinity) < SLOT_REPEAT_MS) return null;
  return slot;
}

// Biểu diễn: chỉ nhóm C, chỉ khi không có khách và ô có file.
export function choosePerform({ slot, guest = false, state, available = () => true } = {}) {
  if (!slot || SLOTS[slot]?.group !== 'C' || guest || !state || !available(slot)) return null;
  return slot;
}

// Luật dự phòng khi không hỏi được Decision: anh bảo rõ Lym làm động tác.
const PERFORM_RULES = [
  ['nhay', /(nhảy|múa)\s*(đi|nào|cho anh|cho em|một bài|1 bài|xem|thử|coi)/],
  ['xoay', /xoay\s*(một|1)?\s*vòng/],
  ['khoe_do', /(cho anh xem|khoe)\s*(bộ\s*)?(đồ|quần áo|váy|trang phục)/],
  ['tap', /tập\s*thể\s*dục/],
  ['xin_loi', /quỳ\s*(xuống|lạy)/]
];

export function matchPerformRequest(text) {
  const t = String(text || '').normalize('NFC').toLowerCase();
  if (!t.trim()) return null;
  for (const [slot, re] of PERFORM_RULES) if (re.test(t)) return slot;
  return null;
}

export function shouldIdleVariant({ now = Date.now(), state, busy = false } = {}) {
  if (!state || busy || now < state.performingUntil) return false;
  if (now - state.lastActivityAt < IDLE_QUIET_MS) return false;
  return now - (state.lastBySlot.dung_cho_phu ?? -Infinity) >= IDLE_GAP_MS;
}
