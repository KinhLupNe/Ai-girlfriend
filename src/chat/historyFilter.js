// Rows saved only so the model keeps the context of a turn he did not type
// (Lym speaking first, the greeting when the app opens): never shown in the
// chat window (anh muốn 09/12/2026). Texts match electron/services/llmService.cjs.
const PLACEHOLDER_USER_ROWS = new Set(['(Em chủ động bắt chuyện)', '(Anh vừa mở app lên gặp em)']);

export function isHiddenHistoryRow(m) {
  return m?.role === 'user' && PLACEHOLDER_USER_ROWS.has(String(m.content || '').trim());
}
