const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('../electron/services/configStore.cjs');
const telemetry = require('../electron/services/telemetry.cjs');

test('chạy test không ghi vào data/logs/app.log thật', () => {
  const logPath = path.join(DATA_DIR, 'logs', 'app.log');
  const before = fs.existsSync(logPath) ? fs.statSync(logPath).size : 0;
  telemetry.recordEvent('memory', 'dòng thử từ test — không được ghi ra file thật', 'warn');
  const after = fs.existsSync(logPath) ? fs.statSync(logPath).size : 0;
  assert.equal(after, before);
});
