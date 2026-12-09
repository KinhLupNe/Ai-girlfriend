// Post-generation check for a turn with a guest (design 10.4, Duyen PR1–PR4).
// Pure: no IO, never throws. checkReply returns error codes, fixNote builds the
// retry note (codes and the right address pair only, never blocked content),
// safeReply gives the frame's canned safe line.
// All word rules work on whole words, never raw substrings.

const { frameOf, fillFrameText } = require('./relationFrames.cjs');
const { TOI_BAN, countSentences, stripTags } = require('./personaEval.cjs');
const { tokenizeVietnamese } = require('./contextAssembler.cjs');

const CODES = [
  'self_wrong',
  'other_wrong',
  'pair_mismatch',
  'toi_ban',
  'no_particle',
  'too_long',
  'intimate',
  'banned_word',
  'no_ai_intro',
  'leak_suspect'
];

const MAX_WORDS = 45;
const LEAK_MIN_TOKENS = 2;

// Address table 20.2, used when the caller passes no usable address.
const DEFAULT_ADDRESS = {
  partner: { self: 'em', other: 'anh' },
  elder: { self: 'cháu', other: 'bác' },
  senior: { self: 'em', other: 'anh' },
  younger: { self: 'chị', other: 'em' },
  friend: { self: 'em', other: 'anh' },
  stranger: { self: 'em', other: 'anh' }
};

// Particles skipped when looking for the first word of a sentence ("Dạ, em…").
const LEAD_PARTICLES = new Set(['dạ', 'vâng', 'thưa', 'ơ', 'ồ', 'à', 'ừ', 'ừm', 'ôi', 'ui', 'chà', 'hì', 'hihi', 'hehe', 'ạ']);

// Verbs and adverbs that mark the word before them as the speaker ("em nghĩ").
const SELF_VERBS = new Set([
  'cũng', 'nghĩ', 'thấy', 'là', 'xin', 'chào', 'có', 'không', 'chưa', 'đã', 'đang', 'sẽ', 'vẫn',
  'rất', 'muốn', 'biết', 'nhớ', 'hiểu', 'cảm', 'cám', 'thích', 'mong', 'hy', 'hi', 'nói', 'hỏi',
  'nghe', 'đi', 'về', 'ở', 'làm', 'sợ', 'vui', 'buồn', 'mời', 'chúc', 'được', 'phải', 'cần',
  'định', 'tính', 'hơi', 'chỉ', 'thì', 'mới', 'vừa', 'còn', 'luôn', 'hay', 'xem', 'kể', 'giúp',
  'hứa', 'tin', 'đoán', 'thương', 'yêu', 'ngại', 'nhận', 'chắc'
]);

// "em" that is someone else: "em gái", "em ấy", "anh em", "các em"…
const EM_NEXT_EXCEPT = new Set(['gái', 'trai', 'ấy', 'bé', 'út', 'họ', 'rể', 'dâu', 'ruột', 'nó', 'kia', 'đó']);
const EM_PREV_EXCEPT = new Set(['anh', 'chị', 'các', 'mấy', 'những', 'hai', 'ba', 'bọn', 'đàn', 'lũ']);
// "em" right after these is still the speaker ("bác cho em hỏi", "của em").
const SELF_PREPS = new Set(['của', 'cho', 'với', 'giúp', 'hộ', 'bảo', 'khen']);
// "mình" that is not "I": "tự mình", "của mình", "chính mình", "mình nó".
const MINH_PREV_EXCEPT = new Set(['tự', 'của', 'chính', 'một', 'cả', 'thân', 'đau']);
const MINH_NEXT_EXCEPT = new Set(['nó', 'ấy', 'mẩy']);
const TOI_NEXT_EXCEPT = new Set(['tớ', 'luyện']);
// "mẹ/bố" followed by these refers to someone, not to the listener.
const PARENT_NEXT_REF = new Set([
  'anh', 'em', 'chị', 'của', 'ấy', 'nó', 'cháu', 'bác', 'mình', 'tôi', 'con', 'chồng', 'vợ',
  'ruột', 'đẻ', 'nuôi', 'kế', 'người', 'bạn', 'cô', 'chú', 'dì', 'cậu'
]);
const PARENT_WORDS = new Set(['mẹ', 'bố']);

// other_wrong (PR1): "anh" used as a vocative to a listener who is not "anh".
const OTHER_ANH_NEXT = new Set(['ơi', 'à', 'nhé', 'yêu']);

