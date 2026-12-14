// Kho hỏi đáp về Lym (2.2N Task 0): xuất CSV để anh duyệt bằng Excel, rồi nạp lại.
//   node scripts/kho-hoi-dap.cjs xuat   → electron/kho-hoi-dap/lym-qa-duyet.csv
//   node scripts/kho-hoi-dap.cjs nhap   → ghi lại electron/kho-hoi-dap/lym-qa.jsonl
// Trong CSV: sửa câu trả lời ở cột "sua" (để trống = giữ nguyên), đánh "dat" hoặc "bo"
// ở cột "duyet". Thêm dòng mới: để trống "id" (tự đặt), "mat" là một trong 13 mặt.
// Chỉ mục "dat" được Lym dùng. Không gọi mạng.
const fs = require('fs');
const path = require('path');
const qa = require('../electron/services/lymQaBank.cjs');

const DIR = path.dirname(qa.DEFAULT_BANK_FILE);
const CSV_FILE = path.join(DIR, 'lym-qa-duyet.csv');
const COLS = ['id', 'mat', 'cau_hoi', 'tra_loi', 'ly_do', 'tu_khoa', 'than_toi_thieu', 'nguon', 'sua', 'duyet'];
const SEP = ' | ';

const cell = (v) => {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function toCsv(entries) {
  const lines = [COLS.join(',')];
  for (const e of entries) {
    lines.push(
      [e.id, e.mat, (e.cau_hoi || []).join(SEP), e.tra_loi, e.ly_do || '', (e.tu_khoa || []).join(SEP), e.than_toi_thieu || 0, e.nguon, '', e.duyet]
        .map(cell)
        .join(',')
    );
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let f = '';
  let q = false;
  const t = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        f += '"';
        i += 1;
      } else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n') {
      row.push(f.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      f = '';
    } else f += c;
  }
  if (f || row.length) {
    row.push(f.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}

// CSV anh đã sửa → danh sách mục. Mục mới không có id thì đặt theo mặt.
function fromCsv(text) {
  const rows = parseCsv(text);
  const head = rows.shift() || [];
  const at = (r, name) => String(r[head.indexOf(name)] ?? '').trim();
  const split = (s) => s.split('|').map((x) => x.trim()).filter(Boolean);
  const seen = {};
  return rows.map((r) => {
    const mat = at(r, 'mat');
    let id = at(r, 'id');
    if (!id) {
      seen[mat] = (seen[mat] || 0) + 1;
      id = `${mat}_moi_${seen[mat]}`;
    }
    const sua = at(r, 'sua');
    return {
      id,
      mat,
      cau_hoi: split(at(r, 'cau_hoi')),
      tra_loi: sua || at(r, 'tra_loi'),
      ly_do: at(r, 'ly_do'),
      tu_khoa: split(at(r, 'tu_khoa')),
      than_toi_thieu: Number(at(r, 'than_toi_thieu')) || 0,
      nguon: sua && at(r, 'nguon') === 'nhap_duyet' ? 'anh_viet' : at(r, 'nguon') || 'anh_viet',
      duyet: at(r, 'duyet') || 'chua'
    };
  });
}

function main(cmd) {
  if (cmd === 'xuat') {
    const all = qa.loadBank(qa.DEFAULT_BANK_FILE).all;
    fs.writeFileSync(CSV_FILE, toCsv(all));
    console.log(`Đã xuất ${all.length} mục → ${CSV_FILE}`);
    return;
  }
  if (cmd === 'nhap') {
    const entries = fromCsv(fs.readFileSync(CSV_FILE, 'utf8'));
    const bad = entries.map((e) => ({ e, v: qa.validateEntry(e) })).filter((x) => !x.v.ok);
    if (bad.length) {
      for (const { e, v } of bad) console.log(`Lỗi ${e.id}: ${v.errors.join(', ')}`);
      console.log('Chưa ghi gì. Sửa các dòng lỗi trong CSV rồi chạy lại.');
      process.exitCode = 1;
      return;
    }
    fs.writeFileSync(qa.DEFAULT_BANK_FILE, `${entries.map((e) => JSON.stringify(e)).join('\r\n')}\r\n`);
    const dat = entries.filter((e) => e.duyet === 'dat').length;
    console.log(`Đã nạp ${entries.length} mục (${dat} mục đạt, Lym sẽ dùng).`);
    return;
  }
  console.log('Dùng: node scripts/kho-hoi-dap.cjs xuat | nhap');
}

if (require.main === module) main(process.argv[2]);

module.exports = { toCsv, fromCsv, parseCsv };
