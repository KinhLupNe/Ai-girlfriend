// Pure text for the "who is Lym talking to" badge (no DOM, no window).
// solo -> null (badge hidden). Unknown ids fall to "khách" (closed side).
const LOCK = ' · chuyện riêng đang khoá';

function nameOf(id, doc) {
  const p = Array.isArray(doc?.people) ? doc.people.find((x) => x && x.id === id) : null;
  const name = typeof p?.displayName === 'string' ? p.displayName.trim() : '';
  return name || 'khách';
}

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export function audienceLabelText(state, doc) {
  if (!state || state.mode === 'solo' || (state.mode !== 'guest' && state.mode !== 'shared')) return null;
  const present = Array.isArray(state.present) ? state.present.filter((id) => id !== 'owner') : [];
  const primaryId = state.personId || present.find((id) => id !== 'stranger') || 'stranger';
  const primary = state.personId ? nameOf(state.personId, doc) : primaryId === 'stranger' ? 'khách' : nameOf(primaryId, doc);
  const rest = present.filter((id) => id !== primaryId).length;
  const name = rest > 0 ? `${primary} +${rest}` : primary;
  if (state.mode === 'shared') return `${capitalize(name)} đang nghe${LOCK}`;
  if (primary === 'khách' && rest === 0) return 'Đang nói với: khách';
  return `Đang nói với: ${name}${LOCK}`;
}
