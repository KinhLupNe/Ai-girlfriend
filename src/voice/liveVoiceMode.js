// 2.1f (11/12/2026): Live tự đọc lại chữ bằng giọng của app khi anh chọn Fish hoặc MiniMax.
// Fish lỗi thì chuỗi dự phòng của app (MiniMax, rồi VieNeu) tự đỡ.
const HYBRID_MODES = new Set(['fish', 'minimax']);

export function isLiveHybridVoice(mode) {
  return HYBRID_MODES.has(mode);
}

export function liveVoiceNotice(mode) {
  if (mode === 'fish') return 'Đã bật Gemini Live (giọng Fish Audio) — anh nói chuyện nha!';
  if (mode === 'minimax') return 'Đã bật Gemini Live (giọng clone MiniMax) — anh nói chuyện nha!';
  return 'Đã kết nối Gemini 3.8 Live — anh nói chuyện trực tiếp luôn nha!';
}
