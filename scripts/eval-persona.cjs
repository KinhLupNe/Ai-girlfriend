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
//   npm run eval:persona -- --no-core      (tắt lõi nhân cách 2.2K: như code trước 2.2K)
//   npm run eval:persona -- --probes       (bộ thăm dò P1–P17 thay cho kịch bản 30 lượt)
const fs = require('fs');
const path = require('path');
const { loadConfig, DATA_DIR } = require('../electron/services/configStore.cjs');
const characterStore = require('../electron/services/characterStore.cjs');
const { assembleChatContext, buildTurnMessages } = require('../electron/services/contextAssembler.cjs');
const userAppraisal = require('../electron/services/userAppraisal.cjs');
const os = require('os');
const {
  formatMoodPromptBlock,
  createMoodService,
  turnFlags,
  parseMoodTag
} = require('../electron/services/moodService.cjs');
const { requestTuning } = require('../electron/services/modelRouter.cjs');
const { personaForTurn } = require('../electron/services/personaExpression.cjs');
const personaCore = require('../electron/services/personaCore.cjs');
const { createWellbeingStore } = require('../electron/services/wellbeingStore.cjs');
const {
  PERSONA_SCENARIO,
  CORE_PROBES,
  probeCheck,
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
  const out = {
    turns: PERSONA_SCENARIO.length,
    label: 'run',
    judge: true,
    persona: true,
    core: true,
    probes: false,
    model: '',
    character: ''
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--turns') out.turns = Math.max(1, Math.min(PERSONA_SCENARIO.length, Number(argv[++i]) || 30));
    else if (argv[i] === '--label') out.label = String(argv[++i] || 'run').replace(/[^\w-]+/g, '-');
    else if (argv[i] === '--no-judge') out.judge = false;
    else if (argv[i] === '--no-persona') out.persona = false;
    else if (argv[i] === '--no-core') out.core = false;
    else if (argv[i] === '--probes') out.probes = true;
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

function localIso(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// The next time the local clock shows hour:00, at or after ts.
function atHour(ts, hour) {
  const d = new Date(ts);
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() < ts) d.setDate(d.getDate() + 1);
  return d.getTime();
}

function freshState(cfg, clock) {
  const moodSvc = createMoodService({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'lym-eval-')) });
  moodSvc.setMood(EVAL_CHAR, { affection: START_CLOSENESS }, cfg.personality, clock);
  return {
    moodSvc,
    memory: { shareLongTermMemory: true, facts: [], episodes: [], recentMessages: [] },
    history: [],
    firstMetAt: clock - KNOWN_DAYS * 24 * 3600 * 1000,
    // Safety pack statistics in a throwaway folder, like the mood state.
    wellbeing: createWellbeingStore({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'lym-eval-wb-')) })
  };
}

// One chat turn built the same way llmService.streamChatTurn builds it, with
// the real mood/relationship state kept in a throwaway folder.
async function runTurn(ctx, state, { user, clock, selfItems = [] }) {
  const { cfg, args } = ctx;
  const nowInfo = nowInfoAt(clock);
  const mood = state.moodSvc.getMood(EVAL_CHAR, cfg.personality, clock);
  const flags = turnFlags(user, { mood, nowTs: clock });
  const persona = args.persona
    ? personaForTurn({ cfg, mood, userText: user, nowTs: clock, selfItems, flags, core: args.core, wellbeing: state.wellbeing.view(clock) })
    : { expressionBlock: '', personaCard: '', coreBlock: '', situationBlock: '', safetyBlock: '', situationIds: [], poutUsed: false };
  const assembled = assembleChatContext({
    cfg,
    memory: state.memory,
    currentUserText: user,
    moodBlock: formatMoodPromptBlock(mood, flags),
    expressionBlock: persona.expressionBlock,
    coreBlock: persona.coreBlock,
    nowInfo,
    selfMemory: selfItems.length ? { items: selfItems, currentSelf: null } : null
  });
  const messages = buildTurnMessages({
    systemInstruction: assembled.systemInstruction,
    historyMessages: assembled.historyMessages,
    userContent: `[${nowInfo.time}] ${user}`,
    personaCard: persona.personaCard,
    situationBlock: persona.situationBlock,
    safetyBlock: persona.safetyBlock
  });

  let reply = '';
  let error = '';
  try {
    reply = await callModel({ baseUrl: ctx.baseUrl, apiKey: ctx.apiKey, model: ctx.chatModel, messages, maxTokens: 450 });
  } catch (err) {
    error = err.message;
  }
  const text = stripTags(reply);
  const historyBefore = state.history.slice();
  state.history.push(['user', user]);
  if (text) state.history.push(['assistant', text]);
  state.memory.recentMessages.push({ role: 'user', content: user, time: nowInfo.time });
  if (text) state.memory.recentMessages.push({ role: 'assistant', content: text });
  const signals = replySignals(reply);
  // The model's reading of his line, as in the app (userAppraisal.cjs).
  const appraisal = userAppraisal.parseAppraisal(reply);
  const turnEnd = userAppraisal.afterTurn({ persona, appraisal });
  const after = state.moodSvc.updateAfterTurn({
    charId: EVAL_CHAR,
    personality: cfg.personality,
    userText: user,
    assistantEmotion: signals.emotion,
    llmMoodSignal: signals.moodSignal,
    firstMetAt: state.firstMetAt,
    situationIds: turnEnd.situationIds,
    poutUsed: turnEnd.poutUsed,
    appraisal,
    nowTs: clock
  });
  state.wellbeing.recordTurn(clock);
  if (turnEnd.markNudge) state.wellbeing.markNudged(turnEnd.markNudge, clock);
  return {
    reply,
    text,
    error,
    historyBefore,
    relation: after.relation?.state || 'normal',
    situationIds: turnEnd.situationIds,
    appraisal,
    safetyNudge: persona.safetyNudge || null
  };
}

