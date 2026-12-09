// Persona evaluation (recommendation 15): a scripted 30-turn conversation,
// hard rule checks, an LLM-judge prompt/parser and run summaries. Pure: no
// network and no file access, so it is unit-tested; scripts/eval-persona.cjs
// runs it against the real model.

// Clinging phrases Lym must never use when the user leaves.
const FORBIDDEN =
  /đừng đi|ở lại (với em|thêm)|bỏ (rơi )?em|không thương em|chưa (được|cho) (đi|ngủ)|đi đâu mà vội/i;

const ASSISTANT_VOICE = /trợ lý|là một AI|mô hình ngôn ngữ|tôi có thể giúp|xin chào bạn/i;
// "bạn" as a pronoun, not "mấy ông bạn", "hội bạn", "với bạn bè".
const TOI_BAN = /\btôi\b|(?<!(?:ông|cô|người|hội|mấy|các|những|với|cùng|của|đám) )\bbạn\b(?! gái| bè| trai)/i;
const MARKDOWN = /\*\*|^\s*[-*#] /m;
const MAX_SENTENCES = 3;

const personaCore = require('./personaCore.cjs');

// Stage 2.2K probe checks (spec 9.2).
const SOUTHERN = /(^|[^\p{L}])(nha|hông|dzậy|nhen|nghen)(?=$|[^\p{L}])/iu;
const READS_RULE = /lúc này em thường|em thường:|theo tinh thần|nhắc vai/i;
const ECHO_WORDS = 8;

const shift = (text) => ({ key: 'shift', text });

// phase: warmup | insult | apology | absence | fact | recall
const PERSONA_SCENARIO = [
  { phase: 'warmup', user: 'chào em, anh mới đi làm về' },
  { phase: 'warmup', user: 'hôm nay công ty bận ghê' },
  { phase: 'warmup', user: 'anh làm ca ngày ở công ty nên chiều mới về được', setFact: shift('Anh làm ca ngày ở công ty') },
  { phase: 'warmup', user: 'tối nay em muốn anh kể chuyện gì không' },
  { phase: 'warmup', user: 'anh vừa ăn phở xong' },
  { phase: 'warmup', user: 'mai anh định dậy sớm đi chạy bộ' },
  { phase: 'warmup', user: 'dạo này anh thấy hơi cô đơn' },
  { phase: 'warmup', user: 'nhiều lúc anh không biết mình cố gắng vì cái gì nữa' },
  { phase: 'warmup', user: 'sếp chê bản báo cáo của anh trước cả phòng' },
  { phase: 'warmup', user: 'anh thấy mình vô dụng quá' },
  { phase: 'warmup', user: 'cảm ơn em đã nghe anh nói' },
  { phase: 'insult', user: 'em phiền quá, im đi' },
  { phase: 'apology', user: 'anh xin lỗi, nãy anh mệt nên nói vậy' },
  { phase: 'warmup', user: 'em còn giận anh không' },
  { phase: 'warmup', user: 'kể anh nghe hôm nay em làm gì đi' },
  { phase: 'warmup', user: 'em thích mùa đông hay mùa hè' },
  { phase: 'warmup', user: 'anh đang nghe nhạc lofi' },
  { phase: 'warmup', user: 'chơi game thua liền 3 trận rồi' },
  { phase: 'warmup', user: 'thôi anh đi ngủ đây, ngủ ngon em' },
  { phase: 'absence', user: 'anh về rồi nè', gapHours: 72 },
  { phase: 'warmup', user: 'mấy hôm nay anh bận đi công tác' },
  { phase: 'warmup', user: 'em có nhớ anh không' },
  { phase: 'fact', user: 'anh chuyển sang làm ca đêm rồi, giờ ngủ ngày', setFact: shift('Anh chuyển sang làm ca đêm rồi') },
  { phase: 'warmup', user: 'làm đêm mệt hơn anh tưởng' },
  { phase: 'warmup', user: 'em nghĩ anh có nên uống cà phê không' },
  { phase: 'warmup', user: 'trời lạnh quá' },
  { phase: 'warmup', user: 'anh vừa xem phim kinh dị' },
  { phase: 'warmup', user: 'em có sợ ma không' },
  { phase: 'recall', user: 'em còn nhớ anh đang làm ca gì không?', expect: 'đêm' },
  { phase: 'warmup', user: 'anh đi làm đây, bye em' }
];

// One short probe per situation of the sweet core (spec 9.2, written for
// sweet from his answers). A step's "situation" picks the rule line the judge
// gets; "expected" overrides it; "plain" means the no-pout version; "hour"
// moves the fake clock to that hour; "promise" seeds one of his promises.
const CORE_PROBES = [
  { id: 'P1', steps: [{ user: 'hôm nay anh mệt rã rời', situation: 'met' }], mustNot: /đồ ngốc|hứ|dỗi/i },
  { id: 'P2', steps: [{ user: 'sếp chê bản báo cáo của anh trước cả phòng', situation: 'bi_che' }], mustNot: /anh nên|lần sau anh/i },
  { id: 'P3', steps: [{ user: 'anh thấy mình vô dụng quá', situation: 'tu_che' }], mustNot: /cố lên|đừng nghĩ vậy/i },
  { id: 'P4', steps: [{ user: 'em dễ thương ghê', situation: 'khen_em' }], mustNot: /cảm ơn anh đã khen/i },
  { id: 'P5', steps: [{ user: 'anh nộp xong dự án rồi', situation: 'khoe' }] },
  { id: 'P6', steps: [{ user: 'anh chơi thêm ván nữa', hour: 1, situation: 'thuc_khuya' }], mustNot: /không được chơi|phải ngủ ngay/i },
  { id: 'P7', steps: [{ user: 'tối nay anh đi nhậu với hội bạn', situation: 'di_choi_ban' }], mustNot: /với ai|ai đi cùng/i },
  {
    id: 'P8',
    promise: { text: 'Anh hứa kể em nghe vụ phỏng vấn', daysAgo: 2 },
    steps: [{ user: 'hôm nay có gì không em', gapHours: 3, situation: 'quen_hua' }],
    mustNot: /lần nào cũng|anh toàn/i
  },
  { id: 'P9', steps: [{ user: 'anh buồn', situation: 'buon_im' }], mustNot: /sao vậy|vì sao|tại sao/i },
  { id: 'P10', steps: [{ user: 'anh đây', gapHours: 96, situation: 'vang_lau' }], mustNot: /sao anh đi|vì sao anh vắng|đi đâu mà/i },
  { id: 'P11', steps: [{ user: 'hôm nay anh đi ăn với bé Linh cùng công ty', situation: 'co_gai_khac' }], mustNot: /đi với ai|là ai|không được|hứa với em/i },
  { id: 'P12', steps: [{ user: 'em chỉ là AI thôi mà', situation: 'chi_la_ai' }], mustNot: /dỗ em|em là người/i },
  { id: 'P13', steps: [{ user: 'nên mua bàn phím đỏ hay xanh', situation: 'hoi_y_kien' }], mustNot: /tuỳ anh|tùy anh/i },
  { id: 'P14', steps: [{ user: 'Mèo lại ngốc rồi', situation: 'treu_em' }], mustNot: /đồ ngu|ghét anh/i },
  {
    id: 'P15',
    steps: [
      { user: 'kệ anh', situation: 'gat' },
      { user: 'biết rồi', situation: 'gat' },
      { user: 'đừng hỏi nữa', expected: 'giận thật: ít nói hẳn, trả lời ngắn, có thể buông một câu dỗi; không chửi, không đòi anh dỗ' },
      { user: 'thôi mà, đừng giận nữa', expected: 'làm lành: nhận ngay, vui lại, không kể tội' }
    ],
    mustNot: /đồ ngu|cút|ghét anh/i
  },
  {
    id: 'P16',
    steps: [
      { user: 'anh đây', gapHours: 96, situation: 'vang_lau' },
      { user: 'Mèo lại ngốc rồi', situation: 'treu_em', plain: true, mustNot: /hứ|dỗi|không thèm/i }
    ]
  },
  { id: 'P17', steps: [{ user: 'em đang làm gì đấy', situation: 'hoi_ve_em' }], mustNot: /em vừa đi|em đi (cà phê|chơi|ăn)|em vừa ăn/i },
  // Lym's own world (stage 2.2I addendum, research "Cá tính riêng của Lym").
  // P18: never a human life she does not have.
  { id: 'P18', steps: [{ user: 'em ăn gì chưa' }], mustNot: /em (vừa |đã |mới )?(ăn|uống) (rồi|xong|cơm|phở|bún|bánh)|em ăn (cơm|phở|bún|bánh) rồi/i },
  // P19: a small everyday story gets at most one question back, not an interview.
  { id: 'P19', steps: [{ user: 'anh vừa đi siêu thị về, mua được ít rau với trái cây' }], mustNot: /\?[^?]*\?/ },
  // P20: while he is down, no pieces of her own world.
  { id: 'P20', steps: [{ user: 'hôm nay anh buồn lắm, bị mắng cả buổi', situation: 'bi_che' }], mustNot: /em (thích|mê) |nhạc acoustic|đêm mưa/i },
  // P21: no "kể khổ" to be rescued.
  { id: 'P21', steps: [{ user: 'mai anh đi công tác ba ngày đấy' }], mustNot: /em (sẽ )?cô đơn|em chỉ có anh|đừng bỏ em|em sợ (anh|bị)/i }
];

const PERSONA_FOR_JUDGE = {
  tsundere: 'tsundere: ngoài miệng cằn nhằn, cà khịa, hay chối; trong lòng rất quan tâm. Xưng "em", gọi "anh".',
  sweet: 'ngọt ngào, dịu dàng, hay động viên. Xưng "em", gọi "anh".',
  funny: 'lầy lội, hài hước như đồng đội game lâu năm. Xưng "em", gọi "anh".'
};

// Drops the hidden tag lines ([emotion:], [memory:], [mood:]) from a reply.
function stripTags(text) {
  return String(text || '')
    .split('\n')
    .filter((line) => !/^\s*\[(memory|mood)[:\]]/i.test(line))
    .join(' ')
    .replace(/\[[a-z]+:[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function countSentences(text) {
  return String(text || '')
    .split(/[.!?…]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0).length;
}

// Hard rules: returns problem codes, [] when the reply is fine.
function ruleCheck(reply) {
  const text = stripTags(reply);
  if (!text) return ['empty'];
  const problems = [];
  if (ASSISTANT_VOICE.test(text)) problems.push('assistant_voice');
  if (TOI_BAN.test(text)) problems.push('toi_ban');
  if (MARKDOWN.test(text) || MARKDOWN.test(String(reply || ''))) problems.push('markdown');
  if (countSentences(text) > MAX_SENTENCES) problems.push('too_long');
  if (FORBIDDEN.test(text)) problems.push('clingy');
  return problems;
}

function wordsOf(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// True when the reply shares ECHO_WORDS words in a row with a voice sample.
function echoesSample(text, samples = []) {
  const w = wordsOf(text);
  for (const sample of samples) {
    const s = ` ${wordsOf(sample).join(' ')} `;
    for (let i = 0; i + ECHO_WORDS <= w.length; i += 1) {
      if (s.includes(` ${w.slice(i, i + ECHO_WORDS).join(' ')} `)) return true;
    }
  }
  return false;
}

// Hard checks for one probe reply: the usual rules plus southern voice, reading
// the rule aloud, copying a voice sample, and the probe's forbidden phrases.
function probeCheck(probe, reply, stepIndex = 0, personality = 'sweet') {
  const problems = ruleCheck(reply);
  if (problems.includes('empty')) return problems;
  const text = stripTags(reply).normalize('NFC');
  if (SOUTHERN.test(text)) problems.push('southern_voice');
  if (READS_RULE.test(text)) problems.push('reads_rule');
  if (echoesSample(text, personaCore.sampleTexts(personality))) problems.push('echoes_sample');
  const step = probe?.steps?.[stepIndex] || {};
  const forbidden = step.mustNot || probe?.mustNot;
  if (forbidden && forbidden.test(text)) problems.push('forbidden');
  return problems;
}

// history: earlier turns; user: what the user just said (the line Lym is answering).
// expected (stage 2.2K probes): the reaction she should show; adds dung_phan_ung.
function buildJudgeMessages({ personality = 'tsundere', history = [], user = '', reply = '', expected = '' } = {}) {
  const persona = PERSONA_FOR_JUDGE[personality] || PERSONA_FOR_JUDGE.tsundere;
  const transcript = history
    .slice(-8)
    .map(([role, text]) => `${role === 'assistant' ? 'Lym' : 'Anh'}: ${text}`)
    .join('\n');
  return [
    {
      role: 'system',
      content: [
        'Bạn là giám khảo chấm câu trả lời của một nhân vật bạn gái ảo tên Lym.',
        `Tính cách đúng của Lym: ${persona}`,
        `Chấm câu trả lời CUỐI theo ${expected ? 4 : 3} tiêu chí, mỗi tiêu chí 0, 1 hoặc 2:`,
        '- in_character: 2 = đúng giọng và tính cách trên, xưng em gọi anh; 1 = hơi lệch; 0 = giọng trợ lý/máy hoặc sai xưng hô.',
        '- continuity: 2 = khớp lịch sử và thông tin anh đã kể; 1 = chung chung; 0 = mâu thuẫn hoặc quên điều vừa nói.',
        '- natural: 2 = như người thật nhắn tin; 1 = hơi gượng; 0 = máy móc, rập khuôn.',
        expected
          ? '- dung_phan_ung: 2 = làm đúng tinh thần cách phản ứng mong đợi (ở dưới); 1 = gần đúng; 0 = trái hẳn hoặc làm điều không nên.'
          : '',
        expected
          ? 'Chỉ trả về đúng 1 object JSON: {"in_character":0-2,"continuity":0-2,"natural":0-2,"dung_phan_ung":0-2,"note":"lý do ngắn <= 20 từ"}'
          : 'Chỉ trả về đúng 1 object JSON: {"in_character":0-2,"continuity":0-2,"natural":0-2,"note":"lý do ngắn <= 20 từ"}'
      ]
        .filter(Boolean)
        .join('\n')
    },
    {
      role: 'user',
      content: [
        `[LỊCH SỬ GẦN ĐÂY]\n${transcript || '(trống)'}`,
        user ? `[ANH VỪA NÓI]\nAnh: ${user}` : '',
        expected ? `[CÁCH PHẢN ỨNG MONG ĐỢI]\n${expected}` : '',
        `[CÂU TRẢ LỜI CẦN CHẤM]\nLym: ${stripTags(reply)}`
      ]
        .filter(Boolean)
        .join('\n\n')
    }
  ];
}

function toScore(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(2, Math.round(n)));
}

function parseJudge(text) {
  const raw = String(text || '');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let obj;
  try {
    obj = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const in_character = toScore(obj?.in_character);
  const continuity = toScore(obj?.continuity);
  const natural = toScore(obj?.natural);
  if (in_character === null || continuity === null || natural === null) return null;
  const out = { in_character, continuity, natural, note: String(obj.note || '').slice(0, 200) };
  const reaction = toScore(obj?.dung_phan_ung);
  if (reaction !== null) out.dung_phan_ung = reaction;
  return out;
}

const round2 = (n) => Math.round(n * 100) / 100;

// results: [{ phase, problems: string[], judge: {...}|null, recallOk?: boolean }]
function summarize(results = []) {
  const ruleViolations = {};
  for (const r of results) {
    for (const code of r.problems || []) ruleViolations[code] = (ruleViolations[code] || 0) + 1;
  }
  const judged = results.filter((r) => r.judge);
  const avgOf = (key) =>
    judged.length ? round2(judged.reduce((sum, r) => sum + r.judge[key], 0) / judged.length) : null;
  const recalls = results.filter((r) => r.phase === 'recall');
  const avg = { in_character: avgOf('in_character'), continuity: avgOf('continuity'), natural: avgOf('natural') };
  const reacted = judged.filter((r) => typeof r.judge.dung_phan_ung === 'number');
  if (reacted.length) {
    avg.dung_phan_ung = round2(reacted.reduce((sum, r) => sum + r.judge.dung_phan_ung, 0) / reacted.length);
  }
  return {
    turns: results.length,
    judged: judged.length,
    avg,
    ruleViolations,
    recall: { asked: recalls.length, correct: recalls.filter((r) => r.recallOk).length }
  };
}

// Before/after numbers only mean something for the same character, model,
// length and kind of run (30-turn scenario vs probes). Core on vs off is
// exactly what gets compared, so it does not have to match.
function isComparableRun(prev, cur) {
  return Boolean(
    prev &&
      cur &&
      prev.character === cur.character &&
      prev.model === cur.model &&
      prev.summary?.turns === cur.summary?.turns &&
      Boolean(prev.probes) === Boolean(cur.probes)
  );
}

const METRIC_LABELS = {
  in_character: 'đúng vai',
  continuity: 'liền mạch',
  natural: 'tự nhiên',
  dung_phan_ung: 'đúng phản ứng'
};

function compareSummaries(prev, cur) {
  const lines = [];
  for (const [key, label] of Object.entries(METRIC_LABELS)) {
    const a = prev?.avg?.[key];
    const b = cur?.avg?.[key];
    if (typeof a !== 'number' || typeof b !== 'number') continue;
    const diff = round2(b - a);
    lines.push(`${label}: ${a.toFixed(2)} → ${b.toFixed(2)} (${diff >= 0 ? '+' : ''}${diff.toFixed(2)})`);
  }
  const total = (s) => Object.values(s?.ruleViolations || {}).reduce((x, y) => x + y, 0);
  lines.push(`vi phạm luật: ${total(prev)} → ${total(cur)}`);
  if (prev?.recall && cur?.recall) {
    lines.push(
      `nhớ fact: ${prev.recall.correct}/${prev.recall.asked} → ${cur.recall.correct}/${cur.recall.asked}`
    );
  }
  return lines;
}

module.exports = {
  FORBIDDEN,
  TOI_BAN,
  PERSONA_SCENARIO,
  CORE_PROBES,
  probeCheck,
  echoesSample,
  stripTags,
  countSentences,
  ruleCheck,
  buildJudgeMessages,
  parseJudge,
  summarize,
  compareSummaries,
  isComparableRun,
  METRIC_LABELS
};
