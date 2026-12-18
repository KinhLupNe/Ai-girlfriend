// Pure helpers of the "luồng xử lý" window (2.3c): no DOM, so they are tested
// in node. Stage ids and labels mirror electron/services/turnTrace.cjs.
export const STAGE_LIST = [
  { id: 'user_text', label: 'tin của anh', lane: 'main' },
  { id: 'proactive', label: 'chủ động', lane: 'main' },
  { id: 'context', label: 'ghép ngữ cảnh', lane: 'main' },
  { id: 'chat_model', label: 'model chat', lane: 'main' },
  { id: 'split', label: 'tách tin', lane: 'main' },
  { id: 'voice', label: 'giọng đọc', lane: 'main' },
  { id: 'screen', label: 'màn hình', lane: 'main' },
  { id: 'appraisal', label: 'chấm câu', lane: 'side' },
  { id: 'mood_proactive', label: 'tâm trạng/chủ động', lane: 'side' },
  { id: 'action_decision', label: 'quyết việc', lane: 'side' },
  { id: 'look_screen', label: 'xem màn hình', lane: 'side' },
  { id: 'mem_extract', label: 'trích ký ức', lane: 'main' },
  { id: 'mem_consolidate', label: 'nén tin cũ', lane: 'main' },
  { id: 'mem_reflect', label: 'tự ngẫm', lane: 'main' }
];
const MEM_IDS = new Set(['mem_extract', 'mem_consolidate', 'mem_reflect']);

const HIDDEN_BY_KIND = {
  chat: new Set(['proactive']),
  proactive: new Set(['user_text', 'appraisal', 'mood_proactive', 'action_decision', 'look_screen']),
  greeting: new Set(['user_text', 'proactive', 'appraisal', 'mood_proactive', 'action_decision', 'look_screen']),
  // A spoken Live turn: his speech → the Live model → its voice (2.3c, 09/12/2026).
  live: new Set(['proactive', 'context', 'split', 'screen', 'action_decision', 'look_screen'])
};

const LABEL_BY_KIND = { live: { user_text: 'câu anh nói', chat_model: 'model Live', voice: 'giọng' } };

export function stageLabel(stageId, kind = 'chat') {
  return LABEL_BY_KIND[kind]?.[stageId] || STAGE_LIST.find((s) => s.id === stageId)?.label || stageId;
}

export function stagesFor(kind = 'chat') {
  // "Lym ghi nhớ": only the memory jobs; every other turn: never them.
  if (kind === 'memory') return STAGE_LIST.filter((s) => MEM_IDS.has(s.id)).map((s) => ({ ...s }));
  const hidden = HIDDEN_BY_KIND[kind] || HIDDEN_BY_KIND.chat;
  return STAGE_LIST.filter((s) => !hidden.has(s.id) && !MEM_IDS.has(s.id)).map((s) => ({ ...s, label: stageLabel(s.id, kind) }));
}

// The step's timeline (model attempts): "+8.0s   3.5 Flash Lite im 8 giây → …".
// No content of his, so it shows even with "Ẩn nội dung" on.
export function timelineText(stage, startedAt = 0) {
  const items = Array.isArray(stage?.timeline) ? stage.timeline : [];
  return items
    .map((it) => `${`+${((Number(it.at) - Number(startedAt)) / 1000).toFixed(1)}s`.padEnd(8)}${it.text}`)
    .join('\n');
}

const REASONS = {
  ok: 'được nhắn',
  chat_wait: 'chờ tới lượt nhắn',
  typing: 'anh đang gõ',
  busy: 'anh đang dùng máy',
  fullscreen: 'đang toàn màn hình',
  live: 'đang Live',
  watching: 'đang xem màn hình',
  quiet_hours: 'giờ yên lặng',
  away: 'anh đi vắng',
  snoozed: 'anh hẹn sau',
  stopped_today: 'anh bảo thôi hôm nay',
  cap: 'đủ lượt hôm nay',
  awaiting_reply: 'đang chờ anh trả lời',
  followups_done: 'đã nhắn đủ 3 lần',
  followed_up: 'đã nhắn lại rồi',
  chat_over: 'hết lúc trò chuyện',
  off: 'chủ động đang tắt',
  lym_busy: 'Lym đang bận',
  no_user_yet: 'anh chưa nói gì từ lúc mở app',
  buddy_cap: 'đủ lượt ngồi cùng trong giờ',
  buddy_wait: 'chờ tới lượt ngồi cùng',
  user_spoke: 'anh vừa nói',
  model_silent: 'Lym chọn im',
  error: 'lỗi'
};

export function reasonText(reason) {
  return REASONS[reason] || String(reason || '');
}

export function fmtMs(ms) {
  const n = Math.max(0, Number(ms) || 0);
  return n < 1000 ? `${Math.round(n)}ms` : `${(n / 1000).toFixed(1)}s`;
}

