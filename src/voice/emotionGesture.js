// Her body movement chosen by the app from the emotion tag at the start of
// her reply (anh chọn 09/12/2026): the chat model no longer gets the gesture
// tool, because each call of it cost a whole extra model round.
const BY_EMOTION = {
  happy: ['bounce', 'nod'],
  excited: ['bounce', 'nod'],
  shy: ['tilt'],
  tsundere: ['sassy_shake'],
  teasing: ['sassy_shake'],
  angry: ['sassy_shake']
};
// About half of her replies move; the others only change the face.
const MOVE_CHANCE = 0.5;

export function gestureForEmotion(emotion = 'neutral', { isGreeting = false, rand = Math.random } = {}) {
  if (isGreeting) return 'wave';
  const options = BY_EMOTION[String(emotion || '').toLowerCase()];
  if (!options) return 'none';
  const r = Number(rand()) || 0;
  if (r >= MOVE_CHANCE) return 'none';
  return options[Math.floor((r / MOVE_CHANCE) * options.length) % options.length];
}
