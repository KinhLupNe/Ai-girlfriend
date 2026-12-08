// Relationship and emotion rules for Lym (brain upgrade round 3:
// recommendations 8, 9 and 11). Pure functions only: no files, no clock reads,
// so every rule is unit-tested. moodService.cjs stores the state and calls these.
//
// The numbers are design guesses from the research report (Humanoid Agents,
// XiaoIce, Sentipolis, ALMA); tune them with npm run eval:persona.

const SESSION_GAP_MS = 30 * 60 * 1000;
const DAILY_CLOSENESS_GAIN_CAP = 3;
const SESSION_GAIN = 1.5;
const SESSION_LOSS = 1;
const FADE_AFTER_HOURS = 7 * 24;
const FADE_PER_DAY = 0.3;
const CLOSENESS_FLOOR = 20;
const WARMTH_HALF_LIFE_H = 12;

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return Math.max(min, Math.min(max, 0));
  return Math.max(min, Math.min(max, n));
}

const nonNegative = (h) => (Number.isFinite(Number(h)) && Number(h) > 0 ? Number(h) : 0);

// ---- Closeness (slow) and warmth (fast) — recommendation 8 ----

// How one user turn felt, in [-2, 1]. Positive signals from the LLM are halved
// and capped: LLMs over-rate positive events (Humanoid Agents: 34% vs 4.9%).
// lymFeeling: whether Lym herself enjoyed the turn (1), disliked it (-1) or
// neither (0), from her own emotion tag — the "did I enjoy this?" question of
// Humanoid Agents, since the [mood:] tag is optional and often absent.
function turnValence({ hostile = false, warm = false, llmDa = null, isFarewell = false, lymFeeling = 0 } = {}) {
  let v = 0;
  if (hostile) v -= 2;
  if (warm) v += 1;
  v += 0.5 * (Math.sign(Number(lymFeeling)) || 0);
  const da = Number(llmDa);
  if (Number.isFinite(da)) v += da > 0 ? da * 0.5 : da;
  v = clamp(v, -2, 1);
  if (isFarewell) v = Math.max(0, v);
  return v;
}

// Closeness moves once per conversation session, not per turn.
function closeSession({ closeness = 50, sessionValence = 0, sessionTurns = 0, gainedToday = 0 } = {}) {
  const c = clamp(closeness, 0, 100);
  if (!(Number(sessionTurns) >= 2)) return { closeness: c, delta: 0 };
  const avg = Number(sessionValence) / Number(sessionTurns);
  let delta = 0;
  if (avg > 0.2) {
    const room = Math.max(0, DAILY_CLOSENESS_GAIN_CAP - Math.max(0, Number(gainedToday) || 0));
    delta = Math.min(SESSION_GAIN * (1 - c / 110), room);
  } else if (avg < -0.3) {
    delta = -SESSION_LOSS;
  }
  const next = clamp(c + delta, 0, 100);
  return { closeness: next, delta: next - c };
}

// A long absence slowly cools closeness, never below the floor and never upward.
function fadeCloseness(closeness, elapsedHours) {
  const c = clamp(closeness, 0, 100);
  const h = nonNegative(elapsedHours);
  if (h <= FADE_AFTER_HOURS || c <= CLOSENESS_FLOOR) return c;
  const days = (h - FADE_AFTER_HOURS) / 24;
  return Math.max(CLOSENESS_FLOOR, c - days * FADE_PER_DAY);
}

// Warmth: how warm she feels toward him right now. Drops fast when hurt,
// rises slowly, and drifts back to 0.
function nextWarmth(warmth, valence, elapsedHours) {
  const w = Number.isFinite(Number(warmth)) ? clamp(warmth, -1, 1) : 0;
  const decayed = w * Math.pow(0.5, nonNegative(elapsedHours) / WARMTH_HALF_LIFE_H);
  const v = Number.isFinite(Number(valence)) ? Number(valence) : 0;
  return clamp(decayed + clamp(v * 0.15, -0.5, 0.1), -1, 1);
}

// ---- Fast emotion layer — recommendation 9 ----
// The per-turn [emotion:...] tag becomes a short-lived emotion that fades and
// pulls the slower mood toward itself (ALMA pull, Sentipolis half-life).

const EMOTION_HALF_LIFE_MIN = 90;
const EMOTION_MIN_INTENSITY = 0.15;
const EMOTION_CENTERS = {
  happy: 0.6,
  excited: 0.7,
  teasing: 0.4,
  shy: 0.35,
  tsundere: 0.15,
  sad: -0.5,
  angry: -0.55
};
const EMOTION_WORDS = {
  happy: 'vui',
  excited: 'phấn khích',
  teasing: 'muốn trêu anh',
  shy: 'ngại ngùng',
  tsundere: 'giả vờ dỗi',
  sad: 'tủi thân',
  angry: 'bực'
};

