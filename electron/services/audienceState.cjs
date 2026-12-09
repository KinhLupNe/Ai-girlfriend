// Listener state machine (design 9.1, 9.2, 20.1): who is listening to Lym right now.
// Modes: 'solo' (only the owner), 'guest' (Lym talks to a guest), 'shared' (Lym talks
// to the owner but a guest is still listening). Every uncertain case keeps or moves to
// the closed side: junk input never turns a restricted mode into 'solo'.
//
// `present` always starts with 'owner'; an unknown guest is the token 'stranger'.
// Persisted at <dataDir>/audience_state.json so a restart mid-call stays restricted.

const fs = require('fs');
const path = require('path');

const DEFAULT_IDLE_MS = 10 * 60 * 1000;
const MODES = new Set(['solo', 'guest', 'shared']);
const EXPECT = new Set(['owner', 'guest']);
const OWNER = 'owner';
const STRANGER = 'stranger';
const FILE_NAME = 'audience_state.json';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const idOf = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
// A guest id: the owner and stranger tokens are not people, so both mean an unknown guest.
const guestIdOf = (v) => {
  const id = idOf(v);
  return id === OWNER || id === STRANGER ? null : id;
};

function soloState(at) {
  const t = fin(at) ? at : 0;
  return { mode: 'solo', personId: null, present: [OWNER], since: t, lastTurnAt: t, segmentStartTs: t, expectNext: null };
}

// Turns anything into a valid State. A restricted state stays restricted; when the
// guest is unknown the stranger token is used. `at` fills missing timestamps.
function sanitize(raw, at) {
  if (!isObj(raw)) return soloState(at);
  const t = fin(at) ? at : 0;
  const ids = Array.isArray(raw.present) ? raw.present.map(idOf).filter(Boolean) : [];
  const others = [...new Set(ids.filter((id) => id !== OWNER))];
  const personId = guestIdOf(raw.personId);
  let mode = MODES.has(raw.mode) ? raw.mode : (others.length ? 'shared' : 'solo');
  // A solo state that still lists someone else is contradictory: take the closed side.
  if (mode === 'solo' && (others.length || personId)) mode = 'shared';
  const lastTurnAt = fin(raw.lastTurnAt) ? raw.lastTurnAt : t;
  const since = fin(raw.since) ? raw.since : lastTurnAt;
  if (mode === 'solo') {
    const segmentStartTs = fin(raw.segmentStartTs) ? raw.segmentStartTs : since;
    return { mode, personId: null, present: [OWNER], since, lastTurnAt, segmentStartTs, expectNext: null };
  }
  if (personId && !others.includes(personId)) others.push(personId);
  if (mode === 'guest' && !personId && !others.includes(STRANGER)) others.push(STRANGER);
  if (!others.length) others.push(STRANGER);
  // Unknown segment start: start it now so no earlier history leaks into the segment.
  const segmentStartTs = fin(raw.segmentStartTs) ? raw.segmentStartTs : t;
  const expectNext = EXPECT.has(raw.expectNext) ? raw.expectNext : null;
  return { mode, personId, present: [OWNER, ...others], since, lastTurnAt, segmentStartTs, expectNext };
}

function isIdle(state, at, idleMs) {
  return state.mode !== 'solo' && fin(at) && at - state.lastTurnAt > idleMs;
}

// Back to solo, keeping the newest turn time (never lowered by a clock going back).
function toSolo(state, at) {
  const t = fin(at) ? at : state.lastTurnAt;
  const s = soloState(t);
  s.lastTurnAt = Math.max(state.lastTurnAt, fin(at) ? at : -Infinity);
  return s;
}

// Lym moves to talk to `personId` (null = unknown person). From solo only the owner
// was present; from guest/shared everyone already present stays (closed side).
function toGuest(state, personId, at, newSegment) {
  const token = personId || STRANGER;
  const present = state.mode === 'solo' ? [OWNER] : [...state.present];
  if (!present.includes(token)) present.push(token);
  const same = state.mode === 'guest' && state.personId === personId;
  return {
    ...state,
    mode: 'guest',
    personId,
    present,
    since: same ? state.since : at,
    // A clock behind the last turn must not pull earlier owner rows into the segment.
    segmentStartTs: newSegment || !same ? Math.max(at, (state.lastTurnAt || 0) + 1) : state.segmentStartTs,
    expectNext: 'guest'
  };
}

// Design 20.1: the owner was recognised. If nobody present could also address Lym
// as "anh" (a present stranger might), private memory reopens; otherwise shared.
function ownerSpoke(state, at, ownerLike) {
  if (state.mode === 'solo') return { ...state, expectNext: null };
  if (ownerLike || state.present.includes(STRANGER)) {
    const since = state.mode === 'shared' ? state.since : at;
    return { ...state, mode: 'shared', since, expectNext: null };
  }
  return toSolo(state, at);
}

