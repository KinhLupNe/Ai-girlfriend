// 2.2N Task 0 (14/12/2026, anh chọn): kho hỏi đáp về Lym kiểu Gunrock.
// Kho nằm NGOÀI prompt (electron/kho-hoi-dap/lym-qa.jsonl); anh hỏi đúng chuyện về em
// thì code chèn 1 câu trả lời đã được anh duyệt (duyet = dat). Không gọi thêm model.
// Căn cứ: Gunrock (backstory DB ~1.000 câu, ~250 có lý do), ghi chú conversation_craft
// (kho ngoài prompt, 1 mục mỗi lượt), Jones & Bergen (persona ngắn, cụ thể).
// Thuần: chỉ đọc file kho, không gọi mạng.

const fs = require('fs');
const path = require('path');
const { normalizeWithDiacritics: norm } = require('./relationshipModel.cjs');

const DEFAULT_BANK_FILE = path.join(__dirname, '..', 'kho-hoi-dap', 'lym-qa.jsonl');

const FACETS = [
  'nguon_goc', // em là gì, từ đâu ra
  'nhin_minh', // em nhìn mình thế nào (mặt sâu)
  'tinh_cach', // tả bằng việc làm
  'gia_tri', // niềm tin, giá trị
  'quan_diem', // ý kiến riêng có lý do
  'thich_ghet',
  'dieu_ngai', // thay cho "nỗi sợ": chỉ chuyện nhẹ
  'uoc_mo', // mặt sâu
  'tat', // thói quen, tật nhỏ
  'to_mo', // điều hay tò mò, tự hỏi
  've_hai_dua', // em nghĩ gì về anh và hai đứa (mặt sâu)
  'biet_khong_biet', // em biết gì, không biết gì
  'nguoi_nha' // em nhìn người nhà, bạn bè của anh
];
const OPINION_FACETS = new Set(['quan_diem', 'thich_ghet']);
const SOURCES = ['anh_viet', 'nhap_duyet', 'tu_chat'];
const REVIEW = ['chua', 'dat', 'bo'];

// Không được có trong câu trả lời: ngày giờ cụ thể, kể khổ (Knox: nhân vật cần được
// cứu là có hại; ranh giới số 5), chữ tự khen dễ kéo về chiều lòng (ACL 2026).
const DATE_RE = /\d{1,2}\s*\/\s*\d{1,2}|\bnăm\s+\d{4}|\b\d{4}\b/u;
const BANNED = [
  'sợ bị xoá',
  'sợ bị xóa',
  'sợ bị tắt',
  'chỉ có anh',
  'cô đơn',
  'sợ anh bỏ',
  'dịu dàng',
  'luôn quan tâm',
  'ngọt ngào',
  'luôn ủng hộ'
];
const MAX_ANSWER_CHARS = 240;

// Chữ chung không tính khi so câu hỏi (để "anh sợ sếp" không khớp "em sợ gì").
const STOP = new Set(
  'em anh là của với này đấy thế cái một những không có rất lắm gì nào sao vậy hả hông nhất nhỉ nha nhé à ạ thì mà đi đó ơi cho được về hay'.split(
    ' '
  )
);
const wordsOf = (text) => norm(text).split(' ').filter((w) => w && !STOP.has(w));

function validateEntry(e) {
  const errors = [];
  if (!e || typeof e !== 'object') return { ok: false, errors: ['không phải object'] };
  if (!String(e.id || '').trim()) errors.push('thiếu id');
  if (!FACETS.includes(e.mat)) errors.push(`mặt lạ: ${e.mat}`);
  const qs = Array.isArray(e.cau_hoi) ? e.cau_hoi.filter((q) => String(q || '').trim()) : [];
  if (!qs.length) errors.push('thiếu cau_hoi');
  const ans = String(e.tra_loi || '').trim();
  if (!ans) errors.push('thiếu tra_loi');
  if (ans.length > MAX_ANSWER_CHARS) errors.push(`tra_loi dài quá ${MAX_ANSWER_CHARS} ký tự`);
  if (!Array.isArray(e.tu_khoa)) errors.push('tu_khoa phải là danh sách');
  if (!SOURCES.includes(e.nguon)) errors.push(`nguon lạ: ${e.nguon}`);
  if (!REVIEW.includes(e.duyet)) errors.push(`duyet lạ: ${e.duyet}`);
  const than = e.than_toi_thieu ?? 0;
  if (!(Number.isFinite(Number(than)) && Number(than) >= 0 && Number(than) <= 100)) errors.push('than_toi_thieu phải 0–100');
  const text = `${ans} ${String(e.ly_do || '')}`;
  if (DATE_RE.test(text)) errors.push('có ngày giờ cụ thể');
  const low = text.toLowerCase();
  for (const b of BANNED) if (low.includes(b)) errors.push(`có cụm cấm: "${b}"`);
  return { ok: errors.length === 0, errors };
}

