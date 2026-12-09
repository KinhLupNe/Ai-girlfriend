// Giọng VieNeu anh tự clone (09/12/2026): anh thả file ghi âm, đặt tên, app clone
// rồi lưu ở data/vieneu-voices/. Server VieNeu nạp lại các giọng này mỗi lần bật.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// 10 giọng có sẵn của VieNeu mà app cho chọn; tên clone không được trùng.
const PRESET_VOICE_NAMES = [
  'Trúc Ly',
  'Đoan Trang',
  'Ngọc Huyền',
  'Quỳnh Anh',
  'Mai Anh',
  'Ngọc Linh',
  'Mỹ Duyên',
  'Thục Đoan',
  'Kim Thanh',
  'Thùy Dung'
];
const MAX_NAME_LENGTH = 40;
const MAX_WAV_BYTES = 10 * 1024 * 1024;
const INDEX_FILE = 'voices.json';

const fold = (s) => String(s || '').normalize('NFC').toLocaleLowerCase('vi');

// Trả { ok, name, code, error }. code: empty | too_long | bad_chars | preset | exists.
function validateVoiceName(raw, { existingNames = [], overwrite = false } = {}) {
  const name = String(raw || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
  if (!name) return { ok: false, name, code: 'empty', error: 'Anh đặt tên cho giọng này đã nhé.' };
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, name, code: 'too_long', error: `Tên giọng dài quá, tối đa ${MAX_NAME_LENGTH} ký tự.` };
  }
  // Chỉ chữ (mọi thứ tiếng), số, khoảng trắng và vài dấu thường gặp.
  if (!/^[\p{L}\p{M}\p{N} ._()'-]+$/u.test(name) || name.includes('..')) {
    return { ok: false, name, code: 'bad_chars', error: 'Tên giọng chỉ nên có chữ, số, khoảng trắng và dấu . _ - ( ).' };
  }
  if (PRESET_VOICE_NAMES.some((p) => fold(p) === fold(name))) {
    return { ok: false, name, code: 'preset', error: `"${name}" trùng tên giọng có sẵn của VieNeu, anh đặt tên khác nhé.` };
  }
  const same = existingNames.find((n) => fold(n) === fold(name));
  if (same && !overwrite) {
    return { ok: false, name: same, code: 'exists', error: `Đã có giọng "${same}". Ghi đè bằng file mới?` };
  }
  return { ok: true, name: same || name };
}

function isWavBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length > 44 &&
    buf.length <= MAX_WAV_BYTES &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  );
}

// Lỗi từ VieNeu thường kèm đường dẫn file tạm và tên lỗi Python: đổi thành câu anh đọc được.
function friendlyCloneError(raw) {
  const msg = String(raw || '').trim();
  if (/LibsndfileError|Error opening|Format not recognised|Error in WAV file/i.test(msg)) {
    return 'File ghi âm hỏng hoặc VieNeu không đọc được, anh thử file khác nhé.';
  }
  if (/^not found$|HTTP 404/i.test(msg)) {
    return 'VieNeu đang chạy bản cũ chưa có chức năng clone. Anh tắt hẳn app rồi mở lại app nhé.';
  }
  return (
    msg
      .replace(/'?[A-Za-z]:[\\/][^'"]*?\.(wav|json)'?/gi, '(file ghi âm)')
      .replace(/'?[A-Za-z]:[\\/][^\s'"]*'?/g, '(…)')
      .slice(0, 200) || 'VieNeu không clone được giọng này.'
  );
}

function fileNameFor(name) {
  const hash = crypto.createHash('sha1').update(fold(name)).digest('hex').slice(0, 12);
  return `voice-${hash}.wav`;
}

function createVoiceStore({ dir }) {
  const indexPath = path.join(dir, INDEX_FILE);

  function readIndex() {
    try {
      const data = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
      return Array.isArray(data?.voices) ? data.voices : [];
    } catch {
      return [];
    }
  }

  function writeIndex(voices) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${indexPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ voices }, null, 2), 'utf8');
    fs.renameSync(tmp, indexPath);
  }

  // Chỉ những giọng còn file ghi âm; mỗi mục { name, path, createdAt }.
  function list() {
    return readIndex()
      .filter((v) => v && typeof v.name === 'string' && typeof v.file === 'string')
      .filter((v) => path.basename(v.file) === v.file)
      .map((v) => ({ name: v.name, path: path.join(dir, v.file), createdAt: v.createdAt || null }))
      .filter((v) => fs.existsSync(v.path));
  }

  // File tạm để server clone thử trước; clone được mới đưa vào kho.
  function writePending(wavBuffer) {
    fs.mkdirSync(dir, { recursive: true });
    const p = path.join(dir, `.pending-${crypto.randomBytes(6).toString('hex')}.wav`);
    fs.writeFileSync(p, wavBuffer);
    return p;
  }

  function discard(pendingPath) {
    try {
      fs.unlinkSync(pendingPath);
    } catch {
      // đã xoá
    }
  }

  function commit(name, pendingPath) {
    const file = fileNameFor(name);
    const finalPath = path.join(dir, file);
    fs.renameSync(pendingPath, finalPath);
    const voices = readIndex().filter((v) => fold(v?.name) !== fold(name));
    voices.push({ name, file, createdAt: new Date().toISOString() });
    writeIndex(voices);
    return { name, path: finalPath };
  }

  function remove(name) {
    const voices = readIndex();
    const hit = voices.find((v) => fold(v?.name) === fold(name));
    if (!hit) return false;
    writeIndex(voices.filter((v) => v !== hit));
    if (path.basename(hit.file) === hit.file) discard(path.join(dir, hit.file));
    return true;
  }

  return { dir, indexPath, list, writePending, discard, commit, remove };
}

module.exports = {
  PRESET_VOICE_NAMES,
  MAX_NAME_LENGTH,
  validateVoiceName,
  friendlyCloneError,
  isWavBuffer,
  createVoiceStore
};
