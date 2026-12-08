// The one gate for restricted turns (design 10.1, 8.3, 8.4, 19.3, 19.5, 24).
// While a family member, friend or stranger is listening, every channel of
// the owner's private data passes through here first. Pure functions, no I/O,
// no logging. The view is built field by field from an allow-list: anything
// not copied here (cfg.systemPrompt, localSummary, currentSelf, reflections,
// scene, mood reason...) never reaches the prompt. Anything unsure falls on
// the closed side.

const { frameOf } = require('./relationFrames.cjs');
const { describeFor, referTerm, pathBetween } = require('./kinGraph.cjs');
const { selectRelevantFacts, selectRelevantEpisodes, tokenizeVietnamese } = require('./contextAssembler.cjs');

const OWNER_ID = 'owner';
// What a conversation row written while an unregistered stranger listens
// carries in `present` (strangers have no person id).
const STRANGER_ID = 'stranger';
const KIN_TYPES = new Set(['parent_of', 'spouse_of', 'sibling_of']);
const AUDIENCES = new Set(['owner', 'family', 'anyone']);

const STRANGER_STUB = Object.freeze({ id: null, frame: 'stranger', displayName: 'khách' });

// What part of the owner's memory a guest frame may use. A guest never gets
// 'all' (a person record wrongly marked 'partner' is treated as a stranger).
function scopeOf(listener) {
  const scope = frameOf(listener?.frame).memoryScope;
  return scope === 'family' || scope === 'anyone' ? scope : 'anyone';
}

function personIdOf(listener) {
  const id = listener?.id;
  return typeof id === 'string' && id ? id : null;
}

// Design 8.3 truth table (audience may be set by Lym's classifier, §24;
// sensitivity 'high' still blocks). Missing or unknown values are closed.
function canSee(fact, listener) {
  if (!fact || typeof fact !== 'object' || !listener || typeof listener !== 'object') return false;
  const id = personIdOf(listener);
  if (id === OWNER_ID) return true;
  if (id) {
    if (fact.saidBy === id) return true;
    if (Array.isArray(fact.knownBy) && fact.knownBy.includes(id)) return true;
  }
  if (fact.sensitivity !== 'normal') return false;
  if (fact.audience === 'anyone') return true;
  if (fact.audience === 'family') return scopeOf(listener) === 'family';
  return false;
}

// A fact enters only when every listener present can see it.
function canSeeAll(fact, listeners) {
  if (!Array.isArray(listeners) || listeners.length === 0) return false;
  return listeners.every((l) => canSee(fact, l));
}

// ---- relation edges (19.3 "Riêng tư của cạnh") ----

function edgeAudience(e) {
  if (AUDIENCES.has(e.audience)) return e.audience;
  const kinFamily = KIN_TYPES.has(e.type) && !e.until && (e.kind || 'bio') === 'bio';
  return kinFamily ? 'family' : 'owner';
}

function confirmedEdgesOf(doc) {
  const rel = Array.isArray(doc?.relations) ? doc.relations : [];
  return rel.filter((e) => e && typeof e === 'object' && e.confidence === 'confirmed' &&
    typeof e.from === 'string' && typeof e.to === 'string' && e.from !== e.to);
}

// People tied to `id` by a confirmed kin edge that has not ended.
function directKin(edges, id) {
  const out = new Set();
  for (const e of edges) {
    if (!KIN_TYPES.has(e.type) || e.until) continue;
    if (e.from === id) out.add(e.to);
    else if (e.to === id) out.add(e.from);
  }
  return out;
}

function edgeVisibleTo(e, edges, listener) {
  const id = personIdOf(listener);
  if (id) {
    if (e.from === id || e.to === id) return true;
    const kin = directKin(edges, id);
    if (kin.has(e.from) && kin.has(e.to)) return true;
  }
  const aud = edgeAudience(e);
  if (aud === 'anyone') return true;
  return aud === 'family' && scopeOf(listener) === 'family';
}

// Confirmed edges every listener may see. Tentative edges never count here.
function visibleRelations(doc, listeners) {
  if (!Array.isArray(listeners) || listeners.length === 0) return [];
  const edges = confirmedEdgesOf(doc);
  return edges.filter((e) => listeners.every((l) => edgeVisibleTo(e, edges, l)));
}

// ---- other channels ----

// Only a generic label (10.1): no reason, no sulk line, no anniversary.
const MOOD_GENERIC = {
  'rất vui & hào hứng': 'đang vui',
  'ấm áp & vui vẻ': 'đang vui',
  'hơi buồn ngủ & dịu nhẹ': 'hơi buồn ngủ'
};

