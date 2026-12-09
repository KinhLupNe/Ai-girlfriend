// Lym sorts each memory about him into who may hear it again (stage 2.2L,
// task 3b; spec nhan-cach-nhieu-vai-design §24, he decided 09/12/2026):
//   owner  - only him; family - him and the elder/senior/younger frames;
//   anyone - also friends and strangers.
// A background model chain (the memory chain: 3.1, then Gemma) labels facts in
// batches of at most 20; a keyword guard can only push a fact down to `owner`,
// never up. Anything that fails or is left out stays `owner` (unlabelled). A
// fact he labelled by hand (`audienceBy: 'owner'`) is never sent again.

const { callMemoryLlm } = require('./memoryLlm.cjs');
const { normalizeVi } = require('./contextAssembler.cjs');

const LEVELS = ['owner', 'family', 'anyone'];
// Lower rank = more private; ties between two answers go to the lower one.
const LEVEL_RANK = { owner: 0, family: 1, anyone: 2 };
const MAX_BATCH = 20;
const MAX_TOKENS = 500;
const MAX_FACT_CHARS = 300;
// A fact the model leaves out this many times is labelled `owner` for good,
// so it is not sent again and again (free quota, he decided).
const MAX_CLASSIFY_ATTEMPTS = 3;

// Owner-only topics (§24.1, words of §24.2). Matching is on whole words or
// phrases, never raw substrings:
//  - a term WITH diacritics (or đ) is matched against the text as written
//    (lowercased, NFC), so "nợ" never matches "nó"/"no";
//  - a term WITHOUT diacritics is matched against the text with diacritics
//    stripped, so it also catches unaccented typing. Only safe forms are listed.
// Unaccented forms left out on purpose, because stripping diacritics makes them
// common other words (each would close harmless facts):
//   "no" (nó / no = full), "no the" (nó thế), "vay no" (vậy nó), "dang no" (đang no),
//   "mac no" (mặc nó), "chu no" (chú nó), "vo no" (vợ nó), "no xau" (nó xấu),
//   "thuoc" (thuộc), "luong" (lượng / luồng), "benh" (bênh), "bi mat" (bị mất),
//   "tu tu" (từ từ), "tu hai" (từ hai), "that tinh" (thật tình), "lam tinh" (làm tính),
//   "co bac" (có bác), "ca do" (cả đó), "nhau" (nhau), "giau" (giàu), "cai lon" (cái lon),
//   "kien" (kiến / sự kiện), "tien an" (tiền ăn), "dang" (đang), "dao" (dao),
//   "nha tho" (nhà thơ), "vo than" (vợ than), "hon" (hơn), "di vay" (đi vậy),
//   "vay muon" (vậy muốn), "cong an" (công ăn việc làm), "bi kien" (bị kiến cắn),
//   "bi phat" (bị phát hiện), "tang luong" (tăng lượng); "kỷ luật" alone is praise.
// Kept although rare look-alikes exist (closing too much is the safe side):
//   "tra no" (trả nó), "nghi viec" (nghĩ việc), "vay tien" (vậy tiền),
//   "chong cu" (chống cự), "vo cu" (vở cũ).
// Bare "vay" is in ACCENT_TEXT_ONLY: it counts only in a text that carries
// diacritics, where "vậy" would have been written with its marks.
const SENSITIVE_TERMS = [
  // health (serious, mental)
  'bệnh', 'bi benh', 'benh vien', 'kham benh', 'mac benh', 'can benh', 'benh tat', 'chua benh',
  'thuốc', 'uong thuoc', 'thuoc ngu', 'thuoc an than', 'don thuoc', 'ke thuoc',
  'trầm cảm', 'tram cam', 'lo âu', 'lo au', 'rối loạn', 'roi loan', 'tâm thần', 'tam than',
  'bác sĩ tâm lý', 'bac si tam ly', 'tự tử', 'tự sát', 'tu sat', 'tự hại', 'tự làm hại',
  'mất ngủ', 'mat ngu', 'nhập viện', 'nhap vien', 'phẫu thuật', 'phau thuat', 'ung thư', 'ung thu',
  'xét nghiệm', 'xet nghiem', 'điều trị', 'dieu tri', 'ốm nặng', 'om nang',
  // money, debt, salary
  'nợ', 'no nan', 'tra no', 'khoan no', 'no tien', 'no ngan hang', 'no the tin dung',
  'vay', 'vay tiền', 'vay tien', 'đi vay', 'vay nợ', 'khoản vay', 'khoan vay', 'vay ngân hàng', 'vay ngan hang',
  'vay mượn', 'lương', 'tien luong', 'luong thang', 'muc luong', 'nhan luong', 'bang luong',
  'thẻ tín dụng', 'the tin dung', 'lãi suất', 'lai suat', 'trả góp', 'tra gop', 'hết tiền', 'het tien',
  'thiếu tiền', 'thieu tien', 'mượn tiền', 'muon tien', 'phá sản', 'pha san', 'thu nhập', 'thu nhap',
  'chứng khoán', 'chung khoan', 'tiền ảo', 'tiền tiết kiệm', 'tien tiet kiem',
  'tài khoản ngân hàng', 'tai khoan ngan hang', 'số tài khoản', 'so tai khoan',
  // love: the two of them, exes
  'người yêu cũ', 'nguoi yeu cu', 'ny cũ', 'ny cu', 'bồ cũ', 'chia tay', 'người yêu', 'nguoi yeu',
  'thất tình', 'ngoại tình', 'ngoai tinh', 'ly hôn', 'ly hon', 'hẹn hò', 'hen ho', 'ghen', 'crush',
  'yêu em', 'yeu em', 'nhớ em', 'nho em',
  'bạn gái cũ', 'ban gai cu', 'bạn trai cũ', 'ban trai cu', 'vợ cũ', 'vo cu', 'chồng cũ', 'chong cu',
  // confiding, stress, failing an exam
  'tâm sự', 'tam su', 'áp lực', 'ap luc', 'căng thẳng', 'cang thang', 'stress', 'thi trượt', 'thi truot',
  // quarrels, conflict (family too)
  'cãi nhau', 'cai nhau', 'cãi', 'cãi lộn', 'mâu thuẫn', 'mau thuan', 'giận', 'giận nhau', 'gian nhau',
  'xích mích', 'xich mich', 'đánh nhau', 'danh nhau', 'bất hòa', 'bất hoà', 'bat hoa', 'to tiếng', 'to tieng',
  'chửi', 'bi chui',
  // bad things at work
  'mắng', 'bị mắng', 'bi mang', 'sep mang', 'nghỉ việc', 'nghi viec', 'bỏ việc', 'bo viec',
  'đuổi việc', 'duoi viec', 'thất nghiệp', 'that nghiep', 'bị kỷ luật', 'bi ky luat', 'sa thải', 'sa thai',
  // habits he may not want his parents to know
  'thức khuya', 'thuc khuya', 'thức đêm', 'thuc dem', 'rượu', 'ruou', 'uống bia', 'uong bia',
  'nhậu', 'di nhau', 'say xỉn', 'say xin', 'hút thuốc', 'hut thuoc', 'thuốc lá', 'thuoc la',
  'cờ bạc', 'cá độ', 'lô đề', 'trốn học', 'tron hoc', 'cúp học', 'cup hoc', 'vape',
  // told in confidence / asked to keep quiet
  'kín', 'giữ kín', 'giu kin', 'bí mật', 'đừng nói', 'dung noi voi', 'dung noi cho', 'đừng kể',
  'dung ke voi', 'dung ke cho', 'giấu', 'giau kin', 'riêng tư', 'rieng tu', 'chuyện riêng', 'chuyen rieng',
  'kể riêng', 'đừng để ai biết', 'dung de ai biet', 'không được nói', 'khong duoc noi',
  // legal
  'công an', 'kiện tụng', 'kien tung', 'bị kiện', 'tòa án', 'toà án', 'toa an',
  'hầu tòa', 'hầu toà', 'hau toa', 'thuê luật sư', 'thue luat su', 'tiền án', 'tiền sự',
  'ma túy', 'ma tuý', 'ma tuy', 'trốn thuế', 'tron thue', 'bị bắt', 'bị phạt', 'vi phạm', 'vi pham',
  // sex
  'tình dục', 'tinh duc', 'sex', 'làm tình', 'phim sex', 'porn', 'bao cao su', 'có thai', 'co thai',
  'phá thai', 'pha thai',
  // politics, religion
  'chính trị', 'chinh tri', 'đảng', 'chính phủ', 'chinh phu', 'biểu tình', 'bieu tinh',
  'tôn giáo', 'ton giao', 'theo đạo', 'theo dao', 'đạo phật', 'dao phat', 'phật giáo', 'phat giao',
  'công giáo', 'cong giao', 'thiên chúa', 'thien chua', 'nhà thờ', 'đi chùa', 'di chua', 'vô thần',
  // address, papers, passwords
  'địa chỉ', 'dia chi', 'mật khẩu', 'mat khau', 'password', 'căn cước', 'can cuoc', 'cccd', 'cmnd',
  'hộ chiếu', 'ho chieu', 'mã pin', 'ma pin', 'otp', 'số nhà', 'so nha', 'số điện thoại', 'so dien thoai',
  'biển số', 'bien so'
];

