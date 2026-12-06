const path = require('path');
const fs = require('fs');
const { DATA_DIR, ensureDataDir } = require('./configStore.cjs');

const MEMORY_PATH = path.join(DATA_DIR, 'memory.json');
const MAX_RECENT_MESSAGES = 30;
const MAX_FACTS = 40;

function loadMemory() {
  ensureDataDir();
  try {
    if (fs.existsSync(MEMORY_PATH)) {
      const raw = JSON.parse(fs.readFileSync(MEMORY_PATH, 'utf-8'));
      return {
        recentMessages: Array.isArray(raw.recentMessages) ? raw.recentMessages : [],
        facts: Array.isArray(raw.facts) ? raw.facts : []
      };
    }
  } catch (err) {
    console.error('Failed to load memory:', err);
  }
  const empty = { recentMessages: [], facts: [] };
  saveMemoryFile(empty);
  return empty;
}

function saveMemoryFile(mem) {
  ensureDataDir();
  const safe = {
    recentMessages: Array.isArray(mem?.recentMessages)
      ? mem.recentMessages.slice(-MAX_RECENT_MESSAGES)
      : [],
    facts: Array.isArray(mem?.facts) ? mem.facts.slice(-MAX_FACTS) : []
  };
  fs.writeFileSync(MEMORY_PATH, JSON.stringify(safe, null, 2), 'utf-8');
  return safe;
}

function appendMessages(entries = []) {
  const mem = loadMemory();
  for (const entry of entries) {
    if (!entry || !entry.content) continue;
    mem.recentMessages.push(entry);
  }
  if (mem.recentMessages.length > MAX_RECENT_MESSAGES) {
    mem.recentMessages = mem.recentMessages.slice(-MAX_RECENT_MESSAGES);
  }
  return saveMemoryFile(mem);
}

function addFact(text, dateStr) {
  const clean = String(text || '').trim();
  const mem = loadMemory();
  if (!clean) return mem;

  const dup = mem.facts.some((f) => String(f.text || '').toLowerCase() === clean.toLowerCase());
  if (!dup) {
    mem.facts.push({ text: clean, date: dateStr });
    if (mem.facts.length > MAX_FACTS) {
      mem.facts = mem.facts.slice(-MAX_FACTS);
    }
    return saveMemoryFile(mem);
  }
  return mem;
}

function updateFact(index, text) {
  const clean = String(text || '').trim();
  const mem = loadMemory();
  if (typeof index === 'number' && index >= 0 && index < mem.facts.length && clean) {
    mem.facts[index] = { ...mem.facts[index], text: clean };
    return saveMemoryFile(mem);
  }
  return mem;
}

function deleteFact(index) {
  const mem = loadMemory();
  if (typeof index === 'number' && index >= 0 && index < mem.facts.length) {
    mem.facts.splice(index, 1);
    return saveMemoryFile(mem);
  }
  return mem;
}

function clearHistory() {
  const mem = loadMemory();
  mem.recentMessages = [];
  return saveMemoryFile(mem);
}

module.exports = {
  MEMORY_PATH,
  loadMemory,
  saveMemoryFile,
  appendMessages,
  addFact,
  updateFact,
  deleteFact,
  clearHistory
};