/**
 * Pure transition. Never throws; junk events keep a sanitized copy of the state.
 * @param {object} state  current State (any shape)
 * @param {object} event  {type, personId?, who?, at?}
 * @param {object} opts   { idleMs, ownerLikePresent, now }
 */
function nextAudience(state, event, opts) {
  const o = isObj(opts) ? opts : {};
  const ev = isObj(event) ? event : {};
  const idleMs = fin(o.idleMs) && o.idleMs > 0 ? o.idleMs : DEFAULT_IDLE_MS;
  // Only an explicit false allows the unlock; missing or odd values stay closed.
  const ownerLike = o.ownerLikePresent !== false;
  const at = fin(ev.at) ? ev.at : (fin(o.now) ? o.now : Date.now());

  let s = sanitize(state, at);
  // Silence long enough ends the call. A clock going backwards never counts as idle.
  if (isIdle(s, at, idleMs)) s = toSolo(s, at);

  switch (ev.type) {
    case 'switch':
      s = toGuest(s, guestIdOf(ev.personId), at, false);
      break;
    case 'manual_pick':
      s = toGuest(s, guestIdOf(ev.personId), at, true);
      break;
    case 'handback':
      // Memory stays restricted: the guest may still be in the room.
      if (s.mode === 'guest') s = { ...s, mode: 'shared', since: at, expectNext: null };
      break;
    case 'guest_farewell':
      // The guest said goodbye: the next turn is by default the owner's (20.1).
      if (s.mode !== 'solo') s = { ...s, mode: 'shared', since: s.mode === 'shared' ? s.since : at, expectNext: 'owner' };
      break;
    case 'manual_solo':
      s = toSolo(s, at);
      break;
    case 'speaker': {
      const who = idOf(ev.who);
      if (who === OWNER) {
        s = ownerSpoke(s, at, ownerLike);
      } else if (who === 'unknown' && s.mode === 'shared' && s.expectNext === 'owner') {
        s = ownerSpoke(s, at, ownerLike);
      } else if (s.mode === 'solo') {
        // Someone else is talking while the owner never switched (design 15): closed side.
        if (who === 'guest' || who === STRANGER) s = toGuest(s, null, at, true);
        else if (who && who !== 'unknown') s = toGuest(s, who, at, true);
      } else {
        s = { ...s, expectNext: null };
        // A known person we did not list is evidently in the room: add them.
        if (who && who !== 'unknown' && who !== 'guest' && !s.present.includes(who)) {
          s.present = [...s.present, who];
        }
      }
      break;
    }
    case 'turn':
      break;
    case 'tick':
      return { ...s, present: [...s.present] };
    default:
      return { ...s, present: [...s.present] };
  }
  // Every real event (not a tick) is activity: the idle clock restarts, never goes back.
  if (fin(at)) s = { ...s, lastTurnAt: Math.max(s.lastTurnAt, at) };
  return { ...s, present: [...s.present] };
}

// Same approach as characterStore.writeJsonAtomic (write .tmp, then rename).
function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const json = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, json, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    fs.writeFileSync(filePath, json, 'utf-8');
  }
}

/**
 * Persistent listener state for one data dir.
 * @param {object} p { dataDir, now?: () => ms, idleMs? }
 */
function createAudienceStore({ dataDir, now = Date.now, idleMs } = {}) {
  const filePath = path.join(dataDir, FILE_NAME);
  const clock = typeof now === 'function' ? now : Date.now;
  const idle = fin(idleMs) && idleMs > 0 ? idleMs : DEFAULT_IDLE_MS;

  function load() {
    const t = clock();
    let raw = null;
    try {
      raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch {
      return soloState(t);
    }
    // A corrupt or non-object file means no saved call: start solo.
    if (!isObj(raw)) return soloState(t);
    const s = sanitize(raw, t);
    return isIdle(s, t, idle) ? toSolo(s, t) : s;
  }

  let state = load();

  function save() {
    try {
      writeJsonAtomic(filePath, state);
    } catch {
      // Keep the in-memory state; a failed write must not break the turn.
    }
  }

  const copy = () => ({ ...state, present: [...state.present] });

  return {
    get: copy,
    apply(event, opts) {
      const o = isObj(opts) ? opts : {};
      state = nextAudience(state, event, { ...o, idleMs: idle, now: clock() });
      save();
      return copy();
    },
    tick() {
      const before = JSON.stringify(state);
      state = nextAudience(state, { type: 'tick', at: clock() }, { idleMs: idle });
      if (JSON.stringify(state) !== before) save();
      return copy();
    }
  };
}

module.exports = { nextAudience, createAudienceStore, DEFAULT_IDLE_MS };
