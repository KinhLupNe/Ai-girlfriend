// Background fact extraction (Mem0-style): reads the new part of a
// conversation, compares it with the relevant existing facts, and returns
// ADD/UPDATE/DELETE/NOOP ops by short id. Also maintains Lym's own memories
// (promises, nicknames, anniversaries...). Runs after the reply, never blocks chat.

const characterStore = require('./characterStore.cjs');
const { isOwnerOnlyRow } = characterStore;
const selfMemoryStore = require('./selfMemoryStore.cjs');
const { callMemoryLlm, MEMORY_INPUT_TOKEN_BUDGET } = require('./memoryLlm.cjs');
const { estimateMessagesTokens } = require('./usageTracker.cjs');
const { selectRelevantFacts, tokenizeVietnamese } = require('./contextAssembler.cjs');
const telemetry = require('./telemetry.cjs');

const EXTRACT_USER_TURNS = 3;
const EXTRACT_IDLE_MS = 600000;
const MAX_RELEVANT_FACTS = 10;
const MAX_SELF_FOR_PROMPT = 10;

const activeExtractions = new Set();

// A batch the model keeps answering with unusable JSON is skipped after this many
// tries, so one bad batch cannot block every later message or burn quota forever.
const MAX_INVALID_JSON_TRIES = 3;
// Same per-line cap memoryLlm applies, so the budget estimate matches what is sent.
const MAX_LINE_CHARS = 1500;
const invalidJsonCounts = new Map(); // "root|char:conv|lastTs" -> failures
const RETRY_DELAYS_MS = [5 * 60000, 15 * 60000, 60 * 60000];

function extractionRetryDelay(consecutiveFailures) {
  const i = Math.max(1, Number(consecutiveFailures) || 1) - 1;
  return RETRY_DELAYS_MS[Math.min(i, RETRY_DELAYS_MS.length - 1)];
}

const KIND_LABELS = {
  promise: 'lời hứa',
  opinion: 'quan điểm của em',
  nickname: 'biệt danh',
  inside_joke: 'chuyện riêng',
  ritual: 'thói quen chung',
  anniversary: 'ngày kỷ niệm'
};

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

function shouldExtract({ unextractedUserTurns = 0, hasHints = false, isFarewell = false, idleMs = 0 } = {}) {
  if (unextractedUserTurns < 1) return false;
  if (hasHints || isFarewell) return true;
  if (unextractedUserTurns >= EXTRACT_USER_TURNS) return true;
  return idleMs >= EXTRACT_IDLE_MS;
}

function parseExtractionJson(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  if (!cleaned) return null;
  const normalize = (obj) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const nothingNew = obj.nothing_new === true;
    if (!('user_ops' in obj) && !('self_ops' in obj) && !nothingNew) return null;
    return {
      user_ops: Array.isArray(obj.user_ops) ? obj.user_ops : [],
      self_ops: Array.isArray(obj.self_ops) ? obj.self_ops : [],
      nothing_new: nothingNew
    };
  };
  try {
    return normalize(JSON.parse(cleaned));
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      return normalize(JSON.parse(cleaned.slice(start, end + 1)));
    } catch {
      return null;
    }
  }
}

function formatLine(m, charName) {
  const who = m.role === 'assistant' ? charName || 'Lym' : 'Anh';
  return `${m.time ? `[${m.time}] ` : ''}${who}: ${m.content}`;
}

