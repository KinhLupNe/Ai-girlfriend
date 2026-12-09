// 2.1c (09/12/2026): giọng VieNeu (Trúc Ly) thay Edge TTS. Anh: "XTTS phản hồi
// chậm, VieNeu nhanh hơn nhiều"; "không dùng của Edge nữa".
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');

const { planTtsChain, synthesizeSpeech } = require('../electron/services/ttsService.cjs');
const {
  buildVieneuLaunch,
  resolveVieneuDir,
  createVieneuService
} = require('../electron/services/vieneuService.cjs');
const { normalizeConfig } = require('../electron/services/configStore.cjs');

// ---- Thứ tự nguồn giọng ----

test('VieNeu là nguồn chính, MiniMax dự phòng khi có key', () => {
  const cfg = { ttsAutoFallback: true, minimaxApiKey: 'k' };
  assert.deepEqual(planTtsChain('vieneu', cfg), ['vieneu', 'minimax']);
});

test('VieNeu không có MiniMax dự phòng khi thiếu key hoặc tắt dự phòng', () => {
  assert.deepEqual(planTtsChain('vieneu', { ttsAutoFallback: true, minimaxApiKey: '' }), ['vieneu']);
  assert.deepEqual(planTtsChain('vieneu', { ttsAutoFallback: false, minimaxApiKey: 'k' }), ['vieneu']);
});

test('VieNeu lỗi thì không gọi MiniMax đang tạm bỏ vì hết tiền', () => {
  const cfg = { ttsAutoFallback: true, minimaxApiKey: 'k' };
  assert.deepEqual(planTtsChain('vieneu', cfg, { minimaxPaused: true }), ['vieneu']);
});

test('chọn MiniMax thì VieNeu là dự phòng; MiniMax hết tiền thì đọc thẳng bằng VieNeu', () => {
  const cfg = { ttsAutoFallback: true, minimaxApiKey: 'k' };
  assert.deepEqual(planTtsChain('minimax', cfg), ['minimax', 'vieneu']);
  assert.deepEqual(planTtsChain('minimax', cfg, { minimaxPaused: true }), ['vieneu']);
  assert.deepEqual(planTtsChain('minimax', { ttsAutoFallback: true, minimaxApiKey: '' }), ['vieneu']);
});

test('chọn MiniMax và tắt dự phòng thì chỉ MiniMax, hết tiền thì không còn nguồn nào', () => {
  const cfg = { ttsAutoFallback: false, minimaxApiKey: 'k' };
  assert.deepEqual(planTtsChain('minimax', cfg), ['minimax']);
  assert.deepEqual(planTtsChain('minimax', cfg, { minimaxPaused: true }), []);
});

test('nguồn cũ "edge" hoặc lạ được coi là VieNeu, không còn đọc bằng Edge', () => {
  const cfg = { ttsAutoFallback: true, minimaxApiKey: 'k' };
  assert.deepEqual(planTtsChain('edge', cfg), ['vieneu', 'minimax']);
  assert.deepEqual(planTtsChain('', cfg), ['vieneu', 'minimax']);
});

// ---- Đọc lần lượt theo thứ tự nguồn (nguồn giả, không gọi mạng, không ghi data/) ----

function fakeDeps(handlers) {
  const usage = { calls: [], fallbacks: 0 };
  return {
    usage,
    deps: {
      synthesizers: handlers,
      usage: {
        recordTtsUsage: (x) => usage.calls.push(x.provider),
        recordFallback: () => (usage.fallbacks += 1)
      },
      log: () => {}
    }
  };
}
const okAudio = (provider) => async () => ({ ok: true, mime: 'audio/wav', base64: 'AA==', provider });

test('MiniMax quá hạn 20 giây (tự huỷ) thì vẫn chuyển sang VieNeu, không im lặng', async () => {
  const timeout = async () => {
    throw new DOMException('This operation was aborted', 'AbortError');
  };
  const { deps, usage } = fakeDeps({ minimax: timeout, vieneu: okAudio('vieneu') });
  const res = await synthesizeSpeech(
    'Anh ơi',
    { ttsProvider: 'minimax', ttsAutoFallback: true, minimaxApiKey: 'k-timeout', ttsVieneuMigrated: true },
    new AbortController().signal,
    { deps }
  );
  assert.equal(res.ok, true);
  assert.equal(res.provider, 'vieneu');
  assert.equal(res.usedFallback, true);
  assert.equal(usage.fallbacks, 1);
});

test('anh nói chen (huỷ từ ngoài) thì dừng hẳn, không thử nguồn sau', async () => {
  const controller = new AbortController();
  let vieneuCalled = false;
  const { deps } = fakeDeps({
    minimax: async () => {
      controller.abort();
      throw new DOMException('Aborted', 'AbortError');
    },
    vieneu: async () => {
      vieneuCalled = true;
      return { ok: true };
    }
  });
  const res = await synthesizeSpeech(
    'Anh ơi',
    { ttsProvider: 'minimax', ttsAutoFallback: true, minimaxApiKey: 'k-abort' },
    controller.signal,
    { deps }
  );
  assert.equal(res.aborted, true);
  assert.equal(vieneuCalled, false);
});