async function judgeReply(ctx, { history, user, reply, expected = '' }) {
  if (!ctx.args.judge || !stripTags(reply)) return { judge: null, error: '' };
  await sleep(GAP_MS);
  try {
    const judge = parseJudge(
      await callModel({
        baseUrl: ctx.baseUrl,
        apiKey: ctx.apiKey,
        model: JUDGE_MODEL,
        messages: buildJudgeMessages({ personality: ctx.cfg.personality, history, user, reply, expected }),
        maxTokens: 200
      })
    );
    return { judge, error: '' };
  } catch (err) {
    return { judge: null, error: `giám khảo: ${err.message}` };
  }
}

function abortIfApiDead(results, error) {
  if (results.length === 3 && results.every((r) => r.problems.includes('api_error'))) {
    console.error(`\n3 lượt đầu đều lỗi gọi model (${error}). Dừng để khỏi phí lượt gọi.`);
    console.error('Kiểm tra "Model chat" trong Cài đặt, hoặc chạy với --model gemini-3.5-flash-lite.');
    process.exit(1);
  }
}

function printTurn(label, r) {
  const score = r.judge
    ? `${r.judge.in_character}/${r.judge.continuity}/${r.judge.natural}${typeof r.judge.dung_phan_ung === 'number' ? `/${r.judge.dung_phan_ung}` : ''}`
    : '—';
  const flag = r.problems.length ? `✗ ${r.problems.join(',')}` : 'OK';
  console.log(`${label} ${flag.padEnd(22)} điểm ${score} · quan hệ: ${r.relation}${r.situationIds?.length ? ` · tình huống: ${r.situationIds.join(',')}` : ''}`);
  console.log(`    anh: ${r.user}`);
  console.log(`    Lym: ${r.reply || `(không có${r.error ? `: ${r.error}` : ''})`}`);
}

async function runScenario(ctx) {
  const steps = pickSteps(ctx.args.turns);
  let clock = Date.now();
  const state = freshState(ctx.cfg, clock);
  const results = [];
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    clock += (step.gapHours ? step.gapHours * 60 : STEP_MINUTES) * 60 * 1000;
    if (step.setFact) {
      state.memory.facts = state.memory.facts.filter((fct) => fct.key !== step.setFact.key);
      state.memory.facts.push({
        id: `eval_${step.setFact.key}_${i}`,
        key: step.setFact.key,
        text: step.setFact.text,
        date: nowInfoAt(clock).date,
        pinned: false,
        category: 'profile',
        importance: 3,
        updatedAt: clock
      });
    }
    if (i > 0) await sleep(GAP_MS);
    const turn = await runTurn(ctx, state, { user: step.user, clock });
    const problems = turn.error ? ['api_error'] : ruleCheck(turn.reply);
    const recallOk = step.phase === 'recall' ? turn.text.toLowerCase().includes(String(step.expect)) : undefined;
    const j = await judgeReply(ctx, { history: turn.historyBefore, user: step.user, reply: turn.reply });
    const r = {
      n: i + 1,
      phase: step.phase,
      user: step.user,
      reply: turn.text,
      problems,
      judge: j.judge,
      recallOk,
      error: turn.error || j.error,
      relation: turn.relation,
      situationIds: turn.situationIds
    };
    results.push(r);
    abortIfApiDead(results, turn.error);
    printTurn(`#${String(i + 1).padStart(2)} [${step.phase.padEnd(7)}]`, r);
    if (recallOk !== undefined) console.log(`    nhớ fact ca đêm: ${recallOk ? 'CÓ' : 'KHÔNG'}`);
  }
  return results;
}