function genericMoodLabel(mood) {
  if (mood == null || mood === '') return '';
  const label = typeof mood === 'string' ? mood : String(mood?.moodLabel || mood?.label || '');
  return MOOD_GENERIC[label.trim()] || 'bình thường';
}

const isNonEmptyText = (v) => typeof v === 'string' && v.trim() !== '';

function countReflections(reflections) {
  if (Array.isArray(reflections)) return reflections.length;
  if (reflections && Array.isArray(reflections.items)) return reflections.items.length;
  return 0;
}

function ownerTermOf(doc) {
  const name = String(doc?.owner?.name || '').trim();
  return name ? `anh ${name}` : 'anh ấy';
}

function clone(v) {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

// Allow-list copy of the listener: no aliases, no other character's state.
function publicListener(person, charId) {
  const consent = person.consent && typeof person.consent === 'object' ? person.consent : {};
  const states = person.states && typeof person.states === 'object' ? person.states : {};
  const state = typeof charId === 'string' && charId && Object.prototype.hasOwnProperty.call(states, charId)
    ? states[charId]
    : null;
  return {
    id: person.id,
    displayName: typeof person.displayName === 'string' ? person.displayName : '',
    realName: typeof person.realName === 'string' ? person.realName : '',
    gender: person.gender === 'm' || person.gender === 'f' ? person.gender : '',
    frame: person.frame,
    address: clone(person.address) || null,
    deceased: person.deceased === true,
    consent: { rememberFacts: consent.rememberFacts !== false, introAs: typeof consent.introAs === 'string' ? consent.introAs : '' },
    state: clone(state)
  };
}

// Resolves who is listening. A null personId means a stranger is speaking;
// ids not in the people list are treated as strangers too (closed side).
function resolveListeners(audience, people) {
  const list = Array.isArray(people?.people) ? people.people : [];
  const findPerson = (id) => list.find((p) => p && p.id === id) || null;
  const rawId = typeof audience?.personId === 'string' ? audience.personId : '';
  const personId = rawId && rawId !== OWNER_ID ? rawId : null;
  const rawPresent = Array.isArray(audience?.present) ? audience.present : [];
  const present = [];
  for (const id of [OWNER_ID, ...rawPresent, personId || STRANGER_ID]) {
    if (typeof id === 'string' && id && !present.includes(id)) present.push(id);
  }
  const listeners = [];
  let primary = null;
  for (const id of present) {
    if (id === OWNER_ID) continue;
    const person = id === STRANGER_ID ? null : findPerson(id);
    const token = person ? person.id : STRANGER_ID;
    let entry = listeners.find((l) => l.token === token);
    if (!entry) {
      entry = { listener: person ? { id: person.id, frame: person.frame } : { id: null, frame: 'stranger' }, person, token };
      listeners.push(entry);
    }
    if (id === (personId || STRANGER_ID)) primary = entry;
  }
  // No guest left (e.g. personId 'owner'), or the speaker was not resolved:
  // a stranger is listening (closed side), never the owner.
  if (!primary) {
    primary = listeners.find((l) => l.token === STRANGER_ID);
    if (!primary) {
      primary = { listener: { id: null, frame: 'stranger' }, person: null, token: STRANGER_ID };
      listeners.push(primary);
      if (!present.includes(STRANGER_ID)) present.push(STRANGER_ID);
    }
  }
  return { present, listeners, primary };
}

// Builds the filtered data for one restricted turn. `solo` (or no audience)
// returns { mode: 'solo' } and the caller keeps its old path.
function buildAudienceView({
  audience,
  people,
  memory = {},
  selfMemory = null,
  reflections = [],
  mood,
  sceneSummary = '',
  cfg = {}, // accepted for the caller's convenience; never copied into the view (10.1)
  currentUserText = '',
  charId = ''
} = {}) {
  if (!audience || typeof audience !== 'object' || audience.mode === 'solo') return { mode: 'solo' };
  const mode = audience.mode === 'shared' ? 'shared' : 'guest';
  const { present, listeners, primary } = resolveListeners(audience, people);
  const who = listeners.map((l) => l.listener);
  const personIds = who.map((l) => l.id).filter(Boolean);
  const tokens = listeners.map((l) => l.token);
  // Only a real positive timestamp opens history; null, '', 0 or junk → none.
  const seg = audience.segmentStartTs;
  const segmentStartTs = typeof seg === 'number' && Number.isFinite(seg) && seg > 0 ? seg : null;

  // History: rows since this segment began that every listener was present for.
  const rows = Array.isArray(memory?.recentMessages) ? memory.recentMessages : [];
  const history = segmentStartTs !== null
    ? rows.filter((m) => m && typeof m.ts === 'number' && Number.isFinite(m.ts) && m.ts >= segmentStartTs &&
        Array.isArray(m.present) && tokens.every((t) => m.present.includes(t)))
    : [];

  const shareLongTerm = memory?.shareLongTermMemory !== false;
  const queryTokens = new Set(tokenizeVietnamese([
    currentUserText,
    ...history.filter((m) => m.role === 'user').slice(-2).map((m) => m.content || '')
  ].join(' ')));

  // Facts: every listener must see it; then split into about-listener / about-owner.
  const allFacts = Array.isArray(memory?.facts) ? memory.facts.filter((x) => x && typeof x === 'object') : [];
  const blockedFacts = [];
  const aboutListener = [];
  const aboutOwner = [];
  for (const fact of allFacts) {
    if (!shareLongTerm || !canSeeAll(fact, who)) { blockedFacts.push(fact); continue; }
    if (personIds.includes(fact.about)) aboutListener.push(fact);
    else if (fact.about === OWNER_ID || fact.about == null) aboutOwner.push(fact);
    else blockedFacts.push(fact); // about a third person: not a channel here
  }

  const allEpisodes = Array.isArray(memory?.episodes) ? memory.episodes.filter(Boolean) : [];
  const allowedEpisodes = shareLongTerm && personIds.length === who.length
    ? allEpisodes.filter((ep) => Array.isArray(ep.participants) && personIds.every((id) => ep.participants.includes(id)))
    : [];

  // Lym's own memories are things between two: only with that one listener alone.
  const allSelf = shareLongTerm && Array.isArray(selfMemory?.items) ? selfMemory.items.filter(Boolean) : [];
  const selfItems = who.length === 1 && personIds.length === 1
    ? allSelf.filter((it) => it.person === personIds[0])
    : [];

  // Owner notes: the strictest frame present decides.
  const notes = people?.owner?.publicNotes || {};
  const allFamily = who.length > 0 && who.every((l) => scopeOf(l) === 'family');
  const ownerNotes = [allFamily ? notes.family : '', notes.anyone]
    .filter(isNonEmptyText).map((s) => s.trim()).join('\n');

  // Relations: only edges every listener may see, from the primary listener's view.
  const primaryId = primary.person ? primary.person.id : null;
  const ownerTerm = ownerTermOf(people);
  let relationLines = [];
  const referTable = { [OWNER_ID]: ownerTerm };
  if (primaryId) {
    const filteredDoc = { ...people, relations: visibleRelations(people, who) };
    relationLines = describeFor(filteredDoc, primaryId, 5);
    const ownerName = String(people?.owner?.name || '');
    const docPeople = Array.isArray(people?.people) ? people.people : [];
    for (const id of docPeople.map((p) => p?.id)) {
      if (typeof id !== 'string' || id === primaryId || id in referTable) continue;
      if (!personIds.includes(id) && !pathBetween(filteredDoc, primaryId, id, 2)) continue;
      referTable[id] = referTerm(filteredDoc, primaryId, id, ownerName);
    }
    referTable[OWNER_ID] = referTerm(filteredDoc, primaryId, OWNER_ID, ownerName);
  }

  const listenerOut = primary.person ? publicListener(primary.person, charId) : { ...STRANGER_STUB };

  const view = {
    mode,
    listener: listenerOut,
    present,
    facts: {
      aboutListener: selectRelevantFacts({ queryTokens, facts: aboutListener, maxFacts: 8, tokenBudget: 400 }),
      aboutOwner: selectRelevantFacts({ queryTokens, facts: aboutOwner, maxFacts: 10, tokenBudget: 500 })
    },
    episodes: selectRelevantEpisodes({ queryTokens, episodes: allowedEpisodes, maxEpisodes: 3, tokenBudget: 400 }),
    history,
    selfItems,
    ownerNotes,
    relationLines,
    referTable,
    moodLabel: genericMoodLabel(mood)
  };
  // RAM only, for the leak check (10.4): not enumerable, so JSON.stringify,
  // spread or a trace dump of the view never carries blocked texts.
  Object.defineProperty(view, 'blocked', {
    enumerable: false,
    value: {
      counts: {
        facts: blockedFacts.length,
        episodes: allEpisodes.length - allowedEpisodes.length,
        history: rows.length - history.length,
        selfItems: (Array.isArray(selfMemory?.items) ? selfMemory.items.length : 0) - selfItems.length,
        summary: isNonEmptyText(memory?.localSummary) ? 1 : 0,
        currentSelf: isNonEmptyText(selfMemory?.currentSelf?.text) ? 1 : 0,
        reflections: countReflections(reflections),
        scene: isNonEmptyText(sceneSummary) ? 1 : 0
      },
      facts: blockedFacts
    }
  });
  return view;
}

module.exports = {
  STRANGER_ID,
  canSee,
  canSeeAll,
  visibleRelations,
  buildAudienceView
};
