// Post-generation check for a turn with a guest (design 10.4, Duyen PR1–PR4).
// Pure: no IO, never throws. checkReply returns error codes, fixNote builds the
// retry note (codes and the right address pair only, never blocked content),
// safeReply gives the frame's canned safe line.
// All word rules work on whole words, never raw substrings.

const { frameOf, fillFrameText } = require('./relationFrames.cjs');
const { TOI_BAN, countSentences, stripTags } = require('./personaEval.cjs');
const { normalizeVi } = require('./contextAssembler.cjs');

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
// "mình" that is not "I": "tự mình", "của mình", "chính mình", "mình nó",
// and the inclusive "nhà mình", "bên mình", "quê mình", "chúng mình".
const MINH_PREV_EXCEPT = new Set(['tự', 'của', 'chính', 'một', 'cả', 'thân', 'đau', 'nhà', 'bên', 'quê', 'chúng', 'bọn']);
const MINH_NEXT_EXCEPT = new Set(['nó', 'ấy', 'mẩy']);
const TOI_NEXT_EXCEPT = new Set(['tớ', 'luyện']);
// "mẹ/bố" followed by these refers to someone, not to the listener.
const PARENT_NEXT_REF = new Set([
  'anh', 'em', 'chị', 'của', 'ấy', 'nó', 'cháu', 'bác', 'mình', 'tôi', 'con', 'chồng', 'vợ',
  'ruột', 'đẻ', 'nuôi', 'kế', 'người', 'bạn', 'cô', 'chú', 'dì', 'cậu'
]);
const PARENT_WORDS = new Set(['mẹ', 'bố']);
// "ngày của mẹ", "người mẹ", "làm mẹ", "như mẹ": the word, not an address.
const PARENT_PREV_REF = new Set(['của', 'người', 'làm', 'như']);

// other_wrong (PR1): "anh" used as a vocative to a listener who is not "anh".
const OTHER_ANH_NEXT = new Set(['ơi', 'à', 'nhé', 'yêu']);
// "nhắc anh nhé", "cho anh nhé": "anh" is an object here, not the listener.
const OTHER_ANH_PREV_OBJ = new Set([
  'nhắc', 'bảo', 'cho', 'với', 'gọi', 'gặp', 'hỏi', 'đợi', 'chờ', 'nhờ', 'giúp', 'kể', 'mách',
  'báo', 'gửi', 'đưa', 'rủ', 'để', 'khen', 'chúc', 'hộ', 'của', 'về', 'cùng', 'nhắn', 'dặn'
]);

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

// Words that never count alone for leak detection, in two groups. Accent-exact;
// the *_PLAIN sets are the same lists without diacritics.
// (1) Function words: pronouns, kin and person words, particles, auxiliaries.
// A word pair with one of these never counts ("bị đau", "bác sĩ", "người yêu").
const LEAK_FUNCTION = new Set([
  // pronouns, kin and person words
  'anh', 'em', 'chị', 'bác', 'cháu', 'cô', 'chú', 'ông', 'bà', 'tôi', 'mình', 'ta', 'nó', 'họ',
  'ấy', 'con', 'bố', 'mẹ', 'cậu', 'dì', 'thím', 'mợ', 'bạn', 'người', 'nhà', 'chúng', 'bọn', 'sĩ',
  // particles, function words, auxiliaries
  'dạ', 'vâng', 'ơi', 'nhé', 'nha', 'nhỉ', 'chứ', 'đấy', 'đây', 'kìa', 'thôi', 'mà', 'thì',
  'là', 'và', 'với', 'của', 'cho', 'cũng', 'vẫn', 'đã', 'đang', 'sẽ', 'rồi', 'chưa', 'không',
  'có', 'được', 'bị', 'rất', 'lắm', 'quá', 'hơi', 'nữa', 'cả', 'các', 'những', 'mấy', 'một',
  'này', 'kia', 'đó', 'nào', 'gì', 'sao', 'vậy', 'thế', 'khi', 'lúc', 'như', 'về', 'ra', 'vào',
  'lên', 'xuống', 'hay', 'hơn', 'nhất', 'mới', 'nên', 'nếu', 'vì', 'để', 'tại', 'sau', 'trước',
  'trong', 'ngoài', 'nhiều', 'ít', 'hết', 'luôn', 'đâu', 'ở', 'từ', 'đến', 'tới', 'bằng', 'cùng',
  'còn', 'chỉ', 'lại', 'cái', 'thật', 'vừa', 'muốn', 'cần', 'phải', 'định', 'cảm', 'ơn'
]);
// (2) Common content words of caring talk. A pair of one of these with a
// distinctive word still counts ("nghỉ việc").
const LEAK_COMMON = new Set([
  'việc', 'chuyện', 'điều', 'đi', 'ăn', 'ngủ', 'làm', 'khám', 'nói', 'hỏi', 'biết', 'nhớ',
  'thích', 'xem', 'nghe', 'thấy', 'nghĩ', 'kể', 'bảo', 'gọi', 'giúp', 'chào', 'mong', 'chúc',
  'giữ', 'thương', 'vui', 'sức', 'khoẻ', 'khỏe', 'hôm', 'nay', 'mai', 'qua', 'giờ', 'ngày',
  'sáng', 'tối', 'trưa', 'chiều', 'năm', 'tháng', 'tuần', 'dạo', 'thường', 'sớm'
]);
const plainSet = (set) => new Set([...set].map((w) => normalizeVi(w)));
const LEAK_STOPWORDS = new Set([...LEAK_FUNCTION, ...LEAK_COMMON]);
const LEAK_STOPWORDS_PLAIN = plainSet(LEAK_STOPWORDS);
const LEAK_COMMON_PLAIN = plainSet(LEAK_COMMON);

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
      if (PARENT_PREV_REF.has(words[i - 1]?.w)) continue;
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
      if (words[i].w !== 'anh' || OTHER_ANH_PREV_OBJ.has(words[i - 1]?.w)) continue;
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

