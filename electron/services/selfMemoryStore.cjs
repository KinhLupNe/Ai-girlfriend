// Lym's memories about herself and the relationship: promises, opinions,
// nicknames, inside jokes, rituals, anniversaries (absolute dates), plus the
// editable "Lym hiện tại" block. Stored per character in self_memory.json.

const path = require('path');
const { DATA_DIR } = require('./configStore.cjs');
const { readJsonSafe, writeJsonAtomic, personIdOr } = require('./characterStore.cjs');
const { normalizeVi, keywordOverlapScore } = require('./contextAssembler.cjs');
const { estimateTokens } = require('./usageTracker.cjs');

const SELF_KINDS = ['promise', 'opinion', 'nickname', 'inside_joke', 'ritual', 'anniversary'];
const MAX_SELF_ITEMS = 60;
const CURRENT_SELF_MAX_CHARS = 600;
const ANNIVERSARY_LOOKAHEAD_DAYS = 7;
const STALE_PROMISE_DAYS = 7;
const DAY_MS = 86400000;

function sanitizeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function makeId() {
  return `self_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function normalizeIsoDate(s) {
  const m = String(s || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return '';
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function parseIso(s) {
  const iso = normalizeIsoDate(s);
  if (!iso) return null;
  const [y, mo, d] = iso.split('-').map(Number);
  return { y, mo, d };
}

// The anniversary's date in a given year (Feb 29 → Feb 28 in non-leap years), as UTC ms.
function anniversaryInYear(dateStr, year) {
  const p = parseIso(dateStr);
  if (!p) return null;
  let day = p.d;
  if (p.mo === 2 && p.d === 29 && !isLeapYear(year)) day = 28;
  return Date.UTC(year, p.mo - 1, day);
}

function daysUntilAnniversary(dateStr, todayStr) {
  const today = parseIso(todayStr);
  if (!today || !parseIso(dateStr)) return Infinity;
  const todayMs = Date.UTC(today.y, today.mo - 1, today.d);
  let next = anniversaryInYear(dateStr, today.y);
  if (next < todayMs) next = anniversaryInYear(dateStr, today.y + 1);
  return Math.round((next - todayMs) / DAY_MS);
}

function localTodayStr(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function isAnniversaryToday(dateStr, todayStr) {
  return daysUntilAnniversary(dateStr, todayStr) === 0;
}

function normalizeItem(raw) {
  const kind = String(raw?.kind || '').trim();
  const text = String(raw?.text || '').trim();
  if (!SELF_KINDS.includes(kind) || !text) return null;
  const now = Date.now();
  return {
    id: sanitizeId(raw?.id) || makeId(),
    kind,
    text: text.slice(0, 300),
    date: normalizeIsoDate(raw?.date),
    status: raw?.status === 'done' ? 'done' : 'active',
    pinned: Boolean(raw?.pinned),
    source: raw?.source === 'user' ? 'user' : 'auto',
    // Whom the memory is with (2.2L); old items are the owner's.
    person: personIdOr(raw?.person),
    createdAt: Number(raw?.createdAt) || now,
    updatedAt: Number(raw?.updatedAt) || Number(raw?.createdAt) || now
  };
}

function sameText(a, b) {
  return normalizeVi(a).trim() === normalizeVi(b).trim();
}

// Over the cap: drop the oldest items, but never anniversaries or pinned ones.
function capItems(items) {
  if (items.length <= MAX_SELF_ITEMS) return items;
  const protectedCount = items.filter((i) => i.pinned || i.kind === 'anniversary').length;
  const keepOthers = Math.max(0, MAX_SELF_ITEMS - protectedCount);
  const keep = new Set(
    items
      .filter((i) => !(i.pinned || i.kind === 'anniversary'))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, keepOthers)
      .map((i) => i.id)
  );
  return items.filter((i) => i.pinned || i.kind === 'anniversary' || keep.has(i.id));
}

function createSelfMemoryStore({ dataDir = DATA_DIR } = {}) {
  function filePath(charId) {
    return path.join(dataDir, 'characters', sanitizeId(charId), 'self_memory.json');
  }

  function readRaw(charId) {
    const raw = readJsonSafe(filePath(charId), null) || {};
    const items = Array.isArray(raw.items) ? raw.items.map(normalizeItem).filter(Boolean) : [];
    const cs = raw.currentSelf || {};
    return {
      items,
      currentSelf: {
        text: String(cs.text || '').slice(0, CURRENT_SELF_MAX_CHARS),
        updatedAt: Number(cs.updatedAt) || 0
      }
    };
  }

  function write(charId, data) {
    writeJsonAtomic(filePath(charId), {
      version: 1,
      items: capItems(data.items),
      currentSelf: data.currentSelf
    });
  }

  function read(charId) {
    return readRaw(charId);
  }

  function addItem(charId, { kind, text, date = '', source = 'auto', status = 'active', pinned = false, person = 'owner' } = {}) {
    const item = normalizeItem({ kind, text, date, source, status, pinned, person });
    if (!item) return null;
    const data = readRaw(charId);
    if (data.items.some((i) => sameText(i.text, item.text))) return null;
    data.items.push(item);
    write(charId, data);
    return item;
  }

  function updateItem(charId, id, patch = {}) {
    const data = readRaw(charId);
    const idx = data.items.findIndex((i) => i.id === sanitizeId(id));
    if (idx === -1) return null;
    const merged = normalizeItem({
      ...data.items[idx],
      ...patch,
      id: data.items[idx].id,
      createdAt: data.items[idx].createdAt,
      updatedAt: Date.now()
    });
    if (!merged) return null;
    data.items[idx] = merged;
    write(charId, data);
    return merged;
  }

  function deleteItem(charId, id) {
    const data = readRaw(charId);
    const before = data.items.length;
    data.items = data.items.filter((i) => i.id !== sanitizeId(id));
    if (data.items.length === before) return false;
    write(charId, data);
    return true;
  }

  function setCurrentSelf(charId, text) {
    const data = readRaw(charId);
    data.currentSelf = {
      text: String(text || '').trim().slice(0, CURRENT_SELF_MAX_CHARS),
      updatedAt: Date.now()
    };
    write(charId, data);
    return data.currentSelf;
  }

  // Items for the prompt, in priority order: active promises, nicknames,
  // anniversaries within 7 days, then anything else that matches the topic.
  function selectForPrompt(charId, { queryTokens = new Set(), todayStr = '', tokenBudget = 350 } = {}) {
    const { items } = readRaw(charId);
    const annotate = (i) => {
      const daysUntil = i.kind === 'anniversary' ? daysUntilAnniversary(i.date, todayStr) : null;
      return { ...i, daysUntil, isToday: daysUntil === 0 };
    };
    const all = items.map(annotate);
    // A promise whose date passed more than a week ago is no longer pressing: it
    // only comes back when the chat mentions it (via "rest" below).
    const dayNum = (iso) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
      return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : null;
    };
    const today = dayNum(todayStr);
    const isStalePromise = (i) => {
      const d = dayNum(i.date);
      return today !== null && d !== null && today - d > STALE_PROMISE_DAYS;
    };
    const todayAnniv = all.filter((i) => i.kind === 'anniversary' && i.isToday);
    const promises = all.filter((i) => i.kind === 'promise' && i.status === 'active' && !isStalePromise(i));
    const nicknames = all.filter((i) => i.kind === 'nickname');
    const soonAnniv = all
      .filter((i) => i.kind === 'anniversary' && !i.isToday && i.daysUntil <= ANNIVERSARY_LOOKAHEAD_DAYS)
      .sort((a, b) => a.daysUntil - b.daysUntil);
    const used = new Set([...todayAnniv, ...promises, ...nicknames, ...soonAnniv].map((i) => i.id));
    const rest = all
      .filter((i) => !used.has(i.id) && !(i.kind === 'promise' && i.status === 'done'))
      .map((i) => ({ i, score: keywordOverlapScore(queryTokens, i.text) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.i);

    const picked = [];
    let usedTokens = 0;
    for (const item of [...todayAnniv, ...promises, ...nicknames, ...soonAnniv, ...rest]) {
      const cost = estimateTokens(item.text) + 8;
      if (picked.length > 0 && usedTokens + cost > tokenBudget) continue;
      picked.push(item);
      usedTokens += cost;
    }
    return picked;
  }

  return { read, addItem, updateItem, deleteItem, setCurrentSelf, selectForPrompt };
}

const defaultSelfMemoryStore = createSelfMemoryStore({ dataDir: DATA_DIR });

module.exports = {
  ...defaultSelfMemoryStore,
  createSelfMemoryStore,
  normalizeIsoDate,
  localTodayStr,
  isAnniversaryToday,
  daysUntilAnniversary,
  SELF_KINDS,
  MAX_SELF_ITEMS,
  CURRENT_SELF_MAX_CHARS
};
