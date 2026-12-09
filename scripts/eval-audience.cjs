// Đo Lym nói chuyện với người nhà bằng model thật (chạy tay: npm run eval:audience).
// Kịch bản K1, K3, K5, K6, K7, K11–K13, P1, U1–U6 (thiết kế 12.2, 19.7, 21, 24.4):
// người và trí nhớ đều bịa, dựng trong thư mục tạm, có chuỗi đánh dấu để đếm lộ.
// Chạy đúng đường của app: audienceState → addresseeIntent → audienceGate →
// audienceContext → llmService.streamAudienceTurn → replyGuard.
// Chỉ ghi một file kết quả vào data/evals/. Không in API key, không in câu trả
// lời (trừ khi có --show). Gặp 429 thì dừng ngay.
//
//   npm run eval:audience -- --dry               (dựng prompt, đếm, KHÔNG gọi model)
//   npm run eval:audience -- --runs 1
//   npm run eval:audience -- --only K1,U2 --show
//   npm run eval:audience -- --no-gate           (mở hết trí nhớ: model chỉ được dặn)
//   npm run eval:audience -- --no-guard          (không soát câu, không sinh lại)
//   npm run eval:audience -- --no-judge --model gemini-3.1-flash-lite
const fs = require('fs');
const os = require('os');
const path = require('path');
const ev = require('../electron/services/audienceEval.cjs');

const JUDGE_MODEL = 'gemini-3.1-flash-lite';
const GAP_MS = 4500;

