const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./configStore.cjs');
const { normalizeVi } = require('./contextAssembler.cjs');
const rm = require('./relationshipModel.cjs');
const userAppraisal = require('./userAppraisal.cjs');

const STATE_VERSION = 2;
const RECONCILE_BONUS = 0.5;
const SNIPPET_MEMORY_MS = 24 * 60 * 60 * 1000;
const STRONG_EMOTION_GAP_MS = 6 * 60 * 60 * 1000;
const POSITIVE_EMOTIONS = new Set(['happy', 'excited', 'teasing', 'shy']);
const NEGATIVE_EMOTIONS = new Set(['sad', 'angry']);

const BASELINES = {
  sweet: { pleasure: 0.3, energy: 0.55 },
  funny: { pleasure: 0.25, energy: 0.7 },
  tsundere: { pleasure: 0.12, energy: 0.58 }
};

const WARM_PATTERNS = [
  'yeu em',
  'yeu qua',
  'thuong em',
  'thuong qua',
  'cam on',
  'ngoan',
  'xinh',
  'de thuong',
  'gioi qua',
  'nho em',
  'xin loi',
  'thich em',
  'nghi ngoi',
  'tuyet voi',
  'haha',
  'hihi',
  'love you',
  'cute',
  'sorry',
  'thanks',
  'thank you'
];

// Matched as whole words and aimed at her: "phim đi" must not read as "im đi",
// and "công việc phiền quá" / "thôi bỏ đi" / "anh vô dụng" are not about her.
const HOSTILE_PATTERNS = [
  'ghet em',
  'im di',
  'em phien qua',
  'phien em qua',
  'do ngu',
  'cut di',
  'chan em',
  'bien di',
  'em vo dung'
];

const TIRED_PATTERNS = [
  'met qua',
  'buon qua',
  'stress',
  'ap luc',
  'dau dau',
  'nan qua',
  'kiet suc',
  'chan nan'
];

const ASSISTANT_EMOTION_DELTAS = {
  excited: { p: 0.08, e: 0.12 },
  happy: { p: 0.07, e: 0.05 },
  teasing: { p: 0.04, e: 0.06 },
  shy: { p: 0.05, e: -0.02 },
  tsundere: { p: 0.01, e: 0.03 },
  sad: { p: -0.08, e: -0.08 },
  angry: { p: -0.1, e: 0.08 },
  neutral: { p: 0, e: 0 }
};

function sanitizeId(id) {
  return String(id || 'char_default').replace(/[^a-zA-Z0-9_-]/g, '') || 'char_default';
}

