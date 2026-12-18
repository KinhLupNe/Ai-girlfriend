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
  { id: 'mood_proactive', label: 'tâm trạng/chủ động', lane: 'side' },
  // 2.2M: Decision 1 reads whether he asked for a job (ý số 8).
  { id: 'action_decision', label: 'quyết việc', lane: 'side' },
  // 2.3g: mắt bật thì Decision quyết có xem màn hình không.
  { id: 'look_screen', label: 'xem màn hình', lane: 'side' },
  // "Lym ghi nhớ" turns: the background memory jobs (anh muốn 09/12/2026).
  { id: 'mem_extract', label: 'trích ký ức', lane: 'main' },
  { id: 'mem_consolidate', label: 'nén tin cũ', lane: 'main' },
  { id: 'mem_reflect', label: 'tự ngẫm', lane: 'main' }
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
    if (!st || typeof st !== 'object') continue;
    const { detail, ...rest } = st;
    stages[id] = { ...rest };
  }
  return { ...trace, stages };
}

// "gemini-3.5-flash-lite" → "3.5 Flash Lite", "gemma-4-26b-a4b-it" → "Gemma 26B".
function shortModel(model) {
  const m = String(model || '').trim();
  const gem = m.match(/gemini-(\d+(?:\.\d+)?)-(flash|pro)(-lite)?/i);
  if (gem) return `${gem[1]} ${gem[2][0].toUpperCase()}${gem[2].slice(1)}${gem[3] ? ' Lite' : ''}`;
  const live = m.match(/gemini-(\d+(?:\.\d+)?)-live/i);
  if (live) return `${live[1]} Live`;
  const gemma = m.match(/gemma-\d+-(\d+)b/i);
  if (gemma) return `Gemma ${gemma[1]}B`;
  return m;
}

// A failure reason short enough for a block: "503 quá tải", "hết giờ"…
function shortError(message) {
  const m = String(message || '');
  const { classifyLlmError } = require('./llmErrors.cjs');
  const code = (m.match(/HTTP (\d{3})/) || [])[1];
  const kind = classifyLlmError(m);
  if (kind === 'overload') return `${code || '503'} quá tải`;
  if (kind === 'quota') return `${code || '429'} hết lượt`;
  if (kind === 'timeout') return 'hết giờ';
  if (kind === 'network') return 'mất mạng';
  if (kind === 'auth') return `${code || '401'} khoá API`;
  return code ? `lỗi ${code}` : m.slice(0, 80) || 'lỗi';
}

// The prompt sent to the chat model, part by part, with token counts.
function contextSections({ systemInstruction = '', historyMessages = [], situationBlock = '', personaCard = '', safetyBlock = '', userContent = '' } = {}) {
  const { estimateTokens } = require('./usageTracker.cjs');
  const textOf = (c) =>
    typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => (p?.type === 'text' ? p.text : '[ảnh]')).join('\n') : '';
  const history = (Array.isArray(historyMessages) ? historyMessages : [])
    .map((m) => `${m.role === 'user' ? 'Anh' : 'Em'}: ${textOf(m.content)}`)
    .join('\n');
  return [
    ['hệ thống', systemInstruction],
    ['lịch sử', history],
    ['tình huống', situationBlock],
    ['thẻ vai', personaCard],
    ['an toàn', safetyBlock],
    ['câu của anh', textOf(userContent)]
  ].map(([name, text]) => ({ name, text: String(text || ''), tokens: text ? estimateTokens(String(text)) : 0 }));
}

// Which chat model answered, and which failed before it and why.
function describeModelOutcome(outcome, events = [], err = null) {
  const fb = (Array.isArray(events) ? events : []).find((e) => e?.type === 'fallback');
  const answered = outcome?.target?.model || '';
  const steps = [];
  if (fb) steps.push(`${shortModel(fb.from)} ${shortError(fb.error)}`);
  if (err) {
    const last = fb ? fb.to : '';
    steps.push(last ? `${shortModel(last)} ${shortError(err.message || err)}` : shortError(err.message || err));
    return { model: fb ? fb.to : '', summary: steps.join(' → '), error: shortError(err.message || err) };
  }
  steps.push(shortModel(answered));
  return { model: answered, summary: steps.join(' → '), error: '' };
}

// One line for a proactive message: which kind, which follow-up of three.
const PROACTIVE_KIND = { normal: 'tự bắt chuyện', callback: 'hẹn lại', buddy: 'ngồi cùng' };
function proactiveSummary({ mode = 'normal', followUpIndex = 0, topics = [] } = {}) {
  const head = mode === 'followup' ? `followup lần ${followUpIndex || 1}/3` : PROACTIVE_KIND[mode] || mode;
  const n = Array.isArray(topics) ? topics.length : 0;
  return n ? `${head} · ${n} chuyện ứng viên` : head;
}

