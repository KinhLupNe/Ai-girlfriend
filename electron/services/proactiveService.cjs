// Lym starts a conversation on her own (stage 2.2I, block K9 of the brain map).
// Spec: docs/bo-nao/40-vong-cham/thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md
// Research: Amica Life (random wait, ~25% skip, never interrupt), Nomi and
// user studies (best proactivity is recalling something he told her; "miss
// you" pings are disliked).
// Code checks facts about the machine and the clock, and gathers candidate
// topics; the chat model picks one and writes the line, or stays silent.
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

const frequencyOf = (id) => FREQUENCIES[id] || FREQUENCIES[DEFAULT_FREQUENCY];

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
  return { day: '', countToday: 0, lastProactiveAt: 0, awaitingReply: false, usedTopics: [] };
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
  userSpokeSinceStart = false
} = {}) {
  const no = (reason) => ({ ok: false, reason });
  if (cfg.proactiveEnabled === false) return no('off');
  if (!userSpokeSinceStart) return no('no_user_yet');
  if (inQuietHours(nowTs, cfg)) return no('quiet_hours');
  const freq = frequencyOf(cfg.proactiveFrequency);
  const countToday = state?.day === dayKey(nowTs) ? Number(state.countToday) || 0 : 0;
  if (countToday >= freq.perDay) return no('cap');
  if (state?.awaitingReply) return no('awaiting_reply');
  const gapMs = freq.minMin * 60 * 1000;
  if (nowTs - (Number(lastUserAt) || 0) < gapMs || nowTs - (Number(state?.lastProactiveAt) || 0) < gapMs) {
    return no('recent_chat');
  }
  if (lymBusy) return no('lym_busy');
  // He is typing to her (chat window, last 60 seconds): wait for his line.
  if (typingRecently) return no('typing');
  if (liveOn) return no('live');
  if (watchOn) return no('watching');
  if (idleSec < MIN_IDLE_SEC) return no('busy');
  if (idleSec > MAX_IDLE_SEC) return no('away');
  if (fullscreen) return no('fullscreen');
  return { ok: true, reason: 'ok' };
}

// Up to three things worth bringing up, most fitting first: a promise or an
// anniversary due today, then something from 12–72 hours ago that mattered,
// then something new he told her. Each topic is offered only once.
function pickTopics({ selfItems = [], episodes = [], facts = [], usedTopics = [], nowTs = Date.now() } = {}) {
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
  return out;
}

const KIND_LABEL = { promise: 'lời hứa hôm nay', anniversary: 'kỷ niệm hôm nay', episode: 'chuyện mấy hôm trước', fact: 'điều mới về anh' };

function buildProactiveBlock(topics = []) {
  const lines = [
    '[EM CHỦ ĐỘNG BẮT CHUYỆN — anh chưa nói gì, em tự mở lời; làm theo, không đọc ra]:',
    '- Nói 1–2 câu ngắn, tự nhiên như nhắn tin cho người yêu.',
    '- Không nói "nhớ anh", không trách anh im lặng, không hỏi dồn; anh không đáp cũng không sao.'
  ];
  if (topics.length > 0) {
    lines.push('- Chọn MỘT chuyện hợp nhất dưới đây để hỏi han hay nhắc lại, đừng kể lể cả danh sách:');
    for (const t of topics) lines.push(`  • (${KIND_LABEL[t.kind] || 'chuyện'}) ${t.text}`);
    lines.push('- Không chuyện nào hợp thì hỏi han nhẹ việc anh đang làm.');
  } else {
    lines.push('- Không có chuyện gì để nhắc: hỏi han nhẹ việc anh đang làm, hay kể một chuyện nhỏ của em.');
  }
  lines.push('- Thấy lúc này không nên làm phiền anh thì chỉ trả đúng [SILENT].');
  // There is no line of his to appraise this turn (userAppraisal tag).
  lines.push('- Lượt này anh chưa nói gì nên tag chấm câu cuối cùng ghi đúng [anh:binh_thuong|].');
  return lines.join('\n');
}

function afterProactive(state = emptyState(), { nowTs = Date.now(), topicKeys = [] } = {}) {
  const today = dayKey(nowTs);
  const countToday = state.day === today ? Number(state.countToday) || 0 : 0;
  return {
    ...emptyState(),
    ...state,
    day: today,
    countToday: countToday + 1,
    lastProactiveAt: nowTs,
    awaitingReply: true,
    usedTopics: [...(Array.isArray(state.usedTopics) ? state.usedTopics : []), ...topicKeys].slice(-MAX_USED_TOPICS)
  };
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
  dayKey,
  nextDelayMs,
  shouldSkip,
  inQuietHours,
  emptyState,
  canSpeak,
  pickTopics,
  buildProactiveBlock,
  afterProactive,
  afterUserTurn,
  resultStillValid
};
