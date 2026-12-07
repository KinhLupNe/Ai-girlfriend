const test = require('node:test');
const assert = require('node:assert/strict');
const {
  foldSystemForModel,
  trimMessagesToBudget,
  resolveMemoryChain,
  callMemoryLlm
} = require('../electron/services/memoryLlm.cjs');
const { createModelRouter } = require('../electron/services/modelRouter.cjs');
const { estimateMessagesTokens } = require('../electron/services/usageTracker.cjs');

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai/';
const baseCfg = {
  llmBaseUrl: GEMINI_BASE,
  llmApiKey: 'test-key',
  llmModel: 'gemini-3.5-flash-lite'
};

function okResponse(content) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }),
    text: async () => ''
  };
}

function errResponse(status, body = 'err') {
  return { ok: false, status, json: async () => ({}), text: async () => body };
}

function fakeFetch(byModel) {
  const calls = [];
  const fn = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, model: body.model, messages: body.messages, body });
    const handler = byModel[body.model];
    if (!handler) return errResponse(404, 'no such model');
    return handler(opts);
  };
  fn.calls = calls;
  return fn;
}

const noopUsage = () => {};

// Explicit Gemma-first chain for the fall-through tests below.
const gemmaFirstCfg = {
  ...baseCfg,
  memoryModelChain: ['gemma-4-31b-it', 'gemma-4-26b-a4b-it', 'gemini-3.1-flash-lite']
};

test('foldSystemForModel gộp system cho gemma, giữ nguyên cho gemini', () => {
  const msgs = [
    { role: 'system', content: 'SYS' },
    { role: 'user', content: 'USER' }
  ];
  assert.deepEqual(foldSystemForModel('gemma-4-31b-it', msgs), [{ role: 'user', content: 'SYS\n\nUSER' }]);
  assert.equal(foldSystemForModel('gemini-3.1-flash-lite', msgs), msgs);
});

test('resolveMemoryChain mặc định cho Gemini endpoint', () => {
  assert.deepEqual(resolveMemoryChain(baseCfg), [
    'gemini-3.1-flash-lite',
    'gemma-4-26b-a4b-it',
    'gemma-4-31b-it'
  ]);
});

