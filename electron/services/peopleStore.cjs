// People shared by every character: <dataDir>/people.json (design 8.1, 19.3,
// decisions in section 20: one global list, per-character state in
// `states[charId]`, rememberFacts default true). Atomic writes, never throws
// on a corrupt file. Kinship rules live in kinGraph.cjs.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { validateEdge, suggestAddress, relationOf } = require('./kinGraph.cjs');
const { normalizeVi } = require('./contextAssembler.cjs');

const EDGE_TYPES = new Set([
  'parent_of', 'spouse_of', 'sibling_of', 'partner_of',
  'friend_of', 'colleague_of', 'boss_of', 'neighbor_of', 'other'
]);
const KIN_TYPES = new Set(['parent_of', 'spouse_of', 'sibling_of']);
const SOURCES = new Set(['owner_set', 'owner_said', 'guest_said']);
const DEFAULT_INTRO = 'bạn gái ảo của anh {name}';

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

const str = (v, d = '') => (typeof v === 'string' ? v : d);
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const shortId = (prefix) => `${prefix}${crypto.randomBytes(4).toString('hex')}`;

function initialCloseness(person) {
  return person && person.frame === 'younger' ? 25 : 15;
}

function normalizeState(raw, person) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    closeness: Math.max(0, Math.min(100, num(s.closeness, initialCloseness(person)))),
    stage: [0, 1, 2].includes(s.stage) ? s.stage : 0,
    sessions: Math.max(0, num(s.sessions)),
    gainedToday: Math.max(0, num(s.gainedToday)),
    gainedDay: str(s.gainedDay),
    lastTalkAt: num(s.lastTalkAt),
    summary: str(s.summary),
    introducedAt: num(s.introducedAt)
  };
}

function normalizePerson(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const addr = p.address && typeof p.address === 'object' ? p.address : {};
  const up = addr.upgrade && typeof addr.upgrade === 'object' ? addr.upgrade : null;
  const consent = p.consent && typeof p.consent === 'object' ? p.consent : {};
  const states = {};
  if (p.states && typeof p.states === 'object') {
    for (const [k, v] of Object.entries(p.states)) states[k] = normalizeState(v, p);
  }
  const out = {
    id: p.id,
    displayName: str(p.displayName),
    realName: str(p.realName),
    aliases: Array.isArray(p.aliases) ? p.aliases.filter((a) => typeof a === 'string' && a.trim()) : [],
    gender: p.gender === 'm' || p.gender === 'f' ? p.gender : '',
    deceased: p.deceased === true,
    frame: str(p.frame, 'stranger') || 'stranger',
    address: {
      self: str(addr.self, 'em') || 'em',
      other: str(addr.other, 'anh') || 'anh',
      stage: [0, 1, 2].includes(addr.stage) ? addr.stage : 0,
      upgrade: up ? { self: str(up.self), other: str(up.other) } : null,
      allowUpgradeOnInvite: addr.allowUpgradeOnInvite === true
    },
    addressSetBy: p.addressSetBy === 'owner' ? 'owner' : 'auto',
    consent: {
      rememberFacts: consent.rememberFacts !== false,
      introAs: str(consent.introAs) || DEFAULT_INTRO
    },
    states,
    createdAt: num(p.createdAt),
    updatedAt: num(p.updatedAt)
  };
  if (Number.isFinite(p.birthYear)) out.birthYear = p.birthYear;
  return out;
}

function normalizeEdge(raw) {
  const e = raw && typeof raw === 'object' ? raw : {};
  const type = EDGE_TYPES.has(e.type) ? e.type : 'other';
  const source = SOURCES.has(e.source) ? e.source : 'owner_set';
  const kind = str(e.kind) || 'bio';
  const until = str(e.until);
  const kinFamily = KIN_TYPES.has(type) && !until && kind === 'bio';
  const out = {
    id: e.id,
    from: e.from,
    to: e.to,
    type,
    kind,
    order: e.order === 'from_older' || e.order === 'from_younger' ? e.order : '',
    source,
    confidence: e.confidence === 'confirmed' || e.confidence === 'tentative'
      ? e.confidence
      : (source === 'owner_set' ? 'confirmed' : 'tentative'),
    audience: ['owner', 'family', 'anyone'].includes(e.audience) ? e.audience : (kinFamily ? 'family' : 'owner'),
    since: str(e.since),
    until,
    createdAt: num(e.createdAt)
  };
  if (typeof e.label === 'string') out.label = e.label;
  return out;
}