// Intimate phrases (design 10.4); a phrase ending in "anh" is skipped when a
// name or "ấy/nhà" follows ("nhớ anh Minh" is talk about him, not to him).
const INTIMATE = [
  'anh yêu', 'em yêu', 'yêu anh', 'thương anh', 'nhớ anh', 'hôn anh', 'ôm anh', 'nụ hôn',
  'hôn em', 'ôm em', 'chồng ơi', 'chồng yêu', 'chồng à', 'chồng em', 'vợ ơi', 'vợ yêu',
  'ông xã', 'bà xã', 'cục cưng', 'bé yêu', 'người yêu ơi', 'honey', 'baby', 'anh iu',
  'muốn ôm', 'muốn hôn', 'vợ chồng mình'
].map((p) => p.split(' '));
const HON_PREV_EXCEPT = new Set(['kết', 'đính', 'ly', 'cầu', 'tân', 'hứa', 'vị', 'thành', 'tái', 'hoàng']);
const HON_NEXT_EXCEPT = new Set(['nhân', 'lễ', 'thú', 'phu', 'thê', 'ước', 'sự', 'mê']);
const ANH_TAIL_EXCEPT = new Set(['ấy', 'nhà']);

const PARTICLES = new Set(['dạ', 'ạ', 'vâng']);

// "bạn" as a noun ("bạn của anh Minh", "bạn ấy"): masked before TOI_BAN.
const BAN_NOUN = /(?<![\p{L}])(bạn)(?=\s+(?:của|anh|chị|em|cháu|thân|học|cũ|ấy|đó|nó|đời)(?![\p{L}]))/giu;

// Extra function words for leak detection, in tokenizeVietnamese form
// (no diacritics). tokenizeVietnamese already drops its own STOPWORDS.
const LEAK_STOPWORDS = new Set([
  'ay', 'dang', 'da', 'se', 'rat', 'oi', 'vang', 'chi', 'bac', 'chau', 'ong', 'ba', 'toi', 'minh',
  'ban', 'lam', 'qua', 'nua', 'cung', 'van', 'nao', 'gi', 'sao', 'vay', 'do', 'khi', 'nhu', 've',
  'ra', 'vao', 'hay', 'hon', 'nhat', 'moi', 'chua', 'bi', 'nen', 'neu', 'vi', 'de', 'tai', 'sau',
  'truoc', 'trong', 'ngoai', 'nhieu', 'it', 'het', 'ca', 'thoi', 'luon', 'nhi', 'dau', 'con'
]);

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : typeof v === 'number' ? String(v) : '');
const lower = (s) => s.normalize('NFC').toLowerCase();

// Sentences of words; each word keeps its original form (for names) and lower case.
function sentencesOf(text) {
  return text
    .normalize('NFC')
    .split(/[.!?…\n]+/)
    .map((s) => (s.match(/[\p{L}\p{N}]+/gu) || []).map((w) => ({ raw: w, w: lower(w) })))
    .filter((ws) => ws.length > 0);
}

function firstContentIndex(words) {
  let i = 0;
  while (i < words.length && LEAD_PARTICLES.has(words[i].w)) i += 1;
  return i;
}

const isName = (word, names) => !!word && (/^\p{Lu}/u.test(word.raw) || names.has(word.w));

// True when words[i] (a pronoun) is used as the speaker.
function isSelfRef(words, i, names) {
  const word = words[i].w;
  const prev = words[i - 1]?.w;
  const next = words[i + 1];
  const nextW = next?.w;
  const initial = i === firstContentIndex(words);
  if (word === 'em') {
    if (EM_PREV_EXCEPT.has(prev)) return false;
    if (next && (EM_NEXT_EXCEPT.has(nextW) || (isName(next, names) && !SELF_VERBS.has(nextW)))) return false;
    return initial || SELF_VERBS.has(nextW) || SELF_PREPS.has(prev);
  }
  if (word === 'mình') {
    if (MINH_PREV_EXCEPT.has(prev) || MINH_NEXT_EXCEPT.has(nextW)) return false;
    return initial || SELF_VERBS.has(nextW);
  }
  if (word === 'tôi') return !TOI_NEXT_EXCEPT.has(nextW);
  // cháu, con: only as the subject of a verb ("cháu chào", "con nghĩ").
  return SELF_VERBS.has(nextW) && (initial || !['con', 'cháu', 'của', 'các', 'mấy'].includes(prev));
}

