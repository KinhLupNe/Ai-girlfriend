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

module.exports = {
  SESSION_GAP_MS,
  DAILY_CLOSENESS_GAIN_CAP,
  clamp,
  turnValence,
  closeSession,
  fadeCloseness,
  nextWarmth
};
