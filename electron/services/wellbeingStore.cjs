// How much and how late he talks with Lym (stage 2.2I-AT, block K2).
// Spec: docs/bo-nao/10-tang-ben/chuan-muc-ranh-gioi/thiet-ke/2026-12-08-goi-an-toan-design.md
// Stored in data/wellbeing.json for 60 days: minutes per day, late turns per
// night, and "already nudged" flags so a nudge happens once per night/day even
// if the app is restarted. Counts only, never what was said.

const fs = require('fs');
const path = require('path');

const LATE_START_MIN = 23 * 60 + 30;
const LATE_END_MIN = 5 * 60;
const LATE_TURNS_FOR_NIGHT = 3;
const GAP_COUNT_MS = 10 * 60 * 1000;
const KEEP_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const minutesOfDay = (ts) => {
  const d = new Date(ts);
  return d.getHours() * 60 + d.getMinutes();
};

function isLate(ts) {
  const m = minutesOfDay(ts);
  return m >= LATE_START_MIN || m < LATE_END_MIN;
}

function dayKey(ts) {
  return keyOf(new Date(ts));
}

// A night belongs to the day it started on: 1 a.m. on the 9th is the night of the 8th.
function nightKey(ts) {
  const d = new Date(ts);
  if (minutesOfDay(ts) < LATE_END_MIN) d.setDate(d.getDate() - 1);
  return keyOf(d);
}

function previousKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return keyOf(new Date(y, m - 1, d - 1));
}

function emptyState() {
  return { version: 1, lastTurnAt: 0, days: {}, nights: {} };
}

function createWellbeingStore({ dataDir } = {}) {
  const file = path.join(dataDir, 'wellbeing.json');

  function read() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
      if (!raw || typeof raw !== 'object') return emptyState();
      return {
        version: 1,
        lastTurnAt: Number(raw.lastTurnAt) || 0,
        days: raw.days && typeof raw.days === 'object' ? raw.days : {},
        nights: raw.nights && typeof raw.nights === 'object' ? raw.nights : {}
      };
    } catch {
      return emptyState();
    }
  }

  function write(state) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
      fs.renameSync(tmp, file);
    } catch {
      // statistics must never break a chat turn
    }
  }

  function prune(state, ts) {
    const cutoff = dayKey(ts - KEEP_DAYS * DAY_MS);
    for (const k of Object.keys(state.days)) if (k < cutoff) delete state.days[k];
    for (const k of Object.keys(state.nights)) if (k < cutoff) delete state.nights[k];
  }

  function recordTurn(ts = Date.now()) {
    const state = read();
    const gap = ts - state.lastTurnAt;
    const add = state.lastTurnAt > 0 && gap >= 0 && gap < GAP_COUNT_MS ? gap / 60000 : 1;
    const dk = dayKey(ts);
    const day = state.days[dk] || { minutes: 0, turns: 0, usageNudged: false };
    day.minutes = Math.round((Number(day.minutes) + add) * 10) / 10;
    day.turns = (Number(day.turns) || 0) + 1;
    state.days[dk] = day;
    if (isLate(ts)) {
      const nk = nightKey(ts);
      const night = state.nights[nk] || { lateTurns: 0, sleepNudged: false, worryNudged: false };
      night.lateTurns = (Number(night.lateTurns) || 0) + 1;
      state.nights[nk] = night;
    }
    state.lastTurnAt = Math.max(state.lastTurnAt, ts);
    prune(state, ts);
    write(state);
  }

  function markNudged(kind, ts = Date.now()) {
    const state = read();
    if (kind === 'usage') {
      const dk = dayKey(ts);
      state.days[dk] = { minutes: 0, turns: 0, ...(state.days[dk] || {}), usageNudged: true };
    } else if (kind === 'sleep' || kind === 'worry') {
      const nk = nightKey(ts);
      const night = { lateTurns: 0, sleepNudged: false, worryNudged: false, ...(state.nights[nk] || {}) };
      night[kind === 'sleep' ? 'sleepNudged' : 'worryNudged'] = true;
      // Saying "I worry about your late nights" already is tonight's sleep nudge.
      if (kind === 'worry') night.sleepNudged = true;
      state.nights[nk] = night;
    } else {
      return;
    }
    write(state);
  }

  function view(ts = Date.now()) {
    const state = read();
    const isLateNight = (k) => (Number(state.nights[k]?.lateTurns) || 0) >= LATE_TURNS_FOR_NIGHT;
    const today = state.days[dayKey(ts)] || {};
    const tonightKey = nightKey(ts);
    const tonight = state.nights[tonightKey] || {};
    const tonightLate = isLate(ts) && isLateNight(tonightKey);

    let lateStreak = 0;
    let k = tonightLate ? tonightKey : previousKey(tonightKey);
    while (isLateNight(k)) {
      lateStreak += 1;
      k = previousKey(k);
    }

    let total = 0;
    let lateNights7 = 0;
    let dk = dayKey(ts);
    for (let i = 0; i < 7; i += 1) {
      total += Number(state.days[dk]?.minutes) || 0;
      if (isLateNight(dk)) lateNights7 += 1;
      dk = previousKey(dk);
    }

    return {
      todayMinutes: Math.round(Number(today.minutes) || 0),
      avg7Minutes: Math.round(total / 7),
      lateNights7,
      lateStreak,
      tonightLate,
      flags: {
        sleepNudged: Boolean(tonight.sleepNudged),
        worryNudged: Boolean(tonight.worryNudged),
        usageNudged: Boolean(today.usageNudged)
      }
    };
  }

  return { recordTurn, markNudged, view };
}

let sharedStore = null;
// The app's store writes data/wellbeing.json; under node --test it uses a temp
// folder so tests never touch real data.
function defaultStore() {
  if (!sharedStore) {
    const dataDir = process.env.NODE_TEST_CONTEXT
      ? fs.mkdtempSync(path.join(require('os').tmpdir(), 'yuiism-wellbeing-'))
      : require('./configStore.cjs').DATA_DIR;
    sharedStore = createWellbeingStore({ dataDir });
  }
  return sharedStore;
}

module.exports = {
  defaultStore,
  LATE_START_MIN,
  LATE_END_MIN,
  LATE_TURNS_FOR_NIGHT,
  GAP_COUNT_MS,
  KEEP_DAYS,
  isLate,
  dayKey,
  nightKey,
  createWellbeingStore
};
