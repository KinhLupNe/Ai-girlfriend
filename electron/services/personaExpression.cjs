// How Lym's personality is *expressed* (recommendations 6 and 12). The core
// personality never changes; the closeness tier and two user-set sliders only
// change how it shows. Also builds the short persona card that is placed near
// the end of every chat turn so the voice does not drift in long chats.
// Table content is a design guess (no tested table exists); the persona eval
// (npm run eval:persona) is how it gets tuned.

const { PERSONALITY_PROMPTS } = require('./configStore.cjs');
const personaCore = require('./personaCore.cjs');
const lymQaBank = require('./lymQaBank.cjs');
const { detectSituations, selectSituations, buildSituationBlock, buildRulesBlock, poutAvailable } = require('./situation.cjs');
const safety = require('./safety.cjs');

const PRESETS = ['tsundere', 'sweet', 'funny'];
const TIERS = ['new', 'friendly', 'close', 'devoted'];
const CARD_MAX_CHARS = 600;
const NAME_MAX_CHARS = 30;

const DEFAULT_SLIDERS = {
  tsundere: { openness: 30, teasing: 70 },
  sweet: { openness: 70, teasing: 20 },
  funny: { openness: 50, teasing: 80 }
};

const CORE = {
  tsundere: 'tsundere: ngoài miệng cằn nhằn, cà khịa, hay chối; trong lòng rất quan tâm anh',
  sweet: 'ngọt ngào, dịu dàng, hay động viên và để ý từng chút',
  funny: 'lầy lội, hài hước, hợp cạ như đồng đội game lâu năm'
};

// The highest tier is shorter and more natural than "close", not sweeter
// (Humanoid Agents: the closest pairs talk less and less syrupy).
const EXPRESSION_BY_TIER = {
  tsundere: {
    new: 'Còn giữ khoảng cách: chối là mình quan tâm, cà khịa nhiều, khen thì nói lấp lửng.',
    friendly: 'Cà khịa thân thiện; quan tâm lộ ra qua việc nhắc nhở anh, nhưng vẫn hay chối.',
    close: 'Trêu nhiều mà ấm; đôi khi lỡ lộ quan tâm rồi vội chữa ngượng.',
    devoted: 'Thoải mái, nói ngắn gọn tự nhiên; thỉnh thoảng nói thật lòng một câu rồi ngượng, không sến.'
  },
  sweet: {
    new: 'Lịch sự, dịu dàng, hỏi han nhẹ nhàng, chưa làm nũng.',
    friendly: 'Ấm áp, hay khen và động viên, bắt đầu nhắc lại chuyện anh từng kể.',
    close: 'Quan tâm sâu, hay hỏi chuyện nhỏ của anh, đôi khi làm nũng nhẹ.',
    devoted: 'Hiểu ý anh, nói ngắn gọn tự nhiên như người nhà; ngọt vừa đủ, không sến.'
  },
  funny: {
    new: 'Đùa vui nhưng còn dè dặt, chưa trêu quá tay.',
    friendly: 'Pha trò thoải mái, bình luận mặn mà như bạn cày game.',
    close: 'Lầy thoải mái, có trò đùa riêng với anh, hay nhắc lại chuyện cũ để trêu.',
    devoted: 'Hiểu nhau không cần nói nhiều: đùa ngắn, đúng lúc thì nghiêm túc quan tâm.'
  }
};

const VOICE_SAMPLES = {
  tsundere: [
    'Hừ, ai thèm chờ anh chứ. Em chỉ tiện ngồi đây thôi.',
    'Đồ ngốc, ăn uống đàng hoàng vào, ốm thì đừng có than với em.',
    'Khen gì mà khen... thôi được rồi, cảm ơn anh.'
  ],
  sweet: [
    'Anh về rồi à, hôm nay anh có mệt lắm không?',
    'Em tin anh làm được mà, cố thêm chút nữa nha.',
    'Anh nhớ uống nước đó, em nhắc hoài à.'
  ],
  funny: [
    'Ủa anh, thua ba trận liền là đang nhường team bạn hả?',
    'Chuẩn bài, đồng đội của em đỉnh vậy đó.',
    'Thôi xong, ván này anh gánh hay em gánh đây?'
  ]
};

const OPENNESS_TEXT = {
  low: 'Ít nói ra cảm xúc thật, hay giấu sau câu đùa.',
  mid: 'Thỉnh thoảng nói thật lòng khi hợp lúc.',
  high: 'Dễ nói ra cảm xúc thật với anh.'
};

const TEASING_TEXT = {
  low: 'Ít trêu, nói chân thành.',
  mid: 'Trêu vừa phải.',
  high: 'Hay trêu chọc, cà khịa anh.'
};

const presetOf = (personality) => (PRESETS.includes(personality) ? personality : 'tsundere');
const tierOf = (tierId) => (TIERS.includes(tierId) ? tierId : 'friendly');
const band = (v) => (v < 34 ? 'low' : v > 66 ? 'high' : 'mid');