test('chọn MiniMax mà chưa có key thì đọc thẳng VieNeu, không báo "đang dùng dự phòng" mỗi câu', async () => {
  const { deps, usage } = fakeDeps({ vieneu: okAudio('vieneu') });
  const res = await synthesizeSpeech(
    'Anh ơi',
    { ttsProvider: 'minimax', ttsAutoFallback: true, minimaxApiKey: '' },
    null,
    { deps }
  );
  assert.equal(res.ok, true);
  assert.equal(res.usedFallback, undefined);
  assert.equal(usage.fallbacks, 0);
  assert.deepEqual(usage.calls, ['vieneu']);
});

// ---- Lệnh chạy server VieNeu ----

const APP_ROOT = path.join('D:', 'apps', 'lym-companion');

test('thư mục VieNeu mặc định nằm cạnh thư mục app', () => {
  assert.equal(resolveVieneuDir({}, APP_ROOT), path.join('D:', 'apps', 'VieNeu-TTS'));
  assert.equal(resolveVieneuDir({ vieneuDir: 'E:\\tts\\VieNeu' }, APP_ROOT), path.resolve('E:\\tts\\VieNeu'));
});

test('có .venv thì chạy thẳng python của VieNeu với server của Lym', () => {
  const dir = path.join('D:', 'apps', 'VieNeu-TTS');
  const py = path.join(dir, '.venv', 'Scripts', 'python.exe');
  const launch = buildVieneuLaunch(
    { vieneuVoice: 'Trúc Ly', vieneuPort: 8765 },
    { appRoot: APP_ROOT, exists: (p) => p === py }
  );
  assert.equal(launch.command, py);
  assert.deepEqual(launch.args, [
    path.join(APP_ROOT, 'tools', 'vieneu', 'server.py'),
    '--port',
    '8765',
    '--voice',
    'Trúc Ly'
  ]);
  assert.equal(launch.cwd, dir);
  assert.equal(launch.env.PYTHONIOENCODING, 'utf-8');
});

test('không có .venv thì chạy qua uv trong thư mục VieNeu', () => {
  const dir = path.join('D:', 'apps', 'VieNeu-TTS');
  const launch = buildVieneuLaunch({ vieneuPort: 9001 }, { appRoot: APP_ROOT, exists: () => false });
  assert.equal(launch.command, 'uv');
  assert.deepEqual(launch.args.slice(0, 5), ['run', '--project', dir, '--no-sync', 'python']);
  assert.ok(launch.args.includes('9001'));
  assert.ok(launch.args.includes('Trúc Ly'), 'giọng mặc định là Trúc Ly');
});

// ---- Cấu hình ----

test('cấu hình mới mặc định đọc bằng VieNeu giọng Trúc Ly', () => {
  const cfg = normalizeConfig({});
  assert.equal(cfg.ttsProvider, 'vieneu');
  assert.equal(cfg.vieneuVoice, 'Trúc Ly');
  assert.equal(cfg.vieneuPort, 8765);
  assert.equal(cfg.ttsVieneuMigrated, true);
});

test('cấu hình cũ đang để MiniMax hay Edge tự chuyển sang VieNeu một lần', () => {
  assert.equal(normalizeConfig({ ttsProvider: 'minimax' }).ttsProvider, 'vieneu');
  assert.equal(normalizeConfig({ ttsProvider: 'edge' }).ttsProvider, 'vieneu');
});

test('sau khi đã chuyển, anh chọn lại MiniMax thì giữ MiniMax; Edge thì vẫn về VieNeu', () => {
  assert.equal(normalizeConfig({ ttsProvider: 'minimax', ttsVieneuMigrated: true }).ttsProvider, 'minimax');
  assert.equal(normalizeConfig({ ttsProvider: 'edge', ttsVieneuMigrated: true }).ttsProvider, 'vieneu');
});

test('cổng VieNeu sai thì về 8765, giọng trống thì về Trúc Ly', () => {
  const cfg = normalizeConfig({ vieneuPort: 'abc', vieneuVoice: '  ' });
  assert.equal(cfg.vieneuPort, 8765);
  assert.equal(cfg.vieneuVoice, 'Trúc Ly');
  assert.equal(normalizeConfig({ vieneuPort: 80 }).vieneuPort, 8765);
});

test('Live Mode cũ ghi "minimax" vẫn giữ được', () => {
  assert.equal(normalizeConfig({ liveOutputVoiceMode: 'minimax' }).liveOutputVoiceMode, 'minimax');
});

// ---- Máy khách nói chuyện với server VieNeu ----

