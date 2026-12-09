const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeTempDir } = require('./helpers.cjs');
const {
  nextAudience,
  createAudienceStore,
  DEFAULT_IDLE_MS
} = require('../electron/services/audienceState.cjs');

const MIN = 60 * 1000;
const T0 = 1_800_000_000_000;
const IDLE = 10 * MIN;

const SOLO = {
  mode: 'solo', personId: null, present: ['owner'],
  since: T0, lastTurnAt: T0, segmentStartTs: T0, expectNext: null
};

const step = (state, event, opts = {}) =>
  nextAudience(state, event, { idleMs: IDLE, ownerLikePresent: false, now: T0 + MIN, ...opts });

// A guest state with mom (p_me) on the line, started at T0.
const guestMe = () => step(SOLO, { type: 'switch', personId: 'p_me' }, { now: T0 });

// ---- solo -> guest ----

test('solo + switch(p_me) -> guest, present owner+p_me, new segment at now', () => {
  const s = step(SOLO, { type: 'switch', personId: 'p_me' }, { now: T0 + 5 * MIN });
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, 'p_me');
  assert.deepEqual(s.present, ['owner', 'p_me']);
  assert.equal(s.segmentStartTs, T0 + 5 * MIN);
  assert.equal(s.since, T0 + 5 * MIN);
  assert.equal(s.expectNext, 'guest');
});

test('switch to an unknown person -> guest(stranger), stranger in present', () => {
  const s = step(SOLO, { type: 'switch', personId: null });
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, null);
  assert.deepEqual(s.present, ['owner', 'stranger']);
});

test('switch while guest with another person keeps both present and starts a new segment', () => {
  const g = guestMe();
  const s = step(g, { type: 'switch', personId: 'p_bo' }, { now: T0 + 3 * MIN });
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, 'p_bo');
  assert.deepEqual(s.present, ['owner', 'p_me', 'p_bo']);
  assert.equal(s.segmentStartTs, T0 + 3 * MIN);
});

test('switch from shared -> guest, keeps everyone present', () => {
  const sh = step(guestMe(), { type: 'handback' });
  const s = step(sh, { type: 'switch', personId: 'p_bo' }, { now: T0 + 2 * MIN });
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, 'p_bo');
  assert.deepEqual(s.present, ['owner', 'p_me', 'p_bo']);
  assert.equal(s.segmentStartTs, T0 + 2 * MIN);
});

test('manual_pick -> guest(that person) with a new segment, even for the same person', () => {
  const a = step(SOLO, { type: 'manual_pick', personId: 'p_me' }, { now: T0 + MIN });
  assert.equal(a.mode, 'guest');
  assert.equal(a.personId, 'p_me');
  assert.deepEqual(a.present, ['owner', 'p_me']);
  assert.equal(a.segmentStartTs, T0 + MIN);
  const b = step(a, { type: 'manual_pick', personId: 'p_me' }, { now: T0 + 2 * MIN });
  assert.equal(b.mode, 'guest');
  assert.deepEqual(b.present, ['owner', 'p_me']);
  assert.equal(b.segmentStartTs, T0 + 2 * MIN);
});

// ---- guest -> shared ----

test('guest + handback -> shared, not solo; guest stays present', () => {
  const s = step(guestMe(), { type: 'handback' });
  assert.equal(s.mode, 'shared');
  assert.equal(s.personId, 'p_me');
  assert.deepEqual(s.present, ['owner', 'p_me']);
});

test('handback in solo stays solo', () => {
  const s = step(SOLO, { type: 'handback' });
  assert.equal(s.mode, 'solo');
  assert.deepEqual(s.present, ['owner']);
});

test('guest + guest_farewell -> shared, expectNext owner', () => {
  const s = step(guestMe(), { type: 'guest_farewell' });
  assert.equal(s.mode, 'shared');
  assert.equal(s.expectNext, 'owner');
  assert.deepEqual(s.present, ['owner', 'p_me']);
});

// ---- context unlock (design 20.1) ----

test('shared + speaker(owner), nobody owner-like -> solo', () => {
  const sh = step(guestMe(), { type: 'handback' });
  const s = step(sh, { type: 'speaker', who: 'owner' }, { ownerLikePresent: false });
  assert.equal(s.mode, 'solo');
  assert.equal(s.personId, null);
  assert.deepEqual(s.present, ['owner']);
  assert.equal(s.expectNext, null);
});