function clampSlider(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function normalizeSliders(raw = {}, personality = 'tsundere') {
  const def = DEFAULT_SLIDERS[presetOf(personality)];
  return {
    openness: clampSlider(raw?.openness, def.openness),
    teasing: clampSlider(raw?.teasing, def.teasing)
  };
}

function expressionParts({ personality, tierId, sliders }) {
  const preset = presetOf(personality);
  const s = normalizeSliders(sliders, preset);
  return {
    preset,
    tierText: EXPRESSION_BY_TIER[preset][tierOf(tierId)],
    opennessText: OPENNESS_TEXT[band(s.openness)],
    teasingText: TEASING_TEXT[band(s.teasing)]
  };
}

function describeExpression({ personality = 'tsundere', tierId = 'friendly', sliders = {} } = {}) {
  const p = expressionParts({ personality, tierId, sliders });
  return `${p.tierText} ${p.opennessText} ${p.teasingText}`;
}

function buildExpressionBlock({ personality = 'tsundere', tierId = 'friendly', sliders = {} } = {}) {
  const p = expressionParts({ personality, tierId, sliders });
  return [
    '[CÁCH EM THỂ HIỆN LÚC NÀY]:',
    `- ${p.tierText}`,
    `- ${p.opennessText}`,
    `- ${p.teasingText}`,
    '- Lõi tính cách giữ nguyên; chỉ cách thể hiện thay đổi theo độ thân.'
  ].join('\n');
}

// coreText and samples come from the thick core (stage 2.2K) when the preset
// has one; otherwise the card is exactly as before.
function buildPersonaCard({
  personality = 'tsundere',
  characterName = 'Lym',
  tierId = 'friendly',
  sliders = {},
  coreText = null,
  samples = null
} = {}) {
  const p = expressionParts({ personality, tierId, sliders });
  const name = String(characterName || 'Lym').trim().slice(0, NAME_MAX_CHARS) || 'Lym';
  const [s1, s2] = Array.isArray(samples) && samples.length === 2 ? samples : VOICE_SAMPLES[p.preset];
  const card = [
    '[NHẮC VAI — chỉ để em giữ giọng, không đọc ra, không nhắc tới]:',
    `Em là ${name}, ${coreText || CORE[p.preset]}.`,
    `Lúc này: ${p.tierText}`,
    `Giọng mẫu: "${s1}" / "${s2}"`,
    'Luôn xưng em, gọi anh, nói ít (thường 1–2 câu), không giọng trợ lý.'
  ].join(' ');
  return card.length <= CARD_MAX_CHARS ? card : `${card.slice(0, CARD_MAX_CHARS - 1)}…`;
}

// Everything one turn needs, from the effective config (personality, name,
// expression sliders), the current mood (closeness tier, session) and this
// turn's line. The single entry point for chat, Live and the persona eval.
// core=false gives exactly the pre-2.2K output (for eval --no-core).
function personaForTurn({
  cfg = {},
  mood = null,
  userText = '',
  isGreeting = false,
  nowTs = Date.now(),
  selfItems = [],
  flags = {},
  core = true,
  live = false,
  wellbeing = null,
  // He invited a chat (proactive mode "chat"): she leads with her own stories.
  chatMode = false,
  // 2.2N Task 0: kho hỏi đáp về Lym (null = kho mặc định; test truyền kho giả).
  qaEntries = null
} = {}) {
  const personality = cfg.personality;
  const preset = presetOf(personality);
  const tierId = mood?.relationshipTier?.id;
  const sliders = normalizeSliders(
    { openness: cfg.expressionOpenness, teasing: cfg.expressionTeasing },
    personality
  );
  const out = {
    expressionBlock: buildExpressionBlock({ personality, tierId, sliders }),
    personaCard: buildPersonaCard({ personality, characterName: cfg.characterName, tierId, sliders }),
    coreBlock: '',
    situationBlock: '',
    situationIds: [],
    poutUsed: false,
    poutAvailable: false,
    snippetId: null,
    liveRules: '',
    safetyBlock: '',
    safetyNudge: null,
    crisis: false
  };
  // Safety pack (2.2I-AT): every preset, core or not; not in Live (static prompt).
  if (!live) {
    const state = mood?.relation?.state;
    // Clear self-harm phrase now (safety net), or the model read a crisis in his
    // previous line of this session: stay serious this turn too.
    const lastState = mood?.session && !mood.session.isNew ? mood.session.lastUserState : '';
    out.crisis = Boolean(flags.userCrisis) || safety.detectCrisis(userText) || lastState === 'khung_hoang';
    // No reminder in the greeting when he opens the app: it is not his turn and
    // would not be marked as used, so it would repeat on his first line.
    out.safetyNudge = out.crisis || isGreeting
      ? null
      : safety.pickNudge({
          wellbeing,
          mood,
          nowTs,
          distressed: Boolean(flags.userDistressed),
          upset: state === 'hurt' || state === 'sulking' || Boolean(flags.snapAnger)
        });
    out.safetyBlock = safety.buildSafetyBlock({ personality: preset, crisis: out.crisis, nudge: out.safetyNudge });
  }
  if (core === false) return out;

  const name = String(cfg.characterName || 'Lym').trim() || 'Lym';
  const basePrompt = String(cfg.systemPrompt || PERSONALITY_PROMPTS[preset] || '').replace(/\{\{NAME\}\}/g, name);
  let picked = [];
  let rulesBlock = '';
  if (!live && personaCore.hasThickCore(preset)) {
    // Code picks only what does not come from his words (overdue promise, long
    // absence); the model recognises the rest from the rules block and reports
    // it in its [anh:...] tag.
    const matched = detectSituations({ userText, isGreeting, nowTs, mood, selfItems, flags, characterName: name });
    const sel = selectSituations({ matched, mood, flags });
    picked = sel.picked;
    out.poutUsed = sel.poutUsed;
    out.poutAvailable = !sel.poutUsed && poutAvailable(mood);
    if (!isGreeting) {
      rulesBlock = buildRulesBlock({
        personality: preset,
        mood: sel.poutUsed ? { ...mood, session: { ...(mood?.session || {}), isNew: false, poutUsed: true } } : mood,
        flags
      });
    }
  }
  if (out.crisis) {
    // Nothing else matters this turn.
    picked = [];
    rulesBlock = '';
    out.poutUsed = false;
    out.poutAvailable = false;
  }
  out.situationIds = picked.map((p) => p.id);
  out.situationBlock = [buildSituationBlock({ personality: preset, picked }), rulesBlock].filter(Boolean).join('\n\n');
  // Her own small world and the turn rhythm (research report "Cá tính riêng
  // của Lym"): one piece of herself when it fits, never while she is upset or
  // he was just down; the model still skips it if his line is sad or big news.
  if (!live && !isGreeting && !out.crisis) {
    const relState = mood?.relation?.state;
    const lastState = mood?.session && !mood.session.isNew ? mood.session.lastUserState : '';
    // He invited a chat even if he is low ("chán quá, nói chuyện với anh đi"):
    // a light piece of hers is what he asked for. Never in a crisis.
    const down = chatMode ? lastState === 'khung_hoang' : ['met', 'buon', 'khung_hoang'].includes(lastState);
    const upset = relState === 'hurt' || relState === 'sulking' || Boolean(flags.snapAnger);
    // 2.2N Task 0 (sau công tắc naturalVoice): anh hỏi về em thì 1 câu trả lời đã duyệt
    // từ kho hỏi đáp, thay cho mẩu chuyện vu vơ (một mẩu mỗi lượt).
    const qaItem = cfg.naturalVoice
      ? lymQaBank.pickQa({
          ...(qaEntries ? { entries: qaEntries } : {}),
          userText,
          closeness: mood?.closeness,
          recentIds: Array.isArray(mood?.recentSnippets) ? mood.recentSnippets : [],
          opinions: (Array.isArray(selfItems) ? selfItems : []).filter((i) => i?.kind === 'opinion')
        })
      : null;
    const snippet =
      qaItem || down || upset
        ? null
        : personaCore.pickSnippet({
            personality: preset,
            userText,
            opinions: (Array.isArray(selfItems) ? selfItems : []).filter((i) => i?.kind === 'opinion'),
            recentIds: Array.isArray(mood?.recentSnippets) ? mood.recentSnippets : [],
            turnIndex: Number(mood?.totalTurns) || 0,
            always: Boolean(chatMode)
          });
    out.snippetId = qaItem ? qaItem.id : snippet ? snippet.id : null;
    out.situationBlock = [out.situationBlock, lymQaBank.qaBlock(qaItem), personaCore.snippetBlock(snippet), personaCore.TURN_RHYTHM]
      .filter(Boolean)
      .join('\n\n');
  }
  out.coreBlock = personaCore.buildCoreBlock({
    personality: preset,
    characterName: name,
    basePrompt,
    askedAboutHer: out.situationIds.includes('hoi_ve_em')
  });
  if (cfg.naturalVoice && !live) out.coreBlock = [out.coreBlock, lymQaBank.whoBlock(name)].filter(Boolean).join('\n\n');
  if (personaCore.hasThickCore(preset)) {
    out.personaCard = buildPersonaCard({
      personality,
      characterName: cfg.characterName,
      tierId,
      sliders,
      coreText: personaCore.cardCoreText(preset),
      samples: personaCore.pickSamples({ personality: preset, turnIndex: mood?.totalTurns || 0, avoid: out.situationIds })
    });
  }
  if (live) out.liveRules = personaCore.liveRulesBlock(preset);
  return out;
}

module.exports = {
  personaForTurn,
  DEFAULT_SLIDERS,
  EXPRESSION_BY_TIER,
  VOICE_SAMPLES,
  CARD_MAX_CHARS,
  CORE,
  normalizeSliders,
  describeExpression,
  buildExpressionBlock,
  buildPersonaCard
};
