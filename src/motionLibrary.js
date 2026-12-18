// 2.3k (18/12/2026): Lym tự dùng động tác .vrma. Hàm thuần: bảng ô, chọn phản ứng,
// lời anh bảo biểu diễn, đứng chờ phụ. Phát động tác nằm ở vrmStage.playMotion.
// Số đo từng file và lý do chia nhóm: docs/superpowers/plans/2026-12-18-dong-tac-tu-nhien.md.

const SEC = 1000;
const MIN = 60 * SEC;

// Nhóm A: đứng chờ phụ. B: phản ứng ngắn Lym tự làm. C: biểu diễn khi anh bảo.
// defaults: chỉ file CC0 đi kèm app (public/animations/cc0). File VRoid và bài nhảy
// không được phân phối lại, nên chỉ nằm trên máy anh: anh chọn trong Cài đặt (motionSlots),
// hoặc để trong data/dong-tac đúng tên ở `local` thì app tự dùng làm mặc định.
export const SLOTS = {
  dung_cho_phu: {
    group: 'A',
    label: 'Đứng chờ đổi dáng',
    defaults: [{ file: 'cc0/005_smartphone.vrma' }, { file: 'cc0/006_drinkwater.vrma' }]
  },
  vui: { group: 'B', label: 'Vui, được khen (chữ V)', local: 'vroid/03-chu-V.vrma', defaults: [] },
  khoe: { group: 'B', label: 'Khoe, làm điệu', local: 'vroid/06-tao-dang.vrma', defaults: [] },
  treu: { group: 'B', label: 'Trêu anh (bắn tim)', local: 'vroid/04-ban-sung.vrma', defaults: [] },
  co_vu: { group: 'B', label: 'Cổ vũ khi anh buồn, mệt', defaults: [{ file: 'cc0/007_gekirei.vrma' }] },
  giat_minh: { group: 'B', label: 'Giật mình', defaults: [{ file: 'cc0/008_gatan.vrma' }] },
  chao: { group: 'B', label: 'Chào lúc anh mở app', local: 'vroid/02-chao-hoi.vrma', defaults: [], fadeOut: 1 },
  nhay: { group: 'C', label: 'Nhảy (anh bảo)', local: 'nhay/aitsutsumi-dance-hall.vrma', defaults: [], fadeOut: 1, shrink: 0.75 },
  xoay: { group: 'C', label: 'Xoay một vòng (anh bảo)', local: 'vroid/05-xoay-vong.vrma', defaults: [], fadeOut: 1 },
  khoe_do: { group: 'C', label: 'Khoe đồ (anh bảo)', local: 'vroid/01-khoe-toan-than.vrma', defaults: [], fadeOut: 1 },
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

// Thứ tự: file anh chọn → file trên máy trong data/dong-tac (localFiles: danh sách đường
// dẫn tương đối đang có) → file CC0 đi kèm app.
export function slotSource(slot, motionSlots = {}, rand = Math.random(), localFiles = []) {
  const def = SLOTS[slot];
  if (!def) return null;
  const custom = String((motionSlots && motionSlots[slot]) || '').trim();
  if (custom) return { slot, path: custom, repeat: 1 };
  if (def.local && Array.isArray(localFiles) && localFiles.includes(def.local)) return { slot, local: def.local, repeat: 1 };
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
// Rà soát 2.3k: phải có đuôi mệnh lệnh (đi, nào, cho anh xem…) đứng trọn chữ, và câu phải
// nhắm vào Lym (có "em", bắt đầu bằng chính động tác, hoặc có "cho anh"), để câu kể chuyện
// như "con mèo nhảy đi đâu rồi", "sáng nay anh tập thể dục rồi" không bị bắt.
const END = '(?=$|[\\s,.!?])';
const PERFORM_RULES = [
  ['nhay', new RegExp(`(nhảy|múa)\\s*(một bài|1 bài)?\\s*(đi|nào|cho anh xem|cho anh coi|xem nào)${END}`)],
  ['xoay', new RegExp(`xoay\\s*(một|1)\\s*vòng\\s*(đi|nào|cho anh xem|cho anh coi)${END}`)],
  ['khoe_do', new RegExp(`(cho anh xem|khoe cho anh|khoe anh)\\s*(bộ\\s*)?(đồ|quần áo|váy|trang phục)`)],
  ['tap', new RegExp(`tập\\s*thể\\s*dục\\s*(với anh|cùng anh|đi|nào)${END}`)],
  ['xin_loi', new RegExp(`quỳ\\s*(xuống|lạy)(\\s*xin lỗi)?\\s*(đi|nào)${END}`)]
];
const VERBS = /^(em\s+)?(nhảy|múa|xoay|tập|quỳ|khoe|cho anh)/;

function addressesLym(t) {
  return /(^|\s)em(\s|$|[,.!?])/.test(t) || VERBS.test(t) || t.includes('cho anh');
}

export function matchPerformRequest(text) {
  const t = String(text || '').normalize('NFC').toLowerCase().trim();
  if (!t || !addressesLym(t)) return null;
  for (const [slot, re] of PERFORM_RULES) if (re.test(t)) return slot;
  return null;
}

// Lời anh bảo biểu diễn: Decision trả lời rồi thì theo Decision ('none' là không bảo);
// Decision không trả lời (tắt, lỗi, chậm) thì mới dùng luật từ khoá.
export function resolvePerform(decisionPerform, userText) {
  if (decisionPerform === 'none') return null;
  if (decisionPerform && SLOTS[decisionPerform]?.group === 'C') return decisionPerform;
  return matchPerformRequest(userText);
}

export function shouldIdleVariant({ now = Date.now(), state, busy = false } = {}) {
  if (!state || busy || now < state.performingUntil) return false;
  if (now - state.lastActivityAt < IDLE_QUIET_MS) return false;
  return now - (state.lastBySlot.dung_cho_phu ?? -Infinity) >= IDLE_GAP_MS;
}
