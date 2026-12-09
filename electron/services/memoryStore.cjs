const path = require('path');
const { DATA_DIR, loadConfig } = require('./configStore.cjs');
const characterStore = require('./characterStore.cjs');
const selfMemoryStore = require('./selfMemoryStore.cjs');
const { tokenizeVietnamese } = require('./contextAssembler.cjs');

// Which memories went into the most recent prompt, per character (RAM only).
const lastUsageByChar = new Map();

function recordContextUsage(charId, convId, usedIds = {}) {
  if (!charId) return;
  lastUsageByChar.set(charId, {
    ts: Date.now(),
    convId: convId || '',
    factIds: Array.isArray(usedIds.factIds) ? usedIds.factIds : [],
    episodeIds: Array.isArray(usedIds.episodeIds) ? usedIds.episodeIds : [],
    selfIds: Array.isArray(usedIds.selfIds) ? usedIds.selfIds : []
  });
}

// Lym's own memories selected for this prompt + her "current self" block.
function loadSelfMemoryForPrompt(charId, userText = '') {
  return {
    items: selfMemoryStore.selectForPrompt(charId, {
      queryTokens: new Set(tokenizeVietnamese(String(userText || ''))),
      todayStr: selfMemoryStore.localTodayStr()
    }),
    currentSelf: selfMemoryStore.read(charId).currentSelf
  };
}

const MEMORY_PATH = path.join(DATA_DIR, 'memory.json');

function loadMemory(charId = null, convId = null) {
  const view = characterStore.getCharacterMemoryView(charId, convId, loadConfig());
  return {
    ...view,
    lastUsage: lastUsageByChar.get(view.characterId) || null,
    selfMemory: selfMemoryStore.read(view.characterId),
    memoryLog: characterStore.readMemoryLog(view.characterId, 10),
    // Lym's insights about the two of them, pending and approved (stage 2.2I).
    insights: require('./reflectionService.cjs').defaultStore().read(view.characterId)
  };
}

function saveMemoryFile(mem, charId = null, convId = null) {
  // Preserved for backwards compatibility if anything writes directly
  if (!mem) return loadMemory(charId, convId);
  return loadMemory(charId, convId);
}

function appendMessages(entries = [], charId = null, convId = null) {
  return characterStore.appendConversationMessages(entries, charId, convId, loadConfig());
}

function addFact(text, dateStr, charId = null) {
  return characterStore.addCharacterFact(text, dateStr, charId, loadConfig());
}

function updateFact(id, text, charId = null) {
  return characterStore.updateCharacterFactById(id, text, charId, loadConfig());
}

function deleteFact(id, charId = null) {
  return characterStore.deleteCharacterFactById(id, charId, loadConfig());
}

function clearHistory(charId = null, convId = null) {
  return characterStore.clearConversationMessages(charId, convId, loadConfig());
}

function togglePinFact(id, charId = null) {
  return characterStore.togglePinCharacterFactById(id, charId, loadConfig());
}

// He sets who may hear a fact (spec 24.3); the full view comes back, with
// `error` when the id or the level was not accepted.
function setFactAudience(id, audience, charId = null) {
  const res = characterStore.setFactAudience(charId, id, audience, loadConfig());
  const mem = loadMemory(charId);
  return res && res.error ? { ...mem, error: res.error } : mem;
}

function deleteEpisode(episodeId, charId = null) {
  return characterStore.deleteCharacterEpisode(episodeId, charId, loadConfig());
}

function clearEpisodes(charId = null) {
  return characterStore.clearCharacterEpisodes(charId, loadConfig());
}

function applyConsolidation(payload = {}) {
  return characterStore.applyConsolidationResult(payload, loadConfig());
}

module.exports = {
  MEMORY_PATH,
  loadMemory,
  saveMemoryFile,
  appendMessages,
  addFact,
  updateFact,
  deleteFact,
  clearHistory,
  togglePinFact,
  setFactAudience,
  deleteEpisode,
  clearEpisodes,
  applyConsolidation,
  recordContextUsage,
  loadSelfMemoryForPrompt
};