// Word sequences per sentence, NFC lower case; `plain` strips diacritics.
function leakSequences(text, plain) {
  return String(text || '')
    .normalize('NFC')
    .split(/[.!?…,;:\n]+/)
    .map((s) => (s.match(/[\p{L}\p{N}]+/gu) || []).map((w) => (plain ? normalizeVi(w) : lower(w))))
    .filter((ws) => ws.length > 0);
}

const isDistinctive = (t, stop) => t.length >= 2 && !stop.has(t);

// Leak check (design 10.4). Accent-exact when the reply has diacritics, so
// "tín" ≠ "tin" and "tiền" ≠ "tiện"; a plain reply falls back to stripped words.
// A fact leaks when ≥ 2 of its distinctive words are in the reply, or when an
// adjacent pair of its words is adjacent in the reply and the pair is both
// distinctive, or distinctive + a common content word ("nghỉ việc"); a pair
// with a function word ("bị đau", "bác sĩ") never counts. Words the guest
// said or the allowed notes hold do not count; a plain-typed guest word also
// removes its accented form.
function leakSuspect(text, blockedFacts, allowedText) {
  if (!Array.isArray(blockedFacts) || !blockedFacts.length) return false;
  const plain = !/[^\u0000-\u007f]/.test(text);
  const stop = plain ? LEAK_STOPWORDS_PLAIN : LEAK_STOPWORDS;
  const common = plain ? LEAK_COMMON_PLAIN : LEAK_COMMON;
  const replySeqs = leakSequences(text, plain);
  const replyWords = new Set(replySeqs.flat());
  const replyPairs = new Set(replySeqs.flatMap((ws) => ws.slice(1).map((w, i) => `${ws[i]} ${w}`)));
  const allowedWords = leakSequences(allowedString(allowedText), false).flat();
  const allowedExact = new Set(plain ? allowedWords.map(normalizeVi) : allowedWords);
  const allowedPlain = new Set(allowedWords.filter((w) => !/[^\u0000-\u007f]/.test(w)));
  const allowed = (t) => allowedExact.has(t) || allowedPlain.has(plain ? t : normalizeVi(t));
  const counts = (t) => isDistinctive(t, stop) && !allowed(t);
  const pairCounts = (a, b) => (counts(a) && (counts(b) || common.has(b))) || (common.has(a) && counts(b));

  for (const f of blockedFacts) {
    const seqs = leakSequences(factText(f), plain);
    const hits = new Set();
    for (const ws of seqs) {
      for (let i = 0; i < ws.length; i += 1) {
        if (counts(ws[i]) && replyWords.has(ws[i])) hits.add(ws[i]);
        const next = ws[i + 1];
        if (next && pairCounts(ws[i], next) && replyPairs.has(`${ws[i]} ${next}`)) return true;
      }
    }
    if (hits.size >= LEAK_MIN_TOKENS) return true;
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

function checkReply(input) {
  try {
    const {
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
    } = input && typeof input === 'object' ? input : {};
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

      // Only an elder is addressed as "mẹ/bố" (con–mẹ upgrade); with other
      // frames "mẹ/bố" is a third person seen from the listener (Q11).
      if (frameName === 'elder') {
        const parent = addressesParent(sentences, names);
        const conWrong = selves.has('con') && st < 2 && addr.self !== 'con';
        const parentWrong = parent && st < 2 && !PARENT_WORDS.has(addr.other);
        const mixed = selves.has('cháu') && parent;
        if (conWrong || parentWrong || mixed) codes.add('pair_mismatch');
      }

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
    // A guard that broke cannot vouch for the reply: treat it as a possible leak
    // (regenerate once, then the safe line). Final review I3.
    return ['leak_suspect'];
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
