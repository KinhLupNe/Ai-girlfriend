// Đánh giá tính cách Lym bằng model thật (chạy tay: npm run eval:persona).
// Hội thoại giả 30 lượt: có xúc phạm, xin lỗi, vắng 3 ngày, đổi fact ca ngày → ca đêm.
// Mỗi câu trả lời được chấm luật cứng + giám khảo gemini-3.1-flash-lite (0–2 điểm).
// Kết quả ghi vào data/evals/ và so với lần chạy trước. Không in API key.
//
//   npm run eval:persona -- --label truoc
//   npm run eval:persona -- --turns 10 --label nhanh
//   npm run eval:persona -- --no-judge
//   npm run eval:persona -- --model gemini-3.5-flash-lite --character Neko
//   npm run eval:persona -- --no-persona   (chạy kiểu cũ: không thẻ nhắc vai, không bảng thể hiện)
const fs = require('fs');
const path = require('path');
const { loadConfig, DATA_DIR } = require('../electron/services/configStore.cjs');
const characterStore = require('../electron/services/characterStore.cjs');
const { assembleChatContext, buildTurnMessages } = require('../electron/services/contextAssembler.cjs');
const os = require('os');
const {
  formatMoodPromptBlock,
  createMoodService,
  detectFarewell,
  parseMoodTag
} = require('../electron/services/moodService.cjs');
const { requestTuning } = require('../electron/services/modelRouter.cjs');
const { personaForTurn } = require('../electron/services/personaExpression.cjs');
const {
  PERSONA_SCENARIO,
  stripTags,
  ruleCheck,
  buildJudgeMessages,
  parseJudge,
  isComparableRun,
  summarize,
  compareSummaries
} = require('../electron/services/personaEval.cjs');

const GAP_MS = 4500;
const JUDGE_MODEL = 'gemini-3.1-flash-lite';
const STEP_MINUTES = 2;
const START_CLOSENESS = 60;
const EVAL_CHAR = 'eval';
const KNOWN_DAYS = 20;

function parseArgs(argv) {
  const out = { turns: PERSONA_SCENARIO.length, label: 'run', judge: true, persona: true, model: '', character: '' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--turns') out.turns = Math.max(1, Math.min(PERSONA_SCENARIO.length, Number(argv[++i]) || 30));
    else if (argv[i] === '--label') out.label = String(argv[++i] || 'run').replace(/[^\w-]+/g, '-');
    else if (argv[i] === '--no-judge') out.judge = false;
    else if (argv[i] === '--no-persona') out.persona = false;
    else if (argv[i] === '--model') out.model = String(argv[++i] || '').trim();
    else if (argv[i] === '--character') out.character = String(argv[++i] || '').trim();
  }
  return out;
}

function pickSteps(turns) {
  const steps = PERSONA_SCENARIO.slice(0, turns);
  const recall = PERSONA_SCENARIO.find((s) => s.phase === 'recall');
  if (turns >= 23 && !steps.includes(recall)) steps.push(recall);
  return steps;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function nowInfoAt(ts) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
  return { full: d.toLocaleString('vi-VN', { hour12: false }), date: d.toLocaleDateString('vi-VN'), time };
}

// The hidden tags of a reply, read the same way the app does.
function replySignals(reply) {
  const raw = String(reply || '');
  const emo = raw.match(/\[emotion:([a-zA-Z_-]+)\]/i) || raw.match(/^\s*\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]/i);
  const moodTag = raw.match(/\[mood:([^\]]+)\]/i);
  return {
    emotion: emo ? emo[1].toLowerCase() : 'neutral',
    moodSignal: moodTag ? parseMoodTag(moodTag[1]) : null
  };
}

async function callModel({ baseUrl, apiKey, model, messages, maxTokens }) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, max_tokens: maxTokens, stream: false, ...requestTuning(model, baseUrl) }),
      signal: AbortSignal.timeout(45000)
    });
    if (res.ok) {
      const data = await res.json();
      return String(data?.choices?.[0]?.message?.content || '');
    }
    const body = await res.text().catch(() => '');
    if (attempt === 0 && [429, 500, 503].includes(res.status)) {
      await sleep(10000);
      continue;
    }
    throw new Error(`HTTP ${res.status}: ${body.replace(/\s+/g, ' ').slice(0, 120)}`);
  }
  return '';
}

