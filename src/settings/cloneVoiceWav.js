// Clone giọng VieNeu: file ghi âm anh thả vào (mp3, m4a, wav…) được trình duyệt
// giải mã, rồi chuyển thành WAV 16-bit mono gửi cho VieNeu. VieNeu chỉ dùng tối đa
// 8 giây đầu; giữ 15 giây để nó còn chỗ cắt khoảng lặng.
export const MAX_CLONE_SECONDS = 15;
export const MIN_CLONE_SECONDS = 3;

export function encodeCloneWav(channels, sampleRate, maxSeconds = MAX_CLONE_SECONDS) {
  const total = Math.min(channels[0]?.length || 0, Math.floor(maxSeconds * sampleRate));
  const dataBytes = total * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);
  const n = channels.length || 1;
  for (let i = 0; i < total; i++) {
    let sum = 0;
    for (let c = 0; c < n; c++) sum += channels[c][i] || 0;
    const v = Math.max(-1, Math.min(1, sum / n));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return { bytes: new Uint8Array(buf), seconds: total / sampleRate };
}

// Giải mã file bằng Web Audio rồi chuyển sang WAV. Lỗi nếu máy không đọc được định dạng.
export async function fileToCloneWav(file) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  try {
    const audio = await ctx.decodeAudioData(await file.arrayBuffer());
    const channels = [];
    for (let c = 0; c < audio.numberOfChannels; c++) channels.push(audio.getChannelData(c));
    const { bytes, seconds } = encodeCloneWav(channels, audio.sampleRate);
    return { bytes, seconds, fullSeconds: audio.duration };
  } finally {
    ctx.close?.();
  }
}

export function bytesToBase64(bytes) {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(bin);
}
