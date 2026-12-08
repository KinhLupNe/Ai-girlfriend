// 2.2M wiring: trace lines, the "quyết việc" step, the Settings switch.
const test = require('node:test');
const assert = require('node:assert/strict');
const tt = require('../electron/services/turnTrace.cjs');

test('diễn biến ghi rõ Decision đã làm gì', () => {
  assert.equal(tt.attemptLine({ type: 'decision_force', family: 'youtube' }), 'Decision: anh nhờ YouTube → gửi kèm đúng công cụ đó, bắt gọi');
  assert.equal(tt.attemptLine({ type: 'decision_restart', family: 'youtube' }), 'Decision: anh nhờ YouTube → huỷ, gửi lại bắt gọi');
  assert.equal(tt.attemptLine({ type: 'decision_extra', family: 'web' }), 'Decision: anh nhờ tìm web mà Lym chưa làm → thêm một vòng bắt gọi');
  assert.equal(tt.attemptLine({ type: 'decision_block', name: 'youtube_action' }), 'Decision: anh không nhờ → chặn YouTube');
  assert.equal(tt.decisionSummary({ asks: true, family: 'youtube', confidence: 0.98, ms: 612 }), 'nhờ YouTube · chắc 98% · 0.6s');
  assert.equal(tt.decisionSummary({ asks: false, family: 'none', confidence: 0.92, ms: 540 }), 'không nhờ việc gì · chắc 92% · 0.5s');
});

test('cửa sổ luồng có khối "quyết việc" ở nhánh song song của lượt chat', async () => {
  const { stagesFor } = await import('../src/trace/traceView.js');
  const s = stagesFor('chat').find((x) => x.id === 'action_decision');
  assert.ok(s);
  assert.equal(s.lane, 'side');
  assert.equal(s.label, 'quyết việc');
  assert.ok(!stagesFor('proactive').some((x) => x.id === 'action_decision'));
  assert.ok(tt.STAGES.some((x) => x.id === 'action_decision'));
});

test('Cài đặt: "Quyết việc trước khi nói" bật sẵn', () => {
  const { normalizeConfig } = require('../electron/services/configStore.cjs');
  assert.equal(normalizeConfig({}).actionDecisionEnabled, true);
  assert.equal(normalizeConfig({ actionDecisionEnabled: false }).actionDecisionEnabled, false);
});