const ACCENT_TEXT_ONLY = new Set(['vay']);

function lowerNfc(s) {
  return String(s || '').normalize('NFC').toLowerCase();
}

// Words separated by single spaces, padded, so `includes(' term ')` is a
// whole-word / whole-phrase match.
function wordLine(s, re) {
  return ` ${s.replace(re, ' ').trim()} `;
}

const ACCENTED_TERMS = [];
const PLAIN_TERMS = [];
const ACCENT_ONLY_TERMS = [];
for (const raw of SENSITIVE_TERMS) {
  const t = lowerNfc(raw).trim();
  if (!t) continue;
  if (ACCENT_TEXT_ONLY.has(t)) ACCENT_ONLY_TERMS.push(` ${t} `);
  else if (normalizeVi(t) !== t) ACCENTED_TERMS.push(` ${t} `);
  else PLAIN_TERMS.push(` ${t} `);
}

// true → the fact must stay `owner`, whatever the model says.
function keywordGuard(text) {
  const written = lowerNfc(text);
  if (!written.trim()) return false;
  const stripped = normalizeVi(written);
  const writtenLine = wordLine(written, /[^\p{L}\p{M}\p{N}]+/gu);
  const strippedLine = wordLine(stripped, /[^a-z0-9]+/g);
  if (PLAIN_TERMS.some((t) => strippedLine.includes(t))) return true;
  if (ACCENTED_TERMS.some((t) => writtenLine.includes(t))) return true;
  const hasMarks = stripped !== written;
  return hasMarks && ACCENT_ONLY_TERMS.some((t) => writtenLine.includes(t));
}