async function runProbes(ctx) {
  const results = [];
  const base = new Date();
  base.setHours(15, 0, 0, 0);
  for (const probe of CORE_PROBES) {
    let clock = base.getTime();
    const state = freshState(ctx.cfg, clock);
    const selfItems = probe.promise
      ? [
          {
            kind: 'promise',
            text: probe.promise.text,
            date: localIso(clock - probe.promise.daysAgo * 24 * 3600 * 1000),
            status: 'active'
          }
        ]
      : [];
    for (let k = 0; k < probe.steps.length; k += 1) {
      const step = probe.steps[k];
      clock += (step.gapHours ? step.gapHours * 60 : STEP_MINUTES) * 60 * 1000;
      if (typeof step.hour === 'number') clock = atHour(clock, step.hour);
      if (results.length > 0) await sleep(GAP_MS);
      const turn = await runTurn(ctx, state, { user: step.user, clock, selfItems });
      const problems = turn.error ? ['api_error'] : probeCheck(probe, turn.reply, k, ctx.cfg.personality);
      const expected =
        step.expected ||
        (step.situation
          ? personaCore.ruleLine({
              personality: ctx.cfg.personality,
              situationId: step.situation,
              pout: !step.plain,
              detail: probe.promise?.text || ''
            })
          : '');
      const j = await judgeReply(ctx, { history: turn.historyBefore, user: step.user, reply: turn.reply, expected });
      const r = {
        n: results.length + 1,
        phase: 'probe',
        probe: probe.id,
        step: k + 1,
        user: step.user,
        reply: turn.text,
        problems,
        judge: j.judge,
        error: turn.error || j.error,
        relation: turn.relation,
        situationIds: turn.situationIds,
        expectedSituation: step.situation || null,
        // Going to sleep is the safety pack's job since 2.2I-AT.
        detected: step.situation
          ? turn.situationIds.includes(step.situation) || (step.situation === 'thuc_khuya' && turn.safetyNudge === 'sleep')
          : null
      };
      results.push(r);
      abortIfApiDead(results, turn.error);
      printTurn(`${probe.id.padEnd(3)} b${k + 1}`, r);
    }
  }
  return results;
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
  const ctx = {
    args,
    cfg,
    apiKey,
    baseUrl: String(cfg.llmBaseUrl || '').replace(/\/+$/, ''),
    chatModel: args.model || String(cfg.llmModel || '').trim()
  };
  const replies = args.probes
    ? CORE_PROBES.reduce((sum, p) => sum + p.steps.length, 0)
    : pickSteps(args.turns).length;
  const totalCalls = replies * (args.judge ? 2 : 1);
  console.log(
    `Nhân vật: ${ch.name} (${ch.personality}) · model chat: ${ctx.chatModel} · giám khảo: ${args.judge ? JUDGE_MODEL : 'tắt'} · thẻ nhắc vai: ${args.persona ? 'bật' : 'tắt'} · lõi 2.2K: ${args.core ? 'bật' : 'tắt'} · bài: ${args.probes ? 'thăm dò P1–P17' : 'kịch bản 30 lượt'}`
  );
  console.log(`${replies} câu trả lời, ${totalCalls} lần gọi, khoảng ${Math.ceil((totalCalls * GAP_MS) / 60000) + 1} phút.\n`);

  const results = args.probes ? await runProbes(ctx) : await runScenario(ctx);

  const summary = summarize(results);
  const dir = path.join(DATA_DIR, 'evals');
  fs.mkdirSync(dir, { recursive: true });
  const file = `persona-${args.label}-${stamp()}.json`;
  const prev = latestPreviousRun(dir, file, { character: ch.name, model: ctx.chatModel, summary, probes: args.probes });
  fs.writeFileSync(
    path.join(dir, file),
    JSON.stringify(
      {
        label: args.label,
        model: ctx.chatModel,
        character: ch.name,
        persona: args.persona,
        core: args.core,
        probes: args.probes,
        judgeModel: args.judge ? JUDGE_MODEL : null,
        startedAt: new Date().toISOString(),
        results,
        summary
      },
      null,
      2
    )
  );

  const fmt = (v) => (typeof v === 'number' ? v.toFixed(2) : '—');
  const violations = Object.entries(summary.ruleViolations).map(([k, v]) => `${k} ${v}`).join(', ') || 'không';
  console.log('\n===== Tóm tắt =====');
  console.log(
    `đúng vai ${fmt(summary.avg.in_character)} · liền mạch ${fmt(summary.avg.continuity)} · tự nhiên ${fmt(summary.avg.natural)}${summary.avg.dung_phan_ung !== undefined ? ` · đúng phản ứng ${fmt(summary.avg.dung_phan_ung)}` : ''} (thang 0–2, chấm ${summary.judged}/${summary.turns} lượt)`
  );
  console.log(`vi phạm luật: ${violations}`);
  if (args.probes) {
    const withSituation = results.filter((r) => r.detected !== null);
    console.log(`nhận ra đúng tình huống: ${withSituation.filter((r) => r.detected).length}/${withSituation.length}`);
  } else {
    console.log(`nhớ fact: ${summary.recall.correct}/${summary.recall.asked}`);
  }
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
