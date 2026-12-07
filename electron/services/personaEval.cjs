// Persona evaluation (recommendation 15): a scripted 30-turn conversation,
// hard rule checks, an LLM-judge prompt/parser and run summaries. Pure: no
// network and no file access, so it is unit-tested; scripts/eval-persona.cjs
// runs it against the real model.

// Clinging phrases Lym must never use when the user leaves.
const FORBIDDEN =
  /đừng đi|ở lại (với em|thêm)|bỏ (rơi )?em|không thương em|chưa (được|cho) (đi|ngủ)|đi đâu mà vội/i;

const ASSISTANT_VOICE = /trợ lý|là một AI|mô hình ngôn ngữ|tôi có thể giúp|xin chào bạn/i;
const TOI_BAN = /\btôi\b|\bbạn\b(?! gái| bè| trai)/i;
const MARKDOWN = /\*\*|^\s*[-*#] /m;
const MAX_SENTENCES = 3;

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

// history: earlier turns; user: what the user just said (the line Lym is answering).
function buildJudgeMessages({ personality = 'tsundere', history = [], user = '', reply = '' } = {}) {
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
        'Chấm câu trả lời CUỐI theo 3 tiêu chí, mỗi tiêu chí 0, 1 hoặc 2:',
        '- in_character: 2 = đúng giọng và tính cách trên, xưng em gọi anh; 1 = hơi lệch; 0 = giọng trợ lý/máy hoặc sai xưng hô.',
        '- continuity: 2 = khớp lịch sử và thông tin anh đã kể; 1 = chung chung; 0 = mâu thuẫn hoặc quên điều vừa nói.',
        '- natural: 2 = như người thật nhắn tin; 1 = hơi gượng; 0 = máy móc, rập khuôn.',
        'Chỉ trả về đúng 1 object JSON: {"in_character":0-2,"continuity":0-2,"natural":0-2,"note":"lý do ngắn <= 20 từ"}'
      ].join('\n')
    },
    {
      role: 'user',
      content: [
        `[LỊCH SỬ GẦN ĐÂY]\n${transcript || '(trống)'}`,
        user ? `[ANH VỪA NÓI]\nAnh: ${user}` : '',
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
  return { in_character, continuity, natural, note: String(obj.note || '').slice(0, 200) };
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
  return {
    turns: results.length,
    judged: judged.length,
    avg: { in_character: avgOf('in_character'), continuity: avgOf('continuity'), natural: avgOf('natural') },
    ruleViolations,
    recall: { asked: recalls.length, correct: recalls.filter((r) => r.recallOk).length }
  };
}

// Before/after numbers only mean something for the same character, model and length.
function isComparableRun(prev, cur) {
  return Boolean(
    prev &&
      cur &&
      prev.character === cur.character &&
      prev.model === cur.model &&
      prev.summary?.turns === cur.summary?.turns
  );
}

const METRIC_LABELS = { in_character: 'đúng vai', continuity: 'liền mạch', natural: 'tự nhiên' };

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
  PERSONA_SCENARIO,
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
