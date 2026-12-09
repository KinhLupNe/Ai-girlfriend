// Clone giọng VieNeu (09/12/2026): anh thả file ghi âm, đặt tên, app clone và lưu lại.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  PRESET_VOICE_NAMES,
  validateVoiceName,
  isWavBuffer,
  createVoiceStore
} = require('../electron/services/vieneuVoices.cjs');
const { buildVieneuLaunch, createVieneuService } = require('../electron/services/vieneuService.cjs');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lym-vieneu-voices-'));
}

// WAV 16-bit mono tối thiểu: 44 byte đầu + dữ liệu.
function fakeWav(samples = 16000) {
  const data = Buffer.alloc(samples * 2);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVE', 8);
  head.write('fmt ', 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(16000, 24);
  head.writeUInt32LE(32000, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

// ---- Tên giọng ----

test('tên giọng: bỏ khoảng trắng thừa, nhận tên tiếng Việt', () => {
  const r = validateVoiceName('  Giọng   em Lym ', {});
  assert.equal(r.ok, true);
  assert.equal(r.name, 'Giọng em Lym');
});

test('tên giọng trống, quá 40 ký tự hay có ký tự lạ thì báo lỗi', () => {
  assert.equal(validateVoiceName('   ', {}).code, 'empty');
  assert.equal(validateVoiceName('a'.repeat(41), {}).code, 'too_long');
  assert.equal(validateVoiceName('giọng/../x', {}).code, 'bad_chars');
  assert.equal(validateVoiceName('a"b', {}).code, 'bad_chars');
});

test('tên trùng giọng có sẵn của VieNeu thì không cho', () => {
  assert.ok(PRESET_VOICE_NAMES.includes('Trúc Ly'));
  const r = validateVoiceName('trúc ly', {});
  assert.equal(r.ok, false);
  assert.equal(r.code, 'preset');
});

test('tên trùng giọng đã clone: hỏi ghi đè; đồng ý ghi đè thì cho', () => {
  const existing = ['Giọng em Lym'];
  const r = validateVoiceName('giọng em lym', { existingNames: existing });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'exists');
  assert.equal(r.name, 'Giọng em Lym', 'giữ đúng tên cũ để ghi đè đúng giọng');
  const ok = validateVoiceName('giọng em lym', { existingNames: existing, overwrite: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.name, 'Giọng em Lym');
});

test('chỉ nhận file WAV hợp lệ, không quá 10 MB', () => {
  assert.equal(isWavBuffer(fakeWav()), true);
  assert.equal(isWavBuffer(Buffer.from('không phải wav')), false);
  assert.equal(isWavBuffer(Buffer.alloc(0)), false);
  const big = Buffer.concat([fakeWav(10), Buffer.alloc(10 * 1024 * 1024)]);
  assert.equal(isWavBuffer(big), false);
});

// ---- Kho giọng ----

test('kho giọng: lưu, liệt kê, xoá; mở lại vẫn còn', () => {
  const dir = tmpDir();
  const store = createVoiceStore({ dir });
  assert.deepEqual(store.list(), []);

  const pending = store.writePending(fakeWav());
  assert.ok(fs.existsSync(pending));
  const rec = store.commit('Giọng em Lym', pending);
  assert.equal(rec.name, 'Giọng em Lym');
  assert.ok(fs.existsSync(rec.path));
  assert.equal(fs.existsSync(pending), false, 'file tạm đã chuyển vào kho');
  assert.match(path.basename(rec.path), /^voice-[0-9a-f]{12}\.wav$/, 'tên file không dấu, an toàn');

  const again = createVoiceStore({ dir });
  assert.deepEqual(again.list().map((v) => v.name), ['Giọng em Lym']);

  assert.equal(again.remove('giọng em lym'), true);
  assert.deepEqual(again.list(), []);
  assert.equal(fs.existsSync(rec.path), false);
  assert.equal(again.remove('không có'), false);
});

test('kho giọng: ghi đè cùng tên thì chỉ còn một bản, dùng file mới', () => {
  const dir = tmpDir();
  const store = createVoiceStore({ dir });
  store.commit('Giọng A', store.writePending(fakeWav(100)));
  const rec = store.commit('Giọng A', store.writePending(fakeWav(200)));
  assert.equal(store.list().length, 1);
  assert.equal(fs.statSync(rec.path).size, 44 + 400);
});

test('kho giọng: huỷ file tạm khi clone hỏng', () => {
  const dir = tmpDir();
  const store = createVoiceStore({ dir });
  const pending = store.writePending(fakeWav());
  store.discard(pending);
  assert.equal(fs.existsSync(pending), false);
  assert.deepEqual(store.list(), []);
});

test('kho giọng: file danh sách hỏng hay giọng mất file thì bỏ qua, không làm sập app', () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'voices.json'), '{hỏng');
  assert.deepEqual(createVoiceStore({ dir }).list(), []);
  fs.writeFileSync(
    path.join(dir, 'voices.json'),
    JSON.stringify({ voices: [{ name: 'Mất file', file: 'voice-000000000000.wav' }] })
  );
  assert.deepEqual(createVoiceStore({ dir }).list(), []);
});

// ---- Server VieNeu ----

