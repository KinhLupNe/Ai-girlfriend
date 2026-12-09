// Addressee intent and speaker guess for multi-listener turns (design 9.3, 9.4, 20.1, 20.2).
// Pure rules over the user's sentence, no model calls. When in doubt the rules lean
// towards "switch" (closed mode): a missed switch would let Lym talk to a guest
// as a girlfriend with full private memory.
//
// Matching is accent-aware per token: a token typed with Vietnamese marks must match
// the accented word exactly ("có" is never "cô", "đi" is never "dì"); a token typed
// without marks matches the word's stripped form ("me" is "mẹ"), so unaccented input works.

const { normalizeVi } = require('./contextAssembler.cjs');

const hasMarks = (tok) => /[̀-ͯ]|đ/.test(String(tok).normalize('NFD').toLowerCase());
const PLAIN = new Map();
const plainOf = (word) => {
  if (!PLAIN.has(word)) PLAIN.set(word, normalizeVi(word));
  return PLAIN.get(word);
};

// Does one token match one dictionary word?
function is(tok, word) {
  if (tok === undefined) return false;
  return tok === word || (!hasMarks(tok) && tok === plainOf(word));
}

function isAny(tok, words) {
  return words.some((w) => is(tok, w));
}

// Phrases are arrays of words; longest phrases first so "em gái" wins over shorter ones.
const phrases = (list) => list.map((s) => s.split(' ')).sort((a, b) => b.length - a.length);

function seqAt(toks, i, words, exact) {
  for (let j = 0; j < words.length; j++) {
    const tok = toks[i + j];
    if (exact ? tok !== words[j] : !is(tok, words[j])) return false;
  }
  return true;
}

// First phrase of the list matching at i: exact spelling first, then unaccented match.
function matchAt(toks, i, list) {
  for (const exact of [true, false]) {
    for (const words of list) {
      if (seqAt(toks, i, words, exact)) return { word: words.join(' '), len: words.length };
    }
  }
  return null;
}

function findPhrase(toks, list, from = 0) {
  for (let i = from; i < toks.length; i++) {
    const m = matchAt(toks, i, list);
    if (m) return { ...m, i };
  }
  return null;
}

// ---- vocabulary ----

// Generic kin and social words that name a third person the owner may hand Lym to.
const KIN = phrases([
  'em gái', 'em trai', 'em họ', 'em rể', 'em dâu',
  'anh trai', 'anh họ', 'anh rể', 'chị gái', 'chị họ', 'chị dâu',
  'bác trai', 'bác gái', 'ông nội', 'ông ngoại', 'bà nội', 'bà ngoại',
  'đồng nghiệp', 'hàng xóm', 'mọi người', 'cả nhà',
  'mẹ', 'má', 'mạ', 'bố', 'ba', 'cha', 'tía', 'ông', 'bà', 'bác', 'chú', 'cô', 'dì',
  'cậu', 'mợ', 'thím', 'dượng', 'chị', 'bạn', 'sếp', 'cháu', 'khách'
]);

// Verbs that need "với/cho" before their target ("nói chuyện với mẹ").
const VERB_WITH = phrases([
  'nói chuyện', 'trò chuyện', 'tâm sự', 'nói', 'kể', 'giới thiệu', 'làm quen', 'xin chào', 'tán gẫu'
]);
// Verbs that take the target directly ("chào mẹ", "hỏi thăm bác").
const VERB_DIRECT = phrases(['chào hỏi', 'hỏi thăm', 'chào', 'hỏi', 'tiếp', 'gặp', 'mời', 'chúc']);
// Direct verbs that may switch even to an unknown object ("em chào Tuấn đi", "em tiếp khách đi").
const UNKNOWN_OBJ_OK = new Set(['chào hỏi', 'chào', 'tiếp', 'gặp', 'mời']);
const VERBS = phrases([...VERB_WITH, ...VERB_DIRECT].map((w) => w.join(' ')));
const VERB_WITH_SET = new Set(VERB_WITH.map((w) => w.join(' ')));
// Extra verbs for a guest who wants Lym ("mẹ anh muốn nghe giọng em", "bố anh muốn gặp em").
const GUEST_VERBS = phrases(['nghe giọng', 'xem mặt', 'nghe', 'gặp', 'nhìn']);

// Words that may sit between "em" and the verb ("em hãy chào", "em ra chào").
const EM_ADVERBS = ['hãy', 'cứ', 'thử', 'ra', 'qua', 'sang', 'lại', 'vào', 'xuống', 'lên', 'đi'];

// Clause-start fillers that do not change who the subject is.
const FILLERS = phrases([
  'bây giờ', 'thôi thì', 'được rồi', 'em ơi', 'lym ơi', 'thôi', 'giờ', 'này', 'nè', 'ok', 'okay',
  'ừ', 'ờ', 'à', 'ơ', 'ôi', 'vậy', 'thế', 'rồi', 'lym', 'dạ', 'vâng', 'anh bảo', 'nhé'
]);

// Tokens after the verb that are not a person.
const NOT_PERSON = [
  'anh', 'em', 'mình', 'tôi', 'tao', 'ai', 'gì', 'cái', 'đi', 'nhé', 'nha', 'nhá', 'nhe', 'đã',
  'lại', 'xong', 'thử', 'tạm', 'nữa', 'chút', 'đây', 'này', 'thế', 'vậy', 'đó', 'ạ', 'luôn',
  'hộ', 'giùm', 'giúp', 'nghe', 'biết', 'xem', 'là', 'rằng', 'về', 'được', 'không', 'chưa',
  'rồi', 'cả', 'hết', 'mấy', 'vài', 'một', 'câu', 'chuyện', 'với', 'cho', 'nào', 'ra', 'vào', 'lym',
  // Pet names and time words the owner greets Lym with ("chào cưng", "chào buổi sáng em").
  'cưng', 'bé', 'vợ', 'yêu', 'buổi', 'sáng', 'trưa', 'chiều', 'tối', 'ngày', 'đêm'
];
// Titles that may stand before a name ("anh Hùng").
const TITLES = ['anh', 'chị', 'em', 'cô', 'chú', 'bác', 'ông', 'bà', 'dì', 'cậu', 'bé'];
// "chào buổi sáng …": the time of day is not the person greeted.
const DAY_TIMES = phrases(['buổi sáng', 'buổi trưa', 'buổi chiều', 'buổi tối', 'ngày mới']);

