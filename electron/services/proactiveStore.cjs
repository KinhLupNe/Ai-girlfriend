// Where the proactive loop keeps its state (stage 2.2I): data/proactive.json.
// How many times Lym spoke on her own today, whether he answered, which topics
// were already used. Under node --test the default store uses a temp folder.

const fs = require('fs');
const path = require('path');
const { emptyState } = require('./proactiveService.cjs');

function createProactiveStore({ dataDir } = {}) {
  const file = path.join(dataDir, 'proactive.json');

  function read() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
      if (!raw || typeof raw !== 'object') return emptyState();
      return {
        day: typeof raw.day === 'string' ? raw.day : '',
        countToday: Number(raw.countToday) || 0,
        lastProactiveAt: Number(raw.lastProactiveAt) || 0,
        awaitingReply: Boolean(raw.awaitingReply),
        usedTopics: Array.isArray(raw.usedTopics) ? raw.usedTopics.filter((x) => typeof x === 'string') : []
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
      // the proactive loop must never break the app
    }
  }

  return { read, write };
}

let sharedStore = null;
function defaultStore() {
  if (!sharedStore) {
    const dataDir = process.env.NODE_TEST_CONTEXT
      ? fs.mkdtempSync(path.join(require('os').tmpdir(), 'lym-proactive-'))
      : require('./configStore.cjs').DATA_DIR;
    sharedStore = createProactiveStore({ dataDir });
  }
  return sharedStore;
}

module.exports = { createProactiveStore, defaultStore };
