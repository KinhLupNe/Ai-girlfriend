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
function turnValence({ hostile = false, warm = false, llmDa = null, isFarewell = false } = {}) {
  let v = 0;
  if (hostile) v -= 2;
  if (warm) v += 1;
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

module.exports = {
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