// Past or plan markers (design 9.3). "đã" only counts typed with its mark: plain "da" is also "dạ".
const MARKERS = phrases([
  'hôm qua', 'tối qua', 'đêm qua', 'sáng qua', 'chiều qua', 'trưa qua', 'hôm kia', 'hôm trước',
  'bữa trước', 'bữa qua', 'tuần trước', 'tháng trước', 'năm ngoái', 'vừa nãy', 'vừa mới',
  'mới đây', 'lúc nãy', 'hồi nãy', 'ban nãy', 'khi nãy', 'lúc trước', 'hồi trước', 'ngày mai',
  'vừa', 'định', 'sẽ'
]);

// Lym-reference "em" is not followed by these (then it is a kin word: "em gái").
const EM_KIN_TAIL = ['gái', 'trai', 'họ', 'rể', 'dâu', 'út', 'bé', 'ruột'];

const ELDER_WORDS = ['bác', 'cô', 'chú', 'dì', 'mẹ', 'má', 'mạ', 'bố', 'ba', 'cha', 'tía', 'ông', 'bà',
  'cậu', 'mợ', 'thím', 'dượng'];
const ELDER = phrases(ELDER_WORDS);
// Unaccented forms that are also common other words ("co" = có, "di" = đi, "ba" = three).
const AMBIGUOUS_PLAIN = new Set(['co', 'di', 'ba', 'ma', 'cau', 'chu', 'cha', 'mo', 'tia']);
const PARENT = phrases(['mẹ', 'má', 'mạ', 'bố', 'ba', 'cha', 'tía']);
const PARTICLES = ['đi', 'nhé', 'nha', 'nhá', 'nhe', 'đây', 'đã', 'luôn', 'trước', 'nhỉ', 'nào', 'ạ', 'à', 'chưa', 'không', 'hả'];

// ---- text shaping ----

// Only the tail of a long input is read (the latest words decide; keeps the cost bounded).
const MAX_CHARS = 400;
function clip(text) {
  const s = String(text || '').normalize('NFC');
  if (s.length <= MAX_CHARS) return s;
  // Drop the word cut in half at the start.
  return s.slice(-MAX_CHARS).replace(/^\S*\s*/u, '');
}

// Sentences split on hard punctuation; commas are only spaces so "thôi, em chào mẹ đi" stays whole.
function sentences(text) {
  return clip(text)
    .split(/[.!?;\n…]+/)
    .map((s) => {
      const orig = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      return { orig, toks: orig.map((t) => t.toLowerCase()) };
    })
    .filter((s) => s.toks.length > 0);
}

const isCapitalized = (w) => typeof w === 'string' && /^\p{Lu}/u.test(w);

// Index of the first token after clause-start fillers.
function skipFillers(toks, i = 0) {
  let k = i;
  for (;;) {
    const m = matchAt(toks, k, FILLERS);
    if (m) { k += m.len; continue; }
    // A vocative "X ơi" also does not change the subject.
    if (toks[k + 1] !== undefined && is(toks[k + 1], 'ơi')) { k += 2; continue; }
    return k;
  }
}

// ---- target resolution ----

// resolveAlias may read the people file on every call: cache each phrase within one call.
function makeResolver(text, resolveAlias) {
  const textAccented = hasMarks(clip(text));
  const cache = new Map();
  return (words) => {
    if (typeof resolveAlias !== 'function' || !words.length) return null;
    const s = words.join(' ');
    // Keep peopleStore's policy: in a sentence typed with marks, unaccented words never
    // fuzzy-match an alias (the stripped fallback is for fully unaccented sentences).
    if (textAccented && !hasMarks(s)) return null;
    const key = s.toLowerCase();
    if (cache.has(key)) return cache.get(key);
    let id = null;
    try {
      id = resolveAlias(s) || null;
    } catch (_) {
      id = null;
    }
    cache.set(key, id);
    return id;
  };
}

// Person alias starting exactly at k (not somewhere later in the window): { id, len } or null.
function aliasSpan(sent, k, resolve) {
  const { orig, toks } = sent;
  for (let n = 1; n <= 3 && k + n <= orig.length; n++) {
    const id = resolve(orig.slice(k, k + n));
    if (!id) continue;
    if (n > 1 && resolve(orig.slice(k + 1, k + n)) === id) {
      // Dropping the first word keeps the match: the alias starts later,
      // unless the first word is just a title before a name ("anh Hùng").
      if (!(n === 2 && isAny(toks[k], TITLES))) return null;
    }
    return { id, len: n };
  }
  return null;
}

function aliasAt(sent, k, resolve) {
  const span = aliasSpan(sent, k, resolve);
  return span ? span.id : null;
}

function kinAt(toks, k) {
  const m = matchAt(toks, k, KIN);
  if (!m) return null;
  // A clause-final unaccented "di" is the particle "đi", not "dì".
  if (m.word === 'dì' && toks[k] === 'di' && k === toks.length - 1) return null;
  return m;
}

// Who is at position k? { personId, kinWord } or null when nothing person-like is there.
function targetAt(sent, k, resolve, allowUnknown) {
  const { toks, orig } = sent;
  if (k >= toks.length) return null;
  const personId = aliasAt(sent, k, resolve);
  const kin = kinAt(toks, k);
  if (personId || kin) return { personId: personId || null, kinWord: kin ? kin.word : null };
  // A title before a capitalized name not in the list: "anh Tuấn".
  if (isAny(toks[k], TITLES) && isCapitalized(orig[k + 1])) return { personId: null, kinWord: null };
  if (isAny(toks[k], NOT_PERSON)) return null;
  if (allowUnknown || isCapitalized(orig[k])) return { personId: null, kinWord: null };
  return null;
}

