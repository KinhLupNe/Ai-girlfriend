// 11/12/2026: chỉ đạo giọng đọc cho Fish Audio (thẻ trong ngoặc vuông).
// Live không viết được thẻ (chỉ trả tiếng): mỗi câu app gắn một thẻ suy từ tâm trạng
// của Lym ngay lúc đọc. MiniMax/VieNeu tự bỏ thẻ (ttsNormalizer.stripFishTags).

function moodVoiceTag(mood, hour = new Date().getHours()) {
  const m = mood && typeof mood === 'object' ? mood : {};
  const state = m.relation?.state;
  if (state === 'sulking') return '[hờn dỗi, giọng hơi cáu]';
  if (state === 'hurt') return '[tủi thân, giọng nhỏ]';
  const p = Number.isFinite(Number(m.pleasure)) ? Number(m.pleasure) : 0;
  const e = Number.isFinite(Number(m.energy)) ? Number(m.energy) : 0.5;
  if (p <= -0.35 && e >= 0.5) return '[bực bội, giọng gắt nhẹ]';
  if (p <= -0.3) return '[buồn, giọng trầm]';
  const h = Number(hour);
  if (h >= 23 || h < 5) return '[giọng nhỏ, hơi buồn ngủ, dịu dàng]';
  if (p >= 0.45 && e >= 0.6) return '[vui vẻ, hào hứng]';
  if (p >= 0.25) return '[ấm áp, vui vẻ]';
  if (e < 0.3) return '[dịu nhẹ, hơi mệt]';
  return '[tự nhiên, thân mật]';
}

function withMoodVoiceTag(text, mood, hour) {
  const t = String(text || '').trim();
  if (!t || t.startsWith('[')) return t;
  return `${moodVoiceTag(mood, hour)} ${t}`;
}

module.exports = { moodVoiceTag, withMoodVoiceTag };
