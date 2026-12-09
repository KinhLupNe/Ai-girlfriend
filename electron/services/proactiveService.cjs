// Lym starts a conversation on her own (stage 2.2I, block K9 of the brain map).
// Spec: docs/bo-nao/40-vong-cham/thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md
// Research: Amica Life (random wait, ~25% skip, never interrupt), Nomi and
// user studies (best proactivity is recalling something he told her; "miss
// you" pings are disliked), Replika complaints about messages sent "despite
// clear boundaries" (so his words "anh bận", "đừng nhắn" are obeyed).
// Code checks facts about the machine and the clock, keeps the state, and
// gathers candidate topics; his words are read by a model chain of its own
// (appraisalService.cjs since 2.2I addendum 2, its [anh:...] tag parsed by
// userAppraisal.cjs); the chat model picks a topic and writes the line, or
// stays silent.
//
// Modes (addendum, 08/12/2026):
// - normal: every 20–180 minutes when he is at the machine and not busy;
// - chat: he invited a chat; if he goes quiet 2–10 minutes she adds one line;
// - buddy: keeping him company while he works, one light line every 2–10 min;
// - callback: he said when he would be free; she checks back then.
// Pure: no network, no file access.

const FREQUENCIES = {
  it: { minMin: 90, maxMin: 180, perDay: 2 },
  vua: { minMin: 45, maxMin: 90, perDay: 4 },
  nhieu: { minMin: 20, maxMin: 45, perDay: 6 }
};
const DEFAULT_FREQUENCY = 'nhieu';
const SKIP_CHANCE = 0.25;
// "At the computer but not busy": some idle time, but not gone (inference).
const MIN_IDLE_SEC = 45;
const MAX_IDLE_SEC = 15 * 60;
const EPISODE_MIN_AGE_MS = 12 * 3600 * 1000;
const EPISODE_MAX_AGE_MS = 72 * 3600 * 1000;
const EPISODE_MIN_IMPORTANCE = 3;
const FACT_MAX_AGE_MS = 3 * 24 * 3600 * 1000;
const MAX_TOPICS = 3;
const MAX_USED_TOPICS = 200;

const MIN = 60 * 1000;
const SNOOZE_DEFAULT_MS = 60 * MIN;
const CHAT_WINDOW_MS = 60 * MIN;
// When he invited a chat and went quiet, Lym picks it up again up to three
// times: 1, then 3, then 5 minutes apart (bổ sung 3, 09/12/2026).
const FOLLOWUP_GAPS_MS = [1 * MIN, 3 * MIN, 5 * MIN];
const MAX_FOLLOWUPS = FOLLOWUP_GAPS_MS.length;
// A slot missed by this much (computer asleep, he left): the chat is over.
const FOLLOWUP_LATE_MS = 10 * MIN;
const FOLLOWUP_MIN_IDLE_SEC = 15;
const BUDDY_WINDOW_MS = 3 * 60 * MIN;
const BUDDY_MIN_MS = 2 * MIN;
const BUDDY_MAX_MS = 10 * MIN;
const BUDDY_MAX_PER_HOUR = 10;
const IGNORED_AFTER_MS = 3 * 60 * MIN;
const ENGAGEMENT_DEFAULT = 0.5;
const ACK_WINDOW_MS = 10 * MIN;
const CALLBACK_EXPIRE_MS = 2 * 60 * MIN;
const STOP_MIN_MS = 8 * 60 * MIN;

const frequencyOf = (id) => FREQUENCIES[id] || FREQUENCIES[DEFAULT_FREQUENCY];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// 0 is a real score (he dislikes proactive messages), not "missing".
const engOf = (x) => (x !== null && x !== '' && Number.isFinite(Number(x)) ? Number(x) : ENGAGEMENT_DEFAULT);