test('bật server VieNeu kèm file danh sách giọng đã clone', () => {
  const spec = buildVieneuLaunch(
    { vieneuDir: 'D:/VieNeu' },
    { appRoot: 'D:/app', exists: () => true, voicesFile: 'D:/app/data/vieneu-voices/voices.json' }
  );
  const i = spec.args.indexOf('--voices-file');
  assert.ok(i > 0);
  assert.equal(spec.args[i + 1], 'D:/app/data/vieneu-voices/voices.json');
  const plain = buildVieneuLaunch({ vieneuDir: 'D:/VieNeu' }, { appRoot: 'D:/app', exists: () => true });
  assert.equal(plain.args.includes('--voices-file'), false);
});

test('thêm và xoá giọng gửi đúng lệnh tới server VieNeu', async () => {
  const calls = [];
  const orig = global.fetch;
  global.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
    if (String(url).endsWith('/health')) return new Response(JSON.stringify({ ready: true }));
    return new Response(JSON.stringify({ ok: true }));
  };
  try {
    const svc = createVieneuService({ appRoot: 'D:/app', spawn: () => null, pollMs: 5 });
    const added = await svc.addVoice({ vieneuPort: 8765 }, 'Giọng em Lym', 'D:/x.wav');
    assert.equal(added.ok, true);
    const removed = await svc.removeVoice({ vieneuPort: 8765 }, 'Giọng em Lym');
    assert.equal(removed.ok, true);
  } finally {
    global.fetch = orig;
  }
  const add = calls.find((c) => c.url.endsWith('/voices'));
  assert.deepEqual(add.body, { name: 'Giọng em Lym', path: 'D:/x.wav' });
  const rm = calls.find((c) => c.url.endsWith('/voices/remove'));
  assert.deepEqual(rm.body, { name: 'Giọng em Lym' });
});

test('server báo clone hỏng (file không có tiếng người) thì trả lỗi rõ ràng', async () => {
  const orig = global.fetch;
  global.fetch = async (url) => {
    if (String(url).endsWith('/health')) return new Response(JSON.stringify({ ready: true }));
    return new Response(JSON.stringify({ error: 'ValueError: clip quá ngắn' }), { status: 400 });
  };
  try {
    const svc = createVieneuService({ appRoot: 'D:/app', spawn: () => null, pollMs: 5 });
    const res = await svc.addVoice({}, 'Giọng B', 'D:/x.wav');
    assert.equal(res.ok, false);
    assert.match(res.error, /clip quá ngắn/);
  } finally {
    global.fetch = orig;
  }
});

// ---- Cài đặt: chuyển file ghi âm (mp3, m4a…) đã giải mã sang WAV ----

test('ghép kênh stereo thành mono, cắt tối đa 15 giây, ra WAV 16-bit', async () => {
  const { encodeCloneWav, MAX_CLONE_SECONDS } = await import('../src/settings/cloneVoiceWav.js');
  assert.equal(MAX_CLONE_SECONDS, 15);
  const sr = 8000;
  const left = new Float32Array(sr * 20).fill(0.5);
  const right = new Float32Array(sr * 20).fill(-0.5);
  const { bytes, seconds } = encodeCloneWav([left, right], sr);
  assert.equal(seconds, 15);
  const buf = Buffer.from(bytes);
  assert.equal(isWavBuffer(buf), true);
  assert.equal(buf.readUInt16LE(22), 1, 'mono');
  assert.equal(buf.readUInt32LE(24), sr);
  assert.equal(buf.readUInt16LE(34), 16);
  assert.equal(buf.readUInt32LE(40), sr * 15 * 2);
  assert.equal(buf.readInt16LE(44), 0, 'trung bình hai kênh');
});

test('đoạn ghi âm ngắn giữ nguyên độ dài; tiếng quá to bị chặn, không vỡ số', async () => {
  const { encodeCloneWav } = await import('../src/settings/cloneVoiceWav.js');
  const mono = new Float32Array([2, -2, 0.25]);
  const { bytes, seconds } = encodeCloneWav([mono], 3);
  assert.equal(seconds, 1);
  const buf = Buffer.from(bytes);
  assert.equal(buf.readInt16LE(44), 32767);
  assert.equal(buf.readInt16LE(46), -32767);
  assert.equal(buf.readInt16LE(48), Math.round(0.25 * 32767));
});

test('lỗi clone dễ đọc: file hỏng thì nói thẳng, không lộ đường dẫn', () => {
  const { friendlyCloneError } = require('../electron/services/vieneuVoices.cjs');
  const raw =
    "LibsndfileError: Error opening 'C:\\Users\\x\\data\\vieneu-voices\\.pending-ab.wav': Error in WAV file. No 'data' chunk marker.";
  const msg = friendlyCloneError(raw);
  assert.match(msg, /File ghi âm hỏng/);
  assert.doesNotMatch(msg, /Users|pending/);
  assert.equal(friendlyCloneError('VieNeu chưa sẵn sàng: thiếu uv'), 'VieNeu chưa sẵn sàng: thiếu uv');
  // Server VieNeu bản cũ (chưa có lệnh clone) còn chạy từ lần mở app trước.
  assert.match(friendlyCloneError('not found'), /mở lại app/);
  assert.doesNotMatch(friendlyCloneError('ValueError: lỗi ở D:\\My gf\\data\\x.wav'), /My gf/);
});