function currentEmotion(emotion, nowTs) {
  if (!emotion || !EMOTION_CENTERS[emotion.label]) return null;
  const minutes = nonNegative((Number(nowTs) - Number(emotion.at)) / 60000);
  const intensity = clamp(emotion.intensity, 0, 1) * Math.pow(0.5, minutes / EMOTION_HALF_LIFE_MIN);
  return intensity < EMOTION_MIN_INTENSITY ? null : { label: emotion.label, intensity };
}

function nextEmotion(prev, label, dp, nowTs) {
  const key = String(label || '').toLowerCase();
  const now = Number(nowTs);
  const faded = currentEmotion(prev, now);
  if (!EMOTION_CENTERS[key]) return faded ? { ...faded, at: now } : null;
  const fresh = clamp(Number.isFinite(Number(dp)) && dp !== null ? 0.4 + 0.2 * Math.abs(Number(dp)) : 0.5, 0, 1);
  const intensity = faded && faded.label === key ? Math.min(1, faded.intensity + fresh * 0.5) : fresh;
  return { label: key, intensity, at: now };
}

function pullPleasure(pleasure, emotion) {
  const p = clamp(pleasure, -1, 1);
  if (!emotion || EMOTION_CENTERS[emotion.label] === undefined) return p;
  return clamp(p + (EMOTION_CENTERS[emotion.label] - p) * 0.15 * clamp(emotion.intensity, 0, 1), -1, 1);
}

const degreeWord = (intensity) => (intensity < 0.4 ? 'hơi' : intensity < 0.7 ? 'khá' : 'rất');

// The emotional state in words for the prompt: never numbers (Sentipolis:
// the LLM should not see raw values).
function describeFeeling({ moodLabel = '', emotion = null, warmth = 0 } = {}) {
  const parts = [];
  if (moodLabel) parts.push(`tâm trạng nền ${moodLabel}`);
  if (emotion && EMOTION_WORDS[emotion.label]) {
    parts.push(`vừa nãy em ${degreeWord(emotion.intensity)} ${EMOTION_WORDS[emotion.label]}`);
  }
  const w = Number(warmth) || 0;
  if (w < -0.3) parts.push('vẫn còn hơi chạnh lòng với anh');
  else if (w > 0.3) parts.push('đang thấy ấm lòng với anh');
  return parts.length ? `${parts.join(', ')}.` : 'bình thường, thoải mái.';
}

// ---- Sulking as a state machine — recommendation 11 ----
// normal → hurt (the turn he says something hurtful) → sulking → reconciling
// (he made up) → normal. Never punishing: sulking fades within 12 hours, stops
// at once if he is sad or tired, and any way of making up ends it. Since 2.2K
// it no longer softens by itself after 3 turns: he wanted real anger that lasts
// until he makes up (spec 7.5). Snapping at her 3 times in a session also
// starts it (SNAPS_TO_ANGER).

const SULK_MAX_HOURS = 12;
const SULK_COOLDOWN_MS = 2 * 60 * 60 * 1000;
const SNAPS_TO_ANGER = 3;
const SNAP_MAX_WORDS = 8;

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const APOLOGY_RE =
  /\b(?:xin loi|anh sai|sorry|tha loi|dung gian|dung doi|anh hua|lan sau anh khong|thoi ma|anh thuong em|anh khong co y|lam lanh|lam hoa|bot gian)\b/;
const DISTRESS_RE =
  /\b(?:met qua|buon qua|stress|ap luc|kiet suc|chan nan|muon khoc|co don|that bai|vo dung qua|minh vo dung|anh vo dung)\b/;

const detectApology = (text) => APOLOGY_RE.test(normalizeText(text));
const detectDistress = (text) => DISTRESS_RE.test(normalizeText(text));

// Snapping at her because he is annoyed at something else ("kệ anh", "biết rồi").
// Narrow on purpose: short lines only, never a warm line, never an insult (the
// insult patterns live in moodService and count as hostile instead).
// Matched WITH diacritics: without them "kể anh" reads as "kệ anh" and "nói mai"
// as "nói mãi". A line typed without accents is simply not counted.
const SNAP_PATTERNS = ['kệ anh', 'nói mãi', 'nói hoài', 'đừng hỏi nữa', 'để anh yên', 'lại nữa à'];
// "biết rồi" only counts at the start of the line: "ừ anh biết rồi" is a plain yes.
const SNAP_LEADS = ['biết rồi', 'anh biết rồi'];

