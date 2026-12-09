// 2.1c: giọng VieNeu-TTS chạy trên máy (giọng Trúc Ly). App bật một server
// Python nhỏ (tools/vieneu/server.py) nạp model một lần, rồi gửi từng câu qua
// http://127.0.0.1:<cổng>. Server có sẵn của VieNeu đọc kiểu streaming, trên
// GTX 1650 mất 20 giây một câu, nên dùng server riêng tạo cả câu một lần (2–3 giây).
const fs = require('node:fs');
const path = require('node:path');
const childProcess = require('node:child_process');

const DEFAULT_VOICE = 'Trúc Ly';
const DEFAULT_PORT = 8765;
const READY_TIMEOUT_MS = 120000; // nạp model lần đầu mất khoảng 20–25 giây
const SYNTH_TIMEOUT_MS = 30000;
const FAIL_COOLDOWN_MS = 60000; // bật hỏng thì một phút sau mới thử bật lại

function resolveVieneuDir(cfg = {}, appRoot) {
  const custom = String(cfg.vieneuDir || '').trim();
  if (custom) return path.resolve(custom);
  return path.resolve(appRoot, '..', 'VieNeu-TTS');
}

function resolvePort(cfg = {}) {
  const port = Number(cfg.vieneuPort);
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_PORT;
}

function resolveVoice(cfg = {}) {
  return String(cfg.vieneuVoice || '').trim() || DEFAULT_VOICE;
}

function buildVieneuLaunch(cfg = {}, { appRoot, exists = fs.existsSync, voicesFile = '' } = {}) {
  const dir = resolveVieneuDir(cfg, appRoot);
  const serverScript = path.join(appRoot, 'tools', 'vieneu', 'server.py');
  const serverArgs = [serverScript, '--port', String(resolvePort(cfg)), '--voice', resolveVoice(cfg)];
  // Giọng anh tự clone: server nạp lại mỗi lần bật.
  if (voicesFile) serverArgs.push('--voices-file', voicesFile);
  const venvPython = path.join(dir, '.venv', 'Scripts', 'python.exe');
  const env = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };
  if (exists(venvPython)) {
    return { command: venvPython, args: serverArgs, cwd: dir, env };
  }
  return {
    command: 'uv',
    args: ['run', '--project', dir, '--no-sync', 'python', ...serverArgs],
    cwd: dir,
    env
  };
}

function abortError() {
  return new DOMException('Aborted', 'AbortError');
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

// Chờ promise nhưng dừng ngay khi bị ngắt; promise gốc vẫn chạy tiếp (server vẫn nạp).
function raceAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      }
    );
  });
}