// Tools by a name he knows. Only the tool and its action word go in the
// timeline: never a message text, a search or a command (it shows when
// content is hidden).
const TOOL_LABELS = {
  youtube_action: 'YouTube',
  media_control: 'điều khiển nhạc',
  run_powershell: 'PowerShell',
  web_search: 'tìm web',
  read_webpage: 'đọc trang web',
  opera_browser: 'trình duyệt',
  facebook_action: 'Facebook',
  zalo_action: 'Zalo',
  vrm_action: 'cử chỉ nhân vật',
  show_support_card: 'thẻ hỗ trợ'
};

function toolLabel(name) {
  return TOOL_LABELS[name] || String(name || 'công cụ');
}

function toolActionOf(rawArgs) {
  try {
    const a = typeof rawArgs === 'string' ? JSON.parse(rawArgs) : rawArgs;
    const act = String(a?.action || '');
    return /^[a-z_]{1,30}$/i.test(act) ? act : '';
  } catch {
    return '';
  }
}

// Memory changes of one extraction: counts for the summary (no text), one
// line per item for the detail (hidden when content is hidden).
const MEM_OP = { ADD: 'THÊM', UPDATE: 'SỬA', DELETE: 'XÓA' };
function memorySummary(changes = []) {
  const list = Array.isArray(changes) ? changes : [];
  if (!list.length) return 'không có gì mới';
  const count = (target, op) => list.filter((c) => (c.target === 'self' ? 'self' : 'user') === target && c.op === op).length;
  const part = (target, name) => `${name}: thêm ${count(target, 'ADD')}, sửa ${count(target, 'UPDATE')}, xóa ${count(target, 'DELETE')}`;
  return `${part('user', 'về anh')} · ${part('self', 'của em')}`;
}

function memoryChangeLines(changes = []) {
  return (Array.isArray(changes) ? changes : []).map((c) => {
    const who = c.target === 'self' ? 'của em' : 'về anh';
    const op = MEM_OP[c.op] || c.op;
    if (c.op === 'UPDATE') return `${op} (${who}): ${c.oldText || ''} → ${c.text || ''}`;
    if (c.op === 'DELETE') return `${op} (${who}): ${c.oldText || c.text || ''}`;
    return `${op} (${who}): ${c.text || ''}`;
  });
}

const FAMILY_LABEL = { youtube: 'YouTube', web: 'tìm web', message: 'nhắn tin' };

// One line for the "quyết việc" block: what Decision 1 read, how sure, how long.
function decisionSummary(d) {
  if (!d) return 'không quyết được (lỗi, chậm hoặc đang tắt)';
  const what = d.asks ? `nhờ ${FAMILY_LABEL[d.family] || d.family}` : 'không nhờ việc gì';
  return `${what} · chắc ${Math.round((Number(d.confidence) || 0) * 100)}% · ${((Number(d.ms) || 0) / 1000).toFixed(1)}s`;
}

// Why an attempt failed, in plain words: "im 8 giây", "báo lỗi 503 quá tải"…
function whyFailed(error) {
  const m = String(error || '');
  const stall = m.match(/không phản hồi sau (\d+)\s*s/i);
  if (stall) return `im ${stall[1]} giây`;
  if (/tạm nghỉ|cooldown/i.test(m)) return 'đang bị cho nghỉ vì vừa lỗi';
  return `báo lỗi ${shortError(m)}`;
}

// One line of the chat model's timeline (anh muốn 09/12/2026): each call,
// each wait, each switch, written so he can follow what happened.
function attemptLine(evt = {}) {
  const modelOf = (x) => shortModel(x?.model || x?.label || x || '');
  const secs = (ms) => Math.round((Number(ms) || 0) / 1000);
  switch (evt.type) {
    case 'call':
      return `gọi ${shortModel(evt.model)}`;
    case 'fallback':
      return `${shortModel(evt.from)} ${whyFailed(evt.error)} → chuyển sang ${shortModel(evt.to)}`;
    case 'retry': {
      const m = modelOf(evt.target);
      return `${m} ${whyFailed(evt.error)} → thử lại ${m} lần nữa`;
    }
    case 'hedge': {
      const m = shortModel(evt.model);
      return `${m} im ${secs(evt.afterMs)} giây → gửi thêm 1 yêu cầu ${m} song song`;
    }
    case 'tool_start':
      return `gọi công cụ ${toolLabel(evt.name)}${evt.action ? ` (${evt.action})` : ''}${evt.args ? ` — ${evt.args}` : ''}`;
    case 'tool_end':
      return `${toolLabel(evt.name)} ${evt.ok === false ? 'lỗi' : 'xong'} sau ${((Number(evt.ms) || 0) / 1000).toFixed(1)}s${evt.reason ? ` — ${evt.reason}` : ''}`;
    case 'decision_force':
      return `Decision: anh nhờ ${FAMILY_LABEL[evt.family] || evt.family} → gửi kèm đúng công cụ đó, bắt gọi`;
    case 'decision_restart':
      return `Decision: anh nhờ ${FAMILY_LABEL[evt.family] || evt.family} → huỷ, gửi lại bắt gọi`;
    case 'decision_extra':
      return `Decision: anh nhờ ${FAMILY_LABEL[evt.family] || evt.family} mà Lym chưa làm → thêm một vòng bắt gọi`;
    case 'decision_block':
      return `Decision: anh không nhờ → chặn ${toolLabel(evt.name)}`;
    case 'first_text':
      return `${shortModel(evt.model)} bắt đầu có chữ`;
    case 'done':
      return `${shortModel(evt.model)} trả lời xong`;
    case 'whole_retry': {
      const KIND = { overload: '503 quá tải', timeout: 'hết giờ', network: 'mất mạng', quota: '429 hết lượt' };
      const why = evt.kind ? KIND[evt.kind] || evt.kind : shortError(evt.error);
      return `cả lượt lỗi (${why}) → đợi ${secs(evt.delayMs)} giây rồi thử lại cả lượt`;
    }
    case 'give_up':
      return `hết cách, báo lỗi cho anh (${shortError(evt.error)})`;
    default:
      return String(evt.text || '');
  }
}