test('Review Focus 2: shared + speaker(owner) with an older brother present -> stays shared', () => {
  const sh = step(guestMe(), { type: 'handback' });
  const s = step(sh, { type: 'speaker', who: 'owner' }, { ownerLikePresent: true });
  assert.equal(s.mode, 'shared');
  assert.deepEqual(s.present, ['owner', 'p_me']);
});

test('a present stranger counts as owner-like: speaker(owner) cannot unlock', () => {
  const g = step(SOLO, { type: 'switch', personId: null });
  const sh = step(g, { type: 'handback' });
  const s = step(sh, { type: 'speaker', who: 'owner' }, { ownerLikePresent: false });
  assert.equal(s.mode, 'shared');
  assert.ok(s.present.includes('stranger'));
  const s2 = step(g, { type: 'speaker', who: 'owner' }, { ownerLikePresent: false });
  assert.equal(s2.mode, 'shared');
});

test('guest + speaker(owner): not owner-like -> solo, owner-like -> shared', () => {
  const a = step(guestMe(), { type: 'speaker', who: 'owner' }, { ownerLikePresent: false });
  assert.equal(a.mode, 'solo');
  const b = step(guestMe(), { type: 'speaker', who: 'owner' }, { ownerLikePresent: true });
  assert.equal(b.mode, 'shared');
  assert.equal(b.personId, 'p_me');
});

test('I1: speaker(owner) unlocks only with an explicit ownerLikePresent false', () => {
  const g = guestMe();
  const sh = step(g, { type: 'handback' });
  for (const st of [g, sh]) {
    assert.equal(nextAudience(st, { type: 'speaker', who: 'owner' }, { now: T0 + MIN }).mode, 'shared');
    assert.equal(nextAudience(st, { type: 'speaker', who: 'owner' }).mode, 'shared');
    assert.equal(step(st, { type: 'speaker', who: 'owner' }, { ownerLikePresent: 'true' }).mode, 'shared');
    assert.equal(step(st, { type: 'speaker', who: 'owner' }, { ownerLikePresent: 1 }).mode, 'shared');
    assert.equal(step(st, { type: 'speaker', who: 'owner' }, { ownerLikePresent: undefined }).mode, 'shared');
    assert.equal(step(st, { type: 'speaker', who: 'owner' }, { ownerLikePresent: false }).mode, 'solo');
  }
  const f = step(g, { type: 'guest_farewell' });
  assert.equal(nextAudience(f, { type: 'speaker', who: 'unknown' }, { now: T0 + MIN }).mode, 'shared');
});

test('guest + speaker(unknown) keeps guest', () => {
  const g = guestMe();
  const s = step(g, { type: 'speaker', who: 'unknown' });
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, 'p_me');
  assert.deepEqual(s.present, ['owner', 'p_me']);
});

test('speaker(guest) and speaker(present person) keep the mode', () => {
  const g = guestMe();
  assert.equal(step(g, { type: 'speaker', who: 'guest' }).mode, 'guest');
  assert.equal(step(g, { type: 'speaker', who: 'p_me' }).mode, 'guest');
  const sh = step(g, { type: 'handback' });
  assert.equal(step(sh, { type: 'speaker', who: 'p_me' }).mode, 'shared');
  assert.equal(step(sh, { type: 'speaker', who: 'unknown' }).mode, 'shared');
});

test('solo + speaker(known person) -> guest with that person, new segment', () => {
  const s = step(SOLO, { type: 'speaker', who: 'p_me' }, { now: T0 + 3 * MIN });
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, 'p_me');
  assert.deepEqual(s.present, ['owner', 'p_me']);
  assert.equal(s.segmentStartTs, T0 + 3 * MIN);
});

test('solo + speaker(guest) -> guest(stranger)', () => {
  const s = step(SOLO, { type: 'speaker', who: 'guest' }, { now: T0 + 3 * MIN });
  assert.equal(s.mode, 'guest');
  assert.equal(s.personId, null);
  assert.deepEqual(s.present, ['owner', 'stranger']);
  assert.equal(s.segmentStartTs, T0 + 3 * MIN);
});

test('solo + speaker(unknown) or speaker(owner) stays solo', () => {
  assert.equal(step(SOLO, { type: 'speaker', who: 'unknown' }).mode, 'solo');
  assert.equal(step(SOLO, { type: 'speaker', who: 'owner' }).mode, 'solo');
  assert.equal(step(SOLO, { type: 'speaker' }).mode, 'solo');
});