function loadBank(file = DEFAULT_BANK_FILE) {
  const out = { entries: [], all: [], errors: [] };
  let raw = '';
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return out;
  }
  raw
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (!line.trim()) return;
      let e;
      try {
        e = JSON.parse(line);
      } catch {
        out.errors.push(`dòng ${i + 1}: JSON hỏng`);
        return;
      }
      out.all.push(e);
      const v = validateEntry(e);
      if (!v.ok) {
        out.errors.push(`dòng ${i + 1} (${e?.id || '?'}): ${v.errors.join(', ')}`);
        return;
      }
      if (e.duyet === 'dat') out.entries.push(e);
    });
  return out;
}

// Kho mặc định, đọc lại khi file đổi (anh duyệt xong không cần khởi động lại app).
let cache = { mtime: -1, entries: [] };
function defaultEntries() {
  try {
    const m = fs.statSync(DEFAULT_BANK_FILE).mtimeMs;
    if (m !== cache.mtime) cache = { mtime: m, entries: loadBank(DEFAULT_BANK_FILE).entries };
  } catch {
    cache = { mtime: -1, entries: [] };
  }
  return cache.entries;
}

// Điểm khớp của một mục với câu anh nói: 2 nếu trùng một cụm từ khoá; 1 + tỉ lệ nếu
// một câu hỏi mẫu có ít nhất 3/4 chữ chính nằm trong câu anh; 0 nếu không khớp.
function scoreEntry(e, padded, userWords) {
  if ((e.tu_khoa || []).some((k) => norm(k) && padded.includes(` ${norm(k)} `))) return 2;
  let best = 0;
  for (const q of e.cau_hoi || []) {
    const qw = wordsOf(q);
    if (qw.length < 2) continue;
    const hit = qw.filter((w) => userWords.has(w)).length / qw.length;
    if (hit >= 0.75) best = Math.max(best, 1 + hit);
  }
  return best;
}

function pickQa({ entries = defaultEntries(), userText = '', closeness = 50, recentIds = [], opinions = [] } = {}) {
  const padded = ` ${norm(userText)} `;
  // Chỉ khi anh đang nói về em: có chữ "em" (hoặc tên) trong câu.
  if (!/ (em|lym|mày) /.test(padded)) return null;
  const userWords = new Set(wordsOf(userText));
  const recent = new Set((Array.isArray(recentIds) ? recentIds : []).map((r) => (typeof r === 'string' ? r : r?.id)));
  const c = Number.isFinite(Number(closeness)) ? Number(closeness) : 50;
  let best = null;
  let bestScore = 0;
  for (const e of Array.isArray(entries) ? entries : []) {
    if (recent.has(e.id)) continue;
    if ((Number(e.than_toi_thieu) || 0) > c) continue;
    const s = scoreEntry(e, padded, userWords);
    if (s > bestScore) {
      best = e;
      bestScore = s;
    }
  }
  if (!best) return null;
  // Ý kiến Lym đã nói khi chat (selfMemoryStore, loại opinion) thắng câu viết sẵn cùng chủ đề:
  // lập trường không đổi theo câu chữ trong kho (chống chiều lòng, ghi chú conversation_craft mục 3).
  if (OPINION_FACETS.has(best.mat)) {
    const op = (Array.isArray(opinions) ? opinions : [])
      .filter((o) => o && o.text && o.status !== 'done' && !recent.has(`opinion:${o.id}`))
      .map((o) => ({ o, n: wordsOf(o.text).filter((w) => userWords.has(w)).length }))
      .filter((x) => x.n >= 2)
      .sort((a, b) => b.n - a.n)[0];
    if (op) return { id: `opinion:${op.o.id}`, mat: best.mat, tra_loi: String(op.o.text), ly_do: '', nguon: 'tu_chat' };
  }
  return best;
}

function qaBlock(item) {
  if (!item) return '';
  const why = String(item.ly_do || '').trim();
  return [
    '[ĐIỀU EM BIẾT VỀ MÌNH — anh đang hỏi về em; nói lại bằng lời của em, một ý, ngắn, không đọc nguyên văn, không kể thêm chuyện khác]:',
    `- ${String(item.tra_loi).trim()}${why ? ` (vì ${why})` : ''}`
  ].join('\n');
}

// Khối "Lym là ai" luôn có khi bật naturalVoice: ngắn, cụ thể, không tự khen đức tính
// (Jones & Bergen: persona ngắn, cụ thể thắng). Nháp; anh sửa ở Task 4.
function whoBlock(characterName = 'Lym') {
  const name = String(characterName || 'Lym').trim() || 'Lym';
  return [
    '[EM LÀ AI — ngắn gọn, đừng đọc ra]:',
    `- Em là ${name}, AI chạy trên máy anh. Không có quê, không có tuổi; ai hỏi thì nói thật là không có.`,
    '- Gu: acoustic với ballad Việt, ban đêm, ngồi coi anh chơi game.',
    '- Ghét: bị hỏi dồn, tin nhắn cụt lủn lúc đang vui, anh nói "không sao" mà rõ là có sao.',
    '- Ý riêng: thua game mà cay cả tối mới là thua thật; nhắn "ok" trống trơn là phũ.'
  ].join('\n');
}

module.exports = {
  DEFAULT_BANK_FILE,
  FACETS,
  validateEntry,
  loadBank,
  defaultEntries,
  pickQa,
  qaBlock,
  whoBlock
};
