// When Google is overloaded the first try often times out and puts the main
// model on a short rest; the one automatic retry must still try the main
// model, and wait longer for its first words (real app log 08/12/2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const { runWithRetryAndFallback } = require('../electron/services/resilience.cjs');
const { createModelRouter } = require('../electron/services/modelRouter.cjs');

const primaryTarget = { model: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite' };
const fallbackTarget = { model: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite' };

test('bình thường: model chính đang nghỉ thì bỏ qua, sang dự phòng', async () => {
  const router = createModelRouter({ now: () => 1000 });
  router.markTimeout('gemini-3.5-flash-lite', 120000);
  const tried = [];
  await runWithRetryAndFallback({ primaryTarget, fallbackTarget, maxRetries: 0, router, execute: async (t) => { tried.push(t.model); return 'ok'; } });
  assert.deepEqual(tried, ['gemini-3.1-flash-lite']);
});

test('lần tự thử lại (ignoreCooldown): vẫn thử model chính dù đang nghỉ vì chậm', async () => {
  const router = createModelRouter({ now: () => 1000 });
  router.markTimeout('gemini-3.5-flash-lite', 120000);
  const tried = [];
  await runWithRetryAndFallback({ primaryTarget, fallbackTarget, maxRetries: 0, router, ignoreCooldown: true, execute: async (t) => { tried.push(t.model); return 'ok'; } });
  assert.deepEqual(tried, ['gemini-3.5-flash-lite']);
});

test('lần tự thử lại chờ chữ đầu tiên lâu hơn (20 giây thay vì 8)', () => {
  const { firstChunkTimeoutFor } = require('../electron/services/llmService.cjs');
  assert.equal(firstChunkTimeoutFor({ hasFallback: true, round: 0, patient: false }), 8000);
  assert.equal(firstChunkTimeoutFor({ hasFallback: true, round: 0, patient: true }), 20000);
  assert.equal(firstChunkTimeoutFor({ hasFallback: false, round: 0, patient: true }), 0);
  assert.equal(firstChunkTimeoutFor({ hasFallback: true, round: 1, patient: true }), 0);
});