test('speaker(person not yet present) in a restricted mode adds them to present', () => {
  const s = step(guestMe(), { type: 'speaker', who: 'p_bo' });
  assert.equal(s.mode, 'guest');
  assert.deepEqual(s.present, ['owner', 'p_me', 'p_bo']);
});

test('after guest_farewell an unknown speaker never unlocks (final review C2); a sure owner line does', () => {
  const f = step(guestMe(), { type: 'guest_farewell' });
  const a = step(f, { type: 'speaker', who: 'unknown' }, { ownerLikePresent: false });
  assert.equal(a.mode, 'shared');
  assert.equal(a.expectNext, null);
  const b = step(f, { type: 'speaker', who: 'unknown' }, { ownerLikePresent: true });
  assert.equal(b.mode, 'shared');
  assert.equal(b.expectNext, null);
  // The turn hint is used once: a later unknown speaker does not unlock.
  const c = step(b, { type: 'speaker', who: 'unknown' }, { ownerLikePresent: false });
  assert.equal(c.mode, 'shared');
  assert.equal(step(f, { type: 'speaker', who: 'owner' }, { ownerLikePresent: false }).mode, 'solo');
});

test('expectNext owner is consumed by a guest speaking', () => {
  const f = step(guestMe(), { type: 'guest_farewell' });
  const s = step(f, { type: 'speaker', who: 'p_me' });
  assert.equal(s.mode, 'shared');
  assert.equal(s.expectNext, null);
  assert.equal(step(s, { type: 'speaker', who: 'unknown' }).mode, 'shared');
});

test('expectNext owner after handback is not set (guest may still be talking)', () => {
  const sh = step(guestMe(), { type: 'handback' });
  assert.notEqual(sh.expectNext, 'owner');
  assert.equal(step(sh, { type: 'speaker', who: 'unknown' }).mode, 'shared');
});

// ---- manual_solo ----

test('manual_solo -> solo from every mode', () => {
  const g = guestMe();
  const sh = step(g, { type: 'handback' });
  for (const st of [SOLO, g, sh]) {
    const s = step(st, { type: 'manual_solo' }, { ownerLikePresent: true });
    assert.equal(s.mode, 'solo');
    assert.equal(s.personId, null);
    assert.deepEqual(s.present, ['owner']);
    assert.equal(s.expectNext, null);
  }
});

// ---- idle and clock ----

test('turn updates lastTurnAt', () => {
  const s = step(guestMe(), { type: 'turn', at: T0 + 4 * MIN });
  assert.equal(s.mode, 'guest');
  assert.equal(s.lastTurnAt, T0 + 4 * MIN);
});

test('no turn for more than idleMs (10 min) -> solo', () => {
  const g = step(guestMe(), { type: 'turn', at: T0 });
  assert.equal(step(g, { type: 'tick', at: T0 + IDLE - 1 }).mode, 'guest');
  const s = step(g, { type: 'tick', at: T0 + IDLE + 1 });
  assert.equal(s.mode, 'solo');
  assert.deepEqual(s.present, ['owner']);
  const sh = step(g, { type: 'handback' });
  assert.equal(step(sh, { type: 'tick', at: T0 + 12 * MIN }).mode, 'solo');
});

test('the first turn after a long silence lands in solo', () => {
  const g = step(guestMe(), { type: 'turn', at: T0 });
  const s = step(g, { type: 'turn', at: T0 + 15 * MIN });
  assert.equal(s.mode, 'solo');
  assert.equal(s.lastTurnAt, T0 + 15 * MIN);
});

test('idleMs falls back to 10 minutes when missing or junk', () => {
  assert.equal(DEFAULT_IDLE_MS, 10 * MIN);
  const g = step(guestMe(), { type: 'turn', at: T0 });
  assert.equal(nextAudience(g, { type: 'tick', at: T0 + 9 * MIN }, { idleMs: 'x' }).mode, 'guest');
  assert.equal(nextAudience(g, { type: 'tick', at: T0 + 11 * MIN }, {}).mode, 'solo');
  assert.equal(nextAudience(g, { type: 'tick', at: T0 + 11 * MIN }, { idleMs: -5 }).mode, 'solo');
});

