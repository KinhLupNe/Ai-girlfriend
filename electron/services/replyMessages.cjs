// Lym answers in 1–3 short messages, one per line (bổ sung 3, 09/12/2026).
// The chat window shows each as its own bubble; the voice reads them in order.
// Memory keeps one row with the messages joined by line breaks.
const MAX_MESSAGES = 3;

function splitReplyMessages(text = '', max = MAX_MESSAGES) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 1), lines.slice(max - 1).join(' ')];
}

module.exports = { MAX_MESSAGES, splitReplyMessages };
