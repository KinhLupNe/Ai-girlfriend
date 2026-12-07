const fs = require('fs');
const os = require('os');
const path = require('path');
const { DATA_DIR } = require('./configStore.cjs');

const MAX_ENTRIES = 50;
const MAX_LOG_BYTES = 2 * 1024 * 1024; // 2 MB per file
const MAX_ROTATED_FILES = 3;

function redactSecrets(text) {
  return String(text || '')
    .replace(/(sk-api-|sk-or-|sk-proj-|AIza|AQ\.|gsk_|moss_audio_)[A-Za-z0-9._-]{8,}/g, '[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{8,}/gi, 'Bearer [REDACTED]');
}

function avgOf(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  if (nums.length === 0) return null;
  return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
}

function createTelemetry(logsDir = path.join(DATA_DIR, 'logs'), options = {}) {
  const maxLogBytes = Number(options.maxLogBytes) > 0 ? Number(options.maxLogBytes) : MAX_LOG_BYTES;
  const maxRotatedFiles =
    Number(options.maxRotatedFiles) >= 1 ? Number(options.maxRotatedFiles) : MAX_ROTATED_FILES;

  const appLogPath = path.join(logsDir, 'app.log');
  const metricsLogPath = path.join(logsDir, 'metrics.jsonl');

  const latencies = [];
  const errors = [];

  function ensureLogsDir() {
    try {
      if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
      }
    } catch {
      // ignore fs errors
    }
  }

  function safeStatSize(filePath) {
    try {
      if (fs.existsSync(filePath)) {
        return fs.statSync(filePath).size;
      }
    } catch {
      // ignore
    }
    return 0;
  }

  function rotateIfNeeded(filePath) {
    try {
      if (!fs.existsSync(filePath)) return;
      const stat = fs.statSync(filePath);
      if (stat.size < maxLogBytes) return;

      for (let i = maxRotatedFiles; i >= 1; i -= 1) {
        const src = i === 1 ? filePath : `${filePath}.${i - 1}`;
        const dst = `${filePath}.${i}`;
        if (!fs.existsSync(src)) continue;
        if (i === maxRotatedFiles && fs.existsSync(dst)) {
          fs.unlinkSync(dst);
        }
        fs.renameSync(src, dst);
      }
    } catch {
      // ignore rotation errors
    }
  }

  function appendLine(filePath, line) {
    // Under `node --test` services log through this same module; keep their
    // lines out of the user's real data/logs (tests use temp dirs for data).
    if (process.env.NODE_TEST_CONTEXT && !options.writeDuringTests) return;
    try {
      ensureLogsDir();
      rotateIfNeeded(filePath);
      fs.appendFileSync(filePath, line, 'utf-8');
    } catch {
      // ignore write errors
    }
  }

  function readTailLines(filePath, maxLines) {
    try {
      if (!fs.existsSync(filePath)) return [];
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
      return lines.slice(-maxLines);
    } catch {
      return [];
    }
  }

  function hydrate() {
    const metricLines = readTailLines(metricsLogPath, MAX_ENTRIES);
    for (const line of metricLines) {
      try {
        const obj = JSON.parse(line);
        if (obj && typeof obj === 'object') {
          latencies.push(obj);
        }
      } catch {
        // skip malformed line
      }
    }

    const logLines = readTailLines(appLogPath, MAX_ENTRIES * 4);
    for (const line of logLines) {
      const m = line.match(/^\[([^\]]+)\]\s+\[(WARN|ERROR)\]\s+\[([^\]]+)\]\s+(.*)$/i);
      if (!m) continue;
      const parsedTs = Date.parse(m[1]);
      errors.push({
        ts: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
        level: m[2].toLowerCase(),
        module: m[3],
        message: redactSecrets(m[4]).slice(0, 320)
      });
    }
    if (errors.length > MAX_ENTRIES) {
      errors.splice(0, errors.length - MAX_ENTRIES);
    }
  }

  hydrate();

  function recordLatency(entry = {}) {
    const item = {
      ts: Date.now(),
      turnId: entry.turnId ?? null,
      source: entry.source || 'chat',
      sttMs: entry.sttMs ?? null,
      llmFirstTokenMs: entry.llmFirstTokenMs ?? null,
      ttsFirstAudioMs: entry.ttsFirstAudioMs ?? null,
      totalMs: entry.totalMs ?? null
    };
    latencies.push(item);
    if (latencies.length > MAX_ENTRIES) {
      latencies.splice(0, latencies.length - MAX_ENTRIES);
    }
    appendLine(metricsLogPath, `${JSON.stringify(item)}\n`);
  }

  function pushErrorEntry(level, mod, safeMsg) {
    errors.push({
      ts: Date.now(),
      level,
      module: mod,
      message: safeMsg
    });
    if (errors.length > MAX_ENTRIES) {
      errors.splice(0, errors.length - MAX_ENTRIES);
    }
  }

  function recordEvent(moduleName, message, level = 'info') {
    const mod = String(moduleName || 'app').trim() || 'app';
    const normLevel = ['warn', 'error'].includes(String(level).toLowerCase())
      ? String(level).toLowerCase()
      : 'info';
    const safeMsg = redactSecrets(String(message || '')).replace(/[\r\n]+/g, ' ').slice(0, 320);
    const tsIso = new Date().toISOString();
    appendLine(appLogPath, `[${tsIso}] [${normLevel.toUpperCase()}] [${mod}] ${safeMsg}\n`);
    if (normLevel === 'warn' || normLevel === 'error') {
      pushErrorEntry(normLevel, mod, safeMsg);
    }
  }

  function recordError(entry = {}) {
    const level = entry.level === 'warn' ? 'warn' : 'error';
    const mod = String(entry.module || 'app').trim() || 'app';
    const safeMsg = redactSecrets(String(entry.message || 'Unknown error'))
      .replace(/[\r\n]+/g, ' ')
      .slice(0, 320);
    const tsIso = new Date().toISOString();
    pushErrorEntry(level, mod, safeMsg);
    appendLine(appLogPath, `[${tsIso}] [${level.toUpperCase()}] [${mod}] ${safeMsg}\n`);
  }

  function getSnapshot() {
    const recent = latencies.slice(-15);
    return {
      averages: {
        sttMs: avgOf(recent.map((r) => r.sttMs)),
        llmFirstTokenMs: avgOf(recent.map((r) => r.llmFirstTokenMs)),
        ttsFirstAudioMs: avgOf(recent.map((r) => r.ttsFirstAudioMs)),
        totalMs: avgOf(recent.map((r) => r.totalMs))
      },
      latencies: latencies.slice().reverse(),
      errors: errors.slice().reverse(),
      logDir: logsDir,
      appLogSizeBytes: safeStatSize(appLogPath),
      metricsLogSizeBytes: safeStatSize(metricsLogPath)
    };
  }

  function clear({ clearFiles = true } = {}) {
    latencies.length = 0;
    errors.length = 0;
    if (clearFiles) {
      try {
        if (fs.existsSync(appLogPath)) fs.writeFileSync(appLogPath, '', 'utf-8');
        if (fs.existsSync(metricsLogPath)) fs.writeFileSync(metricsLogPath, '', 'utf-8');
      } catch {
        // ignore clear errors
      }
    }
  }

  function getLogDir() {
    ensureLogsDir();
    return logsDir;
  }

  function exportDiagnosticBundle(targetPath, { configSummary = {}, usageSummary = null } = {}) {
    const snap = getSnapshot();
    const recentLogs = readTailLines(appLogPath, 150);
    const sections = [
      '=== LYM COMPANION DIAGNOSTIC REPORT ===',
      `Exported At: ${new Date().toISOString()}`,
      `Platform: ${process.platform} ${process.arch} (${os.release()})`,
      `Node: ${process.versions.node} | Electron: ${process.versions.electron || 'N/A'}`,
      `Log Dir: ${logsDir}`,
      `Log Sizes: app.log=${snap.appLogSizeBytes}B, metrics.jsonl=${snap.metricsLogSizeBytes}B`,
      '',
      '--- SAFE CONFIG SUMMARY (NO SECRETS) ---',
      JSON.stringify(configSummary, null, 2),
      '',
      '--- LATENCY AVERAGES (RECENT 15) ---',
      JSON.stringify(snap.averages, null, 2),
      '',
      '--- USAGE SUMMARY ---',
      JSON.stringify(usageSummary, null, 2),
      '',
      '--- RECENT APP LOGS (LAST 150 LINES) ---',
      recentLogs.length > 0 ? recentLogs.join('\n') : '(empty)',
      ''
    ];
    const safeReport = redactSecrets(sections.join('\n'));
    const parent = path.dirname(targetPath);
    if (!fs.existsSync(parent)) {
      fs.mkdirSync(parent, { recursive: true });
    }
    fs.writeFileSync(targetPath, safeReport, 'utf-8');
    return { ok: true, filePath: targetPath };
  }

  return {
    recordLatency,
    recordError,
    recordEvent,
    getSnapshot,
    clear,
    getLogDir,
    exportDiagnosticBundle
  };
}

const defaultTelemetry = createTelemetry(path.join(DATA_DIR, 'logs'));

module.exports = {
  ...defaultTelemetry,
  createTelemetry,
  redactSecrets
};
