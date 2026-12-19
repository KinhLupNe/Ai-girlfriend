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
    label: 'Động tác lúc rảnh (thêm một file)',
    defaults: [{ file: 'cc0/005_smartphone.vrma' }, { file: 'cc0/006_drinkwater.vrma' }]
  },
  // local: một file, hoặc danh sách (pick 'random': bốc ngẫu nhiên trong các file đang có;
  // mặc định 'first': file đầu tiên đang có). 19/12: thêm file Layla anh tải về.
  vui: { group: 'B', label: 'Vui, được khen', local: ['vroid/03-chu-V.vrma', 'layla/Jump.vrma', 'layla/Clapping.vrma'], pick: 'random', defaults: [] },
  khoe: { group: 'B', label: 'Khoe, làm điệu', local: 'vroid/06-tao-dang.vrma', defaults: [] },
  treu: { group: 'B', label: 'Trêu anh (bắn tim)', local: 'vroid/04-ban-sung.vrma', defaults: [] },
  co_vu: { group: 'B', label: 'Cổ vũ khi anh buồn, mệt', defaults: [{ file: 'cc0/007_gekirei.vrma' }] },
  giat_minh: { group: 'B', label: 'Giật mình', local: 'layla/Surprised.vrma', defaults: [{ file: 'cc0/008_gatan.vrma' }] },
  chao: { group: 'B', label: 'Chào lúc anh mở app', local: ['layla/Wave.vrma', 'vroid/02-chao-hoi.vrma'], defaults: [], fadeOut: 1 },
  ngai: { group: 'B', label: 'Ngại, đỏ mặt', local: 'layla/Blush.vrma', defaults: [] },
  buon: { group: 'B', label: 'Buồn, tủi', local: 'layla/Sad.vrma', defaults: [] },
  gian: { group: 'B', label: 'Dỗi, giận', local: 'layla/Angry.vrma', defaults: [] },
  tam_biet: { group: 'B', label: 'Tạm biệt', local: 'layla/Goodbye.vrma', defaults: [] },
  nhay: {
    group: 'C',
    label: 'Nhảy (anh bảo)',
    local: [
      'nhay/aitsutsumi-dance-hall.vrma',
      'nhay/layla-dance-1.vrma',
      'nhay/layla-dance-2.vrma',
      'nhay/layla-dance-3.vrma',
      'nhay/layla-dance-4.vrma',
      'nhay/layla-dance-5.vrma'
    ],
    pick: 'random',
    defaults: [],
    fadeOut: 1,
    shrink: 0.75
  },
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
// Vòng rảnh (anh chốt 18/12): lúc không trò chuyện, đứng yên chỉ 5–10 giây rồi làm một
// động tác ngẫu nhiên (đi lại tạo dáng, nghịch điện thoại, uống nước…), xong lại đứng yên.
// Vừa nói chuyện xong thì chờ 20 giây yên mới bắt đầu.
export const IDLE_STILL_MIN_MS = 5 * SEC;
export const IDLE_STILL_MAX_MS = 10 * SEC;
export const IDLE_QUIET_AFTER_CHAT_MS = 20 * SEC;

// Động tác rảnh. Đã đo: các file này không quay lưng lâu (001 và 01 quay một lúc rồi quay lại).
// Không dùng 004 (kết thúc quay lưng), xoay và chào (để dành cho lúc khác).
// Anh thả thêm file vào data/dong-tac/dung-cho/ thì tự vào danh sách.
const IDLE_BASE = [
  { builtin: 'cc0/005_smartphone.vrma', w: 2 },
  { builtin: 'cc0/006_drinkwater.vrma', w: 1 },
  { local: 'cc0/001_motion_pose.vrma', w: 2 },
  { local: 'vroid/06-tao-dang.vrma', w: 2 },
  { local: 'vroid/01-khoe-toan-than.vrma', w: 1 }
];
const IDLE_FOLDER = 'dung-cho/';

// Thứ tự: file anh chọn → file trên máy trong data/dong-tac (localFiles: danh sách đường
// dẫn tương đối đang có) → file CC0 đi kèm app.
// File anh chọn cho một ô (cấu hình cũ là một chuỗi, mới là danh sách).
export function slotFiles(motionSlots, slot) {
  return [].concat((motionSlots && motionSlots[slot]) || []).map((f) => String(f || '').trim()).filter(Boolean);
}

// avoid: file vừa dùng ở ô này, tránh bốc lại (trừ khi chỉ có một file).
export function slotSource(slot, motionSlots = {}, rand = Math.random(), localFiles = [], avoid = '') {
  const def = SLOTS[slot];
  if (!def) return null;
  const custom = slotFiles(motionSlots, slot);
  if (custom.length) {
    const choices = custom.length > 1 ? custom.filter((f) => f !== avoid) : custom;
    const i = Math.min(choices.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number(rand) || 0)) * choices.length));
    return { slot, path: choices[i], repeat: 1 };
  }
  const haveAll = [].concat(def.local || []).filter((f) => Array.isArray(localFiles) && localFiles.includes(f));
  const have = def.pick === 'random' && haveAll.length > 1 ? haveAll.filter((f) => f !== avoid) : haveAll;
  if (have.length) {
    const i = def.pick === 'random' ? Math.min(have.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number(rand) || 0)) * have.length)) : 0;
    return { slot, local: have[i], repeat: 1 };
  }
  const list = def.defaults || [];
  if (!list.length) return null;
  const pick = list[Math.min(list.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number(rand) || 0)) * list.length))];
  return { slot, builtin: pick.file, repeat: pick.repeat || 1 };
}

