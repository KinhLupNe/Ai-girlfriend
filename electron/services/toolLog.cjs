// 11/12/2026 (anh muốn): log công cụ để dò lỗi. Mỗi lần gọi công cụ ghi việc gì, kết quả,
// vì sao lỗi. KHÔNG ghi nội dung tin nhắn, từ khoá hay tên người: chữ chỉ ghi độ dài,
// tên trong ngoặc kép của câu báo lỗi bị che thành "…".

// Tham số an toàn để ghi nguyên giá trị (lựa chọn cố định, số, bật/tắt).
const SAFE_KEYS = new Set([
  'action', 'call_type', 'direction', 'filter', 'feed', 'open_first', 'index', 'limit',
  'amount', 'mode', 'emotion', 'gesture', 'expression', 'type', 'level', 'volume', 'tab'
]);

function parseMaybe(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw ?? '').trim();
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

function summarizeToolArgs(rawArgs) {
  const args = parseMaybe(rawArgs);
  if (args === null) return '(không có tham số)';
  if (args === undefined || typeof args !== 'object') return '(tham số không đọc được)';
  const parts = [];
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null || v === '') continue;
    const safe = SAFE_KEYS.has(k) && (typeof v === 'number' || typeof v === 'boolean' || /^[\w.-]{1,30}$/.test(String(v)));
    if (safe) parts.push(`${k}=${v}`);
    else if (typeof v === 'string') parts.push(`${k}: ${v.length} ký tự`);
    else if (Array.isArray(v)) parts.push(`${k}: ${v.length} mục`);
    else if (typeof v === 'object') parts.push(`${k}: {…}`);
    else parts.push(`${k}=${v}`);
  }
  return parts.length ? parts.join(' · ') : '(không có tham số)';
}

function maskQuoted(text) {
  return String(text || '')
    .replace(/"[^"]*"/g, '"…"')
    .replace(/“[^”]*”/g, '"…"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

function summarizeToolResult(raw) {
  const r = parseMaybe(raw);
  if (r === undefined) return 'xong (kết quả không phải JSON)';
  if (!r || typeof r !== 'object') return 'xong';
  if (r.blocked) return `bị chặn: ${maskQuoted(r.blocked)}`;
  if (r.ok === false) {
    const why = [];
    if (r.needsChoice) {
      const n = Array.isArray(r.candidates) ? r.candidates.length : 0;
      why.push(`chưa thấy ai tên khớp, trả ${n} tên để chọn`);
    } else if (r.notFound) {
      why.push('không tìm thấy người nhận');
    }
    if (r.error) why.push(maskQuoted(r.error));
    if (r.forgotAlias) why.push('đã quên biệt danh cũ');
    return `lỗi: ${why.length ? why.join(' — ') : 'không rõ lý do'}`;
  }
  const flags = [];
  if (r.openedName) flags.push('mở đúng chat');
  if (r.usedAlias) flags.push('dùng biệt danh đã nhớ');
  if (r.rememberedAlias) flags.push('đã nhớ biệt danh mới');
  if (r.downgradedFromSend) flags.push('chỉ mở chat, chưa gửi vì chưa có nội dung');
  if (r.sent === true) flags.push('đã gửi');
  return flags.length ? `xong: ${flags.join(', ')}` : 'xong';
}

module.exports = { summarizeToolArgs, summarizeToolResult };