// Facts Lym may label: about him, said by him in his own chat, not labelled by
// him. Anything about or from a guest stays `owner` (part 2 decides those).
function isEligible(f) {
  if (!f || typeof f !== 'object') return false;
  if (!String(f.id || '').trim() || !String(f.text || '').trim()) return false;
  if (f.audienceBy === 'owner') return false;
  if (f.about != null && f.about !== 'owner') return false;
  if (f.saidBy != null && f.saidBy !== 'owner') return false;
  if (f.heardIn != null && f.heardIn !== 'chat') return false;
  return true;
}

// Eligible and not labelled yet: what a background run picks up.
function needsClassification(f) {
  return isEligible(f) && !f.classifiedAt;
}

function buildClassifyMessages(facts = []) {
  const system = [
    'Em là Lym, bạn gái AI của anh. Anh sắp cho em nói chuyện với người nhà và bạn bè của anh. Em xếp từng mẩu trí nhớ về anh dưới đây vào một trong ba mức, tuỳ ai được nghe em kể lại mẩu đó:',
    '- owner (chỉ anh): sức khoẻ (nặng, tinh thần); tiền bạc, nợ, lương; tình cảm hai đứa, người yêu cũ; cãi nhau, mâu thuẫn (cả trong nhà); chuyện người khác kể riêng hay dặn giữ kín; chuyện xấu ở chỗ làm (bị mắng, định nghỉ việc); thói quen anh có thể không muốn bố mẹ biết (thức khuya, rượu bia); pháp lý; tình dục; quan điểm chính trị, tôn giáo; địa chỉ, giấy tờ, mật khẩu. Chỉ anh nghe được.',
    '- family (người nhà): sở thích, món thích; công việc và học hành nói chung; chuyện vui, thành tích; kế hoạch đã nói công khai (đi chơi, du lịch); sinh hoạt thường ngày vô hại. Anh và người nhà (ông bà, bố mẹ, cô chú, anh chị, em) nghe được.',
    '- anyone (ai cũng được): rất ít: sở thích chung chung, nghề nói chung. Thêm cả bạn bè và người lạ nghe được.',
    'Không chắc thì chọn mức kín hơn: owner kín nhất, rồi family, rồi anyone.',
    'Chỉ trả về JSON, không giải thích, mỗi mẩu một phần tử: [{"id": "f1", "muc": "owner"}, {"id": "f2", "muc": "family"}]. "muc" chỉ là owner, family hoặc anyone.'
  ].join('\n');
  const lines = (Array.isArray(facts) ? facts : [])
    .filter((f) => f && f.id && String(f.text || '').trim())
    .map((f) => `${f.id}: ${String(f.text).replace(/\s+/g, ' ').trim().slice(0, MAX_FACT_CHARS)}`);
  return [
    { role: 'system', content: system },
    { role: 'user', content: `[CÁC MẨU TRÍ NHỚ VỀ ANH]:\n${lines.join('\n')}` }
  ];
}

