const MAX_ENTRIES = 50;

const latencies = [];
const errors = [];

function recordLatency(entry = {}) {
  latencies.push({
    ts: Date.now(),
    turnId: entry.turnId ?? null,
    source: entry.source || 'chat',
    sttMs: entry.sttMs ?? null,
    llmFirstTokenMs: entry.llmFirstTokenMs ?? null,
    ttsFirstAudioMs: entry.ttsFirstAudioMs ?? null,
    totalMs: entry.totalMs ?? null
  });
  if (latencies.length > MAX_ENTRIES) {
    latencies.splice(0, latencies.length - MAX_ENTRIES);
  }
}

function recordError(entry = {}) {
  errors.push({
    ts: Date.now(),
    module: entry.module || 'app',
    message: String(entry.message || 'Unknown error').slice(0, 300)
  });
  if (errors.length > MAX_ENTRIES) {
    errors.splice(0, errors.length - MAX_ENTRIES);
  }
}

function avgOf(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  if (nums.length === 0) return null;
  return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
}

function getSnapshot() {
  const recent = latencies.slice(-15);
  return {
    averages: {
      sttMs: avgOf(recent.map((r) => r.sttMs)),
      llmFirstTokenMs: avgOf(recent.map((r) => r.llmFirstTokenMs)),
      ttsFirstAudioMs: avgOf(recent.map((r) => r.ttsFirstAudioMs)),
      totalMs: avgOf(recent.map((r) => r.totalMs))
    },
    latencies: latencies.slice().reverse(),
    errors: errors.slice().reverse()
  };
}

function clear() {
  latencies.length = 0;
  errors.length = 0;
}

module.exports = {
  recordLatency,
  recordError,
  getSnapshot,
  clear
};