const result = (type, personId = null, kinWord = null, confidence = 'high') =>
  ({ type, personId: personId || null, kinWord: kinWord || null, confidence });

const NONE = () => result('none', null, null, 'low');

function soleGuest(presentIds) {
  return Array.isArray(presentIds) && presentIds.length === 1 ? presentIds[0] : null;
}

// ---- intent rules, one sentence at a time ----

function hasMarker(toks) {
  if (toks.includes('đã')) return true;
  return !!findPhrase(toks, MARKERS);
}

// Words that join two commands in one sentence.
const LINKS = ['rồi', 'xong', 'và', 'sau'];

// Verb occurrences with "em"/"Lym" as their subject, or a bare imperative at clause start.
// `seg` is where the verb's own sub-clause starts (after the last connector).
function commandVerbs(sent) {
  const { toks } = sent;
  const start = skipFillers(toks);
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const v = matchAt(toks, i, VERBS);
    if (!v) continue;
    let j = i - 1;
    while (j >= 0 && isAny(toks[j], EM_ADVERBS) && j > 0) j--;
    const emSubject = j >= 0 && (toks[j] === 'em' || toks[j] === 'lym')
      && !isAny(toks[j + 1], EM_KIN_TAIL);
    // A connector starts a new command only after an earlier command to Lym in the same
    // sentence: "em chào mẹ đi rồi chào bố anh nhé" yes, "anh ăn cơm rồi nói chuyện với mẹ" no.
    // The same rule keeps "thôi được rồi, em chào mẹ đi" one segment.
    const firstCmd = out.length ? out[0].i : -1;
    const afterLink = firstCmd >= 0 && i > 0 && isAny(toks[i - 1], LINKS);
    const atStart = i === start || afterLink;
    let seg = 0;
    if (firstCmd >= 0) {
      for (let x = i - 1; x > firstCmd; x--) if (isAny(toks[x], LINKS)) { seg = x + 1; break; }
    }
    if (emSubject || atStart) out.push({ i, verb: v.word, len: v.len, emSubject, seg });
  }
  return out;
}

function detectInvite(sent) {
  const { toks } = sent;
  for (let i = 0; i < toks.length; i++) {
    if (is(toks[i], 'xưng')) {
      let k = i + 1;
      if (is(toks[k], 'là')) k++;
      if (is(toks[k], 'con')) return 'con';
    }
    if (!is(toks[i], 'gọi')) continue;
    if (i > 0 && (isAny(toks[i - 1], ['anh', 'để']))) continue;
    // "gọi (bác) là mẹ"
    let k = i + 1;
    const self = matchAt(toks, k, ELDER) || (isAny(toks[k], ['tôi', 'mình']) ? { len: 1 } : null);
    if (self && is(toks[k + self.len], 'là')) k += self.len;
    if (is(toks[k], 'là')) {
      const p = matchAt(toks, k + 1, PARENT);
      if (p) return p.word;
    }
    // "gọi mẹ đi con", "cứ gọi mẹ"
    const p = matchAt(toks, i + 1, PARENT);
    if (p) {
      const next = toks[i + 1 + p.len];
      const cu = i > 0 && is(toks[i - 1], 'cứ');
      if (cu && next === undefined) return p.word;
      if (isAny(next, ['đi', 'nhé', 'nha', 'nhá', 'thôi', 'luôn', 'được', 'cũng', 'là', 'cho'])) return p.word;
    }
  }
  return null;
}

function detectFarewell(sent) {
  const { toks } = sent;
  // "tạm biệt cháu/con/chị": the guest says goodbye to Lym.
  const tb = findPhrase(toks, phrases(['tạm biệt']));
  if (tb && isAny(toks[tb.i + 2], ['cháu', 'con', 'chị'])) return { kinWord: null };
  // "<self> đi/về <particle>" at clause start (or after "chào cháu"): the particle
  // keeps out "mẹ anh đi rồi"; the position keeps out "em chào bác đi nhé".
  const start = skipFillers(toks);
  for (let i = 0; i < toks.length; i++) {
    if (i !== start && !(i > 0 && isAny(toks[i - 1], ['cháu', 'con']))) continue;
    const self = matchAt(toks, i, phrases([...ELDER_WORDS, 'chị']));
    if (!self) continue;
    let k = i + self.len;
    if (isAny(toks[k], ['phải', 'xin', 'cũng'])) k++;
    if (!isAny(toks[k], ['đi', 'về', 'phép'])) continue;
    k++;
    if (isAny(toks[k], ['về', 'làm', 'ngủ', 'chợ', 'đây', 'nhé', 'nha', 'nhá', 'nhe', 'đã', 'trước', 'luôn'])
      && (isAny(toks[k], ['đây', 'nhé', 'nha', 'nhá', 'nhe', 'đã', 'trước', 'luôn'])
        || isAny(toks[k + 1], ['đây', 'nhé', 'nha', 'nhá', 'nhe', 'đã', 'trước', 'luôn']))) {
      return { kinWord: self.word };
    }
  }
  return null;
}

