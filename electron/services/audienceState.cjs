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
      const afterFarewell = s.mode === 'shared' && s.expectNext === 'owner';
      if (who === OWNER && ev.typed === true) {
        // A typed line counts as his only right after the guest's goodbye (user decision
        // 09/12 "gõ cũng như nói"); while a guest is still on, typing never unlocks.
        if (afterFarewell) s = ownerSpoke(s, at, ownerLike);
      } else if (who === OWNER) {
        s = ownerSpoke(s, at, ownerLike);
      } else if (who === 'unknown' && afterFarewell) {
        // Lym answers him (shared already speaks em–anh), but an unsure voice never
        // reopens private memory: the hint is used up (final review C2).
        s = { ...s, expectNext: null };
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

// ---- one chat turn (task 10) ----

const idleMsOf = (cfg) => {
  const m = Number(cfg?.audienceIdleMinutes);
  return Number.isFinite(m) && m > 0 ? m * 60000 : DEFAULT_IDLE_MS;
};

const NO_INTENT = { type: 'none', personId: null, kinWord: null };

/**
 * Who said this line and which listener events it causes (design 9.2-9.5, 20.1). Pure.
 * Typed lines are his and never guess a speaker (right after a guest's goodbye a typed
 * line is a speaker(owner, typed) event); voice lines (or a missing source,
 * the closed side) go through guessSpeaker. A switch or handback is a command: no
 * speaker event, so "em nói chuyện với anh đi" stays restricted (shared).
 * cfg.audienceVoiceSwitch === false drops switches heard by voice (typed ones stay).
 * @returns {{ events: object[], speaker: string, notifyInvite: boolean,
 *   invite: {personId, word, allowed}|null, ownerLikePresent: boolean, turnState: object }}
 * turnState: who this turn's reply is for (the state before a handback/farewell).
 */
function resolveTurnAudience({ text = '', inputSource, state, doc, cfg, now } = {}) {
  // Required here to keep the state machine loadable on its own.
  const { detectAddresseeIntent, guessSpeaker, ownerLikePresent } = require('./addresseeIntent.cjs');
  const { resolveAliasIn } = require('./peopleStore.cjs');
  const c = isObj(cfg) ? cfg : {};
  const at = fin(now) ? now : Date.now();
  const idleMs = idleMsOf(c);
  const line = typeof text === 'string' ? text : '';
  let cur = sanitize(state, at);
  if (isIdle(cur, at, idleMs)) cur = toSolo(cur, at);

  const people = Array.isArray(doc?.people) ? doc.people.filter((p) => isObj(p) && idOf(p.id)) : [];
  const presentIds = cur.present.filter((id) => id !== OWNER && id !== STRANGER);
  const presentPeople = people.filter((p) => presentIds.includes(p.id));
  const restricted = cur.mode !== 'solo';
  const typed = inputSource === 'typed';
  // Explicit boolean (audienceState only unlocks on an explicit false).
  const ownerLike = Boolean(ownerLikePresent(presentPeople)) || cur.present.includes(STRANGER);

  let intent = NO_INTENT;
  try {
    intent = detectAddresseeIntent(line, { resolveAlias: (t) => resolveAliasIn(doc, t), presentIds }) || NO_INTENT;
  } catch {
    intent = NO_INTENT;
  }
  if (intent.type === 'switch' && !typed && c.audienceVoiceSwitch === false) intent = NO_INTENT;

  let who = 'owner';
  let sure = false;
  if (!typed) {
    try {
      // Alone: anyone in the list may have walked in; with guests: those present.
      const g = guessSpeaker(line, { present: restricted ? presentPeople : people, ownerName: doc?.owner?.name });
      who = g.who || 'unknown';
      sure = g.confidence === 'high';
    } catch {
      who = 'unknown';
    }
  }

  const events = [];
  const push = (e) => events.push({ ...e, at });
  const command = intent.type === 'switch' || (intent.type === 'handback' && restricted);
  // Alone, an owner or unknown speaker changes nothing: no event, no file write. Alone,
  // only a sure guess locks the chat: the owner telling about his family must not (C1).
  if (!typed && !command && (restricted || (who !== OWNER && who !== 'unknown' && sure))) push({ type: 'speaker', who });
  // A typed line right after the guest's goodbye is his, like a spoken one (U1).
  if (typed && !command && cur.mode === 'shared' && cur.expectNext === OWNER) push({ type: 'speaker', who: OWNER, typed: true });
  if (intent.type === 'switch') push({ type: 'switch', personId: intent.personId });
  else if (intent.type === 'handback' && restricted) push({ type: 'handback' });
  else if (intent.type === 'farewell' && restricted) push({ type: 'guest_farewell' });
  // A restricted turn is activity even when nothing else changed (idle clock).
  if (restricted && !events.length) push({ type: 'turn' });

  const step = (s, e) => nextAudience(s, e, { idleMs, ownerLikePresent: ownerLike, now: at });
  const final = events.reduce(step, cur);
  // This turn's reply still goes to the guest who is leaving or being handed
  // back ("Dạ cháu chào bác ạ", design 9.2); the new state counts from the next line.
  const leaving = events.findIndex((e) => e.type === 'handback' || e.type === 'guest_farewell');
  const turnState = leaving >= 0 ? events.slice(0, leaving).reduce(step, cur) : final;

  let speaker;
  if (typed || final.mode === 'solo') speaker = OWNER;
  else if (who === OWNER) speaker = OWNER;
  else if (who === 'unknown') speaker = command || cur.expectNext === OWNER ? OWNER : 'guest';
  else speaker = who;

  let invite = null;
  if (intent.type === 'invite' && restricted) {
    const pid = intent.personId || cur.personId;
    const person = people.find((p) => p.id === pid);
    if (person) {
      invite = { personId: person.id, word: intent.kinWord || '', allowed: person.address?.allowUpgradeOnInvite === true };
    }
  }

  return {
    events,
    speaker,
    notifyInvite: Boolean(invite && !invite.allowed),
    invite,
    ownerLikePresent: ownerLike,
    turnState: { ...turnState, present: [...turnState.present] }
  };
}

/**
 * The audience for one turn when reading the line failed (final review I4). A spoken
 * line may have been a switch nobody could read: this turn goes to an unknown guest
 * with no history (closed side). Not saved: the stored state is untouched. A typed line
 * is his: the current state stays.
 * @returns {{ state: object, speaker: string }}
 */
function turnAudienceOnError(state, { inputSource, now } = {}) {
  const at = fin(now) ? now : Date.now();
  const cur = sanitize(state, at);
  if (inputSource === 'typed') return { state: cur, speaker: OWNER };
  const others = cur.present.filter((id) => id !== OWNER);
  if (!others.includes(STRANGER)) others.push(STRANGER);
  return {
    state: {
      mode: 'guest',
      personId: null,
      present: [OWNER, ...others],
      since: at,
      lastTurnAt: cur.lastTurnAt,
      segmentStartTs: Math.max(at, cur.lastTurnAt + 1),
      expectNext: null
    },
    speaker: 'guest'
  };
}

// HUD line when a guest asks to be called mẹ/bố but he has not allowed it yet (9.5).
function inviteNotice(displayName, word) {
  const who = String(displayName || '').trim() || 'Người đó';
  const w = String(word || '').trim() || 'khác';
  return `${who} bảo em gọi là ${w}, anh vào Cài đặt → Người thân để cho phép nhé`;
}

const LIVE_BLOCKED_TEXT = 'Live chưa nói chuyện với người khác được, anh bấm Chỉ còn anh rồi bật lại nhé';

// Live has no guard before it speaks (design 14): refused while anyone else listens.
function liveConnectBlock(state) {
  const s = isObj(state) ? state : null;
  // Unknown state: closed side.
  if (s && s.mode === 'solo') return null;
  return { ok: false, error: LIVE_BLOCKED_TEXT, reason: 'guest' };
}

// Lym may start talking on her own (proactive line, screen comment) only alone.
// Checked again right before such a line is returned: a pick may land mid-generation.
function canSelfStart(state) {
  return isObj(state) && state.mode === 'solo';
}

// What changed between two states, for the audience:changed broadcast and the
// owner notice when he is back alone.
function audienceTransition(prev, next) {
  const a = isObj(prev) ? prev : {};
  const b = isObj(next) ? next : {};
  const key = (s) => JSON.stringify([s.mode, s.personId || null, Array.isArray(s.present) ? s.present : []]);
  const changed = key(a) !== key(b);
  return { changed, backToSolo: changed && a.mode !== 'solo' && b.mode === 'solo' };
}

module.exports = {
  nextAudience,
  createAudienceStore,
  resolveTurnAudience,
  turnAudienceOnError,
  inviteNotice,
  liveConnectBlock,
  audienceTransition,
  canSelfStart,
  LIVE_BLOCKED_TEXT,
  DEFAULT_IDLE_MS
};