test('resolveMemoryChain loại model chat và bỏ trùng', () => {
  const chain = resolveMemoryChain({
    ...baseCfg,
    llmModel: 'gemini-3.1-flash-lite',
    memoryModelChain: ['gemma-4-31b-it', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']
  });
  assert.deepEqual(chain, ['gemma-4-31b-it']);
});

test('resolveMemoryChain đưa memoryModel lên đầu khi bật model riêng', () => {
  const chain = resolveMemoryChain({
    ...baseCfg,
    memorySeparateModel: true,
    memoryModel: 'gemma-4-26b-a4b-it'
  });
  assert.deepEqual(chain, ['gemma-4-26b-a4b-it', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']);
});

test('chuỗi bỏ qua 503 và không dùng model chat', async () => {
  const router = createModelRouter();
  const fetchImpl = fakeFetch({
    'gemma-4-31b-it': () => errResponse(503, 'high demand'),
    'gemma-4-26b-a4b-it': () => okResponse('{"ok":true}'),
    'gemini-3.5-flash-lite': () => okResponse('SHOULD NOT BE USED')
  });
  const out = await callMemoryLlm({
    cfg: gemmaFirstCfg,
    messages: [
      { role: 'system', content: 'SYS' },
      { role: 'user', content: 'U' }
    ],
    router,
    fetchImpl,
    recordUsage: noopUsage
  });
  assert.equal(out.ok, true);
  assert.equal(out.model, 'gemma-4-26b-a4b-it');
  assert.equal(out.content, '{"ok":true}');
  assert.deepEqual(fetchImpl.calls.map((c) => c.model), ['gemma-4-31b-it', 'gemma-4-26b-a4b-it']);
  assert.equal(fetchImpl.calls[1].messages[0].role, 'user');
  assert.equal(router.isCoolingDown('gemma-4-31b-it'), true);
});

test('model đang cooldown hoặc gần hết RPM bị bỏ qua, không tốn request', async () => {
  const router = createModelRouter();
  router.markFailure('gemma-4-31b-it', Object.assign(new Error('x'), { status: 503 }));
  for (let i = 0; i < 28; i += 1) router.record('gemma-4-26b-a4b-it');
  const fetchImpl = fakeFetch({ 'gemini-3.1-flash-lite': () => okResponse('done') });
  const out = await callMemoryLlm({
    cfg: gemmaFirstCfg,
    messages: [{ role: 'user', content: 'U' }],
    router,
    fetchImpl,
    recordUsage: noopUsage
  });
  assert.equal(out.ok, true);
  assert.deepEqual(fetchImpl.calls.map((c) => c.model), ['gemini-3.1-flash-lite']);
});

test('mọi model lỗi → {ok:false, reason:"models_busy"}', async () => {
  const fetchImpl = fakeFetch({
    'gemma-4-31b-it': () => errResponse(503),
    'gemma-4-26b-a4b-it': () => errResponse(503),
    'gemini-3.1-flash-lite': () => errResponse(429, 'PerMinute')
  });
  const out = await callMemoryLlm({
    cfg: gemmaFirstCfg,
    messages: [{ role: 'user', content: 'U' }],
    router: createModelRouter(),
    fetchImpl,
    recordUsage: noopUsage
  });
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'models_busy');
  assert.equal(out.errors.length, 3);
});

test('thiếu API key → {ok:false, reason:"no_api_key"}', async () => {
  const out = await callMemoryLlm({
    cfg: { ...baseCfg, llmApiKey: '' },
    messages: [{ role: 'user', content: 'U' }],
    router: createModelRouter(),
    fetchImpl: fakeFetch({}),
    recordUsage: noopUsage
  });
  assert.equal(out.reason, 'no_api_key');
});

test('timeout → coi như lỗi, sang model kế', async () => {
  const fetchImpl = fakeFetch({
    'gemma-4-31b-it': (opts) =>
      new Promise((_resolve, reject) => {
        opts.signal.addEventListener('abort', () => {
          const e = new Error('aborted');
          e.name = 'AbortError';
          reject(e);
        });
      }),
    'gemma-4-26b-a4b-it': () => okResponse('late but fine')
  });
  const out = await callMemoryLlm({
    cfg: gemmaFirstCfg,
    messages: [{ role: 'user', content: 'U' }],
    router: createModelRouter(),
    fetchImpl,
    recordUsage: noopUsage,
    timeoutMs: 50
  });
  assert.equal(out.ok, true);
  assert.equal(out.model, 'gemma-4-26b-a4b-it');
});

test('trimMessagesToBudget cắt transcript dài về ≤ 6000 token', () => {
  const lines = Array.from({ length: 2000 }, (_, i) => `[10:${i % 60}] Anh: dòng tin nhắn số ${i} khá dài một chút`);
  const msgs = [
    { role: 'system', content: 'SYS' },
    { role: 'user', content: lines.join('\n') }
  ];
  const out = trimMessagesToBudget(msgs, 6000);
  assert.ok(estimateMessagesTokens(out) <= 6000);
  assert.ok(out[1].content.endsWith(lines[lines.length - 1]));
  assert.equal(out[0].content, 'SYS');
});

test('trimMessagesToBudget giữ phần đầu (ngày, hồ sơ, [EM HIỆN TẠI]) và chỉ cắt transcript', () => {
  const { buildExtractionMessages } = require('../electron/services/factExtractor.cjs');
  const huge = 'chữ '.repeat(5000);
  const msgs = buildExtractionMessages({
    todayStr: '2026-12-08',
    weekdayStr: 'Thứ Ba',
    transcript: [
      { role: 'user', content: huge, time: '20:00' },
      { role: 'assistant', content: 'em đọc rồi', time: '20:01' },
      { role: 'user', content: 'mai anh đi Đà Lạt', time: '20:02' }
    ],
    factsWithShortIds: [{ sid: 'f1', text: 'Anh thích mèo', category: 'preference' }]
  });
  const out = trimMessagesToBudget(msgs, 2000);
  const user = out[out.length - 1].content;
  assert.ok(estimateMessagesTokens(out) <= 2000);
  assert.ok(user.includes('[HÔM NAY]: Thứ Ba, 2026-12-08'));
  assert.ok(user.includes('[f1]'));
  assert.ok(user.includes('[ĐOẠN CHAT MỚI]:'));
  assert.ok(user.endsWith('Anh: mai anh đi Đà Lạt'));

  const cons = [
    { role: 'system', content: 'SYS' },
    { role: 'user', content: `[TÓM TẮT PHẦN TRƯỚC]:\nhai người quen nhau\n\n[EM HIỆN TẠI]:\nEm vui.\n\n[ĐOẠN HỘI THOẠI CẦN NÉN]:\n[20:00] Anh: ${huge}\n[20:01] Lym: dạ` }
  ];
  const c = trimMessagesToBudget(cons, 1500)[1].content;
  assert.ok(c.includes('[EM HIỆN TẠI]:\nEm vui.'));
  assert.ok(c.includes('hai người quen nhau'));
  assert.ok(c.endsWith('Lym: dạ'));
});

test('resolveMemoryChain loại model chat dù có tiền tố models/', () => {
  const chain = resolveMemoryChain({ ...baseCfg, llmModel: 'models/gemini-3.1-flash-lite' });
  assert.deepEqual(chain, ['gemma-4-26b-a4b-it', 'gemma-4-31b-it']);
});

test('resolveMemoryChain: chuỗi anh đặt chỉ có model chat → dùng chuỗi mặc định (trừ model chat), không rỗng', () => {
  const chain = resolveMemoryChain({ ...baseCfg, memoryModelChain: ['gemini-3.5-flash-lite'] });
  assert.deepEqual(chain, ['gemini-3.1-flash-lite', 'gemma-4-26b-a4b-it', 'gemma-4-31b-it']);
});

test('model treo (timeout) bị tạm ngưng 2 phút, lượt sau không chờ lại', async () => {
  const hang = (opts) =>
    new Promise((_resolve, reject) => {
      opts.signal.addEventListener('abort', () => {
        const e = new Error('aborted');
        e.name = 'AbortError';
        reject(e);
      });
    });
  const router = createModelRouter();
  const fetchImpl = fakeFetch({ 'gemma-4-31b-it': hang, 'gemma-4-26b-a4b-it': () => okResponse('ok') });
  await callMemoryLlm({ cfg: gemmaFirstCfg, messages: [{ role: 'user', content: 'U' }], router, fetchImpl, recordUsage: noopUsage, timeoutMs: 50 });
  assert.equal(router.isCoolingDown('gemma-4-31b-it'), true);
  const until = router.cooldownUntil('gemma-4-31b-it') - Date.now();
  assert.ok(until > 100000 && until <= 120000, `cooldown ~2 phút, thực tế ${until}ms`);
});


test('requestTuning: tắt suy nghĩ cho gemini-3.1-flash-lite trên endpoint Gemini', () => {
  const { requestTuning } = require('../electron/services/modelRouter.cjs');
  assert.deepEqual(requestTuning('gemini-3.1-flash-lite', GEMINI_BASE), { reasoning_effort: 'none' });
  assert.deepEqual(requestTuning('models/gemini-3.1-flash-lite', GEMINI_BASE), { reasoning_effort: 'none' });
  assert.deepEqual(requestTuning('gemini-3.5-flash-lite', GEMINI_BASE), {});
  assert.deepEqual(requestTuning('gemini-3.1-flash-lite', 'https://openrouter.ai/api/v1'), {});
});

test('callMemoryLlm gửi reasoning_effort none cho 3.1 Flash Lite', async () => {
  const fetchImpl = fakeFetch({ 'gemini-3.1-flash-lite': () => okResponse('{}') });
  const out = await callMemoryLlm({
    cfg: { ...baseCfg, memoryModelChain: ['gemini-3.1-flash-lite'] },
    messages: [{ role: 'user', content: 'U' }],
    router: createModelRouter(),
    fetchImpl,
    recordUsage: noopUsage
  });
  assert.equal(out.ok, true);
  assert.equal(fetchImpl.calls[0].body.reasoning_effort, 'none');
});

test('Gemma: bỏ phần <thought> khỏi câu trả lời và cho đủ token để suy nghĩ', async () => {
  const fetchImpl = fakeFetch({
    'gemma-4-26b-a4b-it': () => okResponse('<thought>nghĩ dài dòng...</thought>\n{"user_ops":[],"self_ops":[]}')
  });
  const out = await callMemoryLlm({
    cfg: { ...baseCfg, memoryModelChain: ['gemma-4-26b-a4b-it'] },
    messages: [{ role: 'user', content: 'U' }],
    maxTokens: 700,
    router: createModelRouter(),
    fetchImpl,
    recordUsage: noopUsage
  });
  assert.equal(out.content.trim(), '{"user_ops":[],"self_ops":[]}');
  assert.ok(fetchImpl.calls[0].body.max_tokens >= 2500);
});