// "đưa/trả (lại) máy|điện thoại (lại) (cho X)": back to the owner is a handback,
// to anyone else (kin word, alias, capitalized name) is a switch.
// What may follow an object-less "chào" (never em/lym: "chào em" is the owner greeting Lym).
const GREET_TAIL = ['đi', 'nhé', 'nha', 'nhá', 'nhe', 'đã', 'luôn', 'nào', 'thôi', 'rồi', 'lại', 'ạ', 'một', 'câu', 'cái'];
const PHONE_PARTICLES = ['đi', 'nhé', 'nha', 'nhá', 'nhe', 'đây', 'đã', 'luôn', 'nào', 'thôi', 'em', 'lym', 'rồi', 'lại'];
function detectPhone(sent, ctx) {
  const { toks } = sent;
  const guest = soleGuest(ctx.presentIds);
  for (let i = 0; i < toks.length; i++) {
    if (!isAny(toks[i], ['đưa', 'trả'])) continue;
    let k = i + 1;
    if (is(toks[k], 'lại')) k++;
    const dev = matchAt(toks, k, phrases(['máy', 'điện thoại']));
    if (!dev) continue;
    k += dev.len;
    if (is(toks[k], 'lại')) k++;
    if (!is(toks[k], 'cho')) {
      // No recipient: "trả máy đi", "đưa máy đây" mean back to the owner.
      if (toks.slice(k).every((t) => isAny(t, PHONE_PARTICLES))) return result('handback', guest);
      continue;
    }
    k++;
    if (is(toks[k], 'anh') && !isCapitalized(sent.orig[k + 1]) && !aliasAt(sent, k, ctx.resolve)) {
      return result('handback', guest);
    }
    const t = targetAt(sent, k, ctx.resolve, false);
    if (t) return result('switch', t.personId, t.kinWord, t.personId ? 'high' : 'low');
  }
  return null;
}

// "mẹ cúp máy rồi", "mẹ anh về rồi": { i, end, kinWord } with `end` the index after the
// clause (what follows may hold a command of its own), or null.
function leftClause(sent) {
  const { toks } = sent;
  for (let i = 0; i < toks.length; i++) {
    const kin = kinAt(toks, i);
    if (!kin) continue;
    let k = i + kin.len;
    const poss = is(toks[k], 'anh');
    if (poss) k++;
    const hung = matchAt(toks, k, phrases(['cúp máy', 'tắt máy', 'dập máy']));
    if (hung) {
      let end = k + hung.len;
      if (is(toks[end], 'rồi')) end++;
      return { i, end, kinWord: kin.word };
    }
    const go = poss && matchAt(toks, k, phrases(['ra ngoài', 'đi ra', 'đi', 'về']));
    if (go && is(toks[k + go.len], 'rồi')) return { i, end: k + go.len + 1, kinWord: kin.word };
  }
  return null;
}

function detectHandback(sent, ctx) {
  const { toks } = sent;
  const n = toks.length;
  const guest = soleGuest(ctx.presentIds);

  // "em nói chuyện với anh đi", "quay lại với anh"
  for (let i = 0; i < n; i++) {
    const m = matchAt(toks, i, phrases(['nói chuyện', 'trò chuyện', 'quay lại', 'quay về', 'nói tiếp']));
    if (!m) continue;
    let k = i + m.len;
    if (isAny(toks[k], ['tiếp', 'lại'])) k++;
    if (!is(toks[k], 'với') || !is(toks[k + 1], 'anh')) continue;
    // "với anh Hùng" is someone else.
    if (isCapitalized(sent.orig[k + 2]) || aliasAt(sent, k + 1, ctx.resolve)) continue;
    const rest = toks.slice(k + 2);
    if (rest.every((t) => isAny(t, ['đi', 'nhé', 'nha', 'nhá', 'thôi', 'tiếp', 'nào', 'chứ', 'em', 'lym', 'đã', 'nhe', 'nữa', 'lại']))) {
      return result('handback', guest);
    }
  }
  // "trả máy cho anh", "đưa máy lại cho anh" (a phone handed to someone else is detectPhone's switch)
  const phone = detectPhone(sent, ctx);
  if (phone && phone.type === 'handback') return phone;
  if (findPhrase(toks, phrases(['cầm lại máy', 'trả lại cho anh', 'chỉ còn anh', 'còn mỗi anh', 'còn mình anh']))) {
    return result('handback', guest);
  }
  // "xong rồi em" as a whole short sentence.
  const s = skipFillers(toks);
  if (n <= 6) {
    let k = s;
    if (is(toks[k], 'nói')) k++;
    if (is(toks[k], 'xong')) {
      const rest = toks.slice(k + 1);
      if (rest.every((t) => isAny(t, ['rồi', 'em', 'nhé', 'nha', 'đó', 'nè', 'ạ', 'thôi', 'đấy', 'lym', 'chưa']))) {
        return result('handback', guest);
      }
    }
  }
  // "mẹ cúp máy rồi", "mẹ anh về rồi"
  const left = leftClause(sent);
  if (left) return result('handback', aliasAt(sent, left.i, ctx.resolve) || guest, left.kinWord);
  // "em chào tạm biệt bác đi", "tạm biệt mẹ đi em"
  const tb = findPhrase(toks, phrases(['tạm biệt']));
  if (tb) {
    const t = targetAt(sent, tb.i + 2, ctx.resolve, false);
    const emBefore = toks.slice(0, tb.i).some((w) => w === 'em' || w === 'lym');
    if (t || emBefore) {
      return result('handback', (t && t.personId) || guest, t && t.kinWord);
    }
  }
  return null;
}

// The person named closest to position i, anywhere in the sentence.
function nearestPerson(sent, ctx, i) {
  let best = null;
  for (let j = 0; j < sent.toks.length; j++) {
    if (j === i) continue;
    const kin = kinAt(sent.toks, j);
    const id = aliasAt(sent, j, ctx.resolve);
    if (!kin && !id) continue;
    const d = Math.abs(j - i);
    if (!best || d < best.d) best = { d, personId: id || null, kinWord: kin ? kin.word : null };
  }
  return best ? { personId: best.personId, kinWord: best.kinWord } : null;
}

