const fs = require('fs');
const os = require('os');
const path = require('path');
const { createCharacterStore } = require('../electron/services/characterStore.cjs');

function makeTempDir(prefix = 'yuiism-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// Isolated character store in a temp data dir. Never touches the real data/.
function makeStore() {
  const dataDir = makeTempDir();
  const store = createCharacterStore({ dataDir, legacyMemoryPath: path.join(dataDir, 'memory.json') });
  const cfg = {};
  store.ensureInitialized(cfg);
  const charId = store.getActiveCharacter(cfg).id;
  const memFile = path.join(dataDir, 'characters', charId, 'memory.json');
  return { store, dataDir, cfg, charId, memFile };
}

function mkFact(over = {}) {
  return {
    id: over.id || `f_${Math.random().toString(36).slice(2, 8)}`,
    text: over.text || `fact ${over.id || Math.random()}`,
    date: '',
    category: 'general',
    pinned: false,
    importance: 3,
    updatedAt: 1,
    ...over
  };
}

// Writes a raw brain_state.json the way an older app version left it.
function writeBrainState(dataDir, charId, obj) {
  const dir = path.join(dataDir, 'characters', charId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'brain_state.json'), JSON.stringify(obj), 'utf-8');
}

module.exports = { makeTempDir, makeStore, mkFact, writeBrainState };