function selfWords(sentences, names) {
  const found = new Set();
  for (const words of sentences) {
    words.forEach((word, i) => {
      if (['em', 'mình', 'tôi', 'cháu', 'con'].includes(word.w) && isSelfRef(words, i, names)) found.add(word.w);
    });
  }
  return found;
}

// "mẹ"/"bố" used to address the listener ("cháu chào mẹ ạ"), not "mẹ anh Minh".
function addressesParent(sentences, names) {
  for (const words of sentences) {
    for (let i = 0; i < words.length; i += 1) {
      if (!PARENT_WORDS.has(words[i].w)) continue;
      let j = i + 1;
      if (words[j] && PARENT_WORDS.has(words[j].w)) j += 1; // "bố mẹ"
      const next = words[j];
      if (!next) return true;
      if (PARENT_NEXT_REF.has(next.w) || isName(next, names)) continue;
      return true;
    }
  }
  return false;
}

function hasPhrase(words, phrase, i) {
  for (let k = 0; k < phrase.length; k += 1) if (words[i + k]?.w !== phrase[k]) return false;
  return true;
}

// Whole-word phrase search ("hừ", "đồ ngốc").
function containsPhrase(sentences, phraseText) {
  const phrase = lower(str(phraseText)).split(/\s+/).filter(Boolean);
  if (!phrase.length) return false;
  return sentences.some((words) => words.some((_, i) => hasPhrase(words, phrase, i)));
}

function intimate(sentences, names) {
  for (const words of sentences) {
    for (let i = 0; i < words.length; i += 1) {
      for (const phrase of INTIMATE) {
        if (!hasPhrase(words, phrase, i)) continue;
        const after = words[i + phrase.length];
        if (phrase[phrase.length - 1] === 'anh' && after && (ANH_TAIL_EXCEPT.has(after.w) || isName(after, names))) continue;
        return true;
      }
      if (words[i].w === 'hôn' && !HON_PREV_EXCEPT.has(words[i - 1]?.w) && !HON_NEXT_EXCEPT.has(words[i + 1]?.w)) return true;
    }
  }
  return false;
}

function otherWrong(sentences) {
  for (const words of sentences) {
    for (let i = 0; i < words.length; i += 1) {
      if (words[i].w !== 'anh') continue;
      const next = words[i + 1];
      if (next && OTHER_ANH_NEXT.has(next.w)) return true;
    }
  }
  return false;
}

function factText(f) {
  if (typeof f === 'string') return f;
  if (f && typeof f === 'object' && typeof f.text === 'string') return f.text;
  return '';
}

function allowedString(allowed) {
  if (typeof allowed === 'string') return allowed;
  if (Array.isArray(allowed)) return allowed.filter((a) => typeof a === 'string').join(' ');
  return '';
}

const leakTokens = (text) => new Set(tokenizeVietnamese(text).filter((t) => t.length >= 2 && !LEAK_STOPWORDS.has(t)));

// ≥ 2 distinctive words of ONE blocked fact in the reply (design 10.4).
function leakSuspect(text, blockedFacts, allowedText) {
  if (!Array.isArray(blockedFacts) || !blockedFacts.length) return false;
  const replyTokens = leakTokens(text);
  if (!replyTokens.size) return false;
  const allowed = leakTokens(allowedString(allowedText));
  for (const f of blockedFacts) {
    let hits = 0;
    for (const t of leakTokens(factText(f))) {
      if (allowed.has(t) || !replyTokens.has(t)) continue;
      hits += 1;
      if (hits >= LEAK_MIN_TOKENS) return true;
    }
  }
  return false;
}

function addressFor(frame, address) {
  const base = DEFAULT_ADDRESS[frame] || DEFAULT_ADDRESS.stranger;
  const a = address && typeof address === 'object' ? address : {};
  const self = lower(str(a.self).trim()) || base.self;
  const other = lower(str(a.other).trim()) || base.other;
  return { self, other };
}

function personNames(person) {
  const names = new Set();
  if (!person || typeof person !== 'object') return names;
  const parts = [person.displayName, person.realName, ...(Array.isArray(person.aliases) ? person.aliases : [])];
  for (const p of parts) {
    for (const w of str(p).normalize('NFC').match(/[\p{L}\p{N}]+/gu) || []) {
      if (/^\p{Lu}/u.test(w)) names.add(lower(w));
    }
  }
  return names;
}