// Every switch (or goodbye-handback) the sentence holds, in order: the caller picks.
function detectSwitch(sent, ctx) {
  const { toks } = sent;
  const cmds = commandVerbs(sent);
  const out = [];
  // Narration without "em" as the subject is never a switch (design 9.3).
  if (hasMarker(toks) && !cmds.some((c) => c.emSubject)) return out;

  // "đưa máy cho mẹ nói chuyện với em nhé"
  const phone = detectPhone(sent, ctx);
  if (phone && phone.type === 'switch') out.push(phone);

  // A/B: "em chào mẹ anh đi", "nói với bố vài câu đi em"
  for (const c of cmds) {
    let k = c.i + c.len;
    const withVerb = VERB_WITH_SET.has(c.verb);
    if (withVerb) {
      let found = -1;
      for (let g = 0; g <= 3 && k + g < toks.length; g++) {
        if (isAny(toks[k + g], ['với', 'cho'])) { found = k + g; break; }
      }
      if (found < 0) continue;
      k = found + 1;
    } else if (is(toks[k], 'với')) {
      k++;
    }
    if (c.verb === 'chào' && matchAt(toks, k, DAY_TIMES)) k += 2;
    let t = targetAt(sent, k, ctx.resolve, withVerb || UNKNOWN_OBJ_OK.has(c.verb));
    let weak = false;
    // "có mẹ anh ở đây, em chào đi": a greeting with no object greets the nearest person
    // named in the sentence. "chào em", "chào Lym", "em chào đi" alone name nobody: no switch.
    if (!t && (c.verb === 'chào' || c.verb === 'chào hỏi')
      && toks.slice(k).every((w) => isAny(w, GREET_TAIL))) {
      t = nearestPerson(sent, ctx, c.i);
      weak = true;
    }
    if (!t) continue;
    const isChao = c.verb === 'chào' || c.verb === 'chào hỏi';
    const sure = toks.slice(c.seg, c.i).some((w) => is(w, 'thôi'));
    const isGoodbye = isChao
      && (sure || (t.personId && Array.isArray(ctx.presentIds) && ctx.presentIds.includes(t.personId)));
    if (isGoodbye) {
      out.push(result('handback', t.personId || soleGuest(ctx.presentIds), t.kinWord, sure ? 'high' : 'low'));
      continue;
    }
    out.push(result('switch', t.personId, t.kinWord, t.personId && !weak ? 'high' : 'low'));
  }
  if (out.length) return out;

  // "em hát cho mẹ anh nghe đi", "đọc thơ cho bố nghe nhé em": Lym performs for someone (F5).
  // Lym must be named ("em"/"Lym") and the owner must not be the subject ("anh hát cho mẹ nghe").
  const s0 = skipFillers(toks);
  const lymNamed = toks.some((w, j) => (w === 'em' || w === 'lym') && !isAny(toks[j + 1], EM_KIN_TAIL));
  if (lymNamed && toks[s0] !== 'anh') {
    for (let i = 1; i < toks.length; i++) {
      if (!is(toks[i], 'cho')) continue;
      const t = targetAt(sent, i + 1, ctx.resolve, false);
      if (!t) continue;
      const span = aliasSpan(sent, i + 1, ctx.resolve);
      const kin = kinAt(toks, i + 1);
      let k = i + 1 + Math.max(span ? span.len : 1, kin ? kin.len : 1);
      if (is(toks[k], 'anh')) k++;
      if (is(toks[k], 'nghe')) return [result('switch', t.personId, t.kinWord, 'low')];
    }
  }

  // D: introduction anywhere: "đây là mẹ anh", "giới thiệu với em, đây là bạn anh"
  const intro = findPhrase(toks, phrases(['đây là', 'này là', 'giới thiệu với em', 'giới thiệu em với']));
  if (intro) {
    let k = intro.i + intro.len;
    if (matchAt(toks, k, phrases(['đây là']))) k += 2;
    const t = targetAt(sent, k, ctx.resolve, false);
    if (t) return [result('switch', t.personId, t.kinWord, t.personId ? 'high' : 'low')];
  }

  // C: the guest wants Lym: "mẹ anh muốn nói chuyện với em", "Ngân hỏi em"
  const s = skipFillers(toks);
  const subj = targetAt(sent, s, ctx.resolve, false);
  if (subj) {
    const kin = kinAt(toks, s);
    const span = aliasSpan(sent, s, ctx.resolve);
    let k = s + Math.max(kin ? kin.len : 1, span ? span.len : 1);
    // Skip the rest of a capitalized name, then a possessive.
    while (k < toks.length && k < s + 3 && isCapitalized(sent.orig[k])) k++;
    if (is(toks[k], 'của') && is(toks[k + 1], 'anh')) k += 2;
    else if (isAny(toks[k], ['anh', 'nhà'])) k++;
    // Presence: "mẹ anh đây", "mẹ anh đang ở đây", "bố anh đến rồi"
    const rest = toks.slice(k);
    const tail = ['này', 'nè', 'em', 'nhé', 'đó', 'đấy', 'đây', 'kìa', 'lym', 'rồi', 'ạ'];
    const onlyTail = (from) => rest.slice(from).every((w) => isAny(w, tail));
    const ing = is(rest[0], 'đang') ? 1 : 0;
    // Presence: "mẹ anh đây", "mẹ anh này em", "mẹ anh đang ở đây", "bố anh đến rồi", "mẹ anh đang nghe đấy"
    const presence = (rest.length >= 1 && isAny(rest[0], ['đây', 'này', 'nè']) && onlyTail(1))
      || !!matchAt(rest, ing, phrases(['ở đây', 'ngồi đây', 'ngồi cạnh', 'ngồi bên', 'đứng đây', 'đứng cạnh']))
      || (isAny(rest[0], ['đến', 'tới', 'sang']) && isAny(rest[1], ['rồi', 'chơi', 'nè', 'này']));
    if (presence) return [result('switch', subj.personId, subj.kinWord, subj.personId ? 'high' : 'low')];
    // "mẹ anh đang nghe đấy": she may be listening, but that is weaker than being here.
    if (is(rest[ing], 'nghe') && onlyTail(ing + 1)) return [result('switch', subj.personId, subj.kinWord, 'low')];
    for (let g = 0; g <= 3 && k + g < toks.length; g++) {
      const at = k + g;
      const v = matchAt(toks, at, [...VERBS, ...GUEST_VERBS]);
      if (!v) {
        if (isAny(toks[at], ['muốn', 'cần', 'xin', 'đòi', 'đang', 'có', 'chuyện', 'rất', 'cũng', 'lại', 'thích', 'nè', 'này', 'đây'])) continue;
        break;
      }
      let e = at + v.len;
      if (is(toks[e], 'chuyện')) e++;
      if (is(toks[e], 'với')) e++;
      if ((toks[e] === 'em' || toks[e] === 'lym') && !isAny(toks[e + 1], EM_KIN_TAIL)) {
        // Verbs only a guest path knows ("nghe em", "xem mặt em") are weaker evidence.
        const guestOnly = !matchAt(toks, at, VERBS);
        return [result('switch', subj.personId, subj.kinWord, subj.personId && !guestOnly ? 'high' : 'low')];
      }
      break;
    }
  }
  return out;
}

