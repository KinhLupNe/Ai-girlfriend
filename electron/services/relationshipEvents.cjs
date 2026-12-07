// Writes the relationship events from moodService.updateAfterTurn (made up,
// started sulking, anniversary, a strong feeling) into the episode log.
// Logs only the event type, never the content.
const defaultStore = require('./characterStore.cjs');
const telemetry = require('./telemetry.cjs');

function recordRelationshipEvents({ store = defaultStore, charId, convId, events = [], globalCfg = {} } = {}) {
  let added = 0;
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev || !ev.type) continue;
    telemetry.recordEvent('mood', `Sự kiện quan hệ: ${ev.type}`, 'info');
    if (!ev.summary) continue;
    try {
      const res = store.addEpisode(charId, convId, ev, globalCfg);
      if (res?.added) added += 1;
    } catch (err) {
      telemetry.recordEvent('mood', `Không ghi được sự kiện quan hệ (${ev.type}): ${err.message}`, 'warn');
    }
  }
  return added;
}

module.exports = { recordRelationshipEvents };
