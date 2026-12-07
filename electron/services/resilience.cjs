
function createAbortError() {
  const err = new Error('Aborted');
  err.name = 'AbortError';
  return err;
}

function isUserAborted(signal) {
  return Boolean(signal && signal.aborted);
}

function isRetryableError(err, externalSignal) {
  if (isUserAborted(externalSignal)) return false;
  if (!err) return false;

  const status = Number(err.status || err.statusCode || 0);
  if ([408, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  const msg = String(err.message || '');
  if (/HTTP\s+(408|429|500|502|503|504)\b/i.test(msg)) {
    return true;
  }

  if (err.name === 'AbortError' && !isUserAborted(externalSignal)) {
    return true;
  }

  if (
    /fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|socket hang up|network|timeout/i.test(
      msg
    )
  ) {
    return true;
  }

  return false;
}

function sleepWithSignal(ms, signal) {
  if (isUserAborted(signal)) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, Number(ms) || 0));

    function onAbort() {
      clearTimeout(timer);
      reject(createAbortError());
    }

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

// Aborts a request that goes quiet: nothing within firstChunkMs of the start, or
// a gap longer than idleMs between chunks. Call touch() on every chunk received.
function createStallWatchdog({ controller, firstChunkMs = 8000, idleMs = 10000 } = {}) {
  let timer = null;
  let stalled = false;
  let stopped = false;
  const arm = (ms) => {
    clearTimeout(timer);
    if (stopped) return;
    timer = setTimeout(() => {
      stalled = true;
      controller?.abort();
    }, ms);
    timer.unref?.();
  };
  arm(firstChunkMs);
  return {
    touch() {
      if (!stalled) arm(idleMs);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
    get stalled() {
      return stalled;
    }
  };
}

// How long a primary that went quiet rests before chat tries it again.
const STALL_COOLDOWN_MS = 60 * 1000;

async function runWithRetryAndFallback({
  moduleName = 'service',
  primaryTarget,
  fallbackTarget = null,
  maxRetries = 1,
  signal,
  canRetry = () => true,
  execute,
  onEvent,
  router = null
} = {}) {
  const retries = Math.max(0, Math.min(3, Math.round(Number(maxRetries) || 0)));
  let attempts = 0;
  let lastError = null;

  // With a router: record each request, put 429/503 models on cooldown, and
  // jump straight to the fallback instead of re-hitting a blocked model.
  const runTarget = async (target) => {
    if (router && target?.model) router.record(target.model);
    try {
      return await execute(target);
    } catch (err) {
      if (router && target?.model && !isUserAborted(signal)) {
        if (err?.stalled) router.markTimeout?.(target.model, STALL_COOLDOWN_MS);
        else router.markFailure(target.model, err);
      }
      throw err;
    }
  };
  // Skip the primary without spending a request when we already know it would
  // fail: it is cooling down, or this minute's/day's free-tier quota is used up.
  const primaryCooling = Boolean(router && primaryTarget?.model && router.isCoolingDown(primaryTarget.model));
  const primarySaturated = Boolean(
    router && primaryTarget?.model && !primaryCooling && router.isSaturated?.(primaryTarget.model)
  );
  const skipPrimary = Boolean(fallbackTarget) && (primaryCooling || primarySaturated);
  if (skipPrimary) {
    lastError = new Error(
      `${primaryTarget.label || primaryTarget.model} ${primaryCooling ? 'đang tạm nghỉ (cooldown)' : 'đã hết lượt trong phút/ngày'}`
    );
  }

  for (let attempt = 1; !skipPrimary && attempt <= 1 + retries; attempt += 1) {
    if (isUserAborted(signal)) {
      throw createAbortError();
    }
    attempts = attempt;
    try {
      const value = await runTarget(primaryTarget);
      return {
        value,
        target: primaryTarget,
        attempts,
        usedFallback: false
      };
    } catch (err) {
      if (isUserAborted(signal)) {
        throw err;
      }
      lastError = err;
      // With a fallback configured, never spend time retrying the primary:
      // switch at once (no sleep). Retries are only for setups without one.
      if (fallbackTarget) break;
      const shouldRetry =
        attempt <= retries && Boolean(canRetry()) && isRetryableError(err, signal);
      if (shouldRetry) {
        onEvent?.({
          type: 'retry',
          module: moduleName,
          attempt,
          maxRetries: retries,
          target: primaryTarget,
          error: err.message
        });
        await sleepWithSignal(600 * attempt, signal);
        continue;
      }
      break;
    }
  }

  if (fallbackTarget && Boolean(canRetry()) && !isUserAborted(signal)) {
    onEvent?.({
      type: 'fallback',
      module: moduleName,
      from: primaryTarget?.label || 'primary',
      to: fallbackTarget?.label || 'fallback',
      error: lastError?.message || 'Primary failed'
    });
    try {
      const value = await runTarget(fallbackTarget);
      return {
        value,
        target: fallbackTarget,
        attempts: attempts + 1,
        usedFallback: true,
        fallbackFrom: primaryTarget?.label || 'primary',
        fallbackTo: fallbackTarget?.label || 'fallback',
        fallbackReason: lastError?.message || ''
      };
    } catch (fbErr) {
      if (isUserAborted(signal)) {
        throw fbErr;
      }
      const combined = new Error(
        `${lastError?.message || 'Primary failed'} | Fallback (${fallbackTarget?.label || 'fallback'}) lỗi: ${fbErr.message}`
      );
      combined.status = fbErr.status || lastError?.status;
      throw combined;
    }
  }

  throw lastError || new Error(`${moduleName} failed`);
}

module.exports = {
  createStallWatchdog,
  STALL_COOLDOWN_MS,
  isUserAborted,
  isRetryableError,
  sleepWithSignal,
  runWithRetryAndFallback
};