function startFakeServer({ ready = true } = {}) {
  const calls = [];
  const state = { ready };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      calls.push({ method: req.method, url: req.url, body });
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ready: state.ready, error: state.error || null }));
        return;
      }
      if (req.url === '/tts' && req.method === 'POST') {
        const { text } = JSON.parse(body || '{}');
        if (text === 'lỗi') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'hỏng' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'audio/wav' });
        res.end(Buffer.from('RIFFfakewav'));
        return;
      }
      res.writeHead(404);
      res.end();
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, calls, state }));
  });
}

test('server đã chạy sẵn thì dùng luôn, không bật thêm, trả WAV dạng base64', async () => {
  const fake = await startFakeServer();
  let spawned = 0;
  const svc = createVieneuService({ appRoot: APP_ROOT, spawn: () => (spawned += 1), log: () => {} });
  try {
    const res = await svc.synthesize('Anh ơi', { vieneuPort: fake.port, vieneuVoice: 'Trúc Ly' });
    assert.equal(res.ok, true);
    assert.equal(res.provider, 'vieneu');
    assert.equal(res.mime, 'audio/wav');
    assert.equal(Buffer.from(res.base64, 'base64').toString(), 'RIFFfakewav');
    assert.equal(spawned, 0);
    const post = fake.calls.find((c) => c.url === '/tts');
    assert.deepEqual(JSON.parse(post.body), { text: 'Anh ơi', voice: 'Trúc Ly' });
  } finally {
    svc.stop();
    fake.server.close();
  }
});

test('server chưa chạy thì bật lên rồi chờ tới khi sẵn sàng mới đọc', async () => {
  const fake = await startFakeServer({ ready: false });
  const spawnCalls = [];
  const fakeChild = { on() {}, kill() {}, stdout: null, stderr: null, exitCode: null };
  const svc = createVieneuService({
    appRoot: APP_ROOT,
    exists: () => true,
    pollMs: 20,
    spawn: (cmd, args, opts) => {
      spawnCalls.push({ cmd, args, opts });
      setTimeout(() => (fake.state.ready = true), 60);
      return fakeChild;
    },
    log: () => {}
  });
  try {
    const res = await svc.synthesize('Chào anh', { vieneuPort: fake.port });
    assert.equal(res.ok, true);
    assert.equal(spawnCalls.length, 1, 'bật đúng một lần');
    assert.ok(spawnCalls[0].args.includes(String(fake.port)));
  } finally {
    svc.stop();
    fake.server.close();
  }
});

test('server báo lỗi thì ném lỗi có chữ VieNeu để chuyển dự phòng', async () => {
  const fake = await startFakeServer();
  const svc = createVieneuService({ appRoot: APP_ROOT, spawn: () => null, log: () => {} });
  try {
    await assert.rejects(() => svc.synthesize('lỗi', { vieneuPort: fake.port }), /VieNeu/);
  } finally {
    svc.stop();
    fake.server.close();
  }
});

test('server nạp model lỗi thì báo lỗi ngay, tắt tiến trình, không chờ 2 phút', async () => {
  const fake = await startFakeServer({ ready: false });
  fake.state.error = 'CUDA out of memory';
  let killed = 0;
  const svc = createVieneuService({
    appRoot: APP_ROOT,
    exists: () => true,
    pollMs: 20,
    readyTimeoutMs: 5000,
    spawn: () => ({ on() {}, kill: () => (killed += 1), exitCode: null }),
    log: () => {}
  });
  const t0 = Date.now();
  try {
    await assert.rejects(() => svc.synthesize('Chào', { vieneuPort: fake.port }), /out of memory/);
    assert.ok(Date.now() - t0 < 2000, 'báo lỗi ngay chứ không chờ hết hạn');
    assert.equal(killed, 1);
  } finally {
    svc.stop();
    fake.server.close();
  }
});

test('bật VieNeu hỏng thì nhớ lỗi một lúc, câu sau không bật lại', async () => {
  let spawned = 0;
  const svc = createVieneuService({
    appRoot: APP_ROOT,
    exists: () => true,
    pollMs: 10,
    spawn: () => {
      spawned += 1;
      return { on() {}, kill() {}, exitCode: 1 }; // thoát ngay (thiếu thư mục, thiếu uv…)
    },
    log: () => {}
  });
  try {
    await assert.rejects(() => svc.synthesize('Một', { vieneuPort: 1 }), /VieNeu/);
    await assert.rejects(() => svc.synthesize('Hai', { vieneuPort: 1 }), /VieNeu/);
    assert.equal(spawned, 1);
  } finally {
    svc.stop();
  }
});

test('ngắt giữa chừng (anh nói chen) thì dừng chờ ngay với lỗi AbortError', async () => {
  const fake = await startFakeServer({ ready: false });
  const svc = createVieneuService({
    appRoot: APP_ROOT,
    exists: () => true,
    pollMs: 20,
    spawn: () => ({ on() {}, kill() {}, exitCode: null }),
    log: () => {}
  });
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 50);
  try {
    await assert.rejects(
      () => svc.synthesize('Chào', { vieneuPort: fake.port }, controller.signal),
      (err) => err.name === 'AbortError'
    );
  } finally {
    svc.stop();
    fake.server.close();
  }
});