// Title of a chat turn in the flow window. A turn while someone else listens may be
// the guest's spoken line: a neutral label, never "anh gõ" (final review F7).
function chatTraceTitle({ isGreeting = false, attachScreen = false, restricted = false } = {}) {
  if (isGreeting) return 'Lym chào';
  const base = restricted ? 'lượt có người nghe' : 'anh gõ';
  return attachScreen ? `${base} + màn hình` : base;
}

function userTextSummary(length, restricted = false) {
  const n = Number(length) || 0;
  return restricted ? `câu vào ${n} ký tự` : `anh gõ ${n} ký tự`;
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
      // Turns from an earlier run: viewable, but never matched by turnId again
      // (the renderer restarts its turn counter at 1).
      if (Array.isArray(raw?.traces)) {
        traces = raw.traces
          .filter((t) => t && t.id && t.stages && typeof t.stages === 'object')
          .slice(-max)
          .map((t) => {
            // A step still waiting when the app closed will never finish now.
            const stages = {};
            for (const [k, st] of Object.entries(t.stages)) {
              if (!st || typeof st !== 'object') continue;
              stages[k] = st.state === 'running' ? { ...st, state: 'error', error: 'app tắt giữa chừng' } : st;
            }
            return { ...t, stages, fromFile: true };
          });
      }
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
    // The proactive check runs every minute: it rides along with the next
    // turn save instead of rewriting the file on its own.
    if (id == null) return;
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
      if (!traces[i].fromFile && String(traces[i].turnId) === String(ref)) return traces[i];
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

  // The listener is known only after the trace starts (2.2L): rename it then.
  function retitle(ref, title) {
    try {
      const trace = resolve(ref);
      if (!trace) return;
      trace.title = String(title || '');
      changed(trace.id);
    } catch {
      // never break the turn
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

  function finish(ref, { aborted = false, error = '' } = {}) {
    try {
      const trace = resolve(ref);
      if (!trace) return;
      const t = now();
      trace.endedAt = t;
      if (aborted || error) {
        const reason = aborted ? 'đã huỷ' : cut(String(error), maxField);
        for (const st of Object.values(trace.stages)) {
          if (st.state === 'running') Object.assign(st, { state: 'error', error: reason, endedAt: t });
        }
        if (aborted) trace.aborted = true;
      }
      changed(trace.id);
    } catch {
      // never break the turn
    }
  }

  // A timeline line on a step (model attempts). No content of his: kept when
  // the window hides content.
  function note(ref, stageId, text) {
    try {
      const trace = resolve(ref);
      if (!trace || !STAGE_IDS.has(stageId) || !text) return;
      const st = { state: 'pending', ...(trace.stages[stageId] || {}) };
      st.timeline = [...(Array.isArray(st.timeline) ? st.timeline : []), { at: now(), text: cut(String(text), 300) }].slice(-40);
      trace.stages[stageId] = st;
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

  // "Xóa log": the turns go too, in memory and on disk.
  function clear() {
    traces = [];
    proactive = null;
    flush();
    changed(null);
  }

  return {
    start,
    stage,
    retitle,
    finish,
    clear,
    note,
    get: (id) => resolve(id),
    list: () => traces.slice().reverse().map(redactTrace),
    setProactiveStatus,
    proactiveStatus: () => proactive,
    flush
  };
}

module.exports = {
  STAGES,
  createTurnTraceStore,
  chatTraceTitle,
  userTextSummary,
  redactTrace,
  shortModel,
  shortError,
  contextSections,
  describeModelOutcome,
  proactiveSummary,
  attemptLine,
  toolLabel,
  decisionSummary,
  toolActionOf,
  memorySummary,
  memoryChangeLines
};