function createVieneuService({
  appRoot,
  spawn = childProcess.spawn,
  exists = fs.existsSync,
  log = () => {},
  pollMs = 500,
  readyTimeoutMs = READY_TIMEOUT_MS,
  failCooldownMs = FAIL_COOLDOWN_MS,
  voicesFile = ''
} = {}) {
  let child = null;
  let startPromise = null;
  let startedPort = 0;
  let outputTail = '';
  let failedUntil = 0;
  let lastFailure = null;

  const baseUrl = (port) => `http://127.0.0.1:${port}`;

  // { ready, error }: error khác rỗng nghĩa là server nạp model hỏng, chờ thêm vô ích.
  async function checkHealth(port) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const res = await fetch(`${baseUrl(port)}/health`, { signal: controller.signal });
      if (!res.ok) return { ready: false, error: null };
      const json = await res.json().catch(() => ({}));
      return { ready: json?.ready === true, error: json?.error ? String(json.error) : null };
    } catch {
      return { ready: false, error: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async function isHealthy(port) {
    return (await checkHealth(port)).ready;
  }

  function keepTail(chunk) {
    outputTail = (outputTail + String(chunk)).slice(-600);
  }

  function launch(cfg) {
    const spec = buildVieneuLaunch(cfg, { appRoot, exists, voicesFile });
    log(`Bật server VieNeu: ${spec.command} (cổng ${resolvePort(cfg)}, giọng ${resolveVoice(cfg)})`, 'info');
    outputTail = '';
    const proc = spawn(spec.command, spec.args, {
      cwd: spec.cwd,
      env: spec.env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    if (!proc) return null;
    proc.stdout?.on?.('data', keepTail);
    proc.stderr?.on?.('data', keepTail);
    proc.on?.('error', (err) => {
      keepTail(`\n${err.message}`);
      if (child === proc) child = null;
    });
    proc.on?.('exit', (code) => {
      if (child === proc) {
        child = null;
        startPromise = null;
        log(`Server VieNeu đã tắt (mã ${code})`, code ? 'warn' : 'info');
      }
    });
    return proc;
  }

  function ensureReady(cfg = {}) {
    const port = resolvePort(cfg);
    if (startPromise && startedPort === port) return startPromise;
    if (startPromise && startedPort !== port) stop();
    if (Date.now() < failedUntil && startedPort === port && lastFailure) {
      return Promise.reject(lastFailure);
    }
    startedPort = port;
    const attempt = (async () => {
      if (await isHealthy(port)) return;
      if (!child) child = launch(cfg);
      const proc = child;
      const deadline = Date.now() + readyTimeoutMs;
      let loadError = null;
      while (Date.now() < deadline) {
        await sleep(pollMs);
        const health = await checkHealth(port);
        if (health.ready) {
          log('Server VieNeu sẵn sàng', 'info');
          return;
        }
        if (health.error) {
          loadError = health.error;
          break;
        }
        if (proc && proc.exitCode != null) break;
        if (proc && child !== proc) break; // tiến trình đã tắt hoặc lỗi khi bật
      }
      const tail = outputTail.trim().split('\n').slice(-3).join(' | ');
      const detail = loadError || tail;
      throw new Error(`VieNeu chưa sẵn sàng${detail ? `: ${detail}` : ''}`);
    })();
    startPromise = attempt;
    attempt.catch((err) => {
      if (startPromise !== attempt) return;
      startPromise = null;
      // Tắt tiến trình hỏng (giữ cổng và bộ nhớ GPU) và nhớ lỗi một lúc, để các câu
      // sau sang dự phòng ngay thay vì bật lại và chờ ở mỗi câu.
      const proc = child;
      child = null;
      if (proc && proc.exitCode == null) {
        try {
          proc.kill();
        } catch {
          // đã tắt
        }
      }
      lastFailure = err;
      failedUntil = Date.now() + failCooldownMs;
      log(`${err.message}. Thử bật lại sau ${Math.round(failCooldownMs / 1000)} giây`, 'warn');
    });
    return attempt;
  }

  async function synthesize(text, cfg = {}, externalSignal) {
    if (externalSignal?.aborted) throw abortError();
    await raceAbort(ensureReady(cfg), externalSignal);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SYNTH_TIMEOUT_MS);
    const onAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onAbort, { once: true });
    try {
      let res;
      try {
        res = await fetch(`${baseUrl(resolvePort(cfg))}/tts`, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice: resolveVoice(cfg) })
        });
      } catch (err) {
        if (externalSignal?.aborted) throw abortError();
        startPromise = null; // server có thể đã chết: lần sau kiểm tra lại
        throw new Error(`VieNeu không kết nối được: ${err.message}`);
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`VieNeu HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      if (!buffer.length) throw new Error('VieNeu trả về âm thanh rỗng');
      return { ok: true, mime: 'audio/wav', base64: buffer.toString('base64'), provider: 'vieneu' };
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onAbort);
    }
  }

  // Clone giọng: server đọc file ghi âm, trích hồ sơ giọng, đăng ký theo tên.
  async function postVoices(cfg, route, body, timeoutMs) {
    try {
      await ensureReady(cfg);
    } catch (err) {
      return { ok: false, error: err.message };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${baseUrl(resolvePort(cfg))}${route}`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        return { ok: false, error: String(json?.error || `VieNeu HTTP ${res.status}`) };
      }
      return { ok: true };
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'quá thời gian chờ' : err.message;
      return { ok: false, error: `VieNeu không clone được: ${msg}` };
    } finally {
      clearTimeout(timer);
    }
  }

  function addVoice(cfg = {}, name, wavPath) {
    return postVoices(cfg, '/voices', { name, path: wavPath }, 120000);
  }

  function removeVoice(cfg = {}, name) {
    return postVoices(cfg, '/voices/remove', { name }, 15000);
  }

  function warmUp(cfg = {}) {
    return ensureReady(cfg).catch((err) => log(`Chưa bật được VieNeu: ${err.message}`, 'warn'));
  }

  function stop() {
    const proc = child;
    child = null;
    startPromise = null;
    failedUntil = 0;
    lastFailure = null;
    if (proc && proc.exitCode == null) {
      try {
        proc.kill();
      } catch {
        // tiến trình đã tắt
      }
    }
  }

  return { synthesize, warmUp, stop, isHealthy, addVoice, removeVoice };
}

let defaultService = null;
function getDefaultService() {
  if (!defaultService) {
    const { APP_ROOT, DATA_DIR } = require('./configStore.cjs');
    const telemetry = require('./telemetry.cjs');
    defaultService = createVieneuService({
      appRoot: APP_ROOT,
      voicesFile: path.join(DATA_DIR, 'vieneu-voices', 'voices.json'),
      log: (msg, level = 'info') => telemetry.recordEvent('tts', msg, level)
    });
  }
  return defaultService;
}

module.exports = {
  DEFAULT_VOICE,
  DEFAULT_PORT,
  resolveVieneuDir,
  buildVieneuLaunch,
  createVieneuService,
  synthesize: (text, cfg, signal) => getDefaultService().synthesize(text, cfg, signal),
  warmUp: (cfg) => getDefaultService().warmUp(cfg),
  stop: () => getDefaultService().stop(),
  addVoice: (cfg, name, wavPath) => getDefaultService().addVoice(cfg, name, wavPath),
  removeVoice: (cfg, name) => getDefaultService().removeVoice(cfg, name)
};