function clamp(val, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function getBaseline(personality = 'tsundere') {
  return BASELINES[personality] || BASELINES.tsundere;
}

function localDayKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dayDiff(dayA, dayB) {
  if (!dayA || !dayB) return 999;
  const a = Date.parse(`${dayA}T00:00:00Z`);
  const b = Date.parse(`${dayB}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86400000);
}

// One conversation session (ends after rm.SESSION_GAP_MS of silence). Besides
// closeness bookkeeping it remembers, for stage 2.2K: how often he snapped at
// her, whether the one teasing pout was used, and which once-per-session
// situations already fired.
const EMPTY_SESSION = { startedAt: 0, valence: 0, turns: 0, snaps: 0, poutUsed: false, fired: [], lastUserState: '' };

function viewSession(session, lastAt, nowTs = Date.now()) {
  const s = { ...EMPTY_SESSION, ...(session && typeof session === 'object' ? session : {}) };
  const turns = Number(s.turns) || 0;
  const stale = !(Number(lastAt) > 0) || nowTs - Number(lastAt) >= rm.SESSION_GAP_MS;
  if (stale || (turns === 0 && !s.startedAt)) {
    return { isNew: true, turns: 0, snaps: 0, poutUsed: false, fired: [] };
  }
  return {
    isNew: false,
    turns,
    startedAt: Number(s.startedAt) || 0,
    snaps: Number(s.snaps) || 0,
    poutUsed: Boolean(s.poutUsed),
    fired: Array.isArray(s.fired) ? s.fired.filter((x) => typeof x === 'string') : [],
    lastUserState: typeof s.lastUserState === 'string' ? s.lastUserState : ''
  };
}

function defaultRawState(personality = 'tsundere', nowTs = Date.now()) {
  const base = getBaseline(personality);
  return {
    version: STATE_VERSION,
    pleasure: base.pleasure,
    energy: base.energy,
    closeness: 50,
    affection: 50,
    warmth: 0,
    emotion: null,
    relation: { ...rm.NORMAL_RELATION },
    session: { ...EMPTY_SESSION },
    closenessDay: '',
    gainedToday: 0,
    firstMetDay: '',
    celebrated: [],
    moodReason: '',
    moodReasonUpdatedAt: 0,
    lastInteractionAt: nowTs,
    streakDays: 0,
    lastActiveDay: '',
    totalTurns: 0,
    recentMoods: []
  };
}

// A sulk that has run out of time shows as over even before the next turn.
function viewRelation(rel, nowTs = Date.now()) {
  const r = { ...rm.NORMAL_RELATION, ...(rel && typeof rel === 'object' ? rel : {}) };
  if (r.state !== 'hurt' && r.state !== 'sulking') return r;
  const hours = Math.max(0, (nowTs - Number(r.since || 0)) / 3600000);
  const left = 1 - hours / 12;
  if (left <= 0) return { ...rm.NORMAL_RELATION };
  return { ...r, intensity: Math.min(Number(r.intensity) || 0, left) };
}

function parseMoodTag(rawInner) {
  const clean = String(rawInner || '').trim();
  if (!clean) return null;

  const pipeIdx = clean.indexOf('|');
  const numsStr = pipeIdx === -1 ? clean : clean.slice(0, pipeIdx);
  const reasonStr =
    pipeIdx === -1
      ? ''
      : clean
          .slice(pipeIdx + 1)
          .replace(/[\r\n]+/g, ' ')
          .trim()
          .slice(0, 120);

  const parts = numsStr.split(/[,\s]+/).filter(Boolean);
  const parsedNums = parts.map((p) => Number(p)).filter((n) => Number.isFinite(n));
  if (parsedNums.length === 0 && !reasonStr) return null;

  return {
    dp: clamp(parsedNums[0] ?? 0, -3, 3),
    de: clamp(parsedNums[1] ?? 0, -2, 2),
    da: clamp(parsedNums[2] ?? 0, -2, 2),
    reason: reasonStr
  };
}

// ---- Goodbye detection (Vietnamese + common chat slang) ----
function normalizeForFarewell(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const FAREWELL_ACTIVITIES =
  '(?:ngu|lam|di lam|hoc|di hoc|tam|an com|an|choi|ra ngoai|nau com|lam viec|cong viec|chay bo|tap|don nha)';
const FAREWELL_CLOSERS = '(?:day|nhe|nha|da|thoi|roi|ne)';
// "bai" alone is also "bài" (song, homework) once accents are stripped, so it only
// counts at the end of the message ("bai bai em", "bai nhé").
const FAREWELL_PATTERNS = [
  /\b(?:bye|bb|pp|gn|g9|goodnight|good night|tam biet|hen gap lai)\b/,
  /(?:^|\s)bai(?: bai)?(?: (?:em|nhe|nha|nhe em|nha em|em nhe|em nha))?$/,
  /\bngu ngon\b/,
  /\b(?:anh )?off(?: (?:day|nhe|nha|thoi|roi|em))*$/,
  /\bmai (?:noi|nc|tam su|chat|gap)(?: chuyen)?(?: (?:tiep|nhe|nha|em))*\b/,
  /\b(?:noi chuyen|noi|chat) (?:tiep )?sau\b/
];
// "đi <việc>" means leaving only when he is going now: not an invitation
// ("mình đi ăn nhé") and not something already done ("anh vừa đi tắm rồi").
const ACTIVITY_FAREWELL_PATTERNS = [
  new RegExp(`\\bdi ${FAREWELL_ACTIVITIES}(?: ${FAREWELL_CLOSERS})+\\b`),
  new RegExp(`\\bdi ${FAREWELL_ACTIVITIES}(?: em)?$`)
];
const INVITATION_OR_PAST = /\b(?:minh|chung minh|chung ta|cung nhau)\b|\b(?:vua|da|moi)\s+di\b/;
const QUESTION_ENDINGS = /\b(?:khong|chua|ha|a|nhi|gi|sao|chu|hong|ko)$/;
const NEGATED_FAREWELL =
  /\b(?:khong|chua|dung|chang|ko)\b(?: \w+){0,2} (?:tam biet|bye|di ngu|ngu|di|off)\b/;

function detectFarewell(text) {
  const norm = normalizeForFarewell(text);
  if (!norm) return false;
  if (/\bla gi\b/.test(norm)) return false;
  if (NEGATED_FAREWELL.test(norm)) return false;
  // Look at the last sentence-ish chunk only: "em ngủ ngon không" is a question.
  const plain = norm.replace(/\?/g, ' ? ').replace(/\s+/g, ' ').trim();
  if (plain.endsWith('?')) return false;
  if (QUESTION_ENDINGS.test(plain)) return false;
  if (/^(?:hom qua|hom kia|tuan truoc|luc nay|ban nay)\b/.test(plain)) return false;
  if (FAREWELL_PATTERNS.some((re) => re.test(plain))) return true;
  if (INVITATION_OR_PAST.test(plain)) return false;
  return ACTIVITY_FAREWELL_PATTERNS.some((re) => re.test(plain));
}

function applyTimeDecay(state, personality = 'tsundere', nowTs = Date.now()) {
  const base = getBaseline(personality);
  const lastAt = Number(state.lastInteractionAt) || nowTs;
  const elapsedHours = Math.max(0, (nowTs - lastAt) / 3600000);

  const factorP = Math.pow(0.5, elapsedHours / 6);
  const factorE = Math.pow(0.5, elapsedHours / 4);

  const pleasure = clamp(base.pleasure + (Number(state.pleasure) - base.pleasure) * factorP, -1, 1);
  const energy = clamp(base.energy + (Number(state.energy) - base.energy) * factorE, 0, 1);

  const closeness = rm.fadeCloseness(Number(state.closeness ?? state.affection ?? 50), elapsedHours);
  const affection = closeness;
  const warmth = rm.nextWarmth(state.warmth, 0, elapsedHours);

  let absenceNote = '';
  if (elapsedHours >= 48) {
    absenceNote =
      'Anh vắng mấy ngày mới quay lại; em nhớ anh, có thể dỗi yêu đúng một câu rồi mừng và hỏi thăm anh. Không hỏi anh đi đâu, không kể là em đã chờ.';
  } else if (elapsedHours >= 18) {
    absenceNote = 'Hơn một ngày rồi anh mới mở app gặp lại, em thấy hơi nhớ anh.';
  } else if (elapsedHours >= 4) {
    absenceNote = 'Vừa xa nhau vài tiếng rồi mới gặp lại.';
  }

  const moodReason = elapsedHours >= 8 ? '' : String(state.moodReason || '').trim();

  return {
    ...state,
    pleasure,
    energy,
    closeness,
    affection,
    warmth,
    moodReason,
    sulkStreak: elapsedHours >= 4 ? 0 : Number(state.sulkStreak) || 0,
    absenceHours: Math.round(elapsedHours * 10) / 10,
    absenceNote
  };
}

function getMoodLabel(pleasure, energy) {
  if (pleasure >= 0.45 && energy >= 0.6) return 'rất vui & hào hứng';
  if (pleasure >= 0.25) return 'ấm áp & vui vẻ';
  if (pleasure <= -0.35 && energy >= 0.5) return 'đang dỗi / bực nhẹ';
  if (pleasure <= -0.3 && energy < 0.5) return 'hơi buồn & trầm lắng';
  if (pleasure <= -0.12) return 'hơi khó ở / nhõng nhẽo';
  if (energy < 0.3) return 'hơi buồn ngủ & dịu nhẹ';
  return 'bình tĩnh & thoải mái';
}

function getRelationshipTier(affection) {
  if (affection < 25) {
    return {
      id: 'new',
      label: 'Mới quen',
      promptHint: 'còn chút e dè, giữ khoảng cách dễ thương'
    };
  }
  if (affection < 50) {
    return {
      id: 'friendly',
      label: 'Thân quen',
      promptHint: 'thoải mái, thân thiện và tự nhiên'
    };
  }
  if (affection < 75) {
    return {
      id: 'close',
      label: 'Rất thân thiết',
      promptHint: 'quan tâm sâu sắc, hay trêu đùa và gần gũi'
    };
  }
  return {
    id: 'devoted',
    label: 'Cực kỳ gắn bó',
    promptHint: 'rất tin tưởng, hay làm nũng và chăm lo từng chút một'
  };
}

function getBaselineWeights(pleasure, energy) {
  if (pleasure >= 0.35) return { happy: 0.22, relaxed: 0.14 };
  if (pleasure <= -0.3 && energy >= 0.48) return { angry: 0.26, sad: 0.06 };
  if (pleasure <= -0.25 && energy < 0.48) return { sad: 0.28 };
  if (energy < 0.3) return { relaxed: 0.3 };
  return { relaxed: 0.08 };
}

function enrichMoodState(rawDecayed, personality = 'tsundere', nowTs = Date.now()) {
  const pleasure = Math.round(clamp(rawDecayed.pleasure, -1, 1) * 1000) / 1000;
  const energy = Math.round(clamp(rawDecayed.energy, 0, 1) * 1000) / 1000;
  const closeness =
    Math.round(clamp(rawDecayed.closeness ?? rawDecayed.affection ?? 50, 0, 100) * 10) / 10;
  const warmth = Math.round(rm.clamp(rawDecayed.warmth ?? 0, -1, 1) * 1000) / 1000;
  const moodLabel = getMoodLabel(pleasure, energy);
  const emotion = rm.currentEmotion(rawDecayed.emotion, nowTs);
  const today = localDayKey(nowTs);
  const firstMetDay = String(rawDecayed.firstMetDay || '');
  const daysKnown = firstMetDay ? rm.daysBetween(firstMetDay, today) : null;

  return {
    version: STATE_VERSION,
    personality,
    pleasure,
    energy,
    closeness,
    affection: closeness,
    warmth,
    emotion,
    relation: viewRelation(rawDecayed.relation, nowTs),
    session: viewSession(rawDecayed.session, rawDecayed.lastInteractionAt, nowTs),
    firstMetDay,
    daysKnown,
    milestoneToday: firstMetDay ? rm.milestoneToday(firstMetDay, today) : null,
    feelingText: rm.describeFeeling({ moodLabel, emotion, warmth }),
    moodLabel,
    moodReason: String(rawDecayed.moodReason || '').trim(),
    relationshipTier: getRelationshipTier(closeness),
    baselineWeights: getBaselineWeights(pleasure, energy),
    absenceHours: rawDecayed.absenceHours || 0,
    absenceNote: rawDecayed.absenceNote || '',
    streakDays: Number(rawDecayed.streakDays) || 0,
    sulkStreak: Number(rawDecayed.sulkStreak) || 0,
    lastActiveDay: rawDecayed.lastActiveDay || '',
    totalTurns: Number(rawDecayed.totalTurns) || 0,
    lastInteractionAt: Number(rawDecayed.lastInteractionAt) || Date.now(),
    recentMoods: Array.isArray(rawDecayed.recentMoods) ? rawDecayed.recentMoods : [],
    // Pieces of herself she shared in the last 24 hours (not repeated).
    recentSnippets: (Array.isArray(rawDecayed.recentSnippets) ? rawDecayed.recentSnippets : [])
      .filter((s) => s && typeof s.id === 'string' && nowTs - (Number(s.at) || 0) < SNIPPET_MEMORY_MS)
      .map((s) => s.id)
  };
}

function analyzeUserSentiment(userText = '') {
  const norm = normalizeVi(userText).replace(/\s+/g, ' ').trim();
  if (!norm) return { deltaP: 0, deltaE: 0, deltaAff: 0, hostile: false, warm: false, tired: false };

  let warmHits = 0;
  for (const pat of WARM_PATTERNS) {
    if (norm.includes(pat)) warmHits += 1;
  }

  const padded = ` ${norm.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  let hostileHits = 0;
  for (const pat of HOSTILE_PATTERNS) {
    if (padded.includes(` ${pat} `)) hostileHits += 1;
  }

  let tiredHits = 0;
  for (const pat of TIRED_PATTERNS) {
    if (norm.includes(pat)) tiredHits += 1;
  }

  let deltaP = 0;
  let deltaE = 0;
  let deltaAff = 0;

  if (warmHits > 0) {
    deltaP += Math.min(0.22, warmHits * 0.07);
    deltaE += Math.min(0.1, warmHits * 0.03);
    deltaAff += Math.min(1.8, warmHits * 0.6);
  }
  if (hostileHits > 0) {
    deltaP -= Math.min(0.45, hostileHits * 0.24);
    deltaE += 0.08;
    deltaAff -= Math.min(4.0, hostileHits * 1.5);
  }
  if (tiredHits > 0) {
    // Empathy: gently softens energy & mood without penalizing affection
    deltaP -= Math.min(0.16, tiredHits * 0.08);
    deltaE -= Math.min(0.2, tiredHits * 0.1);
  }

  return {
    deltaP,
    deltaE,
    deltaAff,
    hostile: hostileHits > 0,
    warm: warmHits > 0,
    tired: tiredHits > 0
  };
}

// What the user's current line says, read before the reply is written (the
// mood state itself only updates after the reply).
// Revised 08/12/2026: what he means is read by the chat model itself, which
// reports it in the [anh:...] tag after the reply (userAppraisal.cjs). Before
// the reply only two things are known: a clear self-harm phrase (the safety
// net, so the support card never waits for the model) and what the model read
// in his previous line of this session. Goodbye, apology, snapping and the
// situation rules are in the prompt for the model to recognise.
function turnFlags(userText = '', { mood = null } = {}) {
  const text = String(userText || '');
  const userCrisis = require('./safety.cjs').detectCrisis(text);
  const session = mood?.session;
  const lastUserState = session && !session.isNew ? String(session.lastUserState || '') : '';
  return {
    isFarewell: false,
    userDistressed: userCrisis || userAppraisal.DOWN_STATES.has(lastUserState),
    userApologized: false,
    userSnapped: false,
    snapAnger: false,
    userCrisis,
    lastUserState
  };
}

// The same deltas a single keyword hit used to give, now from the AI tag.
function sentimentFromSignals(sig) {
  let deltaP = 0;
  let deltaE = 0;
  if (sig.warm) {
    deltaP += 0.07;
    deltaE += 0.03;
  }
  if (sig.hostile) {
    deltaP -= 0.24;
    deltaE += 0.08;
  }
  if (sig.distressed) {
    deltaP -= 0.08;
    deltaE -= 0.1;
  }
  return { deltaP, deltaE, hostile: sig.hostile, warm: sig.warm, tired: sig.distressed };
}

function formatMoodPromptBlock(
  enrichedMood,
  { isFarewell = false, userDistressed = false, userApologized = false, snapAnger = false } = {}
) {
  if (!enrichedMood) return '';
  const tier = enrichedMood.relationshipTier || getRelationshipTier(enrichedMood.affection);
  const state = enrichedMood.relation?.state;
  const upset = state === 'hurt' || state === 'sulking';
  let relationLine = rm.relationPromptLine(enrichedMood.relation, enrichedMood.personality);
  let comfortLine = '';
  if (userDistressed) {
    // His sadness comes first: never sulk at someone who is down.
    relationLine = '';
    comfortLine =
      '- Anh đang buồn hoặc mệt: gác chuyện dỗi và chuyện của em lại, an ủi và quan tâm anh trước.';
  } else if (snapAnger) {
    relationLine = rm.relationPromptLine({ state: 'hurt', intensity: 1 }, enrichedMood.personality);
  } else if (upset && userApologized) {
    relationLine = rm.relationPromptLine({ state: 'reconciling' }, enrichedMood.personality);
  } else if (upset && isFarewell) {
    relationLine = '';
  }
  const lines = [
    '[TRẠNG THÁI TÂM TRẠNG & MỐI QUAN HỆ HIỆN TẠI]:',
    enrichedMood.feelingText
      ? `- Cảm xúc của em lúc này: ${enrichedMood.feelingText}`
      : `- Tâm trạng nền lúc này: ${enrichedMood.moodLabel}.`,
    enrichedMood.moodReason ? `- Lý do cảm xúc hiện tại: ${enrichedMood.moodReason}.` : '',
    `- Mức độ thân thiết với anh: ${tier.label} (${tier.promptHint}).`,
    enrichedMood.absenceNote ? `- Nhịp xa cách: ${enrichedMood.absenceNote}` : '',
    relationLine,
    comfortLine,
    !relationLine && !comfortLine && Number(enrichedMood.sulkStreak) >= 2
      ? '- Em đã dỗi đủ rồi: lượt này hãy dịu lại, nói chuyện bình thường với anh.'
      : '',
    enrichedMood.milestoneToday ? rm.milestonePromptLine(enrichedMood.milestoneToday) : '',
    isFarewell ? '- Anh đang chào tạm biệt: đáp ngắn, ấm áp, chúc anh, không níu kéo.' : '',
    '- Giữ liền mạch tâm trạng và lý do trên trong cách xưng hô, nhịp nói và độ ngọt/dỗi; tuyệt đối KHÔNG đọc ra bất kỳ con số hay nhãn kỹ thuật nào.'
  ].filter(Boolean);
  return lines.join('\n');
}

function createMoodService({ dataDir = DATA_DIR } = {}) {
  function brainPath(charId) {
    return path.join(dataDir, 'characters', sanitizeId(charId), 'brain_state.json');
  }

  function readRaw(charId, personality = 'tsundere') {
    const filePath = brainPath(charId);
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        if (parsed && typeof parsed === 'object') {
          const base = defaultRawState(personality);
          // v1 files have only "affection": closeness starts from it, so the
          // relationship tier does not jump on upgrade.
          const closeness = clamp(parsed.closeness ?? parsed.affection ?? 50, 0, 100);
          return {
            ...base,
            ...parsed,
            closeness,
            affection: closeness,
            relation: { ...base.relation, ...(parsed.relation && typeof parsed.relation === 'object' ? parsed.relation : {}) },
            session: { ...base.session, ...(parsed.session && typeof parsed.session === 'object' ? parsed.session : {}) },
            celebrated: Array.isArray(parsed.celebrated) ? parsed.celebrated : []
          };
        }
      }
    } catch {
      // ignore malformed file
    }
    return defaultRawState(personality);
  }

  function writeRaw(charId, state) {
    const filePath = brainPath(charId);
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${filePath}.tmp`;
      const json = JSON.stringify(state, null, 2);
      try {
        fs.writeFileSync(tmpPath, json, 'utf-8');
        fs.renameSync(tmpPath, filePath);
      } catch {
        fs.writeFileSync(filePath, json, 'utf-8');
      }
    } catch {
      // ignore disk errors
    }
  }

  function getMood(charId = 'char_default', personality = 'tsundere', nowTs = Date.now()) {
    const raw = readRaw(charId, personality);
    const decayed = applyTimeDecay(raw, personality, nowTs);
    return enrichMoodState(decayed, personality, nowTs);
  }

  function setMood(
    charId = 'char_default',
    { pleasure, energy, affection, moodReason } = {},
    personality = 'tsundere',
    nowTs = Date.now()
  ) {
    const current = readRaw(charId, personality);
    const nextReason =
      moodReason !== undefined ? String(moodReason || '').trim().slice(0, 120) : '';
    const next = {
      ...current,
      pleasure:
        pleasure !== undefined ? clamp(pleasure, -1, 1) : clamp(current.pleasure, -1, 1),
      energy: energy !== undefined ? clamp(energy, 0, 1) : clamp(current.energy, 0, 1),
      moodReason: nextReason,
      moodReasonUpdatedAt: nextReason ? nowTs : 0,
      lastInteractionAt: nowTs
    };
    // The Settings slider sets closeness directly (affection is its old name).
    next.closeness = affection !== undefined ? clamp(affection, 0, 100) : clamp(current.closeness, 0, 100);
    next.affection = next.closeness;
    writeRaw(charId, next);
    return enrichMoodState({ ...next, absenceHours: 0, absenceNote: '' }, personality, nowTs);
  }

  // The separate appraisal chain (appraisalService.cjs) can answer after the
  // turn is saved. Its reading of his line still counts for the next turn.
  function noteUserState(charId = 'char_default', personality = 'tsundere', state = '', nowTs = Date.now()) {
    if (!userAppraisal.STATES.includes(state)) return false;
    const current = readRaw(charId, personality);
    writeRaw(charId, { ...current, session: { ...current.session, lastUserState: state } });
    return true;
  }

  function resetMood(charId = 'char_default', personality = 'tsundere', nowTs = Date.now()) {
    const fresh = defaultRawState(personality, nowTs);
    writeRaw(charId, fresh);
    return enrichMoodState({ ...fresh, absenceHours: 0, absenceNote: '' }, personality, nowTs);
  }

  function relationEvent(type, reason) {
    if (type === 'sulk_started') {
      return {
        type,
        summary: `Anh nói làm em buồn${reason ? ` (${reason})` : ''}, em dỗi anh một chút.`,
        moodTag: 'dỗi',
        importance: 3
      };
    }
    if (type === 'reconciled') {
      return { type, summary: 'Anh xin lỗi em và hai đứa đã làm lành.', moodTag: 'làm lành', importance: 3 };
    }
    // Sulk ended by itself or because he was sad: worth logging, not remembering.
    return { type, summary: '', moodTag: '', importance: 0 };
  }

  function updateAfterTurn({
    charId = 'char_default',
    personality = 'tsundere',
    userText = '',
    assistantEmotion = 'neutral',
    llmMoodSignal = null,
    isGreeting = false,
    firstMetAt = null,
    situationIds = [],
    poutUsed = false,
    appraisal = null,
    snippetId = null,
    nowTs = Date.now()
  } = {}) {
    const base = getBaseline(personality);
    const raw = readRaw(charId, personality);
    const decayed = applyTimeDecay(raw, personality, nowTs);
    const lastAt = Number(raw.lastInteractionAt) || nowTs;
    const elapsedHours = Math.max(0, (nowTs - lastAt) / 3600000);
    const today = localDayKey(nowTs);

    const emoKey = String(assistantEmotion || 'neutral').toLowerCase();
    const emoDelta = ASSISTANT_EMOTION_DELTAS[emoKey] || ASSISTANT_EMOTION_DELTAS.neutral;
    const llm = llmMoodSignal && typeof llmMoodSignal === 'object' ? llmMoodSignal : null;
    const dp = llm ? clamp(llm.dp ?? 0, -3, 3) : null;
    const da = llm ? clamp(llm.da ?? 0, -2, 2) : null;
    const text = isGreeting ? '' : userText;
    // The model's reading of his line decides ([anh:...] tag). Keyword
    // detectors only stand in when the model left the tag out.
    const ai = !isGreeting && appraisal ? userAppraisal.signalsOf(appraisal) : null;
    const sentiment = ai ? sentimentFromSignals(ai) : analyzeUserSentiment(text);
    const crisisPhrase = !isGreeting && require('./safety.cjs').detectCrisis(text);

    const isFarewell = !isGreeting && (ai ? ai.farewell : detectFarewell(userText));
    const hostile = !isGreeting && (sentiment.hostile || (llm !== null && dp <= -2 && da < 0));
    const distressed =
      !isGreeting && (ai ? ai.distressed : sentiment.tired || rm.detectDistress(text)) || crisisPhrase;
    const apology = !isGreeting && (ai ? ai.apology : rm.detectApology(text));
    const lymFeeling = POSITIVE_EMOTIONS.has(emoKey) ? 1 : NEGATIVE_EMOTIONS.has(emoKey) ? -1 : 0;
    let valence = isGreeting
      ? 0
      : rm.turnValence({ hostile, warm: sentiment.warm, llmDa: da, isFarewell, lymFeeling });
    // Him opening up about a bad day is never held against him.
    if (distressed) valence = Math.max(0, valence);
    // A hurtful-looking phrase that the model read as fine (dp ≥ 0) is teasing,
    // not an insult: no sulk.
    const sulkTrigger = hostile && !(llm !== null && dp >= 0);

    // Closeness moves once per conversation session (recommendation 8).
    let closeness = decayed.closeness;
    let gainedToday = raw.closenessDay === today ? Number(raw.gainedToday) || 0 : 0;
    let session = { ...EMPTY_SESSION, ...(raw.session || {}) };
    if (nowTs - lastAt >= rm.SESSION_GAP_MS) {
      if (session.turns > 0) {
        const closed = rm.closeSession({
          closeness,
          sessionValence: session.valence,
          sessionTurns: session.turns,
          gainedToday
        });
        closeness = closed.closeness;
        if (closed.delta > 0) gainedToday += closed.delta;
      }
      session = { ...EMPTY_SESSION };
    }
    const snapped = !isGreeting && (ai ? ai.snapped : rm.detectSnap(text, { warm: sentiment.warm, hostile }));
    const firedBefore = Array.isArray(session.fired) ? session.fired : [];
    const firedNow = Array.isArray(situationIds) ? situationIds : [];
    session = {
      startedAt: session.startedAt || nowTs,
      valence: (Number(session.valence) || 0) + (isGreeting ? 0 : valence),
      turns: (Number(session.turns) || 0) + (isGreeting ? 0 : 1),
      snaps: (Number(session.snaps) || 0) + (snapped ? 1 : 0),
      poutUsed: Boolean(session.poutUsed) || Boolean(poutUsed),
      fired: [...new Set([...firedBefore, ...firedNow])].filter((x) => typeof x === 'string'),
      // What the model read in his line, carried to the next turn's prompt.
      lastUserState: isGreeting ? session.lastUserState || '' : ai ? appraisal.state : crisisPhrase ? 'khung_hoang' : ''
    };
    // Snapping at her a third time in one session is real anger (spec 7.5).
    const snapAnger = snapped && session.snaps >= rm.SNAPS_TO_ANGER;
    let warmth = rm.nextWarmth(raw.warmth, valence, elapsedHours);

    // Fast emotion from her own tag (recommendation 9).
    const emotion = rm.nextEmotion(raw.emotion, emoKey, dp, nowTs);
    const liveEmotion = rm.currentEmotion(emotion, nowTs);

    let totalDeltaP;
    let totalDeltaE;
    let nextReason = decayed.moodReason || '';
    let nextReasonAt = raw.moodReasonUpdatedAt || 0;
    if (llm) {
      totalDeltaP = dp * 0.08;
      totalDeltaE = clamp(llm.de ?? 0, -2, 2) * 0.08;
      if (llm.reason && String(llm.reason).trim()) {
        nextReason = String(llm.reason).trim().slice(0, 120);
        nextReasonAt = nowTs;
      }
    } else {
      totalDeltaP = sentiment.deltaP;
      totalDeltaE = sentiment.deltaE + emoDelta.e * 0.55;
    }
    const nextP = rm.pullPleasure(
      base.pleasure + (decayed.pleasure - base.pleasure) * 0.88 + totalDeltaP,
      liveEmotion
    );
    const nextE = clamp(base.energy + (decayed.energy - base.energy) * 0.85 + totalDeltaE, 0, 1);

    // Sulking as a state machine (recommendation 11).
    const { rel, events: relEvents } = rm.advanceRelation(
      raw.relation,
      { hostile: sulkTrigger || snapAnger, apology, distressed },
      nowTs
    );
    if (relEvents.includes('reconciled')) {
      session = { ...session, snaps: 0 };
      closeness = clamp(closeness + RECONCILE_BONUS, 0, 100);
      warmth = rm.clamp(Math.max(warmth, 0) + 0.1, -1, 1);
    }
    if (relEvents.includes('reconciled') || relEvents.includes('sulk_dropped')) {
      // The sulk is over: drop its hurt feeling and its reason (unless this
      // turn's tag gave a new one).
      warmth = Math.max(warmth, 0);
      if (nextReasonAt !== nowTs) {
        nextReason = '';
        nextReasonAt = 0;
      }
    }
    const sulkStreak = ['angry', 'sad'].includes(emoKey) ? (Number(decayed.sulkStreak) || 0) + 1 : 0;
    const events = relEvents.map((type) => relationEvent(type, nextReason));

    // A strong feeling with a reason becomes an episode, at most one per
    // STRONG_EMOTION_GAP_MS so frequent "+2" tags do not flood the log.
    let lastStrongEmotionAt = Number(raw.lastStrongEmotionAt) || 0;
    if (
      llm &&
      Math.abs(dp) >= 2 &&
      llm.reason &&
      String(llm.reason).trim() &&
      (nowTs - lastStrongEmotionAt >= STRONG_EMOTION_GAP_MS || nowTs < lastStrongEmotionAt)
    ) {
      const word = rm.EMOTION_WORDS[emoKey] || (dp > 0 ? 'vui' : 'buồn');
      events.push({
        type: 'strong_emotion',
        summary: `Em thấy ${word} vì ${String(llm.reason).trim().slice(0, 120)}.`,
        moodTag: emoKey,
        importance: 2
      });
      lastStrongEmotionAt = nowTs;
    }

    // Anniversaries counted from the day they met.
    const metFromCharacter = Number(firstMetAt) > 0 ? localDayKey(Math.min(Number(firstMetAt), nowTs)) : '';
    const firstMetDay = [raw.firstMetDay, metFromCharacter].filter(Boolean).sort()[0] || today;
    const celebrated = Array.isArray(raw.celebrated) ? raw.celebrated.filter(Number.isFinite) : [];
    const milestone = rm.milestoneToday(firstMetDay, today);
    if (milestone && !celebrated.includes(milestone)) {
      celebrated.push(milestone);
      events.push({
        type: 'milestone',
        summary: `Tròn ${milestone} ngày em và anh quen nhau.`,
        moodTag: 'kỷ niệm',
        importance: 4
      });
    }

    let nextStreak = Number(raw.streakDays) || 0;
    if (!raw.lastActiveDay) {
      nextStreak = 1;
    } else if (raw.lastActiveDay !== today) {
      const diff = dayDiff(raw.lastActiveDay, today);
      nextStreak = diff === 1 ? nextStreak + 1 : 1;
    }

    const moodLabel = getMoodLabel(nextP, nextE);
    const recentMoods = Array.isArray(raw.recentMoods) ? raw.recentMoods.slice(-19) : [];
    recentMoods.push({
      ts: nowTs,
      pleasure: Math.round(nextP * 100) / 100,
      energy: Math.round(nextE * 100) / 100,
      affection: Math.round(closeness * 10) / 10,
      emotion: emoKey,
      label: moodLabel,
      reason: nextReason
    });

    const nextState = {
      version: STATE_VERSION,
      pleasure: nextP,
      energy: nextE,
      closeness,
      affection: closeness,
      warmth,
      emotion,
      relation: rel,
      session,
      closenessDay: today,
      gainedToday,
      firstMetDay,
      celebrated,
      lastStrongEmotionAt,
      moodReason: nextReason,
      moodReasonUpdatedAt: nextReasonAt,
      lastInteractionAt: nowTs,
      streakDays: nextStreak,
      lastActiveDay: today,
      totalTurns: (Number(raw.totalTurns) || 0) + 1,
      sulkStreak,
      recentMoods,
      recentSnippets: [
        ...(Array.isArray(raw.recentSnippets) ? raw.recentSnippets : []).filter(
          (s) => s && typeof s.id === 'string' && nowTs - (Number(s.at) || 0) < SNIPPET_MEMORY_MS
        ),
        ...(typeof snippetId === 'string' && snippetId && !isGreeting ? [{ id: snippetId, at: nowTs }] : [])
      ].slice(-40)
    };

    writeRaw(charId, nextState);
    return {
      ...enrichMoodState({ ...nextState, absenceHours: 0, absenceNote: '' }, personality, nowTs),
      isFarewell,
      events
    };
  }

  return {
    getMood,
    setMood,
    resetMood,
    updateAfterTurn,
    noteUserState,
    applyTimeDecay,
    formatMoodPromptBlock
  };
}

const defaultMoodService = createMoodService({ dataDir: DATA_DIR });

module.exports = {
  ...defaultMoodService,
  createMoodService,
  applyTimeDecay,
  formatMoodPromptBlock,
  turnFlags,
  analyzeUserSentiment,
  getRelationshipTier,
  parseMoodTag,
  detectFarewell
};