const PRIORITY = ['invite', 'farewell', 'handback', 'switch'];

/**
 * What does this sentence ask about who Lym is talking to?
 * @returns {{type:'switch'|'handback'|'invite'|'farewell'|'none', personId:string|null,
 *            kinWord:string|null, confidence:'high'|'low'}}
 */
function detectAddresseeIntent(text, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const ctx = {
    resolve: makeResolver(text, o.resolveAlias),
    presentIds: Array.isArray(o.presentIds) ? o.presentIds : []
  };
  const found = [];
  for (const sent of sentences(text)) {
    const narration = hasMarker(sent.toks) && !commandVerbs(sent).some((c) => c.emSubject);
    const inv = narration ? null : detectInvite(sent);
    if (inv) found.push(result('invite', soleGuest(ctx.presentIds), inv));
    const fw = detectFarewell(sent);
    if (fw) found.push(result('farewell', soleGuest(ctx.presentIds), fw.kinWord));
    const hb = fw ? null : detectHandback(sent, ctx);
    if (hb) found.push(hb);
    found.push(...detectSwitch(sent, ctx));
    // "mẹ anh về rồi nói chuyện với bố anh": the words after the leaving clause
    // are a command of their own.
    const left = leftClause(sent);
    if (left && left.end < sent.toks.length) {
      found.push(...detectSwitch({ orig: sent.orig.slice(left.end), toks: sent.toks.slice(left.end) }, ctx));
    }
  }
  if (!found.length) return NONE();
  // A switch to someone other than the one leaving wins ("mẹ cúp máy rồi, em chào bố anh đi"):
  // missing it would leave Lym talking to a new guest as if nobody new were there.
  // Nobody on the line cannot leave: "mẹ anh về rồi" then means she just came home (F3).
  const onLine = (r) => ctx.presentIds.length > 0 && (!r.personId || ctx.presentIds.includes(r.personId));
  const leaving = found.filter((r) => (r.type === 'handback' || r.type === 'farewell') && onLine(r));
  const isLeaving = (r) => leaving.some((l) => (r.personId && l.personId === r.personId)
    || (!r.personId && r.kinWord && l.kinWord === r.kinWord));
  const switches = found.filter((r) => r.type === 'switch' && !isLeaving(r));
  if (switches.length) return switches[switches.length - 1];
  const rest = found.filter((r) => r.type !== 'switch' || leaving.length === 0);
  const pool = rest.length ? rest : found;
  pool.sort((a, b) => PRIORITY.indexOf(a.type) - PRIORITY.indexOf(b.type));
  return pool[0];
}

// ---- who is speaking (design 20.1) ----

// Tokens after "cháu"/"con"/an elder word that make it a mention, not Lym or the speaker.
const MENTION_NEXT = ['anh', 'em', 'của', 'ấy', 'nhà', 'gái', 'trai', 'họ', 'nội', 'ngoại', 'tôi',
  'mình', 'nó', 'kia', 'đó', 'đấy', 'ta'];
const CON_START_VERBS = ['ăn', 'đi', 'về', 'có', 'đang', 'làm', 'học', 'ở', 'nói', 'nghe', 'ngủ', 'xem',
  'thấy', 'nhớ', 'biết', 'muốn', 'cứ', 'phải', 'đừng', 'gọi', 'chào', 'cũng', 'khỏe', 'thì', 'là',
  'hỏi', 'uống', 'ra', 'vào', 'lại', 'mới'];

// "anh" followed by these is someone calling the owner, not the owner speaking.
const ANH_VOCATIVE_NEXT = ['ơi', 'hai', 'ba', 'cả', 'ạ', 'à', 'a', 'nhé', 'nha', 'nhá', 'nhỉ', 'hả', 'với'];
// "anh" followed by these is a mention of someone ("anh ấy", "anh nó", "anh trai").
const ANH_MENTION_NEXT = ['ấy', 'ta', 'kia', 'đó', 'đấy', 'nó', 'trai', 'họ', 'rể', 'em', 'của', 'chị'];
// Predicates that make a bare "anh …" clearly the owner speaking ("anh về rồi", "anh đây").
const ANH_SELF_PRED = ['đây', 'về', 'đi', 'đói', 'mệt', 'buồn', 'vui', 'nhớ', 'yêu', 'thương', 'hỏi',
  'muốn', 'cần', 'đang', 'vừa', 'mới', 'sẽ', 'đã', 'ăn', 'ngủ', 'làm', 'thấy', 'biết', 'nghĩ',
  'kể', 'nói', 'bảo', 'quay', 'xong', 'ổn', 'thích', 'chán', 'buồn', 'lại', 'cũng', 'còn', 'phải'];

