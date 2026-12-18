// Mic đang tắt (để vẽ gạch chéo trên nút mic, anh muốn 18/12/2026).
// Live/Duplex: theo nút tắt tiếng của Live. Chế độ thường: mic off, hoặc VAD
// đang tạm tắt. Web Speech và bấm-để-nói không có trạng thái "tắt".
export function isMicOff({ live = false, liveMuted = false, micMode = 'vad', vadMuted = false, sttProvider = '' } = {}) {
  if (live) return Boolean(liveMuted);
  if (micMode === 'off') return true;
  if (sttProvider === 'webspeech') return false;
  return micMode === 'vad' && Boolean(vadMuted);
}