test('clock going backwards never returns to solo and never lowers lastTurnAt', () => {
  const g = step(guestMe(), { type: 'turn', at: T0 + 5 * MIN });
  const a = step(g, { type: 'tick', at: T0 - 30 * MIN });
  assert.equal(a.mode, 'guest');
  assert.equal(a.lastTurnAt, T0 + 5 * MIN);
  const b = step(g, { type: 'turn', at: T0 - 60 * MIN });
  assert.equal(b.mode, 'guest');
  assert.equal(b.lastTurnAt, T0 + 5 * MIN);
});

test('I2: a switch with the clock behind lastTurnAt starts the segment after the last turn', () => {
  const s0 = step(SOLO, { type: 'turn', at: T0 + 20 * MIN });
  const s = step(s0, { type: 'switch', personId: 'p_me' }, { now: T0 + 5 * MIN });
  assert.equal(s.mode, 'guest');
  assert.ok(s.segmentStartTs > T0 + 20 * MIN);
  const g = step(guestMe(), { type: 'turn', at: T0 + 8 * MIN });
  const m = step(g, { type: 'manual_pick', personId: 'p_bo' }, { now: T0 + 2 * MIN });
  assert.ok(m.segmentStartTs > T0 + 8 * MIN);
  // Normal clock: the segment starts at the event time.
  const n = step(s0, { type: 'switch', personId: 'p_me' }, { now: T0 + 25 * MIN });
  assert.equal(n.segmentStartTs, T0 + 25 * MIN);
});

test('M1: switch or manual_pick to owner/stranger ids means an unknown guest', () => {
  for (const type of ['switch', 'manual_pick']) {
    for (const personId of ['owner', 'stranger', ' owner ']) {
      const s = step(SOLO, { type, personId });
      assert.equal(s.mode, 'guest');
      assert.equal(s.personId, null);
      assert.deepEqual(s.present, ['owner', 'stranger']);
    }
  }
});

test('M2: a solo state that lists other people or a personId is treated as shared', () => {
  const a = step({ ...SOLO, present: ['owner', 'p_me'] }, { type: 'nope' });
  assert.equal(a.mode, 'shared');
  assert.deepEqual(a.present, ['owner', 'p_me']);
  const b = step({ ...SOLO, personId: 'p_me' }, { type: 'nope' });
  assert.equal(b.mode, 'shared');
  assert.equal(b.personId, 'p_me');
  assert.deepEqual(b.present, ['owner', 'p_me']);
  // Plain solo stays solo.
  assert.equal(step({ ...SOLO, present: ['owner', 'owner'] }, { type: 'nope' }).mode, 'solo');
});

test('M2: a saved solo state with other people present loads as shared', () => {
  const dataDir = makeTempDir();
  fs.writeFileSync(path.join(dataDir, 'audience_state.json'),
    JSON.stringify({ ...SOLO, present: ['owner', 'p_me'] }), 'utf-8');
  assert.equal(storeAt(dataDir, { t: T0 + MIN }).get().mode, 'shared');
});

// ---- junk input ----

test('nextAudience never throws on junk and keeps restricted states restricted', () => {
  const junkStates = [null, undefined, 42, 'guest', [], { mode: 'weird' }, { present: 'x' }];
  const junkEvents = [null, undefined, 7, 'switch', {}, { type: 'nope' }, { type: 'speaker' },
    { type: 'turn', at: 'later' }, { type: 'switch', personId: 12 }];
  for (const st of junkStates) {
    for (const ev of junkEvents) {
      const s = nextAudience(st, ev, null);
      assert.ok(['solo', 'guest', 'shared'].includes(s.mode));
      assert.equal(s.present[0], 'owner');
    }
  }
  assert.equal(nextAudience(null, { type: 'nope' }).mode, 'solo');

  const g = guestMe();
  const kept = step(g, { type: 'nope' });
  assert.equal(kept.mode, 'guest');
  assert.deepEqual(kept.present, ['owner', 'p_me']);

  // A guest state with broken fields stays restricted, falling back to the stranger token.
  const broken = step({ mode: 'guest', personId: 5, present: 'x' }, { type: 'nope' });
  assert.equal(broken.mode, 'guest');
  assert.equal(broken.personId, null);
  assert.ok(broken.present.includes('stranger'));

  // Unknown mode with someone present is treated as shared, not solo.
  const odd = step({ mode: '???', present: ['owner', 'p_me'] }, { type: 'nope' });
  assert.equal(odd.mode, 'shared');

  // A switch with a junk personId goes to guest(stranger).
  const sw = step(SOLO, { type: 'switch', personId: 12 });
  assert.equal(sw.mode, 'guest');
  assert.deepEqual(sw.present, ['owner', 'stranger']);
});