export function fmtClock(ts) {
  const d = new Date(Number(ts) || 0);
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// A step "waiting" this long never reported back (interrupted, lost): stop
// counting and say so instead of spinning forever.
export const STALE_MS = 90000;
const isStale = (st, nowTs) => st?.state === 'running' && nowTs - (Number(st.startedAt) || nowTs) > STALE_MS;

// Every number says what it is (anh hỏi 09/12/2026).
export const LEGEND = 'mất = bước đó tốn bao lâu · sau = tính từ lúc anh gửi tin (hoặc lúc lượt bắt đầu)';

// Steps whose own duration is worth reading; the others carry their numbers
// in their summary ("nghe tiếng đầu sau 8.9s").
const DURATION_STAGES = new Set(['context', 'chat_model', 'appraisal']);

export function stageLine(stage, nowTs = Date.now(), stageId = '') {
  const tail = stage?.summary ? ` · ${stage.summary}` : '';
  if (!stage || stage.state === 'pending' || !stage.state) return { icon: '○', color: 'grey', text: 'chưa tới' };
  if (isStale(stage, nowTs)) {
    return { icon: '?', color: 'amber', text: `không thấy báo xong (quá ${STALE_MS / 1000}s)${tail}` };
  }
  if (stage.state === 'running') {
    const waited = Math.max(0, Math.floor((nowTs - (Number(stage.startedAt) || nowTs)) / 1000));
    return { icon: '●', color: 'blue', text: `đang chờ ${waited}s…${tail}` };
  }
  if (stage.state === 'error') {
    return { icon: '✘', color: 'red', text: `${stage.error || 'lỗi'}${tail}` };
  }
  const took = (stage.endedAt || 0) - (stage.startedAt || 0);
  if (!DURATION_STAGES.has(stageId) || took <= 0) return { icon: '✔', color: 'green', text: stage.summary || 'xong' };
  return { icon: '✔', color: 'green', text: `mất ${fmtMs((stage.endedAt || 0) - (stage.startedAt || 0))}${tail}` };
}

export function totalMs(trace, nowTs = Date.now()) {
  if (!trace) return 0;
  // Still running: time so far.
  if (Object.values(trace.stages || {}).some((st) => st?.state === 'running' && !isStale(st, nowTs))) return Math.max(0, nowTs - trace.startedAt);
  let end = Number(trace.endedAt) || 0;
  for (const st of Object.values(trace.stages || {})) end = Math.max(end, Number(st?.endedAt) || 0);
  return end ? end - trace.startedAt : 0;
}

// Worst state across the steps shown for this kind of turn.
export function worstState(trace, nowTs = Date.now()) {
  const states = stagesFor(trace?.kind).map((s) => {
    const st = trace?.stages?.[s.id];
    return isStale(st, nowTs) ? 'stale' : st?.state;
  });
  if (states.includes('error')) return 'error';
  if (states.includes('running')) return 'running';
  if (states.includes('stale')) return 'stale';
  return 'done';
}

export function detailText(detail) {
  if (!detail || typeof detail !== 'object') return '';
  const out = [];
  for (const [key, value] of Object.entries(detail)) {
    if (key === 'sections' && Array.isArray(value)) {
      for (const s of value) out.push(`── ${s.name} (~${s.tokens} token) ──`, String(s.text || '(trống)'));
    } else if (Array.isArray(value)) {
      out.push(`── ${key} ──`, ...value.map((v, i) => `${i + 1}. ${typeof v === 'string' ? v : JSON.stringify(v)}`));
    } else {
      out.push(`── ${key} ──`, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
    }
  }
  return out.join('\n');
}

// Exactly what the window shows: with content hidden, no detail at all.
export function traceToText(trace, { hideContent = true, nowTs = Date.now() } = {}) {
  if (!trace) return '';
  const lines = [`Lượt: ${trace.title || trace.kind} · ${fmtClock(trace.startedAt)} · cả lượt ${fmtMs(totalMs(trace))}`, `(${LEGEND})`];
  for (const s of stagesFor(trace.kind)) {
    const st = trace.stages?.[s.id];
    const line = stageLine(st, nowTs, s.id);
    const model = st?.model ? ` [${st.model}]` : '';
    lines.push(`${s.lane === 'side' ? '  └ ' : ''}${line.icon} ${s.label}: ${line.text}${model}`);
    const tl = timelineText(st, trace.startedAt);
    if (tl) lines.push(tl.replace(/^/gm, '    '));
    if (!hideContent && st?.detail) {
      const d = detailText(st.detail);
      if (d) lines.push(d.replace(/^/gm, '    '));
    }
  }
  return lines.join('\n');
}

export function historyRow(trace) {
  if (!trace) return '';
  const worst = worstState(trace);
  const icon = worst === 'error' ? '✘' : worst === 'running' ? '●' : worst === 'stale' ? '?' : '✔';
  const shown = stagesFor(trace.kind);
  const failed = shown.find((s) => trace.stages?.[s.id]?.state === 'error');
  let note;
  if (failed) note = `${failed.label}: ${trace.stages[failed.id].error || 'lỗi'}`;
  else if (trace.kind === 'proactive') note = trace.stages?.proactive?.summary || '';
  else if (trace.kind === 'memory') note = [...MEM_IDS].map((id) => trace.stages?.[id]?.summary).filter(Boolean).join(' · ');
  else note = [trace.stages?.chat_model?.summary, trace.stages?.split?.summary].filter(Boolean).join(' · ');
  return `${fmtClock(trace.startedAt)} ${trace.title || trace.kind} ${icon} cả lượt ${fmtMs(totalMs(trace))} · ${note}`;
}
