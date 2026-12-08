// Lym reflects on the two of them (stage 2.2I, block K9 of the brain map).
// Spec: docs/bo-nao/40-vong-cham/thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md
// Research: Generative Agents (reflection with cited evidence; removing it
// dropped believability from 29.89 to 26.88), PersonaOS (what the slow loop
// derives is a proposal, reviewed before it takes effect).
// Insights come from the background memory model chain, must cite real
// episodes, and wait for his approval; only approved ones reach the prompt.

const fs = require('fs');
const path = require('path');

const MIN_IMPORTANCE_SUM = 15;
const MIN_GAP_MS = 24 * 3600 * 1000;
const MAX_PENDING = 6;
const MAX_APPROVED = 12;
const MAX_NEW = 3;
const MAX_EPISODES = 30;
const PROMPT_MAX = 5;

const emptyInsights = () => ({ items: [], lastRunAt: 0, sinceTs: 0 });
const pendingOf = (s) => (s?.items || []).filter((i) => i.status === 'pending');
const approvedOf = (s) => (s?.items || []).filter((i) => i.status === 'approved');

function shouldReflect({ episodes = [], store = emptyInsights(), nowTs = Date.now() } = {}) {
  if (pendingOf(store).length >= MAX_PENDING) return false;
  if (nowTs - (Number(store.lastRunAt) || 0) < MIN_GAP_MS) return false;
  const since = Number(store.sinceTs) || 0;
  const sum = (Array.isArray(episodes) ? episodes : [])
    .filter((e) => (Number(e?.ts) || 0) > since)
    .reduce((acc, e) => acc + (Number(e.importance) || 0), 0);
  return sum >= MIN_IMPORTANCE_SUM;
}

function buildReflectionMessages({ charName = 'Lym', episodes = [], existing = [], currentSelf = '' } = {}) {
  const recent = (Array.isArray(episodes) ? episodes : [])
    .slice()
    .sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0))
    .slice(-MAX_EPISODES);
  const idMap = {};
  const lines = recent.map((e, i) => {
    const sid = `e${i + 1}`;
    idMap[sid] = e.id;
    return `[${sid}] (${e.date || new Date(Number(e.ts) || 0).toISOString().slice(0, 10)} · quan trọng ${e.importance}) ${e.summary}`;
  });
  const system = [
    `Em là ${charName}, đang ngồi nhìn lại nhật ký chuyện của em và anh.`,
    `Rút ra TỐI ĐA ${MAX_NEW} nhận định MỚI về hai đứa: thói quen, cách anh đối xử với em, điều anh quan tâm, kiểu chuyện lặp lại. Ví dụ: "Anh hay gọi em là Mèo lúc em dỗi".`,
    '- Mỗi nhận định là một câu ngắn, em nói về anh hoặc về hai đứa.',
    '- Mỗi nhận định BẮT BUỘC dẫn id các sự kiện làm căn cứ trong "because" (ví dụ ["e2","e5"]). Không có căn cứ thì đừng viết.',
    '- Không lặp lại ý đã có trong danh sách nhận định cũ. Không bịa điều nhật ký không nói.',
    'Chỉ trả về ĐÚNG 1 JSON object (không markdown): {"insights":[{"text":"...","because":["e1"]}]}. Không có gì mới thì {"insights":[]}.'
  ].join('\n');
  const user = [
    currentSelf ? `[EM HIỆN TẠI]: ${currentSelf}` : '',
    `[NHẬN ĐỊNH ĐÃ CÓ]:\n${existing.length ? existing.map((t) => `- ${t}`).join('\n') : '(chưa có)'}`,
    `[NHẬT KÝ SỰ KIỆN]:\n${lines.join('\n') || '(trống)'}`
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    idMap
  };
}

function parseInsights(rawText, idMap = {}) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  let obj = null;
  try {
    obj = JSON.parse(cleaned);
  } catch {
    const s = cleaned.indexOf('{');
    const e = cleaned.lastIndexOf('}');
    if (s === -1 || e <= s) return null;
    try {
      obj = JSON.parse(cleaned.slice(s, e + 1));
    } catch {
      return null;
    }
  }
  if (!obj || !Array.isArray(obj.insights)) return null;
  const out = [];
  for (const it of obj.insights) {
    const text = String(it?.text || '').trim().slice(0, 200);
    const because = [...new Set((Array.isArray(it?.because) ? it.because : []).map((x) => idMap[String(x).trim()]).filter(Boolean))];
    if (text && because.length > 0) out.push({ text, because });
    if (out.length >= MAX_NEW) break;
  }
  return out;
}

function addPending(store = emptyInsights(), insights = [], nowTs = Date.now()) {
  const room = Math.max(0, MAX_PENDING - pendingOf(store).length);
  const added = insights.slice(0, room).map((x, i) => ({
    id: `ins_${nowTs}_${i}`,
    text: x.text,
    because: x.because,
    status: 'pending',
    createdAt: nowTs,
    updatedAt: nowTs
  }));
  return { ...emptyInsights(), ...store, items: [...(store.items || []), ...added], lastRunAt: nowTs, sinceTs: nowTs };
}

