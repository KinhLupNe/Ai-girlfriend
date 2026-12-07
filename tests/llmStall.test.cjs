const test = require('node:test');
const assert = require('node:assert/strict');
const { runSingleLlmStreamRequest } = require('../electron/services/llmService.cjs');

const TARGET = { baseUrl: 'https://example.invalid/v1', apiKey: 'k', model: 'gemini-3.5-flash-lite' };

function sseResponse(chunks, signal) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      signal?.addEventListener('abort', () => {
        const e = new Error('aborted');
        e.name = 'AbortError';
        ctrl.error(e);
      });
      for (const [delayMs, text] of chunks) {
        await new Promise((r) => setTimeout(r, delayMs));
        if (signal?.aborted) return;
        ctrl.enqueue(enc.encode(text));
      }
      ctrl.close();
    }
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

function withFetch(chunks, fn) {
  const orig = global.fetch;
  global.fetch = async (_url, opts) => sseResponse(chunks, opts.signal);
  return fn().finally(() => {
    global.fetch = orig;
  });
}

const line = (content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

test('primary im lặng quá hạn chunk đầu → lỗi stalled nhanh', async () => {
  await withFetch([[5000, line('muộn')]], async () => {
    const t0 = Date.now();
    await assert.rejects(
      runSingleLlmStreamRequest({ target: TARGET, messages: [], startedAt: t0, firstChunkTimeoutMs: 80 }),
      (err) => err.stalled === true && /không phản hồi/.test(err.message)
    );
    assert.ok(Date.now() - t0 < 1000, 'phải bỏ cuộc trong khoảng hạn, không chờ 45s');
  });
});

test('đã có chữ rồi thì khựng lại cũng không bị cắt (không thể đổi model giữa câu)', async () => {
  await withFetch(
    [
      [10, line('Chào ')],
      [200, line('anh')],
      [5, 'data: [DONE]\n\n']
    ],
    async () => {
      const out = await runSingleLlmStreamRequest({ target: TARGET, messages: [], startedAt: Date.now(), firstChunkTimeoutMs: 80 });
      assert.equal(out.content, 'Chào anh');
    }
  );
});

test('không bật hạn chunk đầu (không có fallback) → chờ bình thường', async () => {
  await withFetch([[150, line('ok')], [5, 'data: [DONE]\n\n']], async () => {
    const out = await runSingleLlmStreamRequest({ target: TARGET, messages: [], startedAt: Date.now() });
    assert.equal(out.content, 'ok');
  });
});

test('request chat tới gemini-3.1-flash-lite (fallback) gửi kèm reasoning_effort none', async () => {
  const orig = global.fetch;
  let sent = null;
  global.fetch = async (_url, opts) => {
    sent = JSON.parse(opts.body);
    return sseResponse([[1, line('ok')], [1, 'data: [DONE]\n\n']], opts.signal);
  };
  try {
    await runSingleLlmStreamRequest({
      target: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', apiKey: 'k', model: 'gemini-3.1-flash-lite' },
      messages: [],
      startedAt: Date.now()
    });
  } finally {
    global.fetch = orig;
  }
  assert.equal(sent.reasoning_effort, 'none');
});

test('onStarted được gọi đúng 1 lần, trước chữ đầu tiên', async () => {
  const events = [];
  await withFetch(
    [
      [10, ': keep-alive\n\n'],
      [10, line('Chào ')],
      [10, line('anh')],
      [5, 'data: [DONE]\n\n']
    ],
    async () => {
      await runSingleLlmStreamRequest({
        target: TARGET,
        messages: [],
        startedAt: Date.now(),
        onStarted: () => events.push('started'),
        onDelta: (d) => events.push(d)
      });
    }
  );
  assert.deepEqual(events, ['started', 'Chào ', 'anh']);
});

test('gửi song song qua mạng: yêu cầu treo bị thay, chỉ chữ của bên thắng hiện ra', async () => {
  const { runHedged } = require('../electron/services/resilience.cjs');
  const orig = global.fetch;
  let calls = 0;
  global.fetch = async (_url, opts) => {
    calls += 1;
    // 1st request hangs, 2nd answers quickly.
    const chunks = calls === 1 ? [[5000, line('muộn')]] : [[20, line('Em đây')], [5, 'data: [DONE]\n\n']];
    return sseResponse(chunks, opts.signal);
  };
  const shown = [];
  try {
    const t0 = Date.now();
    const res = await runHedged({
      hedgeAfterMs: 100,
      attempt: ({ signal, onStarted, isWinner }) =>
        runSingleLlmStreamRequest({
          target: TARGET,
          messages: [],
          startedAt: t0,
          signal,
          onStarted,
          firstChunkTimeoutMs: 2000,
          onDelta: (d) => {
            if (isWinner()) shown.push(d);
          }
        })
    });
    assert.equal(res.content, 'Em đây');
    assert.deepEqual(shown, ['Em đây']);
    assert.equal(calls, 2);
    assert.ok(Date.now() - t0 < 1000);
  } finally {
    global.fetch = orig;
  }
});

const finishLine = (reason) => `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] })}\n\n`;

test('trả về finishReason và complete khi luồng kết thúc đúng', async () => {
  await withFetch([[5, line('Chào anh.')], [5, finishLine('stop')], [5, 'data: [DONE]\n\n']], async () => {
    const out = await runSingleLlmStreamRequest({ target: TARGET, messages: [], startedAt: Date.now() });
    assert.equal(out.finishReason, 'stop');
    assert.equal(out.complete, true);
  });
});

test('luồng đứt giữa chừng (không finish_reason, không [DONE]) → complete=false', async () => {
  await withFetch([[5, line('Thế hóa ra nhà mình có tận')]], async () => {
    const out = await runSingleLlmStreamRequest({ target: TARGET, messages: [], startedAt: Date.now() });
    assert.equal(out.content, 'Thế hóa ra nhà mình có tận');
    assert.equal(out.finishReason, null);
    assert.equal(out.complete, false);
  });
});

test('model dừng vì length / bị chặn → complete=false, giữ lý do', async () => {
  for (const reason of ['length', 'content_filter']) {
    await withFetch([[5, line('Câu dở')], [5, finishLine(reason)], [5, 'data: [DONE]\n\n']], async () => {
      const out = await runSingleLlmStreamRequest({ target: TARGET, messages: [], startedAt: Date.now() });
      assert.equal(out.finishReason, reason);
      assert.equal(out.complete, false);
    });
  }
});

test('gọi công cụ (tool_calls) là kết thúc đúng', async () => {
  await withFetch([[5, finishLine('tool_calls')], [5, 'data: [DONE]\n\n']], async () => {
    const out = await runSingleLlmStreamRequest({ target: TARGET, messages: [], startedAt: Date.now() });
    assert.equal(out.complete, true);
  });
});
