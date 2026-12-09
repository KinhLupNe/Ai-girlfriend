// Khi nào kèm ảnh màn hình vào câu của anh (10/12/2026, anh chốt):
// - con mắt bật: câu nào anh nói hay gõ cũng kèm ảnh, cả chế độ thường lẫn Live;
// - con mắt tắt: anh bảo "nhìn màn hình", "em nhìn đây"… thì vẫn kèm ảnh.

export const SCREEN_INTENT_RE = new RegExp(
  [
    'nhìn màn hình',
    'xem màn hình',
    'soi màn hình',
    'trên màn hình',
    'màn hình đang',
    'đang mở gì',
    'lỗi gì đây',
    'xem hộ',
    'chơi ổn không',
    'cảnh này',
    'nhìn (đây|này|xem|giùm|giúp|hộ|cái)',
    'em nhìn',
    'xem (đây|này|giúp|giùm|cái này)',
    'cái (này|gì) (là gì|đây)',
    'cái gì đây'
  ].join('|'),
  'i'
);

export function wantsScreen(text) {
  return SCREEN_INTENT_RE.test(String(text || ''));
}

export function shouldAttachScreen({ eyeOn = false, text = '', attachScreen = false, isGreeting = false } = {}) {
  if (isGreeting) return false;
  return Boolean(attachScreen || eyeOn || wantsScreen(text));
}

// Live: lời anh tới dần (bắt đầu nói, rồi chữ ghi lại). Quyết định lúc nào gửi một
// ảnh vào phiên: mỗi câu tối đa một ảnh, hai ảnh cách nhau ít nhất 1,5 giây.
export function createLiveScreenGate({ now = () => Date.now(), minGapMs = 1500 } = {}) {
  let sentThisTurn = false;
  let lastSentAt = -Infinity;

  const take = () => {
    if (sentThisTurn || now() - lastSentAt < minGapMs) return false;
    sentThisTurn = true;
    lastSentAt = now();
    return true;
  };

  return {
    onSpeechStart({ eyeOn = false } = {}) {
      return eyeOn ? take() : false;
    },
    onTranscript(text, { eyeOn = false } = {}) {
      if (eyeOn || wantsScreen(text)) return take();
      return false;
    },
    // Câu gõ đã tự gửi ảnh kèm: chữ ghi lại của câu đó không gửi thêm.
    noteSent() {
      sentThisTurn = true;
      lastSentAt = now();
    },
    onTurnEnd() {
      sentThisTurn = false;
    }
  };
}
