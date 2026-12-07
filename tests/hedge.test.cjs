const test = require('node:test');
const assert = require('node:assert/strict');
const { runHedged } = require('../electron/services/resilience.cjs');

// A fake model request: answers (calls onStarted) after `startMs`, finishes
// `doneMs` later, or fails after `failMs`. Respects the abort signal.
function fakeAttempt(plan, log) {
  let n = 0;
  return ({ signal, onStarted }) => {
    const idx = n;
    n += 1;
    const p = plan[idx];
    log.push(`start${idx}`);
    return new Promise((resolve, reject) => {
      const timers = [];
      const onAbort = () => {
        timers.forEach(clearTimeout);
        log.push(`abort${idx}`);
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      if (p.failMs != null) {
        timers.push(
          setTimeout(() => {
            signal.removeEventListener('abort', onAbort);
            const err = new Error(`HTTP 503: attempt ${idx}`);
            err.status = 503;
            reject(err);
          }, p.failMs)
        );
        return;
      }
      if (p.startMs == null) return; // hangs until aborted
      timers.push(
        setTimeout(() => {
          onStarted();
          timers.push(
            setTimeout(() => {
              signal.removeEventListener('abort', onAbort);
              resolve(`answer${idx}`);
            }, p.doneMs || 10)
          );
        }, p.startMs)
      );
    });
  };
}

test('trả lời nhanh trước mốc → không gửi thêm yêu cầu', async () => {
  const log = [];
  let hedges = 0;
  const out = await runHedged({
    attempt: fakeAttempt([{ startMs: 20 }], log),
    hedgeAfterMs: 150,
    onHedge: () => (hedges += 1)
  });
  assert.equal(out, 'answer0');
  assert.equal(hedges, 0);
  assert.deepEqual(log, ['start0']);
});

test('yêu cầu 1 treo → gửi thêm, yêu cầu 2 thắng, yêu cầu 1 bị hủy', async () => {
  const log = [];
  let hedges = 0;
  const t0 = Date.now();
  const out = await runHedged({
    attempt: fakeAttempt([{ startMs: null }, { startMs: 30 }], log),
    hedgeAfterMs: 100,
    onHedge: () => (hedges += 1)
  });
  assert.equal(out, 'answer1');
  assert.equal(hedges, 1);
  assert.ok(log.includes('abort0'), 'yêu cầu treo phải bị hủy');
  assert.ok(Date.now() - t0 < 400);
});

test('yêu cầu 1 trả lời ngay sau khi đã gửi thêm → yêu cầu 1 thắng, yêu cầu 2 bị hủy', async () => {
  const log = [];
  const out = await runHedged({
    attempt: fakeAttempt([{ startMs: 130 }, { startMs: 500 }], log),
    hedgeAfterMs: 100
  });
  assert.equal(out, 'answer0');
  assert.ok(log.includes('abort1'));
});

test('yêu cầu 1 lỗi trước mốc → báo lỗi luôn, không gửi thêm', async () => {
  const log = [];
  await assert.rejects(
    runHedged({ attempt: fakeAttempt([{ failMs: 20 }], log), hedgeAfterMs: 150 }),
    /attempt 0/
  );
  assert.deepEqual(log, ['start0']);
});

test('đã gửi thêm, yêu cầu 1 lỗi → chờ yêu cầu 2', async () => {
  const log = [];
  const out = await runHedged({
    attempt: fakeAttempt([{ failMs: 120 }, { startMs: 60 }], log),
    hedgeAfterMs: 100
  });
  assert.equal(out, 'answer1');
});

test('cả hai yêu cầu lỗi → báo lỗi', async () => {
  const log = [];
  await assert.rejects(
    runHedged({ attempt: fakeAttempt([{ failMs: 120 }, { failMs: 50 }], log), hedgeAfterMs: 100 }),
    /HTTP 503/
  );
});

test('người dùng bấm dừng → hủy cả hai, báo AbortError', async () => {
  const log = [];
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), 150);
  await assert.rejects(
    runHedged({
      attempt: fakeAttempt([{ startMs: null }, { startMs: null }], log),
      hedgeAfterMs: 50,
      signal: ctrl.signal
    }),
    (err) => err.name === 'AbortError'
  );
  assert.ok(log.includes('abort0') && log.includes('abort1'));
});

test('chỉ bên thắng được phát chữ ra (isWinner)', async () => {
  const shown = [];
  const out = await runHedged({
    hedgeAfterMs: 50,
    attempt: ({ signal, onStarted, isWinner }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
        // Every attempt tries to emit; only the winner's text may pass.
        setTimeout(() => {
          if (onStarted() && isWinner()) shown.push('chữ');
          resolve('ok');
        }, 80);
      })
  });
  assert.equal(out, 'ok');
  assert.deepEqual(shown, ['chữ']);
});