// Types stored once for both directions (design 19.3); the rest are directed.
const SYMMETRIC_TYPES = new Set(['spouse_of', 'sibling_of', 'partner_of', 'friend_of', 'colleague_of', 'neighbor_of']);

// Same base type between the same two people (either way round when symmetric).
function sameSlot(a, b) {
  if (!a || !b || a.type !== b.type) return false;
  if (a.from === b.from && a.to === b.to) return true;
  return SYMMETRIC_TYPES.has(a.type) && a.from === b.to && a.to === b.from;
}

// Who is older in a sibling edge, independent of how it was written.
function olderOf(e) {
  if (e.order === 'from_older') return e.from;
  if (e.order === 'from_younger') return e.to;
  return '';
}

// Same slot and saying the same thing.
function sameContent(a, b) {
  return sameSlot(a, b) && (a.kind || 'bio') === (b.kind || 'bio') && olderOf(a) === olderOf(b) &&
    (a.label || '') === (b.label || '') && (a.until || '') === (b.until || '');
}

// Pure: any input -> a valid PeopleDoc. Drops edges that point at nobody.
function normalizePeopleDoc(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const o = r.owner && typeof r.owner === 'object' ? r.owner : {};
  const notes = o.publicNotes && typeof o.publicNotes === 'object' ? o.publicNotes : {};
  const owner = {
    name: str(o.name).trim(),
    refWithGuests: str(o.refWithGuests) || 'anh {name}',
    publicNotes: { family: str(notes.family), anyone: str(notes.anyone) }
  };
  if (o.gender === 'm' || o.gender === 'f') owner.gender = o.gender;
  if (Number.isFinite(o.birthYear)) owner.birthYear = o.birthYear;

  const seen = new Set();
  const people = [];
  for (const raw of Array.isArray(r.people) ? r.people : []) {
    if (!raw || typeof raw.id !== 'string' || !raw.id || seen.has(raw.id)) continue;
    seen.add(raw.id);
    people.push(normalizePerson(raw));
  }
  const known = (id) => id === 'owner' || id === 'lym' || seen.has(id);
  const relations = [];
  const edgeIds = new Set();
  for (const raw of Array.isArray(r.relations) ? r.relations : []) {
    if (!raw || typeof raw.id !== 'string' || edgeIds.has(raw.id)) continue;
    if (typeof raw.from !== 'string' || typeof raw.to !== 'string') continue;
    if (!known(raw.from) || !known(raw.to) || raw.from === raw.to) continue;
    edgeIds.add(raw.id);
    relations.push(normalizeEdge(raw));
  }
  return { version: 1, owner, people, relations };
}

