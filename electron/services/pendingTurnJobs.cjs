// 2.3f: after a chat turn, the memory jobs (fact extraction, compression)
// wait until she has said her reply or been cut off, so messages she never
// said never reach memory. Also keeps what each turn saved, so a cut knows
// which row to trim. If the renderer never reports back, the jobs run anyway.
const DEFAULT_TIMEOUT_MS = 3 * 60 * 1000;
const MAX_REPLIES = 20;

function createPendingTurnJobs({
  timeoutMs = DEFAULT_TIMEOUT_MS,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h)
} = {}) {
  const jobs = new Map();
  const replies = new Map();

  function run(key) {
    const job = jobs.get(key);
    if (!job) return false;
    jobs.delete(key);
    clearTimer(job.timer);
    try {
      job.fn();
    } catch {
      // a memory job must never break the turn
    }
    return true;
  }

  // Runs fn when release(turnId) comes, or after timeoutMs.
  function defer(turnId, fn) {
    const key = String(turnId);
    run(key); // an older job for the same id runs now, never lost
    const timer = setTimer(() => run(key), timeoutMs);
    timer?.unref?.();
    jobs.set(key, { fn, timer });
  }

  function release(turnId) {
    return run(String(turnId));
  }

  function rememberReply(turnId, info) {
    const key = String(turnId);
    replies.delete(key);
    replies.set(key, info);
    while (replies.size > MAX_REPLIES) replies.delete(replies.keys().next().value);
  }

  function takeReply(turnId) {
    const key = String(turnId);
    const info = replies.get(key) || null;
    replies.delete(key);
    return info;
  }

  // App closing: everything still waiting runs now.
  function flushAll() {
    for (const key of Array.from(jobs.keys())) run(key);
  }

  return { defer, release, flushAll, rememberReply, takeReply, pending: () => jobs.size };
}

module.exports = { createPendingTurnJobs, DEFAULT_TIMEOUT_MS };