// An elder word at clause start is the speaker's own word only when a talk-to-you verb
// follows ("bác hỏi cái này nhé", "bác nhờ cháu…"). Anything else may be the owner telling
// about someone ("bố đi làm rồi", "bác sĩ bảo anh…", "cô đơn quá"): not sure enough
// to lock a solo chat (final review C1).
const ELDER_SPEECH_PRED = ['hỏi', 'nhờ', 'xin', 'chào', 'cảm', 'cám', 'mời', 'chúc', 'đây'];
const ELDER_WANT_PRED = ['hỏi', 'nhờ', 'nói', 'gặp', 'nghe', 'xem', 'chào'];
const ELDER_SOFT = ['cũng', 'có', 'phải', 'đang', 'lại'];

function elderSpeaksHere(toks, k) {
  let j = k;
  while (isAny(toks[j], ELDER_SOFT) && j < k + 2) j++;
  if (is(toks[j], 'muốn')) return isAny(toks[j + 1], ELDER_WANT_PRED);
  return isAny(toks[j], ELDER_SPEECH_PRED);
}

// Third-person mentions of the owner ("thằng Minh nó…", "anh ấy", "nó"): whoever says
// them is not the owner (final review C2).
const NAME_TITLES = ['thằng', 'anh', 'cậu', 'chú', 'bác', 'cu', 'con', 'cái', 'em', 'ông'];
function mentionsOwnerThirdPerson(sent, ownerWord) {
  const { toks, orig } = sent;
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (ownerWord && is(tok, ownerWord)
      && (isCapitalized(orig[i]) || (i > 0 && isAny(toks[i - 1], NAME_TITLES)))) return true;
    if (is(tok, 'thằng') && toks[i + 1] !== undefined && !isAny(toks[i + 1], NOT_PERSON)) return true;
    if (tok === 'anh' && is(toks[i + 1], 'ấy')) return true;
    // "anh nó", "mẹ nó" is someone's relative, not the owner.
    if (is(tok, 'nó') && !(i > 0 && (kinAt(toks, i - 1) || isAny(toks[i - 1], TITLES.concat(['con']))))) return true;
  }
  return false;
}

function lymCalledChau(toks, i) {
  return is(toks[i], 'cháu') && !isAny(toks[i + 1], MENTION_NEXT);
}

function lymCalledCon(toks, i) {
  if (!is(toks[i], 'con') || isAny(toks[i + 1], MENTION_NEXT)) return false;
  if (i === toks.length - 1) return true;
  if (isAny(toks[i + 1], ['ơi', 'à', 'ạ', 'nhé', 'nha', 'nhá'])) return true;
  if (i > 0 && isAny(toks[i - 1], PARTICLES.concat(['rồi']))) return true;
  return i === skipFillers(toks) && isAny(toks[i + 1], CON_START_VERBS);
}

function lymCalledChi(sent, i) {
  const { toks, orig } = sent;
  if (!is(toks[i], 'chị')) return false;
  if (is(toks[i + 1], 'lym') || is(toks[i + 1], 'ơi')) return true;
  if (isCapitalized(orig[i + 1]) || isAny(toks[i + 1], MENTION_NEXT.concat(['dâu']))) return false;
  return i === toks.length - 1 || (i > 0 && isAny(toks[i - 1], PARTICLES));
}

function isElderPerson(p) {
  const other = p && p.address && p.address.other;
  return p.frame === 'elder' || (typeof other === 'string' && ELDER_WORDS.includes(other));
}

// Does the speaker's self word ("bác", "mẹ") name this person?
function answersTo(p, tok) {
  const words = [];
  if (p.address && typeof p.address.other === 'string') words.push(p.address.other);
  for (const a of [...(Array.isArray(p.aliases) ? p.aliases : []), p.displayName]) {
    if (typeof a === 'string' && a.trim()) words.push(a.trim().toLowerCase().split(/\s+/)[0]);
  }
  return words.some((w) => is(tok, w.normalize('NFC')));
}

function pickBy(people, pred) {
  const m = people.filter(pred);
  return m.length === 1 ? m[0].id : 'guest';
}

/**
 * Guess the speaker from how they address themselves and Lym.
 * @param {object} opts { present: Person[], ownerName?: string }
 * @returns {{who:'owner'|string|'guest'|'unknown', by:'pronoun'|'turn'|'none', confidence:'high'|'low'}}
 * 'turn' is never produced here: turn-based defaults belong to the caller.
 * confidence 'high' for a guest means Lym is called cháu/con/chị, or an elder speaks of
 * themself to the listener with no owner signal; a solo chat locks only on 'high' (C1).
 */
