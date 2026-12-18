// 2.3h Live Duplex: phần thuần của giao diện (test được trong node).

export const DUPLEX_TYPED_BLOCKED = 'Live Duplex chỉ nghe giọng nói, chưa nhận chữ gõ. Anh nói với em nhé, hoặc tắt DUPLEX để gõ.';

// Anh chen thật (từ 3 từ) lúc Lym đang phát: bỏ phần tiếng còn trong hàng chờ,
// mỗi đoạn lời của anh chỉ bỏ một lần. "ừ", "ờ" thì không.
export function shouldDropForBargeIn({ playing = false, words = 0, id = '', dropped = new Set(), minWords = 3 } = {}) {
  if (!playing || words < minWords || dropped.has(id)) return false;
  dropped.add(id);
  return true;
}

// Giọng phát ra của phiên đang bật: Live theo liveOutputVoiceMode, Duplex theo liveDuplexVoiceMode.
export function voiceModeFor(kind = 'live', cfg = {}) {
  if (kind === 'duplex') return cfg.liveDuplexVoiceMode || 'native';
  return cfg.liveOutputVoiceMode || 'native';
}

// Phần chữ mới cần đọc (chữ của Lym tới cộng dồn). Không nối tiếp thì đọc cả chuỗi mới.
export function textDelta(prev = '', next = '') {
  const a = String(prev || '');
  const b = String(next || '');
  if (b.startsWith(a)) return b.slice(a.length);
  let k = 0;
  const limit = Math.min(a.length, b.length);
  while (k < limit && a[k] === b[k]) k += 1;
  return k > 0 ? b.slice(k) : b;
}

export function duplexNotice(eyeOn = false) {
  return eyeOn
    ? 'Bật Live Duplex rồi nha. Anh cứ nói, em vừa nghe vừa đang xem màn hình cùng anh.'
    : 'Bật Live Duplex rồi nha. Anh cứ nói, em nghe đây. Bật con mắt thì em xem màn hình cùng anh.';
}