// Whole-phrase match over a PeopleDoc (pure). Diacritics matter first ("bà" is
// not "ba"); the accent-stripped tier is used only when the text has no accents at all.
function resolveAliasIn(doc, text) {
  const raw = String(text || '');
  const keep = (s) => String(s || '').normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const strip = (s) => normalizeVi(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const people = Array.isArray(doc?.people) ? doc.people.filter((p) => p && p.id) : [];
  const pickBest = (squash) => {
    const hay = ` ${squash(raw)} `;
    if (hay.trim() === '') return { found: false, id: null };
    let best = 0;
    let winners = new Set();
    for (const p of people) {
      let mine = 0;
      for (const phrase of [...(Array.isArray(p.aliases) ? p.aliases : []), p.displayName]) {
        const n = squash(phrase);
        if (n && hay.includes(` ${n} `) && n.length > mine) mine = n.length;
      }
      if (!mine) continue;
      if (mine > best) { best = mine; winners = new Set([p.id]); } else if (mine === best) winners.add(p.id);
    }
    return { found: winners.size > 0, id: winners.size === 1 ? [...winners][0] : null };
  };
  const exact = pickBest(keep);
  if (exact.found) return exact.id;
  // Only Vietnamese marks count (combining accents, đ); emoji and curly quotes do not.
  const hasAccents = /[̀-ͯ]|[đĐ]/.test(raw.normalize('NFD'));
  return hasAccents ? null : pickBest(strip).id;
}

// people.json path → size:mtime of the corrupt content already backed up (F1).
const BACKED_UP = new Map();

function createPeopleStore({ dataDir, now = Date.now } = {}) {
  const file = path.join(dataDir, 'people.json');

  // A corrupt people.json is copied aside once before anything overwrites it
  // (final review F1): his list of relatives is not lost to a bad write.
  // Once per file content, not per store: main makes a new store on every call.
  function backupCorrupt() {
    try {
      const st = fs.statSync(file);
      const sig = `${st.size}:${st.mtimeMs}`;
      if (BACKED_UP.get(file) === sig) return;
      const bad = fs.readFileSync(file);
      const base = path.basename(file);
      const dir = path.dirname(file);
      // A copy left by an earlier run with the same bytes is enough.
      const already = fs.readdirSync(dir).some((f) => {
        if (!f.startsWith(`${base}.bak-`)) return false;
        try {
          const p = path.join(dir, f);
          return fs.statSync(p).size === bad.length && fs.readFileSync(p).equals(bad);
        } catch {
          return false;
        }
      });
      if (!already) fs.copyFileSync(file, `${file}.bak-${now()}`);
      BACKED_UP.set(file, sig);
    } catch {
      // no file, or the copy failed: nothing more to do
    }
  }

  function readDoc() {
    if (!fs.existsSync(file)) return { doc: normalizePeopleDoc(null), corrupt: false };
    try {
      return { doc: normalizePeopleDoc(JSON.parse(fs.readFileSync(file, 'utf-8'))), corrupt: false };
    } catch {
      return { doc: normalizePeopleDoc(null), corrupt: true };
    }
  }

  function load() {
    try {
      const r = readDoc();
      // corrupt file: keep a copy, then go on with an empty doc
      if (r.corrupt) backupCorrupt();
      return r.doc;
    } catch {
      return normalizePeopleDoc(null);
    }
  }

  function save(doc) {
    if (readDoc().corrupt) backupCorrupt();
    writeJsonAtomic(file, doc);
    return doc;
  }

  // Auto addresses follow the relations; owner-set ones never change.
  function refreshAuto(doc) {
    for (const p of doc.people) {
      if (p.addressSetBy !== 'auto') continue;
      const s = suggestAddress(doc, p.id);
      p.frame = s.frame;
      p.address.self = s.self;
      p.address.other = s.other;
    }
  }

  function setOwner({ name, publicNotes } = {}) {
    const doc = load();
    if (typeof name === 'string') doc.owner.name = name.trim();
    if (publicNotes && typeof publicNotes === 'object') {
      if (typeof publicNotes.family === 'string') doc.owner.publicNotes.family = publicNotes.family;
      if (typeof publicNotes.anyone === 'string') doc.owner.publicNotes.anyone = publicNotes.anyone;
    }
    return save(doc);
  }

  function upsertPerson(partial = {}) {
    const doc = load();
    const t = now();
    const idx = typeof partial.id === 'string' ? doc.people.findIndex((p) => p.id === partial.id) : -1;
    const base = idx >= 0 ? doc.people[idx] : normalizePerson({ id: partial.id || shortId('p_'), createdAt: t });
    const merged = { ...base };
    for (const k of ['displayName', 'realName', 'aliases', 'gender', 'birthYear', 'deceased']) {
      if (partial[k] !== undefined) merged[k] = partial[k];
    }
    if (partial.consent) merged.consent = { ...base.consent, ...partial.consent };
    if (partial.address) merged.address = { ...base.address, ...partial.address };
    if (partial.frame !== undefined) merged.frame = partial.frame;
    merged.id = base.id;
    merged.createdAt = base.createdAt;
    merged.updatedAt = t;
    merged.states = base.states;
    merged.addressSetBy = base.addressSetBy;

    // Only the frame or the address pair itself counts as setting it by hand;
    // the upgrade pair and allowUpgradeOnInvite leave the auto pair following relations.
    const addr = partial.address && typeof partial.address === 'object' ? partial.address : null;
    const ownerSet = partial.frame !== undefined ||
      (addr !== null && (addr.self !== undefined || addr.other !== undefined));
    if (ownerSet) merged.addressSetBy = 'owner';
    const person = normalizePerson(merged);
    if (idx >= 0) doc.people[idx] = person; else doc.people.push(person);

    // Fill what the caller did not provide from the kin graph.
    const s = suggestAddress(doc, person.id);
    if (person.addressSetBy === 'auto' || partial.frame === undefined) {
      if (person.addressSetBy === 'auto' || idx < 0) person.frame = s.frame;
    }
    if (person.addressSetBy === 'auto' || !(partial.address && partial.address.self !== undefined)) {
      if (person.addressSetBy === 'auto' || idx < 0) person.address.self = s.self;
    }
    if (person.addressSetBy === 'auto' || !(partial.address && partial.address.other !== undefined)) {
      if (person.addressSetBy === 'auto' || idx < 0) person.address.other = s.other;
    }
    save(doc);
    return person;
  }

  function deletePerson(id) {
    const doc = load();
    doc.people = doc.people.filter((p) => p.id !== id);
    doc.relations = doc.relations.filter((e) => e.from !== id && e.to !== id);
    refreshAuto(doc);
    save(doc);
  }

  // One edge per base type and pair: a new confirmed edge replaces the old
  // one (picking "em" after "chị" must not leave the old order winning), an
  // identical one is not stored twice, and a tentative suggestion never
  // replaces what he confirmed (it waits beside it for review).
  function addRelation(input = {}) {
    const doc = load();
    const res = applyEdge(doc, input);
    if (!res.ok || res.duplicate) return res;
    refreshAuto(doc);
    save(doc);
    return res;
  }

  // Adds one edge to `doc` in memory (no write). Same rules as addRelation.
  function applyEdge(doc, input = {}) {
    if (!input || !EDGE_TYPES.has(input.type)) return { ok: false, reason: 'bad_type' };
    const edge = normalizeEdge({
      ...input,
      id: shortId('r_'),
      createdAt: now()
    });
    edge.from = input.from;
    edge.to = input.to;
    const clashes = doc.relations.filter((e) => sameSlot(e, edge));
    const identical = clashes.find((e) => sameContent(e, edge) &&
      (e.confidence === edge.confidence || e.confidence === 'confirmed'));
    if (identical) return { ok: true, edge: identical, duplicate: true };
    const replaced = new Set(clashes.filter((e) => edge.confidence === 'confirmed' || e.confidence !== 'confirmed'));
    const kept = doc.relations.filter((e) => !replaced.has(e));
    const v = validateEdge({ ...doc, relations: kept }, edge);
    if (!v.ok) return { ok: false, reason: v.reason };
    doc.relations = [...kept, edge];
    return { ok: true, edge };
  }

  // 2.3l, family tree: a new person (or one already listed) plus the edges
  // that hang them in the tree, checked together on a copy. "NEW" in an edge
  // stands for that person. One refused edge and nothing is kept.
  const PERSON_FIELDS = ['displayName', 'realName', 'aliases', 'gender', 'birthYear', 'deceased'];
  function stageRelative(doc, input) {
    if (!input || typeof input !== 'object') return { ok: false, reason: 'bad_input' };
    let person;
    if (typeof input.personId === 'string' && input.personId) {
      person = doc.people.find((p) => p.id === input.personId);
      if (!person) return { ok: false, reason: 'unknown_node' };
    } else if (input.person && typeof input.person === 'object') {
      const t = now();
      const raw = { id: shortId('p_'), createdAt: t, updatedAt: t };
      for (const k of PERSON_FIELDS) if (input.person[k] !== undefined) raw[k] = input.person[k];
      person = normalizePerson(raw);
      doc.people.push(person);
    } else return { ok: false, reason: 'bad_input' };
    const edges = Array.isArray(input.edges) ? input.edges : [];
    const swap = (id) => (id === 'NEW' ? person.id : id);
    // Every edge set must hang the person somewhere (no orphan from a stale form).
    if (!edges.some((e) => e && typeof e === 'object' && (swap(e.from) === person.id || swap(e.to) === person.id))) {
      return { ok: false, reason: 'bad_input' };
    }
    for (const e of edges) {
      if (!e || typeof e !== 'object') return { ok: false, reason: 'bad_input' };
      const res = applyEdge(doc, { ...e, from: swap(e.from), to: swap(e.to), source: 'owner_set', confidence: 'confirmed' });
      if (!res.ok) return res;
    }
    refreshAuto(doc);
    return { ok: true, person: doc.people.find((p) => p.id === person.id) };
  }

  function addRelative(input) {
    const doc = load();
    const res = stageRelative(doc, input);
    if (!res.ok) return res;
    save(doc);
    return res;
  }

  // Same as addRelative on a copy: what Lym would make of the person, no write.
  function previewRelative(input) {
    const doc = JSON.parse(JSON.stringify(load()));
    const res = stageRelative(doc, input);
    if (!res.ok) return res;
    const id = res.person.id;
    let relationToOwner = null;
    try {
      relationToOwner = relationOf(doc, id, 'owner');
    } catch {
      relationToOwner = null;
    }
    const p = res.person;
    return { ok: true, relationToOwner, frame: p.frame, address: { self: p.address.self, other: p.address.other } };
  }

  function removeRelation(id) {
    const doc = load();
    const before = doc.relations.length;
    doc.relations = doc.relations.filter((e) => e.id !== id);
    if (doc.relations.length === before) return;
    refreshAuto(doc);
    save(doc);
  }

  function confirmRelation(id) {
    const doc = load();
    const edge = doc.relations.find((e) => e.id === id);
    if (!edge) return { ok: false, reason: 'not_found' };
    if (edge.confidence === 'confirmed') return { ok: true, edge };
    // Validate against the doc without the edge itself (it would collide with
    // itself) and without the edges of the same slot it replaces.
    const others = doc.relations.filter((e) => e.id !== id && !sameSlot(e, edge));
    const v = validateEdge({ ...doc, relations: others }, edge);
    if (!v.ok) return { ok: false, reason: v.reason };
    doc.relations = doc.relations.filter((e) => e.id === id || !sameSlot(e, edge));
    edge.confidence = 'confirmed';
    refreshAuto(doc);
    save(doc);
    return { ok: true, edge };
  }

  function resolveAlias(text) {
    return resolveAliasIn(load(), text);
  }

  function stateFor(personId, charId) {
    const p = load().people.find((x) => x.id === personId) || null;
    return normalizeState(p && p.states ? p.states[charId] : null, p);
  }

  function patchState(personId, charId, patch) {
    const doc = load();
    const p = doc.people.find((x) => x.id === personId);
    if (!p) return;
    p.states[charId] = { ...normalizeState(p.states[charId], p), ...patch };
    p.updatedAt = now();
    save(doc);
  }

  function setStage(personId, charId, stage) {
    if (![0, 1, 2].includes(stage)) return;
    patchState(personId, charId, { stage });
  }

  function markIntroduced(personId, charId) {
    if (stateFor(personId, charId).introducedAt) return;
    patchState(personId, charId, { introducedAt: now() });
  }

  return {
    load, setOwner, upsertPerson, deletePerson,
    addRelation, removeRelation, confirmRelation, addRelative, previewRelative,
    resolveAlias, stateFor, setStage, markIntroduced
  };
}

module.exports = { createPeopleStore, normalizePeopleDoc, resolveAliasIn };
