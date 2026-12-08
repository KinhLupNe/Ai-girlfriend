// Chat-turn errors in words he understands, and one automatic retry when the
// model servers are overloaded or slow (08/12/2026: gemini-3.5-flash-lite gave
// nothing for 8s, the fallback 3.1 answered 503 "high demand", and the chat
// showed the raw HTTP error). The technical detail stays in the log.
// Pure: no network, no file access.

const RETRY_DELAY_MS = 5000;

function classifyLlmError(message) {
  const m = String(message || '');
  if (/HTTP 429|RESOURCE_EXHAUSTED|quota|hết lượt|hạn mức/i.test(m)) return 'quota';
  if (/HTTP 50[0234]|overload|high demand|UNAVAILABLE|quá tải/i.test(m)) return 'overload';
  if (/không phản hồi sau|timeout|timed out|ETIMEDOUT/i.test(m)) return 'timeout';
  if (/ENOTFOUND|ECONNRESET|ECONNREFUSED|EAI_AGAIN|fetch failed|network/i.test(m)) return 'network';
  if (/HTTP 40[13]|API key|api_key|PERMISSION_DENIED/i.test(m)) return 'auth';
  return 'other';
}

const RETRY_KINDS = new Set(['overload', 'timeout', 'network']);
const shouldRetry = (kind) => RETRY_KINDS.has(kind);

const FRIENDLY = {
  overload: 'Máy chủ AI đang quá tải, em chưa trả lời kịp. Anh đợi một chút rồi nói lại với em nhé.',
  timeout: 'Mạng chỗ em đang chậm quá, em chưa nghe kịp. Anh nói lại giúp em nhé.',
  quota: 'Hôm nay em dùng hết lượt nói miễn phí rồi (hạn mức của máy chủ). Lát nữa hạn mức đặt lại thì em nói chuyện với anh tiếp nhé.',
  network: 'Em đang mất kết nối mạng, anh kiểm tra wifi giúp em nhé.',
  auth: 'Khoá API có vấn đề rồi, anh vào Cài đặt kiểm tra giúp em nhé.',
  other: 'Em gặp trục trặc khi trả lời, anh thử nói lại nhé.'
};

function friendlyLlmError(kind) {
  return FRIENDLY[kind] || FRIENDLY.other;
}

// Run fn; on an overload/timeout/network error, wait once and try again.
// canRetry() lets the caller refuse (the user aborted, or text already streamed).
// retryIf(kind, err) widens which errors retry (2.3d: a key error once the key
// was switched); delayFor(kind) sets the wait for that kind.
async function withOneRetry(
  fn,
  {
    delayMs = RETRY_DELAY_MS,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    canRetry = () => true,
    onRetry = () => {},
    retryIf = (kind) => shouldRetry(kind),
    delayFor = () => delayMs
  } = {}
) {
  try {
    return await fn(0);
  } catch (err) {
    const kind = classifyLlmError(err?.message);
    if (err?.name === 'AbortError' || !retryIf(kind, err) || !canRetry()) throw err;
    onRetry(kind);
    await sleep(delayFor(kind));
    if (!canRetry()) throw err;
    return fn(1);
  }
}

module.exports = { RETRY_DELAY_MS, classifyLlmError, shouldRetry, friendlyLlmError, withOneRetry };