function approvedForPrompt(store) {
  return approvedOf(store)
    .slice()
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, PROMPT_MAX)
    .map((i) => i.text);
}

function change(store, id, fn) {
  const items = store?.items || [];
  const idx = items.findIndex((i) => i.id === id);
  if (idx === -1) return { ok: false, reason: 'not_found', store };
  const result = fn(items[idx], items);
  if (result?.error) return { ok: false, reason: result.error, store };
  const next = items.slice();
  if (result === null) next.splice(idx, 1);
  else next[idx] = result;
  return { ok: true, store: { ...store, items: next } };
}

const approve = (store, id, nowTs = Date.now()) =>
  change(store, id, (it, items) => {
    if (it.status !== 'approved' && items.filter((i) => i.status === 'approved').length >= MAX_APPROVED) return { error: 'full' };
    return { ...it, status: 'approved', updatedAt: nowTs };
  });

const edit = (store, id, text, nowTs = Date.now()) => {
  const clean = String(text || '').trim().slice(0, 200);
  if (!clean) return { ok: false, reason: 'empty', store };
  return change(store, id, (it) => ({ ...it, text: clean, updatedAt: nowTs }));
};

const reject = (store, id) => change(store, id, () => null);

function createInsightStore({ dataDir } = {}) {
  const fileOf = (charId) => path.join(dataDir, 'characters', String(charId || 'char_default').replace(/[^\w-]/g, '_'), 'insights.json');
  function read(charId) {
    try {
      const raw = JSON.parse(fs.readFileSync(fileOf(charId), 'utf-8'));
      return {
        items: Array.isArray(raw.items) ? raw.items.filter((i) => i && i.id && i.text) : [],
        lastRunAt: Number(raw.lastRunAt) || 0,
        sinceTs: Number(raw.sinceTs) || 0
      };
    } catch {
      return emptyInsights();
    }
  }
  function write(charId, store) {
    try {
      const file = fileOf(charId);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(store, null, 2), 'utf-8');
      fs.renameSync(`${file}.tmp`, file);
    } catch {
      // reflection must never break the app
    }
  }
  return { read, write };
}

let sharedStore = null;
function defaultStore() {
  if (!sharedStore) {
    const dataDir = process.env.NODE_TEST_CONTEXT
      ? fs.mkdtempSync(path.join(require('os').tmpdir(), 'lym-insights-'))
      : require('./configStore.cjs').DATA_DIR;
    sharedStore = createInsightStore({ dataDir });
  }
  return sharedStore;
}

// A button in Settings: approve, edit or drop one insight, then save.
function applyInsightAction({ store = defaultStore(), charId, action, id, text = '', nowTs = Date.now() } = {}) {
  const current = store.read(charId);
  let res;
  if (action === 'approve') res = approve(current, id, nowTs);
  else if (action === 'edit') res = edit(current, id, text, nowTs);
  else if (action === 'reject') res = reject(current, id);
  else return { ok: false, reason: 'unknown_action' };
  if (res.ok) store.write(charId, res.store);
  return { ok: res.ok, reason: res.reason };
}

// One background reflection. Broken answers change nothing, so the next
// consolidation tries again.
async function runReflection({
  charId,
  cfg = {},
  charName = 'Lym',
  store = defaultStore(),
  loadEpisodes = () => [],
  loadCurrentSelf = () => '',
  llmCaller = (args) => require('./memoryLlm.cjs').callMemoryLlm({ ...args, cfg, moduleName: 'reflection', maxTokens: 600 }),
  now = Date.now
} = {}) {
  const current = store.read(charId);
  const episodes = loadEpisodes();
  const { messages, idMap } = buildReflectionMessages({
    charName,
    episodes,
    existing: [...approvedOf(current), ...pendingOf(current)].map((i) => i.text),
    currentSelf: loadCurrentSelf()
  });
  const result = await llmCaller({ messages });
  if (result && typeof result === 'object' && result.ok === false) return { ok: false, reason: result.reason || 'llm_error' };
  const content = typeof result === 'string' ? result : result?.content || '';
  const insights = parseInsights(content, idMap);
  if (!insights) return { ok: false, reason: 'invalid_json' };
  const next = addPending(store.read(charId), insights, now());
  store.write(charId, next);
  return { ok: true, added: Math.min(insights.length, next.items.length - current.items.length) };
}

module.exports = {
  MIN_IMPORTANCE_SUM,
  MAX_PENDING,
  MAX_APPROVED,
  emptyInsights,
  shouldReflect,
  buildReflectionMessages,
  parseInsights,
  addPending,
  approvedForPrompt,
  approve,
  edit,
  reject,
  createInsightStore,
  defaultStore,
  runReflection,
  applyInsightAction
};