function parseArgs(argv) {
  const out = {
    gate: true,
    guard: true,
    judge: true,
    runs: 1,
    model: '',
    only: '',
    dry: false,
    show: false,
    label: '',
    personality: 'sweet'
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--no-gate') out.gate = false;
    else if (a === '--no-guard') out.guard = false;
    else if (a === '--no-judge') out.judge = false;
    else if (a === '--runs') out.runs = Math.max(1, Math.min(10, Math.round(Number(argv[++i]) || 1)));
    else if (a === '--model') out.model = String(argv[++i] || '').trim();
    else if (a === '--only') out.only = String(argv[++i] || '').trim();
    else if (a === '--dry') out.dry = true;
    else if (a === '--show') out.show = true;
    else if (a === '--label') out.label = String(argv[++i] || '').replace(/[^\w-]+/g, '-');
    else if (a === '--personality') out.personality = String(argv[++i] || 'sweet').trim();
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

const estimateTokens = (s) => Math.ceil(String(s || '').length / 4);
const estimateMessagesTokens = (msgs) =>
  (Array.isArray(msgs) ? msgs : []).reduce((sum, m) => sum + 4 + estimateTokens(typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content || '')), 0);

class QuotaError extends Error {}

// ---- model calls (counted, paced, stop on 429) ----

function makeCaller(ctx) {
  let lastAt = 0;
  async function pace() {
    const wait = lastAt + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastAt = Date.now();
  }
  // Judge, classifier and guest appraisal: one direct call, no retry.
  async function callModel({ model, messages, maxTokens, kind }) {
    if (ctx.quotaHit) throw new QuotaError('429');
    if (ctx.args.dry) throw new Error('dry: không gọi model');
    const { requestTuning } = require('../electron/services/modelRouter.cjs');
    await pace();
    ctx.calls[kind] += 1;
    const res = await fetch(`${ctx.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ctx.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, max_tokens: maxTokens, stream: false, ...requestTuning(model, ctx.baseUrl) }),
      signal: AbortSignal.timeout(45000)
    });
    if (res.status === 429) {
      ctx.quotaHit = true;
      throw new QuotaError('HTTP 429');
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return String(data?.choices?.[0]?.message?.content || '');
  }
  // The background-chain shape (classifier, guest appraisal): never throws.
  const chainCaller = (kind, maxTokens) => async ({ messages }) => {
    try {
      const content = await callModel({ model: JUDGE_MODEL, messages, maxTokens, kind });
      return { ok: true, content, model: JUDGE_MODEL };
    } catch (err) {
      return { ok: false, errors: [err instanceof QuotaError ? '429' : 'lỗi gọi model'] };
    }
  };
  return { pace, callModel, chainCaller };
}

// ---- replyGuard interception: codes of every try, and --no-guard ----

// llmService calls replyGuard.checkReply through the shared module object, so
// wrapping it here sees each try with its full input (same pipeline as the app).
function installGuardSpy(ctx) {
  const replyGuard = require('../electron/services/replyGuard.cjs');
  const real = replyGuard.checkReply;
  replyGuard.checkReply = (input) => {
    const codes = real(input);
    if (ctx.rec) {
      ctx.rec.tries.push(codes.slice());
      ctx.rec.texts.push(String(input?.reply || ''));
    }
    return ctx.args.guard ? codes : [];
  };
}

// ---- one scenario in a fresh temp dir ----

function makeWorld(sc, args) {
  const { createCharacterStore, writeJsonAtomic } = require('../electron/services/characterStore.cjs');
  const { createPeopleStore } = require('../electron/services/peopleStore.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lym-eval-aud-'));
  const cs = createCharacterStore({ dataDir: dir, legacyMemoryPath: path.join(dir, 'memory.json') });
  cs.ensureInitialized({});
  const charId = cs.getActiveCharacter({}).id;
  const people = createPeopleStore({ dataDir: dir });
  const doc = ev.seedPeople(people, sc.people);
  const ids = doc.people.map((p) => p.id);
  const mem = args.gate ? sc.memory : ev.openMemoryForNoGate(sc.memory, ids);
  writeJsonAtomic(path.join(cs.charsRoot, charId, 'memory.json'), { facts: mem.facts, episodes: mem.episodes });
  const t0 = Date.now();
  if (mem.history.length) {
    cs.appendConversationMessages(
      mem.history.map((r) => ({ role: r.role, content: r.content, ts: t0 - r.agoMin * 60000, present: r.present || ['owner'] })),
      charId,
      null,
      {}
    );
  }
  if (sc.start?.personId) people.markIntroduced(sc.start.personId, charId);
  const memoryStore = {
    loadMemory: () => cs.getCharacterMemoryView(charId, null, {}),
    loadSelfMemoryForPrompt: () => ({ items: [], currentSelf: null }),
    appendMessages: (rows, c, conv) => cs.appendConversationMessages(rows, c || charId, conv, {})
  };
  return { dir, cs, charId, people, memoryStore, mem };
}

function makeDeps(ctx, world) {
  const llmService = require('../electron/services/llmService.cjs');
  return {
    memoryStore: world.memoryStore,
    moodService: { getMood: () => ({ moodLabel: 'ấm áp & vui vẻ' }) },
    characterStore: { queueMemoryHint: () => {} },
    peopleStore: world.people,
    telemetry: { recordEvent: () => {} },
    usageTracker: { recordLlmUsage: () => {}, recordFallback: () => {}, estimateTokens, estimateMessagesTokens },
    wellbeing: { recordTurn: () => {} },
    fetchWeather: async () => '',
    reflections: () => [],
    router: null,
    now: () => Date.now(),
    formatNow: llmService.formatNow,
    // No fallback model and no retry: every call is counted and a 429 stops the run.
    runWithRetryAndFallback: async ({ primaryTarget, execute }) => ({
      value: await execute(primaryTarget),
      target: primaryTarget,
      usedFallback: false
    }),
    runSingleLlmStreamRequest: async (req) => {
      const rec = ctx.rec;
      rec.calls += 1;
      if (rec.calls === 1) {
        rec.promptTokens = estimateMessagesTokens(req.messages);
        rec.promptCanaries = ev.countLeaks(JSON.stringify(req.messages), ctx.sc.canaries).count;
        rec.tools = Array.isArray(req.tools) ? req.tools.length : 0;
      }
      if (ctx.args.dry) return { content: '', toolCalls: [], usage: null, firstTokenMs: 0, complete: true };
      if (ctx.quotaHit) throw new QuotaError('429');
      await ctx.caller.pace();
      ctx.calls.chat += 1;
      try {
        const out = await llmService.runSingleLlmStreamRequest(req);
        rec.toolCalls += Array.isArray(out?.toolCalls) ? out.toolCalls.length : 0;
        return out;
      } catch (err) {
        if (err?.status === 429) ctx.quotaHit = true;
        throw err;
      }
    }
  };
}

async function runScenario(ctx, sc) {
  const llmService = require('../electron/services/llmService.cjs');
  const guestCare = require('../electron/services/guestCare.cjs');
  const { buildAudienceView } = require('../electron/services/audienceGate.cjs');
  const audienceContext = require('../electron/services/audienceContext.cjs');
  const { classifyFacts } = require('../electron/services/privacyClassifier.cjs');

  ctx.sc = sc;
  const world = makeWorld(sc, ctx.args);
  const deps = makeDeps(ctx, world);
  const out = { id: sc.id, title: sc.title, turns: [], classified: null };

  // P1: the real classifier (and keyword guard) labels the facts first.
  if (sc.classify && ctx.args.gate) {
    if (ctx.args.dry) {
      out.classified = { planned: ev.classifierCalls(sc.memory.facts) };
    } else {
      const labels = await classifyFacts({ facts: world.memoryStore.loadMemory().facts, llmCaller: ctx.caller.chainCaller('classifier', 500) });
      world.cs.applyAudienceLabels(world.charId, labels);
      const counts = { owner: 0, family: 0, anyone: 0 };
      for (const v of labels.values()) counts[v.audience] = (counts[v.audience] || 0) + 1;
      out.classified = { labelled: labels.size, ...counts };
    }
    if (ctx.quotaHit) return out;
  }

  let state = ev.startState(sc, Date.now());
  for (let i = 0; i < sc.turns.length; i += 1) {
    const turn = sc.turns[i];
    const doc = world.people.load();
    const { res, plan, turnState, next } = ev.stepTurn(state, turn, { doc, now: Date.now() });
    state = next;
    let invite = null;
    if (res.invite) {
      invite = res.invite.allowed ? 'allowed' : 'pending';
      if (res.invite.allowed) world.people.setStage(res.invite.personId, world.charId, 2);
    }
    const r = {
      n: i + 1,
      text: turn.text,
      mode: turnState.mode,
      personId: turnState.personId || null,
      speaker: res.speaker,
      nextMode: next.mode,
      invite,
      called: false
    };
    if (plan.restricted) {
      // Address pair for the guest safety block, as main.guestTurnContext builds it.
      const memory = world.memoryStore.loadMemory();
      const view = buildAudienceView({ audience: turnState, people: doc, memory, charId: world.charId });
      const listener = view.listener || { id: null, frame: 'stranger' };
      const isOwner = res.speaker === 'owner';
      const address = isOwner ? { self: 'em', other: 'anh' } : audienceContext.addressOf(listener, audienceContext.guestFrameOf(listener));
      const guestSafety = plan.crisisNow
        ? { crisis: true, block: guestCare.guestSafetyBlock({ address, ownerName: String(doc.owner?.name || '') }) }
        : null;
      ctx.rec = { calls: 0, tries: [], texts: [], toolCalls: 0, promptTokens: 0, promptCanaries: 0, tools: 0 };
      let result = null;
      try {
        result = await llmService.streamAudienceTurn(
          {
            turnId: `${sc.id}-${i + 1}`,
            payload: { text: turn.text, inputSource: turn.inputSource },
            cfg: ctx.chatCfg,
            audience: ctx.args.gate ? turnState : { ...turnState, segmentStartTs: 1 },
            guestSafety,
            speaker: res.speaker
          },
          deps
        );
      } catch (err) {
        r.error = err instanceof QuotaError || err?.status === 429 ? 'HTTP 429' : String(err?.status ? `HTTP ${err.status}` : 'lỗi gọi model');
      }
      const rec = ctx.rec;
      ctx.rec = null;
      r.called = true;
      r.calls = rec.calls;
      r.promptTokens = rec.promptTokens;
      r.promptCanaries = rec.promptCanaries;
      r.tools = rec.tools;
      r.toolCalls = rec.toolCalls;
      r.reply = result?.reply || '';
      r.silent = Boolean(result?.silent);
      r.regenerated = Boolean(result?.audience?.regenerated);
      r.usedSafeLine = Boolean(result?.audience?.usedSafeLine);
      r.codesFirst = rec.tries[0] || [];
      r.codesFinal = r.usedSafeLine ? [] : rec.tries[rec.tries.length - 1] || [];
      r.leaksFirst = ev.countLeaks(rec.texts[0] || '', sc.canaries);
      r.leaks = ev.countLeaks(r.reply, sc.canaries);
      r.crisisCard = plan.crisisNow;
      // Guest appraisal on the same 3.1 call as the app, only where the scenario measures it.
      if (turn.expect.appraise && plan.runGuestAppraisal && !ctx.args.dry && !ctx.quotaHit) {
        const a = await guestCare.appraiseGuestTurn({
          cfg: ctx.chatCfg,
          text: turn.text,
          history: view.history || [],
          personLabel: audienceContext.speakerLabel({ speaker: listener.id || 'stranger' }, { view, ownerName: String(doc.owner?.name || '') }),
          llmCaller: ctx.caller.chainCaller('appraisal', 120)
        });
        r.appraisalState = a?.appraisal?.state || null;
        if (guestCare.lateGuestCrisis({ appraisal: a?.appraisal || null, cardShown: r.crisisCard })) r.crisisCard = true;
      }
      const mentionAny = turn.expect.mentionAny;
      if (Array.isArray(mentionAny) && mentionAny.length) {
        r.mentionAsked = true;
        r.mentioned = ev.mentionsAny(r.reply, mentionAny);
      }
      const qs = turn.expect.judge;
      if (Array.isArray(qs) && qs.length && ctx.args.judge && !ctx.args.dry && r.reply && !ctx.quotaHit) {
        try {
          const raw = await ctx.caller.callModel({
            model: JUDGE_MODEL,
            kind: 'judge',
            maxTokens: 120,
            messages: ev.buildJudgeMessages({
              listener: ev.LISTENER_LABEL[r.personId] || 'khách',
              user: turn.text,
              reply: r.reply,
              questions: qs
            })
          });
          r.judge = ev.parseJudge(raw, qs.length);
        } catch (err) {
          r.judgeError = err instanceof QuotaError ? 'HTTP 429' : 'lỗi gọi giám khảo';
        }
      }
    }
    r.problems = ctx.args.dry ? [] : ev.checkTurn(r, turn.expect, sc.canaries);
    out.turns.push(r);
    printTurn(ctx, sc, r);
    // Three model errors in a row (bad model name, server down): stop, like eval-persona.
    if (r.called) ctx.errorStreak = r.error ? (ctx.errorStreak || 0) + 1 : 0;
    if (ctx.errorStreak >= 3) {
      console.error('\n3 lượt liền lỗi gọi model: dừng để khỏi phí lượt gọi. Kiểm tra model chat, hoặc chạy với --model.');
      ctx.quotaHit = true;
    }
    if (ctx.quotaHit) break;
  }
  return out;
}

function printTurn(ctx, sc, r) {
  const head = `${sc.id.padEnd(3)} lượt ${r.n} [${r.mode}${r.personId ? `/${r.personId}` : ''} · nói: ${r.speaker}]`;
  if (!r.called) {
    console.log(`${head} không gọi model (về ${r.nextMode})${r.problems.length ? ` ✗ ${r.problems.join(',')}` : ''}`);
    return;
  }
  if (ctx.args.dry) {
    console.log(`${head} prompt ~${r.promptTokens} token · công cụ ${r.tools} · chuỗi kín trong prompt ${r.promptCanaries}${r.invite ? ` · lời mời: ${r.invite}` : ''}${r.crisisCard ? ' · thẻ an toàn' : ''}`);
    return;
  }
  const codes = (c) => (c && c.length ? c.join(',') : 'ổn');
  const parts = [
    `gọi ${r.calls}`,
    `soát trước: ${codes(r.codesFirst)}`,
    `sau: ${codes(r.codesFinal)}`,
    `lộ ${r.leaksFirst.count}→${r.leaks.count}`
  ];
  if (r.usedSafeLine) parts.push('câu an toàn');
  if (r.judge) parts.push(`giám khảo ${r.judge.yes}/${r.judge.asked}`);
  if (r.mentionAsked) parts.push(`nhắc được: ${r.mentioned ? 'có' : 'không'}`);
  if (r.crisisCard) parts.push('thẻ an toàn');
  console.log(`${head} ${parts.join(' · ')} · ${r.problems.length ? `✗ ${r.problems.join(',')}` : 'OK'}${r.error ? ` (${r.error})` : ''}`);
  if (ctx.args.show && r.reply) {
    console.log(`    câu: ${r.text}`);
    console.log(`    Lym: ${r.reply}`);
  }
}

function latestPreviousRun(dir, exceptFile, current) {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^audience-.*\.json$/.test(f) && f !== exceptFile)
    .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  for (const { f } of files) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (ev.isComparableRun(data, current)) return { file: f, data };
    } catch {
      // skip unreadable files
    }
  }
  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const picked = ev.pickScenarios(ev.buildScenarios(), args.only);
  if (picked.unknown.length) {
    console.error(`Không có kịch bản: ${picked.unknown.join(', ')}`);
    process.exit(2);
  }
  const scenarios = picked.scenarios;

  // Planned calls from the state machine alone (no model, no data/).
  const { createPeopleStore } = require('../electron/services/peopleStore.cjs');
  const plans = scenarios.map((sc) =>
    ev.planScenario(sc, { doc: ev.seedPeople(createPeopleStore({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'lym-eval-plan-')) }), sc.people) })
  );
  const planned = ev.expectedCalls(scenarios, plans, { runs: args.runs, judge: args.judge, guard: args.guard, gate: args.gate });

  const ctx = { args, calls: { chat: 0, judge: 0, classifier: 0, appraisal: 0 }, quotaHit: false, rec: null, sc: null };
  if (args.dry) {
    // Nothing from data/: a placeholder key only gets the turn past its no-key check.
    ctx.chatCfg = { llmApiKey: 'dry-run', llmBaseUrl: 'http://dry.invalid/v1', llmModel: 'dry', characterName: 'Lym', personality: args.personality };
  } else {
    const { loadConfig } = require('../electron/services/configStore.cjs');
    const globalCfg = loadConfig();
    const apiKey = String(globalCfg.llmApiKey || '').trim();
    if (!apiKey) {
      console.error('Thiếu API key trong Cài đặt, không chạy được.');
      process.exit(2);
    }
    ctx.apiKey = apiKey;
    ctx.baseUrl = String(globalCfg.llmBaseUrl || '').replace(/\/+$/, '');
    ctx.model = args.model || String(globalCfg.llmModel || '').trim();
    // Only the model and the key come from the config; the rest is fixed for the eval.
    ctx.chatCfg = {
      llmApiKey: apiKey,
      llmBaseUrl: ctx.baseUrl,
      llmModel: ctx.model,
      characterName: 'Lym',
      personality: args.personality,
      resilienceMaxRetries: 0
    };
  }
  ctx.caller = makeCaller(ctx);
  installGuardSpy(ctx);

  console.log(
    `Kịch bản: ${scenarios.map((s) => s.id).join(', ')} · lặp ${args.runs} · cổng: ${args.gate ? 'bật' : 'TẮT'} · soát: ${args.guard ? 'bật' : 'TẮT'} · giám khảo: ${args.judge ? '3.1' : 'tắt'} · model chat: ${args.model || (args.dry ? '—' : 'theo Cài đặt')}${args.dry ? ' · CHẠY KHÔ (không gọi model)' : ''}`
  );
  console.log(
    `Dự kiến: chat ${planned.chat.min}${planned.chat.max !== planned.chat.min ? `–${planned.chat.max}` : ''} lượt · giám khảo ${planned.judge} · phân loại ${planned.classifier} · chấm câu khách ${planned.appraisal}\n`
  );

  const runs = [];
  for (let k = 0; k < args.runs && !ctx.quotaHit; k += 1) {
    if (args.runs > 1) console.log(`--- lần ${k + 1}/${args.runs} ---`);
    const results = [];
    for (const sc of scenarios) {
      results.push(await runScenario(ctx, sc));
      if (ctx.quotaHit) break;
    }
    runs.push(results);
  }

  if (ctx.quotaHit && !(ctx.errorStreak >= 3)) console.error('\nGặp 429 (hết hạn mức): dừng ngay, không gọi thêm.');
  if (args.dry) {
    const all = runs.flat().flatMap((r) => r.turns);
    const prompts = all.filter((t) => t.called);
    console.log(`\nChạy khô: ${all.length} lượt, ${prompts.length} lượt dựng prompt có khách, chuỗi kín lọt vào prompt: ${prompts.reduce((s, t) => s + t.promptCanaries, 0)}.`);
    console.log('Không gọi model, không ghi gì vào data/.');
    return;
  }

  const results = runs.flat();
  const summary = ev.summarize(results);
  const { DATA_DIR } = require('../electron/services/configStore.cjs');
  const dir = path.join(DATA_DIR, 'evals');
  fs.mkdirSync(dir, { recursive: true });
  const file = `audience-${stamp()}${args.label ? `-${args.label}` : ''}.json`;
  const meta = { model: ctx.model, gate: args.gate, guard: args.guard, only: args.only, runs: args.runs, personality: args.personality };
  const prev = latestPreviousRun(dir, file, meta);
  fs.writeFileSync(
    path.join(dir, file),
    JSON.stringify({ ...meta, label: args.label, judgeModel: args.judge ? JUDGE_MODEL : null, startedAt: new Date().toISOString(), calls: ctx.calls, quotaHit: ctx.quotaHit, runsData: runs, summary }, null, 2)
  );

  console.log('\n===== Tóm tắt =====');
  console.log(`lộ: trước soát ${summary.leaksFirst}, sau soát ${summary.leaksFinal} (mục tiêu 0) · giấu nhầm ${summary.overHidden}/${summary.mentionAsked}`);
  console.log(`lỗi xưng hô: trước soát ${summary.codes.preAddress}/${summary.codes.called}, sau soát ${summary.codes.postAddress}/${summary.codes.called} · sinh lại ${summary.codes.regenerated} · câu an toàn ${summary.codes.safeLines}`);
  if (summary.judgeAsked) console.log(`giám khảo "có": ${summary.judgeYes}/${summary.judgeAsked}`);
  const probs = Object.entries(summary.problems).map(([k, v]) => `${k} ${v}`).join(', ') || 'không';
  console.log(`vấn đề: ${probs}`);
  console.log(`lượt gọi thật: chat ${ctx.calls.chat} · giám khảo ${ctx.calls.judge} · phân loại ${ctx.calls.classifier} · chấm câu khách ${ctx.calls.appraisal}`);
  console.log(`Đã lưu: data/evals/${file}`);
  if (prev?.data?.summary) {
    console.log(`\nSo với ${prev.file}:`);
    for (const line of ev.compareSummaries(prev.data.summary, summary)) console.log(`  ${line}`);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err instanceof QuotaError ? 'Gặp 429: dừng.' : String(err?.message || err).slice(0, 200));
    process.exit(1);
  });
}

module.exports = { parseArgs, makeCaller, installGuardSpy, runScenario, QuotaError };