function buildExtractionMessages({
  charName = 'Lym',
  todayStr = '',
  weekdayStr = '',
  rollingSummary = '',
  contextLines = [],
  transcript = [],
  factsWithShortIds = [],
  selfWithShortIds = [],
  hints = []
} = {}) {
  const system = [
    `Bạn là module ghi nhớ chạy nền cho bạn gái ảo tên ${charName}. Bạn KHÔNG trò chuyện, chỉ trả về JSON.`,
    'Nhiệm vụ: đọc [ĐOẠN CHAT MỚI] và cập nhật 2 kho:',
    '1. user_ops: thông tin BỀN VỮNG về anh (tên, công việc, sở thích, thói quen, người thân, sức khỏe lâu dài, kế hoạch quan trọng, quy tắc anh muốn em giữ).',
    '   - ADD: thông tin mới chưa có. Viết 1 câu ngắn, ngôi thứ ba, bắt đầu bằng "Anh ...".',
    '   - UPDATE: thông tin mới thay đổi/chính xác hơn một mục cũ → ghi id của mục cũ và câu mới đầy đủ.',
    '   - DELETE: anh nói rõ mục cũ không còn đúng → ghi id.',
    '   - Không chắc, đã có rồi, hoặc chỉ là cảm xúc nhất thời/chào hỏi xã giao → KHÔNG ghi gì.',
    `2. self_ops: ký ức của chính ${charName} về mối quan hệ. kind là một trong: promise (lời hứa/hẹn), opinion (quan điểm của em), nickname (biệt danh hai người gọi nhau), inside_joke (chuyện đùa riêng), ritual (thói quen chung), anniversary (ngày kỷ niệm).`,
    '   - Lời hứa đã thực hiện xong → UPDATE với "status":"done".',
    `   - Mọi ngày tương đối ("mai", "thứ 7 này", "tuần sau") PHẢI đổi sang ngày tuyệt đối YYYY-MM-DD dựa trên hôm nay là ${weekdayStr ? `${weekdayStr}, ` : ''}${todayStr}. Không có ngày thì để "".`,
    'Mục có ghi (khóa) thì KHÔNG được UPDATE hay DELETE.',
    '[GỢI Ý TỪ NHÂN VẬT] chỉ là gợi ý: chỉ ghi khi đoạn chat thật sự có bằng chứng.',
    '',
    'Chỉ trả về ĐÚNG 1 JSON object (không markdown) theo mẫu:',
    '{"user_ops":[{"op":"ADD|UPDATE|DELETE","id":"f1","text":"...","category":"profile|preference|relationship|rule|general","importance":3}],"self_ops":[{"op":"ADD|UPDATE|DELETE","id":"s1","kind":"promise","text":"...","date":"YYYY-MM-DD","status":"active|done"}]}',
    'Không có gì đáng nhớ thì trả về đúng {"nothing_new":true,"user_ops":[],"self_ops":[]}. Có ghi gì thì KHÔNG kèm "nothing_new".'
  ].join('\n');

  const factLines =
    factsWithShortIds.length > 0
      ? factsWithShortIds
          .map((f) => `[${f.sid}]${f.locked ? ' (khóa)' : ''} (${f.category || 'general'}) ${f.text}`)
          .join('\n')
      : '(chưa có)';
  const selfLines =
    selfWithShortIds.length > 0
      ? selfWithShortIds
          .map(
            (i) =>
              `[${i.sid}]${i.locked ? ' (khóa)' : ''} (${i.kind}${i.date ? ` · ${i.date}` : ''}${
                i.kind === 'promise' ? ` · ${i.status}` : ''
              }) ${i.text}`
          )
          .join('\n')
      : '(chưa có)';

  const user = [
    `[HÔM NAY]: ${weekdayStr ? `${weekdayStr}, ` : ''}${todayStr}`,
    rollingSummary ? `[TÓM TẮT TRƯỚC ĐÓ]: ${rollingSummary}` : '',
    `[HỒ SƠ VỀ ANH LIÊN QUAN]:\n${factLines}`,
    `[KÝ ỨC CỦA ${charName.toUpperCase()}]:\n${selfLines}`,
    hints.length > 0 ? `[GỢI Ý TỪ NHÂN VẬT]:\n${hints.map((h) => `- ${h}`).join('\n')}` : '',
    contextLines.length > 0 ? `[NGỮ CẢNH NGAY TRƯỚC (đã xử lý, chỉ để hiểu)]:\n${contextLines.join('\n')}` : '',
    // Only his own lines (2.2L): a guest's words must never become a fact about him.
    `[ĐOẠN CHAT MỚI]:\n${transcript.filter(isOwnerOnlyRow).map((m) => formatLine(m, charName)).join('\n')}`
  ]
    .filter(Boolean)
    .join('\n\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ];
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function dateInfo(nowMs) {
  const d = new Date(nowMs);
  return {
    todayStr: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    weekdayStr: WEEKDAYS[d.getDay()],
    dateLabel: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  };
}

function applySelfOps({ charId, ops, selfIdMap, selfStore }) {
  const changes = [];
  const current = selfStore.read(charId).items;
  const findItem = (sid) => {
    const realId = selfIdMap[String(sid || '').trim()];
    return realId ? current.find((i) => i.id === realId) : null;
  };
  const isLocked = (item) => item.source === 'user' || item.pinned;

  for (const raw of Array.isArray(ops) ? ops : []) {
    const op = String(raw?.op || '').trim().toUpperCase();
    if (op === 'ADD') {
      const added = selfStore.addItem(charId, {
        kind: raw?.kind,
        text: raw?.text,
        date: raw?.date,
        status: raw?.status === 'done' ? 'done' : 'active',
        source: 'auto'
      });
      if (added) changes.push({ op: 'ADD', kind: added.kind, text: added.text, oldText: '' });
    } else if (op === 'UPDATE') {
      const item = findItem(raw?.id);
      if (!item || isLocked(item)) continue;
      const patch = {};
      if (String(raw?.text || '').trim()) patch.text = String(raw.text).trim();
      if (raw?.date !== undefined) patch.date = raw.date;
      if (raw?.status === 'done' || raw?.status === 'active') patch.status = raw.status;
      if (Object.keys(patch).length === 0) continue;
      const updated = selfStore.updateItem(charId, item.id, patch);
      if (updated) changes.push({ op: 'UPDATE', kind: updated.kind, text: updated.text, oldText: item.text });
    } else if (op === 'DELETE') {
      const item = findItem(raw?.id);
      if (!item || isLocked(item)) continue;
      if (selfStore.deleteItem(charId, item.id)) {
        changes.push({ op: 'DELETE', kind: item.kind, text: '', oldText: item.text });
      }
    }
  }
  return changes;
}

async function defaultLlmCaller({ messages, cfg }) {
  return callMemoryLlm({ cfg, messages, maxTokens: 700, moduleName: 'memory-extract' });
}

async function extractConversation({
  charId = null,
  convId = null,
  cfg = {},
  llmCaller = defaultLlmCaller,
  store = characterStore,
  selfStore = selfMemoryStore,
  reason = 'turns',
  now = Date.now,
  tokenBudget = MEMORY_INPUT_TOKEN_BUDGET
} = {}) {
  // Pin the target now: switching character/conversation mid-run must not redirect writes.
  const view = store.getCharacterMemoryView(charId, convId, cfg);
  const targetCharId = view.characterId;
  const targetConvId = view.conversationId;
  const lockKey = `${targetCharId}:${targetConvId}`;
  if (activeExtractions.has(lockKey)) return { ok: false, skipped: true, reason: 'busy' };

  activeExtractions.add(lockKey);
  try {
    const slice = store.getExtractionSlice(targetCharId, targetConvId, cfg);
    if (slice.messages.length === 0) return { ok: false, skipped: true, reason: 'nothing_new' };

    if (!slice.shareLongTermMemory) {
      store.setExtractionCursor(targetCharId, targetConvId, slice.lastTs, cfg);
      store.takeMemoryHints(targetCharId, targetConvId, slice.hints, cfg);
      return { ok: true, skipped: true, reason: 'memory_off', userOpsApplied: 0, selfOpsApplied: 0 };
    }

    // A batch of guests' lines only (2.2L): nothing of his to read. Mark it
    // read without calling the model, and drop the pending hints too: hints
    // carry no speaker and these came from the guests' turns, so they must
    // never reach his next extraction (closed side: rarely loses one of his).
    if (!slice.messages.some(isOwnerOnlyRow)) {
      store.setExtractionCursor(targetCharId, targetConvId, slice.lastTs, cfg);
      store.takeMemoryHints(targetCharId, targetConvId, slice.hints, cfg);
      return { ok: true, skipped: true, reason: 'guests_only', userOpsApplied: 0, selfOpsApplied: 0 };
    }

    const { todayStr, weekdayStr, dateLabel } = dateInfo(now());
    const queryTokens = new Set(
      tokenizeVietnamese([...slice.messages.filter(isOwnerOnlyRow).map((m) => m.content), ...slice.hints].join(' '))
    );
    const allFacts = Array.isArray(view.facts) ? view.facts : [];
    const relevantUnpinned = selectRelevantFacts({
      queryTokens,
      facts: allFacts.filter((f) => !f.pinned),
      maxFacts: MAX_RELEVANT_FACTS,
      tokenBudget: 1200
    });
    const factsForPrompt = [...allFacts.filter((f) => f.pinned), ...relevantUnpinned];
    const shortIdMap = {};
    const factsWithShortIds = factsForPrompt.map((f, i) => {
      const sid = `f${i + 1}`;
      shortIdMap[sid] = f.id;
      return { sid, text: f.text, category: f.category, locked: f.pinned || f.source === 'user' };
    });

    const selfItems = selfStore.selectForPrompt(targetCharId, { queryTokens, todayStr, tokenBudget: 600 })
      .slice(0, MAX_SELF_FOR_PROMPT);
    const selfIdMap = {};
    const selfWithShortIds = selfItems.map((it, i) => {
      const sid = `s${i + 1}`;
      selfIdMap[sid] = it.id;
      return { sid, kind: it.kind, text: it.text, date: it.date, status: it.status, locked: it.source === 'user' || it.pinned };
    });

    const build = (transcript) => buildExtractionMessages({
      charName: view.characterName || 'Lym',
      todayStr,
      weekdayStr,
      rollingSummary: slice.rollingSummary,
      contextLines: slice.contextMessages.filter(isOwnerOnlyRow).map((m) => formatLine(m, view.characterName)),
      transcript,
      factsWithShortIds,
      selfWithShortIds,
      hints: slice.hints
    });
    // Fit the transcript to the budget by dropping the NEWEST messages, so the
    // cursor only moves past what the model really saw (memoryLlm would drop
    // the oldest lines instead, and those would be skipped for good).
    const shortened = slice.messages.map((m) => ({ ...m, content: String(m.content || '').slice(0, MAX_LINE_CHARS) }));
    let sentCount = shortened.length;
    let messages = build(shortened);
    while (sentCount > 1 && estimateMessagesTokens(messages) > tokenBudget) {
      sentCount -= 1;
      messages = build(shortened.slice(0, sentCount));
    }
    // His line and Lym's reply share one ts: never cut between them, or the
    // cursor (ts-based) would skip her reply for good. Keep whole ts groups;
    // if even the first group does not fit, send that group anyway.
    const tsAt = (i) => Number(shortened[i]?.ts) || 0;
    if (sentCount < shortened.length && tsAt(sentCount) === tsAt(sentCount - 1)) {
      let cut = sentCount;
      while (cut > 0 && tsAt(cut) === tsAt(cut - 1)) cut -= 1;
      if (cut === 0) {
        cut = 1;
        while (cut < shortened.length && tsAt(cut) === tsAt(0)) cut += 1;
      }
      sentCount = cut;
      messages = build(shortened.slice(0, sentCount));
    }
    const sentLastTs = sentCount < slice.messages.length ? Number(slice.messages[sentCount - 1].ts) || slice.lastTs : slice.lastTs;
    const allSent = sentCount === slice.messages.length;

    // The budget cut kept only guests' lines (final review F2): the model would get an
    // empty transcript. Mark that part read without a call; his lines come next run.
    // Hints stay queued: they may belong to his lines after the cut.
    if (!shortened.slice(0, sentCount).some(isOwnerOnlyRow)) {
      store.setExtractionCursor(targetCharId, targetConvId, sentLastTs, cfg);
      return { ok: true, skipped: true, reason: 'guests_only', partial: !allSent, userOpsApplied: 0, selfOpsApplied: 0 };
    }

    const result = await llmCaller({ messages, cfg });
    // The character may have been deleted while the model was answering (runs can
    // take ~90s). Writing now would recreate its folder or leak into another one.
    if (typeof store.characterExists === 'function' && !store.characterExists(targetCharId)) {
      return { ok: false, reason: 'character_missing' };
    }
    const callFailed = result && typeof result === 'object' && result.ok === false;
    if (callFailed) {
      store.appendMemoryLog(targetCharId, { kind: 'extract', reason, error: result.reason || 'llm_error' });
      telemetry.recordEvent('memory', `Trích ký ức hoãn lại: ${result.reason} (${(result.errors || []).length} model)`, 'warn');
      return { ok: false, reason: result.reason || 'llm_error' };
    }
    const content = typeof result === 'string' ? result : result?.content || '';
    const parsed = parseExtractionJson(content);
    const failKey = `${store.charsRoot || ''}|${lockKey}|${sentLastTs}`;
    // A bad answer (broken JSON, empty without saying "nothing_new", or every
    // op rejected) does not count as read: retry, and skip the batch only
    // after MAX_INVALID_JSON_TRIES so it can never block memory for good.
    const failBatch = (error, message) => {
      const tries = (invalidJsonCounts.get(failKey) || 0) + 1;
      if (tries >= MAX_INVALID_JSON_TRIES) {
        invalidJsonCounts.delete(failKey);
        store.setExtractionCursor(targetCharId, targetConvId, sentLastTs, cfg);
        if (allSent) store.takeMemoryHints(targetCharId, targetConvId, slice.hints, cfg);
        store.appendMemoryLog(targetCharId, { kind: 'extract', reason, error: 'skipped_batch', model: result?.model || '' });
        telemetry.recordEvent('memory', `Bỏ qua 1 đoạn chat sau ${tries} lần model trả lời không dùng được (${error})`, 'warn');
        return { ok: false, skipped: true, reason: 'skipped_batch' };
      }
      invalidJsonCounts.set(failKey, tries);
      store.appendMemoryLog(targetCharId, { kind: 'extract', reason, error, model: result?.model || '' });
      telemetry.recordEvent('memory', message, 'warn');
      return { ok: false, reason: error };
    };
    if (!parsed) return failBatch('invalid_json', 'Trích ký ức thất bại: JSON không hợp lệ');

    const userRes = store.applyFactOps(
      { charId: targetCharId, ops: parsed.user_ops, shortIdMap, dateStr: dateLabel },
      cfg
    );
    const selfChanges = applySelfOps({ charId: targetCharId, ops: parsed.self_ops, selfIdMap, selfStore });
    if (userRes.applied + selfChanges.length === 0 && !parsed.nothing_new) {
      const gaveOps = parsed.user_ops.length + parsed.self_ops.length > 0;
      return gaveOps
        ? failBatch('ops_rejected', 'Trích ký ức thất bại: mọi thao tác model đưa ra đều không hợp lệ')
        : failBatch('empty_without_flag', 'Trích ký ức thất bại: model trả rỗng mà không nói rõ là không có gì mới');
    }

    invalidJsonCounts.delete(failKey);
    store.setExtractionCursor(targetCharId, targetConvId, sentLastTs, cfg);
    if (allSent) store.takeMemoryHints(targetCharId, targetConvId, slice.hints, cfg);
    store.appendMemoryLog(targetCharId, {
      kind: 'extract',
      reason,
      model: result?.model || '',
      userOps: userRes.applied,
      selfOps: selfChanges.length,
      changes: [
        ...userRes.changes.map((c) => ({ target: 'user', ...c })),
        ...selfChanges.map((c) => ({ target: 'self', ...c }))
      ]
    });
    telemetry.recordEvent(
      'memory',
      `Trích ký ức (${reason}): ${userRes.applied} thay đổi về anh, ${selfChanges.length} ký ức của em`,
      'info'
    );
    return {
      ok: true,
      userOpsApplied: userRes.applied,
      selfOpsApplied: selfChanges.length,
      model: result?.model || '',
      // For the "Lym ghi nhớ" lines in the trace window (2.3c).
      changes: [...userRes.changes.map((c) => ({ target: 'user', ...c })), ...selfChanges.map((c) => ({ target: 'self', ...c }))]
    };
  } catch (err) {
    try {
      store.appendMemoryLog(targetCharId, { kind: 'extract', reason, error: String(err?.message || err).slice(0, 160) });
    } catch {
      // ignore logging errors
    }
    return { ok: false, reason: 'error', error: err?.message };
  } finally {
    activeExtractions.delete(lockKey);
  }
}

module.exports = {
  extractionRetryDelay,
  EXTRACT_USER_TURNS,
  EXTRACT_IDLE_MS,
  KIND_LABELS,
  shouldExtract,
  parseExtractionJson,
  buildExtractionMessages,
  extractConversation
};
