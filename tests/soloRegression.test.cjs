// Solo prompt must stay byte-identical (plan, stage 3 part 1, task 7). The
// snapshot in fixtures/soloSnapshot.json was taken from contextAssembler.cjs
// BEFORE the guest branch was added; never regenerate it to make this pass.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { assembleChatContext, buildTurnMessages } = require('../electron/services/contextAssembler.cjs');
const { soloCases } = require('./fixtures/soloInputs.cjs');

const SNAPSHOT = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'soloSnapshot.json'), 'utf-8'));
const cases = soloCases({ assembleChatContext, buildTurnMessages });

test('ảnh chụp solo: đủ các ca', () => {
  assert.deepEqual(Object.keys(SNAPSHOT).sort(), Object.keys(cases).sort());
});

for (const [name, run] of Object.entries(cases)) {
  test(`ảnh chụp solo giống từng byte: ${name}`, () => {
    const out = run();
    const want = SNAPSHOT[name];
    assert.equal(out.systemInstruction, want.systemInstruction);
    assert.deepEqual(out.historyMessages, want.historyMessages);
    assert.deepEqual(out.stats, want.stats);
    assert.deepEqual(out.messages, want.messages);
  });
}