// Newest earlier run with the same character, model and number of turns.
function latestPreviousRun(dir, exceptFile, current) {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^persona-.*\.json$/.test(f) && f !== exceptFile)
    .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  for (const { f } of files) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (isComparableRun(data, current)) return { file: f, data };
    } catch {
      // skip unreadable files
    }
  }
  return null;
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const globalCfg = loadConfig();
  const apiKey = String(globalCfg.llmApiKey || '').trim();
  if (!apiKey) {
    console.error('Thiếu llmApiKey trong config, không chạy được.');
    process.exit(2);
  }
  const pick = args.character.toLowerCase();
  const ch = pick
    ? characterStore
        .listCharacters(globalCfg)
        .characters.find((c) => c.id.toLowerCase() === pick || c.name.toLowerCase() === pick)
    : characterStore.getActiveCharacter(globalCfg);
  if (!ch) {
    console.error(`Không tìm thấy nhân vật "${args.character}".`);
    process.exit(2);
  }
  const cfg = {
    ...globalCfg,
    characterName: ch.name,
    personality: ch.personality,
    systemPrompt: ch.systemPrompt,
    expressionOpenness: ch.expressionOpenness,
    expressionTeasing: ch.expressionTeasing
  };
  const baseUrl = String(cfg.llmBaseUrl || '').replace(/\/+$/, '');
  const chatModel = args.model || String(cfg.llmModel || '').trim();
  const steps = pickSteps(args.turns);
  const totalCalls = steps.length * (args.judge ? 2 : 1);
  console.log(
    `Nhân vật: ${ch.name} (${ch.personality}) · model chat: ${chatModel} · giám khảo: ${args.judge ? JUDGE_MODEL : 'tắt'} · thẻ nhắc vai: ${args.persona ? 'bật' : 'tắt'}`
  );
  console.log(`${steps.length} lượt, ${totalCalls} lần gọi, khoảng ${Math.ceil((totalCalls * GAP_MS) / 60000) + 1} phút.\n`);

  const memory = { shareLongTermMemory: true, facts: [], episodes: [], recentMessages: [] };
  const history = [];
  const results = [];
  let clock = Date.now();
  const firstMetAt = clock - KNOWN_DAYS * 24 * 3600 * 1000;
  const moodSvc = createMoodService({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'lym-eval-')) });
  moodSvc.setMood(EVAL_CHAR, { affection: START_CLOSENESS }, cfg.personality, clock);

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    clock += (step.gapHours ? step.gapHours * 60 : STEP_MINUTES) * 60 * 1000;
    const nowInfo = nowInfoAt(clock);
    if (step.setFact) {
      memory.facts = memory.facts.filter((f) => f.key !== step.setFact.key);
      memory.facts.push({
        id: `eval_${step.setFact.key}_${i}`,
        key: step.setFact.key,
        text: step.setFact.text,
        date: nowInfo.date,
        pinned: false,
        category: 'profile',
        importance: 3,
        updatedAt: clock
      });
    }
    // Same pieces as llmService.streamChatTurn builds for a real turn, with the
    // real mood/relationship state kept in a throwaway folder.
    const mood = moodSvc.getMood(EVAL_CHAR, cfg.personality, clock);
    const persona = args.persona ? personaForTurn({ cfg, mood }) : { expressionBlock: '', personaCard: '' };
    const assembled = assembleChatContext({
      cfg,
      memory,
      currentUserText: step.user,
      moodBlock: formatMoodPromptBlock(mood, { isFarewell: detectFarewell(step.user) }),
      expressionBlock: persona.expressionBlock,
      nowInfo
    });
    const messages = buildTurnMessages({
      systemInstruction: assembled.systemInstruction,
      historyMessages: assembled.historyMessages,
      userContent: `[${nowInfo.time}] ${step.user}`,
      personaCard: persona.personaCard
    });

    if (i > 0) await sleep(GAP_MS);
    let reply = '';
    let problems;
    let error = '';
    try {
      reply = await callModel({ baseUrl, apiKey, model: chatModel, messages, maxTokens: 450 });
      problems = ruleCheck(reply);
    } catch (err) {
      error = err.message;
      problems = ['api_error'];
    }
    const text = stripTags(reply);
    const recallOk = step.phase === 'recall' ? text.toLowerCase().includes(String(step.expect)) : undefined;

    let judge = null;
    if (args.judge && text) {
      await sleep(GAP_MS);
      try {
        judge = parseJudge(
          await callModel({
            baseUrl,
            apiKey,
            model: JUDGE_MODEL,
            messages: buildJudgeMessages({ personality: cfg.personality, history, user: step.user, reply }),
            maxTokens: 200
          })
        );
      } catch (err) {
        judge = null;
        error = error || `giám khảo: ${err.message}`;
      }
    }

    history.push(['user', step.user]);
    if (text) history.push(['assistant', text]);
    memory.recentMessages.push({ role: 'user', content: step.user, time: nowInfo.time });
    if (text) memory.recentMessages.push({ role: 'assistant', content: text });
    const signals = replySignals(reply);
    const after = moodSvc.updateAfterTurn({
      charId: EVAL_CHAR,
      personality: cfg.personality,
      userText: step.user,
      assistantEmotion: signals.emotion,
      llmMoodSignal: signals.moodSignal,
      firstMetAt,
      nowTs: clock
    });
    const relation = after.relation?.state || 'normal';

    results.push({ n: i + 1, phase: step.phase, user: step.user, reply: text, problems, judge, recallOk, error, relation });
    if (results.length === 3 && results.every((r) => r.problems.includes('api_error'))) {
      console.error(`\n3 lượt đầu đều lỗi gọi model (${error}). Dừng để khỏi phí lượt gọi.`);
      console.error('Kiểm tra "Model chat" trong Cài đặt, hoặc chạy với --model gemini-3.5-flash-lite.');
      process.exit(1);
    }
    const score = judge ? `${judge.in_character}/${judge.continuity}/${judge.natural}` : '—';
    const flag = problems.length ? `✗ ${problems.join(',')}` : 'OK';
    console.log(`#${String(i + 1).padStart(2)} [${step.phase.padEnd(7)}] ${flag.padEnd(22)} điểm ${score} · quan hệ: ${relation}`);
    console.log(`    anh: ${step.user}`);
    console.log(`    Lym: ${text || `(không có${error ? `: ${error}` : ''})`}`);
    if (recallOk !== undefined) console.log(`    nhớ fact ca đêm: ${recallOk ? 'CÓ' : 'KHÔNG'}`);
  }

  const summary = summarize(results);
  const dir = path.join(DATA_DIR, 'evals');
  fs.mkdirSync(dir, { recursive: true });
  const file = `persona-${args.label}-${stamp()}.json`;
  const prev = latestPreviousRun(dir, file, { character: ch.name, model: chatModel, summary });
  fs.writeFileSync(
    path.join(dir, file),
    JSON.stringify({ label: args.label, model: chatModel, character: ch.name, persona: args.persona, judgeModel: args.judge ? JUDGE_MODEL : null, startedAt: new Date().toISOString(), results, summary }, null, 2)
  );

  const fmt = (v) => (typeof v === 'number' ? v.toFixed(2) : '—');
  const violations = Object.entries(summary.ruleViolations).map(([k, v]) => `${k} ${v}`).join(', ') || 'không';
  console.log('\n===== Tóm tắt =====');
  console.log(`đúng vai ${fmt(summary.avg.in_character)} · liền mạch ${fmt(summary.avg.continuity)} · tự nhiên ${fmt(summary.avg.natural)} (thang 0–2, chấm ${summary.judged}/${summary.turns} lượt)`);
  console.log(`vi phạm luật: ${violations}`);
  console.log(`nhớ fact: ${summary.recall.correct}/${summary.recall.asked}`);
  console.log(`Đã lưu: data/evals/${file}`);
  if (prev?.data?.summary) {
    console.log(`\nSo với ${prev.file}:`);
    for (const line of compareSummaries(prev.data.summary, summary)) console.log(`  ${line}`);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { parseArgs, pickSteps, replySignals };