function guessSpeaker(text, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const people = (Array.isArray(o.present) ? o.present : []).filter((p) => p && typeof p === 'object' && p.id);
  const ownerWords = String(o.ownerName || '').normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const ownerWord = ownerWords.length ? ownerWords[ownerWords.length - 1] : '';
  let elderRef = false;
  let elderSelf = null;
  let elderSelfSure = false;
  let anyAnh = false;
  let thirdOwner = false;
  let youngerRef = false;
  let emSelfStart = false;
  let chiMention = false;
  let chiSelf = false;
  let anhAddressed = false;
  let anhPossessive = false;
  let anhSubject = false;
  let anhStrong = false;
  let anhObject = false;
  let politeOrRequest = false;
  let emRef = false;
  let emVocative = false;

  for (const sent of sentences(text)) {
    const { toks, orig } = sent;
    const start = skipFillers(toks);
    for (let i = 0; i < toks.length; i++) {
      if (lymCalledChau(toks, i) || lymCalledCon(toks, i)) elderRef = true;
      if (lymCalledChi(sent, i)) youngerRef = true;
      const tok = toks[i];
      if (is(tok, 'chị') && !isCapitalized(orig[i + 1]) && !isAny(toks[i + 1], ['anh', 'của', 'gái', 'họ', 'dâu', 'ấy'])) {
        chiMention = true;
      }
      if (tok === 'anh') {
        anyAnh = true;
        // Someone calls the owner "anh": "anh ơi", "anh hai ơi", "em chào anh ạ", "… với anh".
        if (isAny(toks[i + 1], ANH_VOCATIVE_NEXT)) anhAddressed = true;
        // "mẹ anh", "cháu anh": the speaker names his own family, so he is "anh".
        else if (i > 0 && kinAt(toks, i - 1) && !isCapitalized(orig[i + 1])) anhPossessive = true;
        else if (i === toks.length - 1 && i > 0) anhAddressed = true;
        else if (i === start && !isCapitalized(orig[i + 1]) && !isAny(toks[i + 1], ANH_MENTION_NEXT)) {
          anhSubject = true;
          if (isAny(toks[i + 1], ANH_SELF_PRED)) anhStrong = true;
        } else if (i > 0 && !isCapitalized(orig[i + 1]) && !isAny(toks[i + 1], ANH_MENTION_NEXT)
          && toks.slice(0, i).some((w, j) => w === 'em' && !is(toks[j + 1], 'ơi'))) {
          // "em hỏi anh cái này": "anh" after the speaker's own "em" is the person spoken to
          // ("em ơi, nãy anh kể…" calls Lym: that "em" is not the speaker).
          anhObject = true;
        }
      }
      if (tok === 'ạ' || (tok === 'với' && i === toks.length - 1)) politeOrRequest = true;
      if (tok === 'em' && !isAny(toks[i + 1], EM_KIN_TAIL)) {
        emRef = true;
        if (is(toks[i + 1], 'ơi')) emVocative = true;
      }
    }
    // Self-reference at the start of the clause (vocatives "X ơi" already skipped).
    const self = matchAt(toks, start, ELDER);
    if (self && toks[start + self.len] !== undefined && !isAny(toks[start + self.len], MENTION_NEXT.concat(['ơi']))) {
      const tok = toks[start];
      // "co", "di", "ba"... typed without marks need Lym called cháu/con to count.
      if (!(AMBIGUOUS_PLAIN.has(tok) && !hasMarks(tok))) elderSelf = elderSelf || tok;
      else elderSelf = elderSelf || `?${tok}`;
      // A parent word alone is how the owner tells about his parents ("mẹ hỏi bao giờ
      // cưới"): a parent talking to Lym calls her "con", which elderRef catches.
      if (!matchAt(toks, start, PARENT) && elderSpeaksHere(toks, start + self.len)) elderSelfSure = true;
    }
    if (mentionsOwnerThirdPerson(sent, ownerWord)) thirdOwner = true;
    if (toks[start] === 'em' && !isAny(toks[start + 1], EM_KIN_TAIL)) emSelfStart = true;
    if (is(toks[start], 'chị') && toks[start + 1] !== undefined && !is(toks[start + 1], 'lym')
      && !is(toks[start + 1], 'ơi') && !isCapitalized(orig[start + 1])
      && !isAny(toks[start + 1], MENTION_NEXT.concat(['dâu']))) {
      chiSelf = true;
    }
  }

  if (elderSelf && elderSelf.startsWith('?') && !elderRef) elderSelf = null;
  if (elderSelf && elderSelf.startsWith('?')) elderSelf = elderSelf.slice(1);
  const out = (who, by, confidence) => ({ who, by, confidence });
  if (elderRef || elderSelf) {
    const elders = people.filter(isElderPerson);
    let who;
    if (elderSelf) who = pickBy(elders, (p) => answersTo(p, elderSelf));
    else who = elders.length === 1 ? elders[0].id : 'guest';
    // Without Lym called cháu/con, an elder word is sure only when the elder talks
    // to the listener and nothing in the line sounds like the owner (anh / em).
    const sure = elderRef || (elderSelfSure && !anyAnh && !emRef);
    return out(who, 'pronoun', sure ? 'high' : 'low');
  }
  // The owner never calls Lym "chị" nor himself "chị": a sibling "em hỏi chị…" with no
  // "anh" in the line, or an older sister "em ơi chị đói quá" with no owner self-reference,
  // is sure enough to lock a solo chat.
  if (youngerRef || (emSelfStart && chiMention)) {
    return out(pickBy(people, (p) => p.address && p.address.other === 'em'), 'pronoun', youngerRef || !anyAnh ? 'high' : 'low');
  }
  if (chiSelf && emRef) {
    const ownerSelf = anhSubject || anhPossessive || anhStrong;
    return out(pickBy(people, (p) => p.address && p.address.other === 'chị'), 'pronoun', ownerSelf ? 'low' : 'high');
  }
  // The owner is "anh" only when the speaker clearly says it of himself (design 20.1);
  // a sentence that calls someone "anh" comes from someone else (opening private
  // memory on a wrong "owner" guess is the dangerous mistake).
  const someoneCallsAnh = anhAddressed || anhObject || (politeOrRequest && (anhSubject || anhPossessive));
  if (someoneCallsAnh) {
    const young = people.filter((p) => p.address && p.address.other === 'em');
    // Exactly one listed person calls him "anh": that person is sure enough to lock.
    return young.length === 1 ? out(young[0].id, 'pronoun', 'high') : out('unknown', 'none', 'low');
  }
  // Talking about the owner in the third person: someone else is speaking.
  if (thirdOwner) return out('guest', 'pronoun', 'low');
  if (((anhPossessive || anhSubject) && emRef) || anhStrong || emVocative) return out('owner', 'pronoun', 'high');
  return out('unknown', 'none', 'low');
}

/** Someone present whom Lym also calls "anh" (they could pass for the owner, design 20.1). */
function ownerLikePresent(present) {
  return Array.isArray(present)
    && present.some((p) => p && p.address && p.address.other === 'anh');
}

module.exports = { detectAddresseeIntent, guessSpeaker, ownerLikePresent };