function dayKey(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nextDelayMs(frequency, rand = Math.random) {
  const f = frequencyOf(frequency);
  const r = Math.min(1, Math.max(0, Number(rand()) || 0));
  return Math.round((f.minMin + r * (f.maxMin - f.minMin)) * 60 * 1000);
}

function shouldSkip(rand = Math.random) {
  return Number(rand()) < SKIP_CHANCE;
}

function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

// Quiet hours are optional (he chose none by default). A range may cross midnight.
function inQuietHours(nowTs, cfg = {}) {
  const start = minutesOf(cfg.proactiveQuietStart);
  const end = minutesOf(cfg.proactiveQuietEnd);
  if (start === null || end === null || start === end) return false;
  const d = new Date(nowTs);
  const now = d.getHours() * 60 + d.getMinutes();
  return start < end ? now >= start && now < end : now >= start || now < end;
}

function emptyState() {
  return {
    day: '',
    countToday: 0,
    lastProactiveAt: 0,
    awaitingReply: false,
    usedTopics: [],
    snoozeUntil: 0,
    snoozeSetAt: 0,
    callbackAt: 0,
    stopDay: '',
    stopUntil: 0,
    chatUntil: 0,
    followUpAt: 0,
    followUps: 0,
    buddyUntil: 0,
    buddyTimes: [],
    buddyGapMs: 0,
    engagement: ENGAGEMENT_DEFAULT
  };
}

// Next time it is HH:MM (today, or tomorrow if already past).
function nextClockTs(hhmm, nowTs) {
  const mins = minutesOf(hhmm);
  if (mins === null) return 0;
  const d = new Date(nowTs);
  d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  if (d.getTime() <= nowTs) d.setDate(d.getDate() + 1);
  return d.getTime();
}

// What his line means for Lym's proactive talk (read by the model, see
// userAppraisal.cjs). Called after every chat turn of his.
function applyUserSignals(state = emptyState(), { appraisal = null, nowTs = Date.now(), adaptive = true, rand = Math.random } = {}) {
  const s = { ...emptyState(), ...state };
  const cues = Array.isArray(appraisal?.cues) ? appraisal.cues : [];
  const has = (c) => cues.includes(c);

  // He answered her proactive message: learn how welcome it was.
  if (s.awaitingReply && adaptive && appraisal) {
    let delta = 0.05;
    if (appraisal.state === 'vui' || has('am_ap') || has('ru_noi_chuyen') || has('ngoi_cung')) delta = 0.15;
    if (appraisal.state === 'buc_boi' || has('gat') || has('hen_sau') || has('dung_nhan')) delta = -0.2;
    s.engagement = clamp01(engOf(s.engagement) + delta);
  }
  s.awaitingReply = false;
  // He came back on his own: any pending "talk later" is moot. Not when this
  // is just "ok em" right after setting it, or a goodbye (review 2.2I addendum).
  const justSet = Number(s.snoozeSetAt) > 0 && nowTs - Number(s.snoozeSetAt) < ACK_WINDOW_MS;
  if (!justSet && !has('tam_biet')) {
    s.snoozeUntil = 0;
    s.callbackAt = 0;
  }
  // Talking during a chat keeps it going; each line of his starts a new silence.
  if (s.chatUntil > nowTs) s.chatUntil = nowTs + CHAT_WINDOW_MS;

  if (has('ru_noi_chuyen')) {
    s.chatUntil = nowTs + CHAT_WINDOW_MS;
    s.stopDay = '';
    s.stopUntil = 0;
  }
  if (has('ngoi_cung')) {
    s.buddyUntil = nowTs + BUDDY_WINDOW_MS;
    s.buddyGapMs = BUDDY_MIN_MS + Math.round(Number(rand()) * (BUDDY_MAX_MS - BUDDY_MIN_MS));
    s.lastProactiveAt = nowTs;
    s.stopDay = '';
    s.stopUntil = 0;
  }
  if (has('tam_biet')) {
    s.chatUntil = 0;
    s.buddyUntil = 0;
  }
  if (has('hen_sau')) {
    const later = appraisal?.params?.hen_sau || null;
    const when = later?.at ? nextClockTs(later.at, nowTs) : later?.minutes ? nowTs + later.minutes * MIN : 0;
    s.snoozeUntil = when || nowTs + SNOOZE_DEFAULT_MS;
    s.callbackAt = when || 0;
    s.snoozeSetAt = nowTs;
    // A clear time to talk later overrides an earlier "đừng nhắn" today.
    if (when) {
      s.stopDay = '';
      s.stopUntil = 0;
    }
    s.chatUntil = 0;
    s.buddyUntil = 0;
  }
  if (has('dung_nhan')) {
    // Quiet for the rest of today, and at least 8 hours (said at 23:50 it
    // must not wear off at midnight).
    const midnight = new Date(nowTs);
    midnight.setHours(24, 0, 0, 0);
    s.stopUntil = Math.max(midnight.getTime(), nowTs + STOP_MIN_MS);
    s.stopDay = '';
    s.snoozeSetAt = 0;
    s.chatUntil = 0;
    s.buddyUntil = 0;
    s.snoozeUntil = 0;
    s.callbackAt = 0;
  }
  return s;
}

// Her last proactive message went unanswered for hours: count it as ignored.
function expireIgnored(state = emptyState(), nowTs = Date.now()) {
  if (!state.awaitingReply || nowTs - (Number(state.lastProactiveAt) || 0) < IGNORED_AFTER_MS) return state;
  return { ...state, awaitingReply: false, engagement: clamp01(engOf(state.engagement) - 0.15) };
}

function modeOf(state = emptyState(), nowTs = Date.now(), cfg = {}) {
  if (Number(state.stopUntil) > nowTs || (state.stopDay && state.stopDay === dayKey(nowTs))) return 'stopped';
  // A callback he could not take within 2 hours (he was away) is dropped.
  if (state.callbackAt && nowTs >= state.callbackAt && nowTs <= state.callbackAt + CALLBACK_EXPIRE_MS) return 'callback';
  if (state.snoozeUntil && nowTs < state.snoozeUntil) return 'snoozed';
  if (state.chatUntil > nowTs) return 'chat';
  // The Settings switch for company counts only while proactive talk is on.
  if ((cfg.proactiveBuddy === true && cfg.proactiveEnabled !== false) || state.buddyUntil > nowTs) return 'buddy';
  return 'normal';
}

function canSpeak({
  nowTs = Date.now(),
  cfg = {},
  state = emptyState(),
  lastUserAt = 0,
  idleSec = 0,
  fullscreen = false,
  lymBusy = false,
  liveOn = false,
  watchOn = false,
  typingRecently = false,
  userSpokeSinceStart = false,
  guestPresent = false
} = {}) {
  const s = { ...emptyState(), ...state };
  const mode = modeOf(s, nowTs, cfg);
  const no = (reason) => ({ ok: false, reason, mode });
  // Someone else is listening (2.2L): she never starts talking, whatever was asked.
  if (guestPresent) return no('guest');
  // The switch turns off what she starts on her own; what he asked for in
  // words (chat, company, "call me back") still happens.
  if (cfg.proactiveEnabled === false && mode === 'normal') return no('off');
  if (!userSpokeSinceStart) return no('no_user_yet');
  if (inQuietHours(nowTs, cfg)) return no('quiet_hours');
  if (mode === 'stopped') return no('stopped_today');
  if (mode === 'snoozed') return no('snoozed');
  if (lymBusy) return no('lym_busy');
  // He is typing to her (chat window, last 60 seconds): wait for his line.
  if (typingRecently) return no('typing');
  if (liveOn) return no('live');
  if (watchOn) return no('watching');
  if (fullscreen) return no('fullscreen');
  if (idleSec > MAX_IDLE_SEC) return no('away');
  const silence = nowTs - (Number(lastUserAt) || 0);

  if (mode === 'callback') return { ok: true, reason: 'ok', mode };

  if (mode === 'chat') {
    const done = followUpsSince(s, lastUserAt);
    if (done >= MAX_FOLLOWUPS) return no('followups_done');
    const waited = done === 0 ? silence : nowTs - Number(s.followUpAt);
    if (waited < FOLLOWUP_GAPS_MS[done]) return no('chat_wait');
    if (waited > FOLLOWUP_GAPS_MS[done] + FOLLOWUP_LATE_MS) return no('chat_over');
    if (idleSec < FOLLOWUP_MIN_IDLE_SEC) return no('busy');
    return { ok: true, reason: 'ok', mode: 'followup', followUpIndex: done + 1 };
  }

  if (mode === 'buddy') {
    const hourAgo = nowTs - 60 * MIN;
    if ((s.buddyTimes || []).filter((t) => t > hourAgo).length >= BUDDY_MAX_PER_HOUR) return no('buddy_cap');
    const gap = Number(s.buddyGapMs) || BUDDY_MIN_MS;
    if (nowTs - Math.max(Number(lastUserAt) || 0, Number(s.lastProactiveAt) || 0) < gap) return no('buddy_wait');
    return { ok: true, reason: 'ok', mode };
  }

  const freq = frequencyOf(cfg.proactiveFrequency);
  const countToday = s.day === dayKey(nowTs) ? Number(s.countToday) || 0 : 0;
  if (countToday >= freq.perDay) return no('cap');
  if (s.awaitingReply) return no('awaiting_reply');
  const gapMs = freq.minMin * MIN;
  if (silence < gapMs || nowTs - (Number(s.lastProactiveAt) || 0) < gapMs) return no('recent_chat');
  if (idleSec < MIN_IDLE_SEC) return no('busy');
  return { ok: true, reason: 'ok', mode };
}

// When the idle loop should ask again.
function nextDelayFor(state = emptyState(), cfg = {}, nowTs = Date.now(), rand = Math.random) {
  const s = { ...emptyState(), ...state };
  const mode = modeOf(s, nowTs, cfg);
  const normal = () => {
    const base = nextDelayMs(cfg.proactiveFrequency, rand);
    if (cfg.proactiveAdaptive === false) return base;
    // Welcome messages (high score) come a bit sooner, ignored ones later.
    const scale = 1.4 - 0.8 * clamp01(engOf(s.engagement));
    return Math.round(base * scale);
  };
  if (mode === 'chat') return MIN;
  if (mode === 'buddy') return BUDDY_MIN_MS + Math.round(Number(rand()) * (BUDDY_MAX_MS - BUDDY_MIN_MS));
  if (mode === 'snoozed') return Math.max(MIN, s.snoozeUntil - nowTs + 5000);
  if (mode === 'stopped') {
    const midnight = new Date(nowTs);
    midnight.setHours(24, 1, 0, 0);
    const until = Number(s.stopUntil) > nowTs ? Number(s.stopUntil) + MIN : midnight.getTime();
    return Math.max(MIN, until - nowTs);
  }
  if (s.callbackAt > nowTs) return Math.max(MIN, Math.min(normal(), s.callbackAt - nowTs + 5000));
  return normal();
}

// Up to three things worth bringing up, most fitting first: a promise or an
// anniversary due today, then something from 12–72 hours ago that mattered,
// then something new he told her. Each topic is offered only once.
function pickTopics({ selfItems = [], episodes = [], facts = [], ownItems = [], usedTopics = [], nowTs = Date.now() } = {}) {
  const used = new Set(usedTopics);
  const today = dayKey(nowTs);
  const out = [];
  const push = (key, kind, text) => {
    if (out.length < MAX_TOPICS && !used.has(key) && String(text || '').trim()) out.push({ key, kind, text: String(text).trim() });
  };
  for (const it of Array.isArray(selfItems) ? selfItems : []) {
    if (it?.kind === 'promise' && it.status === 'active' && it.date === today) push(`self:${it.id}`, 'promise', it.text);
    if (it?.kind === 'anniversary' && typeof it.date === 'string' && it.date.slice(5) === today.slice(5)) {
      push(`self:${it.id}`, 'anniversary', it.text);
    }
  }
  const recent = (Array.isArray(episodes) ? episodes : [])
    .filter((e) => {
      const age = nowTs - (Number(e?.ts) || 0);
      return age >= EPISODE_MIN_AGE_MS && age <= EPISODE_MAX_AGE_MS && (Number(e.importance) || 0) >= EPISODE_MIN_IMPORTANCE;
    })
    .sort((a, b) => b.importance - a.importance || b.ts - a.ts);
  for (const e of recent) push(`ep:${e.id}`, 'episode', e.summary);
  const fresh = (Array.isArray(facts) ? facts : [])
    .filter((f) => nowTs - (Number(f?.updatedAt) || 0) <= FACT_MAX_AGE_MS)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  for (const f of fresh) push(`fact:${f.id}`, 'fact', f.text);
  // One piece of her own world (personaCore snippets, her saved opinions), so
  // she is not always asking about him (research "Cá tính riêng của Lym").
  const own = (Array.isArray(ownItems) ? ownItems : []).find((o) => o && !used.has(`own:${o.id}`) && String(o.text || '').trim());
  if (own) push(`own:${own.id}`, 'own', own.text);
  return out;
}

const KIND_LABEL = {
  promise: 'lời hứa hôm nay',
  anniversary: 'kỷ niệm hôm nay',
  episode: 'chuyện mấy hôm trước',
  fact: 'điều mới về anh',
  own: 'chuyện của em'
};

const MODE_HEAD = {
  normal: [
    '[EM CHỦ ĐỘNG BẮT CHUYỆN — anh chưa nói gì, em tự mở lời; làm theo, không đọc ra]:',
    '- Nhắn 1–2 tin ngắn, mỗi tin một dòng, tự nhiên như nhắn tin cho người yêu.'
  ],
  callback: [
    '[ANH HẸN GIỜ NÀY RẢNH — em nhắn lại như đã hẹn; làm theo, không đọc ra]:',
    '- Hỏi nhẹ anh xong việc chưa, rảnh chưa, 1 câu; anh chưa rảnh thì thôi, không trách.'
  ],
  followup: [
    '[ĐANG TRÒ CHUYỆN MÀ ANH IM MỘT LÚC — em bắt chuyện tiếp; làm theo, không đọc ra]:',
    '- Không hỏi "anh còn đó không", không hỏi dồn, không lặp ý tin trước.'
  ],
  buddy: [
    '[ANH ĐANG LÀM VIỆC, EM NGỒI CÙNG — nói chuyện phiếm; làm theo, không đọc ra]:',
    '- Nói 1 câu nhẹ: chuyện của em ở dưới nếu có, nhắc uống nước hay đứng dậy, hỏi han ngắn.',
    '- Anh không cần đáp; không hỏi dồn, không lặp lại câu trước, không làm anh mất tập trung lúc anh làm việc.'
  ]
};

// What each follow-up does, so three in a row do not sound the same (bổ sung 3).
const FOLLOWUP_STEP = {
  1: '- Lần 1: Nối mạch chuyện vừa rồi, hoặc kể chuyện của em ở dưới nếu có; 1–2 tin ngắn, mỗi tin một dòng.',
  2: '- Lần 2: đổi sang một chuyện khác của em, hoặc hỏi anh một điều cụ thể bám chuyện lúc nãy; 1–2 tin ngắn, mỗi tin một dòng.',
  3: '- Lần 3, lần cuối: nhẹ nhàng kiểu anh chắc đang bận, lát rảnh thì nói tiếp với em nhé; đúng 1 tin, rồi thôi.'
};

function buildProactiveBlock(topics = [], mode = 'normal', { followUpIndex = 1 } = {}) {
  const lines = [...(MODE_HEAD[mode] || MODE_HEAD.normal)];
  if (mode === 'followup') lines.push(FOLLOWUP_STEP[followUpIndex] || FOLLOWUP_STEP[1]);
  lines.push('- Không nói "nhớ anh", không trách anh im lặng; anh không đáp cũng không sao.');
  if (topics.length > 0) {
    lines.push('- Có thể chọn MỘT chuyện hợp nhất dưới đây, đừng kể lể cả danh sách:');
    for (const t of topics) lines.push(`  • (${KIND_LABEL[t.kind] || 'chuyện'}) ${t.text}`);
    if (mode === 'normal') lines.push('- Không chuyện nào hợp thì hỏi han nhẹ việc anh đang làm.');
  } else if (mode === 'normal') {
    lines.push('- Không có chuyện gì để nhắc: hỏi han nhẹ việc anh đang làm.');
  }
  lines.push('- Thấy lúc này không nên làm phiền anh thì chỉ trả đúng [SILENT].');
  return lines.join('\n');
}

// Follow-ups Lym already sent since his last line (old state files have
// followUpAt but no count: one).
function followUpsSince(state, lastUserAt = 0) {
  const at = Number(state?.followUpAt) || 0;
  if (!at || at < (Number(lastUserAt) || 0)) return 0;
  return Math.max(1, Number(state?.followUps) || 0);
}

function afterProactive(state = emptyState(), { nowTs = Date.now(), topicKeys = [], mode = 'normal', lastUserAt = 0 } = {}) {
  const s = { ...emptyState(), ...state };
  const usedTopics = [...(Array.isArray(s.usedTopics) ? s.usedTopics : []), ...topicKeys].slice(-MAX_USED_TOPICS);
  if (mode === 'followup') return { ...s, followUpAt: nowTs, followUps: followUpsSince(s, lastUserAt) + 1, usedTopics };
  if (mode === 'buddy') {
    const hourAgo = nowTs - 60 * MIN;
    return {
      ...s,
      lastProactiveAt: nowTs,
      buddyTimes: [...(s.buddyTimes || []).filter((t) => t > hourAgo), nowTs],
      usedTopics
    };
  }
  const today = dayKey(nowTs);
  const countToday = s.day === today ? Number(s.countToday) || 0 : 0;
  return {
    ...s,
    day: today,
    countToday: countToday + 1,
    lastProactiveAt: nowTs,
    awaitingReply: true,
    callbackAt: mode === 'callback' ? 0 : s.callbackAt,
    snoozeUntil: mode === 'callback' ? 0 : s.snoozeUntil,
    usedTopics
  };
}

// A line for Lym's normal replies while a chat or company mode is on.
function conversationHint(mode, state = null, nowTs = Date.now()) {
  if (mode === 'chat') {
    return '[ANH ĐANG MUỐN TRÒ CHUYỆN — làm theo, không đọc ra]: giữ mạch như hai người đang tán gẫu: có lúc hỏi chuyện anh, có lúc kể chuyện của em, nêu ý em; kết bằng một ý mở để anh dễ nói tiếp (không phải lúc nào cũng là câu hỏi).';
  }
  // Only when he asked for company in words; the Settings switch alone must not
  // make every reply short (review 2.2I addendum).
  if (mode === 'buddy' && Number(state?.buddyUntil) > nowTs) {
    return '[ANH ĐANG LÀM VIỆC, EM NGỒI CÙNG — làm theo, không đọc ra]: anh đang làm việc nên trả lời ngắn, nhẹ, không kéo anh vào chuyện dài.';
  }
  return '';
}

// He said something while the proactive turn was running: drop its result.
function resultStillValid({ startedAt = 0, lastUserTurnAt = 0 } = {}) {
  return !(Number(lastUserTurnAt) > Number(startedAt));
}

function afterUserTurn(state = emptyState()) {
  return { ...emptyState(), ...state, awaitingReply: false };
}

module.exports = {
  FREQUENCIES,
  DEFAULT_FREQUENCY,
  SKIP_CHANCE,
  BUDDY_MAX_PER_HOUR,
  dayKey,
  nextDelayMs,
  shouldSkip,
  inQuietHours,
  emptyState,
  applyUserSignals,
  expireIgnored,
  modeOf,
  canSpeak,
  nextDelayFor,
  pickTopics,
  buildProactiveBlock,
  afterProactive,
  afterUserTurn,
  resultStillValid,
  conversationHint
};