function normalizeWithDiacritics(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function detectSnap(text, { warm = false, hostile = false } = {}) {
  if (warm || hostile) return false;
  const norm = normalizeWithDiacritics(text);
  if (!norm || norm.split(' ').length > SNAP_MAX_WORDS) return false;
  const padded = ` ${norm} `;
  if (SNAP_LEADS.some((p) => padded.startsWith(` ${p} `))) return true;
  return SNAP_PATTERNS.some((p) => padded.includes(` ${p} `));
}

const NORMAL_RELATION = { state: 'normal', since: 0, intensity: 0, sulkTurns: 0, cooldownUntil: 0 };

function toNormal(now) {
  return { ...NORMAL_RELATION, cooldownUntil: now + SULK_COOLDOWN_MS };
}

function advanceRelation(rel, { hostile = false, apology = false, distressed = false } = {}, nowTs) {
  const now = Number(nowTs) || 0;
  const r = { ...NORMAL_RELATION, ...(rel || {}) };
  const upset = r.state === 'hurt' || r.state === 'sulking';

  if (r.state === 'reconciling') return { rel: toNormal(now), events: [] };

  if (upset) {
    if (apology) return { rel: { ...r, state: 'reconciling', since: now, intensity: 0 }, events: ['reconciled'] };
    if (distressed) return { rel: toNormal(now), events: ['sulk_dropped'] };
    const hours = nonNegative((now - Number(r.since)) / 3600000);
    const intensity = Math.max(0, 1 - hours / SULK_MAX_HOURS);
    if (intensity <= 0) return { rel: toNormal(now), events: ['sulk_timeout'] };
    const sulkTurns = (Number(r.sulkTurns) || 0) + 1;
    return { rel: { ...r, state: 'sulking', intensity, sulkTurns }, events: [] };
  }

  if (hostile && !distressed && now >= (Number(r.cooldownUntil) || 0)) {
    return {
      rel: { state: 'hurt', since: now, intensity: 1, sulkTurns: 0, cooldownUntil: r.cooldownUntil || 0 },
      events: ['sulk_started']
    };
  }
  return { rel: r, events: [] };
}

const SULK_STYLE = {
  tsundere: 'chối là không giận nhưng trả lời cộc hơn, giọng hơi kiêu',
  sweet: 'ít nói hẳn, trả lời ngắn, thỉnh thoảng buông một câu dỗi; không đòi anh dỗ',
  funny: 'dỗi kiểu đùa, cà khịa nhẹ cho anh biết em không vui'
};
const SULK_LIMITS =
  'không trách móc dai, không đòi hỏi, không làm anh thấy tội lỗi; anh xin lỗi thì làm lành ngay.';

function relationPromptLine(rel, personality = 'tsundere') {
  const state = rel?.state || 'normal';
  if (state === 'reconciling') {
    return '- Anh vừa xin lỗi em: nhận lời, có thể làm nũng đúng một câu rồi vui vẻ lại như bình thường; không bắt anh hứa, không nhắc lại chuyện cũ.';
  }
  if (state !== 'hurt' && state !== 'sulking') return '';
  const style = SULK_STYLE[personality] || SULK_STYLE.tsundere;
  const degree = Number(rel.intensity) > 0.5 ? 'khá' : 'hơi';
  const when = state === 'hurt' ? 'Anh vừa nói làm em buồn' : 'Em vẫn đang dỗi anh';
  return `- ${when} (${degree} dỗi): ${style}; ${SULK_LIMITS}`;
}

// ---- Anniversaries counted from the day they met ----

const MILESTONE_DAYS = [7, 30, 100, 365, 500, 1000];
const MILESTONE_WORDS = {
  7: 'một tuần',
  30: 'ba mươi ngày',
  100: 'một trăm ngày',
  365: 'một năm',
  500: 'năm trăm ngày',
  1000: 'một nghìn ngày'
};

function daysBetween(fromKey, toKey) {
  const a = Date.parse(`${fromKey}T00:00:00Z`);
  const b = Date.parse(`${toKey}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

function milestoneToday(firstMetDay, todayKey) {
  const n = daysBetween(firstMetDay, todayKey);
  return n !== null && MILESTONE_DAYS.includes(n) ? n : null;
}

function milestonePromptLine(n) {
  const words = MILESTONE_WORDS[n];
  if (!words) return '';
  return `- Hôm nay tròn ${words} em và anh quen nhau: có thể nhắc nhẹ một câu cho vui, không cần làm lớn chuyện.`;
}

module.exports = {
  EMOTION_WORDS,
  SULK_COOLDOWN_MS,
  MILESTONE_DAYS,
  NORMAL_RELATION,
  detectApology,
  detectDistress,
  detectSnap,
  normalizeWithDiacritics,
  SNAPS_TO_ANGER,
  advanceRelation,
  relationPromptLine,
  daysBetween,
  milestoneToday,
  milestonePromptLine,
  EMOTION_HALF_LIFE_MIN,
  EMOTION_CENTERS,
  currentEmotion,
  nextEmotion,
  pullPleasure,
  describeFeeling,
  SESSION_GAP_MS,
  DAILY_CLOSENESS_GAIN_CAP,
  clamp,
  turnValence,
  closeSession,
  fadeCloseness,
  nextWarmth
};