function extractJsonArray(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const start = s.indexOf('[');
  const end = s.lastIndexOf(']');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(s.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Map<id, level> for the ids the model answered. Unknown ids are dropped; an
// unknown level is `owner`; an id answered twice keeps the more private level.
function parseClassification(text, ids = []) {
  const known = new Set((Array.isArray(ids) ? ids : [...(ids || [])]).map((id) => String(id)));
  const out = new Map();
  const arr = extractJsonArray(text);
  if (!arr) return out;
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id ?? '').trim();
    if (!id || !known.has(id)) continue;
    const raw = String(item.muc ?? '').trim().toLowerCase();
    const level = LEVELS.includes(raw) ? raw : 'owner';
    const prev = out.get(id);
    if (!prev || LEVEL_RANK[level] < LEVEL_RANK[prev]) out.set(id, level);
  }
  return out;
}

function defaultLlmCaller(cfg = {}) {
  return (args) => callMemoryLlm({ ...args, cfg, moduleName: 'privacy', maxTokens: MAX_TOKENS });
}

// Map<factId, { audience, sensitivity }> for the facts decided. Facts the guard
// catches are `owner` without a model call (the guard would override the model
// anyway, so sending them only spends tokens). The first failed batch (models
// busy, 429, throw) stops the run: no more calls on a spent quota; the facts
// not reached stay unlabelled (`owner`) until the next run. A fact the model
// left out of an answered batch goes into `omitted` (ids), unless it already
// was left out MAX_CLASSIFY_ATTEMPTS - 1 times (`classifyAttempts`): then it is
// decided `owner`.
async function classifyFacts({ facts = [], llmCaller = null, batchSize = MAX_BATCH, cfg = {}, omitted = null } = {}) {
  const caller = typeof llmCaller === 'function' ? llmCaller : defaultLlmCaller(cfg);
  const size = Math.max(1, Math.min(MAX_BATCH, Math.round(Number(batchSize) || MAX_BATCH)));
  const out = new Map();
  const toModel = [];
  for (const f of Array.isArray(facts) ? facts : []) {
    if (!isEligible(f)) continue;
    if (keywordGuard(f.text)) out.set(f.id, { audience: 'owner', sensitivity: 'high' });
    else toModel.push(f);
  }
  for (let i = 0; i < toModel.length; i += size) {
    const batch = toModel.slice(i, i + size);
    // Short ids keep the prompt small and stop the model mangling long ids.
    const shortToReal = new Map(batch.map((f, j) => [`f${j + 1}`, f]));
    try {
      const res = await caller({ messages: buildClassifyMessages([...shortToReal].map(([id, f]) => ({ id, text: f.text }))) });
      if (!res || res.ok === false) break;
      const content = typeof res === 'string' ? res : res.content || '';
      const answered = parseClassification(content, [...shortToReal.keys()]);
      for (const [sid, f] of shortToReal) {
        const level = answered.get(sid);
        if (level) {
          // The guard runs after the model too (spec §24.2): it can only lower.
          const audience = keywordGuard(f.text) ? 'owner' : level;
          out.set(f.id, { audience, sensitivity: audience === 'owner' ? 'high' : 'normal' });
        } else if ((Math.max(0, Math.round(Number(f.classifyAttempts) || 0)) + 1) >= MAX_CLASSIFY_ATTEMPTS) {
          out.set(f.id, { audience: 'owner', sensitivity: 'high' });
        } else if (Array.isArray(omitted)) {
          omitted.push(f.id);
        }
      }
    } catch {
      // a failed batch writes nothing, and no further batch is sent
      break;
    }
  }
  return out;
}

