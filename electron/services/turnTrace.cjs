// Turn traces for the "Cửa sổ luồng xử lý" window (stage 2.3c): every chat
// turn or proactive message records which steps it went through, which model
// really answered, how long each step took and why one failed. Kept in memory
// (last 30 turns) and in data/logs/turn-traces.json, on this machine only.
// Recording must never break or slow a chat turn: every entry point swallows errors.
const fs = require('fs');
const path = require('path');

const STAGES = [
  { id: 'user_text', label: 'tin của anh', lane: 'main' },
  { id: 'proactive', label: 'chủ động', lane: 'main' },
  { id: 'context', label: 'ghép ngữ cảnh', lane: 'main' },
  { id: 'chat_model', label: 'model chat', lane: 'main' },
  { id: 'split', label: 'tách tin', lane: 'main' },
  { id: 'voice', label: 'giọng đọc', lane: 'main' },
  { id: 'screen', label: 'màn hình', lane: 'main' },
  { id: 'appraisal', label: 'chấm câu', lane: 'side' },
  { id: 'mood_proactive', label: 'tâm trạng/chủ động', lane: 'side' }
];
const STAGE_IDS = new Set(STAGES.map((s) => s.id));
const DEFAULT_MAX = 30;
const DEFAULT_MAX_FIELD = 20000;

function cut(value, maxField) {
  if (typeof value !== 'string') return value;
  return value.length > maxField ? `${value.slice(0, maxField)}… (cắt)` : value;
}

function cutDetail(detail, maxField) {
  if (detail == null) return undefined;
  if (typeof detail === 'string') return cut(detail, maxField);
  if (Array.isArray(detail)) return detail.map((d) => cutDetail(d, maxField));
  if (typeof detail === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(detail)) out[k] = cutDetail(v, maxField);
    return out;
  }
  return detail;
}

// Steps, models, times and errors only: what is safe to screenshot.
function redactTrace(trace) {
  if (!trace) return null;
  const stages = {};
  for (const [id, st] of Object.entries(trace.stages || {})) {
    const { detail, ...rest } = st;
    stages[id] = { ...rest };
  }
  return { ...trace, stages };
}

function createTurnTraceStore({
  filePath = null,
  max = DEFAULT_MAX,
  maxField = DEFAULT_MAX_FIELD,
  onChange = () => {},
  now = () => Date.now(),
  saveDelayMs = 1000
} = {}) {
  let traces = [];
  let proactive = null;
  let seq = 0;
  let saveTimer = null;

  if (filePath) {
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(raw?.traces)) traces = raw.traces.filter((t) => t && t.id && t.stages).slice(-max);
      if (raw?.proactiveStatus && typeof raw.proactiveStatus === 'object') proactive = raw.proactiveStatus;
    } catch {
      traces = [];
    }
  }

  function flush() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    if (!filePath) return;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, traces, proactiveStatus: proactive }), 'utf-8');
      fs.renameSync(tmp, filePath);
    } catch {
      // disk errors never reach the chat turn
    }
  }

  function changed(id) {
    try {
      onChange(id);
    } catch {
      // a closed window must not break recording
    }
    if (!filePath || saveTimer) return;
    if (saveDelayMs <= 0) return flush();
    saveTimer = setTimeout(flush, saveDelayMs);
    saveTimer.unref?.();
  }

  // A trace id, or the turnId of the newest trace for that turn.
  function resolve(ref) {
    if (ref == null) return null;
    const byId = traces.find((t) => t.id === ref);
    if (byId) return byId;
    for (let i = traces.length - 1; i >= 0; i--) {
      if (String(traces[i].turnId) === String(ref)) return traces[i];
    }
    return null;
  }

  function start({ kind = 'chat', turnId = null, title = '' } = {}) {
    try {
      const t = now();
      const id = `${t}-${++seq}`;
      traces.push({ id, kind, turnId, title: String(title || ''), startedAt: t, endedAt: 0, stages: {} });
      if (traces.length > max) traces = traces.slice(-max);
      changed(id);
      return id;
    } catch {
      return null;
    }
  }

  function stage(ref, stageId, patch = {}) {
    try {
      const trace = resolve(ref);
      if (!trace || !STAGE_IDS.has(stageId)) return;
      const t = now();
      const st = { state: 'pending', ...(trace.stages[stageId] || {}) };
      if (patch.state) {
        if (patch.state === 'running' && !st.startedAt) st.startedAt = t;
        if (patch.state === 'done' || patch.state === 'error') {
          if (!st.startedAt) st.startedAt = t;
          st.endedAt = t;
        }
        st.state = patch.state;
      }
      for (const key of ['model', 'summary', 'error']) {
        if (patch[key] !== undefined) st[key] = cut(String(patch[key] ?? ''), maxField);
      }
      if (patch.detail !== undefined) st.detail = { ...(st.detail || {}), ...cutDetail(patch.detail, maxField) };
      trace.stages[stageId] = st;
      changed(trace.id);
    } catch {
      // never break the turn
    }
  }

  function finish(ref, { aborted = false } = {}) {
    try {
      const trace = resolve(ref);
      if (!trace) return;
      const t = now();
      trace.endedAt = t;
      if (aborted) {
        for (const st of Object.values(trace.stages)) {
          if (st.state === 'running') Object.assign(st, { state: 'error', error: 'đã huỷ', endedAt: t });
        }
        trace.aborted = true;
      }
      changed(trace.id);
    } catch {
      // never break the turn
    }
  }

  function setProactiveStatus(status = {}) {
    try {
      proactive = { at: now(), ...status };
      changed(null);
    } catch {
      // never break the loop
    }
  }

  return {
    start,
    stage,
    finish,
    get: (id) => resolve(id),
    list: () => traces.slice().reverse().map(redactTrace),
    setProactiveStatus,
    proactiveStatus: () => proactive,
    flush
  };
}

module.exports = { STAGES, createTurnTraceStore, redactTrace };
