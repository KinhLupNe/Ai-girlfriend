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
      const num = (k) => Number(raw[k]) || 0;
      return {
        ...emptyState(),
        snoozeUntil: num('snoozeUntil'),
        snoozeSetAt: num('snoozeSetAt'),
        stopUntil: num('stopUntil'),
        callbackAt: num('callbackAt'),
        stopDay: typeof raw.stopDay === 'string' ? raw.stopDay : '',
        chatUntil: num('chatUntil'),
        followUpAt: num('followUpAt'),
        buddyUntil: num('buddyUntil'),
        buddyTimes: Array.isArray(raw.buddyTimes) ? raw.buddyTimes.filter(Number.isFinite) : [],
        buddyGapMs: num('buddyGapMs'),
        engagement: Number.isFinite(Number(raw.engagement)) && raw.engagement !== null && raw.engagement !== '' ? Math.min(1, Math.max(0, Number(raw.engagement))) : 0.5,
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