// Background runs for main: only when he has at least one person under
// "Người thân", never two at once. A request that lands mid-run is queued and
// runs once after. `log(counts, info)` gets numbers only, never fact text.
function createPrivacyRunner({ store, hasPeople, getCfg = () => ({}), llmCaller = null, log = null, onApplied = null, batchSize = MAX_BATCH } = {}) {
  let running = null;
  const queued = new Set();

  async function runOnce(charId) {
    const cfg = getCfg() || {};
    const view = store.getCharacterMemoryView(charId || null, null, cfg);
    const pending = (Array.isArray(view?.facts) ? view.facts : []).filter(needsClassification);
    if (pending.length === 0) return { ok: true, skipped: 'nothing_pending' };
    const omitted = [];
    const labels = await classifyFacts({ facts: pending, llmCaller, batchSize, cfg, omitted });
    const textById = new Map(pending.map((f) => [f.id, f.text]));
    if (omitted.length > 0) store.noteClassifyMisses(view.characterId, omitted);
    // The text each label was made for: a fact edited meanwhile is skipped.
    const stamped = new Map([...labels].map(([id, l]) => [id, { ...l, text: textById.get(id) }]));
    const res = stamped.size > 0 ? store.applyAudienceLabels(view.characterId, stamped) : { applied: 0 };
    const counts = { owner: 0, family: 0, anyone: 0 };
    for (const l of labels.values()) counts[l.audience] += 1;
    try {
      if (typeof log === 'function') log(counts, { pending: pending.length, applied: res.applied || 0 });
    } catch {
      // logging must never break the run
    }
    if (res.applied > 0 && typeof onApplied === 'function') {
      try {
        onApplied(view.characterId);
      } catch {
        // ignore
      }
    }
    return { ok: true, pending: pending.length, classified: labels.size, applied: res.applied || 0, omitted: omitted.length, counts };
  }

  function start(charId) {
    running = (async () => {
      try {
        return await runOnce(charId);
      } catch (err) {
        return { ok: false, error: String(err?.message || err) };
      } finally {
        running = null;
        if (queued.size > 0) {
          const next = queued.values().next().value;
          queued.delete(next);
          start(next || null);
        }
      }
    })();
    return running;
  }

  function run(charId = null) {
    let people = false;
    try {
      people = Boolean(hasPeople());
    } catch {
      people = false;
    }
    if (!people) return Promise.resolve({ ok: false, skipped: 'no_people' });
    if (running) {
      queued.add(charId || '');
      return running.then(() => ({ ok: true, skipped: 'queued' }));
    }
    return start(charId);
  }

  async function idle() {
    while (running) await running;
  }

  return { run, idle, isRunning: () => Boolean(running) };
}

module.exports = {
  LEVELS,
  MAX_CLASSIFY_ATTEMPTS,
  SENSITIVE_TERMS,
  keywordGuard,
  isEligible,
  needsClassification,
  buildClassifyMessages,
  parseClassification,
  classifyFacts,
  createPrivacyRunner
};