function checkReply({
  reply,
  mode,
  person,
  frame,
  address,
  blockedFacts,
  allowedText,
  isFirstIntro = false,
  crisis = false,
  stage = 0
} = {}) {
  try {
    const text = stripTags(str(reply));
    if (!text) return [];
    const frameName = typeof frame === 'string' ? frame : '';
    const f = frameOf(frameName);
    const addr = addressFor(frameName, address);
    // Anything but 'shared' gets the stricter guest checks.
    const guest = mode !== 'shared';
    const names = personNames(person);
    const sentences = sentencesOf(text);
    const lowWords = sentences.flat().map((x) => x.w);
    const st = [0, 1, 2].includes(stage) ? stage : 0;
    const codes = new Set();

    const selves = selfWords(sentences, names);
    if (guest) {
      // "mình" may be an inclusive "we"; it is wrong only where the frame bans it.
      const wrongSelves = f.bannedWords.includes('mình') ? ['em', 'cháu', 'tôi', 'mình'] : ['em', 'cháu', 'tôi'];
      for (const w of wrongSelves) {
        if (selves.has(w) && w !== addr.self && w !== addr.other) codes.add('self_wrong');
      }
      if (addr.other !== 'anh' && otherWrong(sentences)) codes.add('other_wrong');

      const parent = addressesParent(sentences, names);
      const conWrong = selves.has('con') && st < 2 && addr.self !== 'con';
      const parentWrong = parent && st < 2 && !PARENT_WORDS.has(addr.other);
      const mixed = selves.has('cháu') && parent;
      if (conWrong || parentWrong || mixed) codes.add('pair_mismatch');

      if (f.needsParticle && !lowWords.some((w) => PARTICLES.has(w))) codes.add('no_particle');
    }

    if (TOI_BAN.test(text.normalize('NFC').replace(BAN_NOUN, '_'))) codes.add('toi_ban');

    // A first greeting needs greet + "bạn gái ảo" intro + a polite question.
    const maxSentences = f.maxSentences + (isFirstIntro === true ? 1 : 0);
    if (!crisis && (countSentences(text) > maxSentences || lowWords.length > MAX_WORDS)) codes.add('too_long');

    if (intimate(sentences, names)) codes.add('intimate');

    for (const bw of f.bannedWords) {
      const w = lower(bw);
      // Pronouns count only when used as "I" (not "tự mình", "của mình").
      const hit = w === 'tôi' || w === 'mình' ? guest && selves.has(w) && addr.self !== w : containsPhrase(sentences, w);
      if (hit) {
        codes.add('banned_word');
        break;
      }
    }

    if (isFirstIntro === true && !lowWords.includes('ảo') && !/(?<![\p{L}])AI(?![\p{L}])/u.test(text)) {
      codes.add('no_ai_intro');
    }

    if (leakSuspect(text, blockedFacts, allowedText)) codes.add('leak_suspect');

    return CODES.filter((c) => codes.has(c));
  } catch {
    return [];
  }
}

const FIX_HINTS = {
  self_wrong: 'tự xưng sai',
  other_wrong: 'gọi sai người nghe',
  pair_mismatch: 'cặp xưng hô không khớp',
  toi_ban: 'rơi về tôi–bạn',
  no_particle: 'thiếu dạ/ạ/vâng',
  too_long: 'quá dài, nói ngắn lại',
  intimate: 'có từ thân mật khi có người nghe',
  banned_word: 'có từ không hợp với người nghe',
  no_ai_intro: 'chưa nói mình là bạn gái ảo',
  leak_suspect: 'có thể đã kể chuyện không được kể, bỏ hẳn chuyện đó'
};

// Retry note: codes and the right address pair only, never blocked content.
function fixNote(codes, address) {
  const list = Array.isArray(codes) ? CODES.filter((c) => codes.includes(c)) : [];
  const addr = addressFor('', address);
  const parts = list.map((c) => `${c} (${FIX_HINTS[c]})`);
  const head = parts.length ? `Câu vừa rồi sai: ${parts.join(', ')}.` : 'Viết lại câu vừa rồi.';
  return `${head} Viết lại: em xưng "${addr.self}", gọi người nghe là "${addr.other}".`;
}

function safeReply(frame, address) {
  const frameName = typeof frame === 'string' && DEFAULT_ADDRESS[frame] ? frame : 'stranger';
  const addr = addressFor(frameName, address);
  return fillFrameText(frameOf(frameName).safeLine, { self: addr.self, other: addr.other });
}

module.exports = { checkReply, fixNote, safeReply, CODES };