test('nextAudience does not mutate its input', () => {
  const g = guestMe();
  const copy = JSON.parse(JSON.stringify(g));
  step(g, { type: 'switch', personId: 'p_bo' });
  step(g, { type: 'manual_solo' });
  assert.deepEqual(g, copy);
});

// ---- store ----

function storeAt(dataDir, clock, extra = {}) {
  return createAudienceStore({ dataDir, now: () => clock.t, ...extra });
}

test('store starts solo when no file exists', () => {
  const clock = { t: T0 };
  const st = storeAt(makeTempDir(), clock);
  assert.equal(st.get().mode, 'solo');
  assert.deepEqual(st.get().present, ['owner']);
});

test('Review Focus 5: state survives a restart; reloading after 10 min idle gives solo', () => {
  const dataDir = makeTempDir();
  const clock = { t: T0 };
  const a = storeAt(dataDir, clock);
  const s = a.apply({ type: 'switch', personId: 'p_me' });
  assert.equal(s.mode, 'guest');
  assert.ok(fs.existsSync(path.join(dataDir, 'audience_state.json')));

  clock.t = T0 + 2 * MIN;
  const b = storeAt(dataDir, clock);
  assert.equal(b.get().mode, 'guest');
  assert.equal(b.get().personId, 'p_me');
  assert.deepEqual(b.get().present, ['owner', 'p_me']);

  clock.t = T0 + 11 * MIN;
  const c = storeAt(dataDir, clock);
  assert.equal(c.get().mode, 'solo');
});

test('store reload with the clock behind lastTurnAt keeps the restricted mode', () => {
  const dataDir = makeTempDir();
  const clock = { t: T0 };
  storeAt(dataDir, clock).apply({ type: 'switch', personId: 'p_me' });
  clock.t = T0 - 60 * MIN;
  assert.equal(storeAt(dataDir, clock).get().mode, 'guest');
});

test('store tick returns to solo after idle and persists it', () => {
  const dataDir = makeTempDir();
  const clock = { t: T0 };
  const st = storeAt(dataDir, clock);
  st.apply({ type: 'switch', personId: 'p_me' });
  clock.t = T0 + 5 * MIN;
  st.apply({ type: 'turn' });
  assert.equal(st.get().lastTurnAt, T0 + 5 * MIN);
  clock.t = T0 + 14 * MIN;
  assert.equal(st.tick().mode, 'guest');
  clock.t = T0 + 16 * MIN;
  assert.equal(st.tick().mode, 'solo');
  const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'audience_state.json'), 'utf-8'));
  assert.equal(raw.mode, 'solo');
});

test('a switch after a long solo stretch restarts the idle clock', () => {
  const dataDir = makeTempDir();
  const clock = { t: T0 };
  const st = storeAt(dataDir, clock);
  clock.t = T0 + 60 * MIN;
  st.apply({ type: 'switch', personId: 'p_me' });
  clock.t = T0 + 61 * MIN;
  assert.equal(st.tick().mode, 'guest');
});

test('store honours a custom idleMs and per-call ownerLikePresent', () => {
  const dataDir = makeTempDir();
  const clock = { t: T0 };
  const st = storeAt(dataDir, clock, { idleMs: 2 * MIN });
  st.apply({ type: 'switch', personId: 'p_me' });
  assert.equal(st.apply({ type: 'speaker', who: 'owner' }, { ownerLikePresent: true }).mode, 'shared');
  clock.t = T0 + 3 * MIN;
  assert.equal(st.tick().mode, 'solo');
});

test('corrupt or junk file -> solo, no throw', () => {
  for (const content of ['{not json', '', 'null', '[1,2]', '"guest"']) {
    const dataDir = makeTempDir();
    fs.writeFileSync(path.join(dataDir, 'audience_state.json'), content, 'utf-8');
    const st = storeAt(dataDir, { t: T0 });
    assert.equal(st.get().mode, 'solo');
    assert.doesNotThrow(() => st.apply({ type: 'turn' }));
  }
});

test('store get() returns a copy', () => {
  const st = storeAt(makeTempDir(), { t: T0 });
  st.apply({ type: 'switch', personId: 'p_me' });
  const s = st.get();
  s.present.push('p_x');
  s.mode = 'solo';
  assert.equal(st.get().mode, 'guest');
  assert.deepEqual(st.get().present, ['owner', 'p_me']);
});
