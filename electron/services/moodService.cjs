const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./configStore.cjs');
const { normalizeVi } = require('./contextAssembler.cjs');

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

const HOSTILE_PATTERNS = [
  'ghet em',
  'im di',
  'phien qua',
  'do ngu',
  'cut di',
  'chan em',
  'bo di',
  'tat di',
  'bien di',
  'vo dung'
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

function defaultRawState(personality = 'tsundere', nowTs = Date.now()) {
  const base = getBaseline(personality);
  return {
    version: 1,
    pleasure: base.pleasure,
    energy: base.energy,
    affection: 50,
    moodReason: '',
    moodReasonUpdatedAt: 0,
    lastInteractionAt: nowTs,
    streakDays: 0,
    lastActiveDay: '',
    totalTurns: 0,
    recentMoods: []
  };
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

  let affection = clamp(Number(state.affection ?? 50), 0, 100);
  if (elapsedHours > 48 && affection > 20) {
    const extraDays = (elapsedHours - 48) / 24;
    affection = Math.max(20, affection - extraDays * 0.25);
  }

  let absenceNote = '';
  if (elapsedHours >= 48) {
    absenceNote =
      'Đã hơn hai ngày anh mới quay lại; em nhớ anh, có thể trách yêu đúng một câu rồi vui vẻ hỏi han anh.';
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
    affection,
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

function enrichMoodState(rawDecayed, personality = 'tsundere') {
  const pleasure = Math.round(clamp(rawDecayed.pleasure, -1, 1) * 1000) / 1000;
  const energy = Math.round(clamp(rawDecayed.energy, 0, 1) * 1000) / 1000;
  const affection = Math.round(clamp(rawDecayed.affection, 0, 100) * 10) / 10;

  return {
    version: 1,
    personality,
    pleasure,
    energy,
    affection,
    moodLabel: getMoodLabel(pleasure, energy),
    moodReason: String(rawDecayed.moodReason || '').trim(),
    relationshipTier: getRelationshipTier(affection),
    baselineWeights: getBaselineWeights(pleasure, energy),
    absenceHours: rawDecayed.absenceHours || 0,
    absenceNote: rawDecayed.absenceNote || '',
    streakDays: Number(rawDecayed.streakDays) || 0,
    sulkStreak: Number(rawDecayed.sulkStreak) || 0,
    lastActiveDay: rawDecayed.lastActiveDay || '',
    totalTurns: Number(rawDecayed.totalTurns) || 0,
    lastInteractionAt: Number(rawDecayed.lastInteractionAt) || Date.now(),
    recentMoods: Array.isArray(rawDecayed.recentMoods) ? rawDecayed.recentMoods : []
  };
}

function analyzeUserSentiment(userText = '') {
  const norm = normalizeVi(userText).replace(/\s+/g, ' ').trim();
  if (!norm) return { deltaP: 0, deltaE: 0, deltaAff: 0 };

  let warmHits = 0;
  for (const pat of WARM_PATTERNS) {
    if (norm.includes(pat)) warmHits += 1;
  }

  let hostileHits = 0;
  for (const pat of HOSTILE_PATTERNS) {
    if (norm.includes(pat)) hostileHits += 1;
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

  return { deltaP, deltaE, deltaAff };
}

function formatMoodPromptBlock(enrichedMood, { isFarewell = false } = {}) {
  if (!enrichedMood) return '';
  const tier = enrichedMood.relationshipTier || getRelationshipTier(enrichedMood.affection);
  const lines = [
    '[TRẠNG THÁI TÂM TRẠNG & MỐI QUAN HỆ HIỆN TẠI]:',
    `- Tâm trạng nền lúc này: ${enrichedMood.moodLabel}.`,
    enrichedMood.moodReason ? `- Lý do cảm xúc hiện tại: ${enrichedMood.moodReason}.` : '',
    `- Mức độ thân thiết với anh: ${tier.label} (${tier.promptHint}).`,
    enrichedMood.absenceNote ? `- Nhịp xa cách: ${enrichedMood.absenceNote}` : '',
    Number(enrichedMood.sulkStreak) >= 2
      ? '- Em đã dỗi đủ rồi: lượt này hãy dịu lại, nói chuyện bình thường với anh.'
      : '',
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
          return {
            ...defaultRawState(personality),
            ...parsed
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
    return enrichMoodState(decayed, personality);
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
      affection:
        affection !== undefined ? clamp(affection, 0, 100) : clamp(current.affection, 0, 100),
      moodReason: nextReason,
      moodReasonUpdatedAt: nextReason ? nowTs : 0,
      lastInteractionAt: nowTs
    };
    writeRaw(charId, next);
    return enrichMoodState({ ...next, absenceHours: 0, absenceNote: '' }, personality);
  }

  function resetMood(charId = 'char_default', personality = 'tsundere', nowTs = Date.now()) {
    const fresh = defaultRawState(personality, nowTs);
    writeRaw(charId, fresh);
    return enrichMoodState({ ...fresh, absenceHours: 0, absenceNote: '' }, personality);
  }

  function updateAfterTurn({
    charId = 'char_default',
    personality = 'tsundere',
    userText = '',
    assistantEmotion = 'neutral',
    llmMoodSignal = null,
    isGreeting = false,
    nowTs = Date.now()
  } = {}) {
    const base = getBaseline(personality);
    const raw = readRaw(charId, personality);
    const decayed = applyTimeDecay(raw, personality, nowTs);

    const emoKey = String(assistantEmotion || 'neutral').toLowerCase();
    const emoDelta = ASSISTANT_EMOTION_DELTAS[emoKey] || ASSISTANT_EMOTION_DELTAS.neutral;

    let totalDeltaP = 0;
    let totalDeltaE = 0;
    let deltaAff = 0;
    let nextReason = decayed.moodReason || '';
    let nextReasonAt = raw.moodReasonUpdatedAt || 0;

    if (llmMoodSignal && typeof llmMoodSignal === 'object') {
      const dp = clamp(llmMoodSignal.dp ?? 0, -3, 3);
      const de = clamp(llmMoodSignal.de ?? 0, -2, 2);
      const da = clamp(llmMoodSignal.da ?? 0, -2, 2);
      totalDeltaP = dp * 0.08 + (dp === 0 ? emoDelta.p * 0.25 : 0);
      totalDeltaE = de * 0.08;
      deltaAff = da * 0.8;
      if (llmMoodSignal.reason && String(llmMoodSignal.reason).trim()) {
        nextReason = String(llmMoodSignal.reason).trim().slice(0, 120);
        nextReasonAt = nowTs;
      }
    } else {
      const sentiment = analyzeUserSentiment(userText);
      totalDeltaP = sentiment.deltaP + emoDelta.p * 0.55;
      totalDeltaE = sentiment.deltaE + emoDelta.e * 0.55;
      deltaAff = sentiment.deltaAff;
    }

    const isFarewell = !isGreeting && detectFarewell(userText);
    if (isFarewell) deltaAff = Math.max(0, deltaAff);
    const sulkStreak = ['angry', 'sad'].includes(emoKey) ? (Number(decayed.sulkStreak) || 0) + 1 : 0;

    // Slight baseline warmth gain per genuine conversation turn (+0.15)
    const naturalWarmth = isGreeting ? 0 : 0.15;

    const nextP = clamp(
      base.pleasure + (decayed.pleasure - base.pleasure) * 0.88 + totalDeltaP,
      -1,
      1
    );
    const nextE = clamp(
      base.energy + (decayed.energy - base.energy) * 0.85 + totalDeltaE,
      0,
      1
    );
    const nextAff = clamp(decayed.affection + deltaAff + naturalWarmth, 0, 100);

    const today = localDayKey(nowTs);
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
      affection: Math.round(nextAff * 10) / 10,
      emotion: emoKey,
      label: moodLabel,
      reason: nextReason
    });

    const nextState = {
      version: 1,
      pleasure: nextP,
      energy: nextE,
      affection: nextAff,
      moodReason: nextReason,
      moodReasonUpdatedAt: nextReasonAt,
      lastInteractionAt: nowTs,
      streakDays: nextStreak,
      lastActiveDay: today,
      totalTurns: (Number(raw.totalTurns) || 0) + 1,
      sulkStreak,
      recentMoods
    };

    writeRaw(charId, nextState);
    return {
      ...enrichMoodState({ ...nextState, absenceHours: 0, absenceNote: '' }, personality),
      isFarewell
    };
  }

  return {
    getMood,
    setMood,
    resetMood,
    updateAfterTurn,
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
  analyzeUserSentiment,
  getRelationshipTier,
  parseMoodTag,
  detectFarewell
};