export function createDirectorState() {
  return { lastAt: -Infinity, lastBySlot: {}, performingUntil: 0, greeted: false, lastActivityAt: 0, stillSince: null, stillFor: 0, lastIdleKey: '' };
}

export function markPlayed(state, slot, now, durationMs = 0) {
  state.lastBySlot[slot] = now;
  if (SLOTS[slot]?.group === 'B') state.lastAt = now;
  if (slot === 'chao') state.greeted = true;
  if (SLOTS[slot]?.group === 'C') state.performingUntil = now + Math.max(0, durationMs);
}

const DOWN = ['buon', 'met', 'bi_che', 'tu_che'];
// Chuyện làm Lym dỗi (personaCore POUT_IDS, trừ trêu đã có ô riêng) và anh gắt.
const HURT = ['quen_hua', 'vang_lau', 'co_gai_khac', 'chi_la_ai', 'gat'];
const POUT = ['quen_hua', 'vang_lau', 'co_gai_khac', 'chi_la_ai'];
const has = (list, id) => Array.isArray(list) && list.includes(id);

// Cả cảm xúc của Lym lẫn tình huống bộ não đọc ra phải cùng chỉ một hướng.
function reactionFor(emotion, situationIds) {
  if (has(situationIds, 'khen_em') && emotion === 'shy') return 'ngai';
  if (has(situationIds, 'khen_em') && ['happy', 'excited'].includes(emotion)) return 'vui';
  if (has(situationIds, 'treu_em') && ['teasing', 'tsundere'].includes(emotion)) return 'treu';
  if (has(situationIds, 'khoe') && ['happy', 'excited', 'teasing'].includes(emotion)) return 'khoe';
  // Anh buồn, mệt: cổ vũ, trừ khi anh muốn yên (buon_im) hay Lym đang giận, đang trêu.
  if (DOWN.some((id) => has(situationIds, id)) && !has(situationIds, 'buon_im') && !['angry', 'teasing', 'tsundere'].includes(emotion)) {
    return 'co_vu';
  }
  // Lym dỗi thật (giận khi bị lơ, quên hứa, nhắc cô gái khác); anh gắt thì Lym dịu, không giận lại.
  if (POUT.some((id) => has(situationIds, id)) && ['angry', 'tsundere'].includes(emotion)) return 'gian';
  if (HURT.some((id) => has(situationIds, id)) && emotion === 'sad') return 'buon';
  return null;
}

export function chooseReaction({ emotion = 'neutral', situationIds = [], isGreeting = false, isFarewell = false, guest = false, now = Date.now(), state, available = () => true } = {}) {
  if (!state || now < state.performingUntil) return null;
  // Anh chào tạm biệt: vẫy tay, không chờ luật 2,5 phút (chỉ giữ luật 10 phút mỗi ô).
  if (isFarewell) {
    if (!available('tam_biet')) return null;
    if (now - (state.lastBySlot.tam_biet ?? -Infinity) < SLOT_REPEAT_MS) return null;
    return 'tam_biet';
  }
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

export function idlePool(localFiles = [], motionSlots = {}) {
  const local = Array.isArray(localFiles) ? localFiles : [];
  const pool = IDLE_BASE.filter((e) => e.builtin || local.includes(e.local)).map((e) => ({ ...e }));
  for (const f of local) if (f.startsWith(IDLE_FOLDER)) pool.push({ local: f, w: 2 });
  for (const custom of slotFiles(motionSlots, 'dung_cho_phu')) pool.push({ path: custom, w: 2 });
  return pool;
}

const keyOf = (e) => e.path || e.local || e.builtin;

// Chọn ngẫu nhiên theo trọng số, tránh đúng động tác vừa làm (trừ khi chỉ có một).
export function pickIdle(pool, lastKey = '', rand = Math.random()) {
  if (!Array.isArray(pool) || !pool.length) return null;
  const choices = pool.length > 1 ? pool.filter((e) => keyOf(e) !== lastKey) : pool;
  const total = choices.reduce((sum, e) => sum + (e.w || 1), 0);
  let x = Math.max(0, Math.min(0.999999, Number(rand) || 0)) * total;
  for (const e of choices) {
    x -= e.w || 1;
    if (x < 0) return e;
  }
  return choices[choices.length - 1];
}

// Gọi đều đặn (mỗi giây). Trả true khi tới lúc làm một động tác rảnh.
// playing: đang làm động tác; busy: đang trò chuyện (Lym đang nghĩ, nói, hay đang Live).
export function idleTick(state, { now = Date.now(), playing = false, busy = false, rand = Math.random() } = {}) {
  if (!state) return false;
  if (playing || busy || now < state.performingUntil || now - state.lastActivityAt < IDLE_QUIET_AFTER_CHAT_MS) {
    state.stillSince = null;
    return false;
  }
  if (state.stillSince == null) {
    state.stillSince = now;
    state.stillFor = IDLE_STILL_MIN_MS + Math.max(0, Math.min(1, Number(rand) || 0)) * (IDLE_STILL_MAX_MS - IDLE_STILL_MIN_MS);
    return false;
  }
  if (now - state.stillSince < state.stillFor) return false;
  state.stillSince = null;
  return true;
}
