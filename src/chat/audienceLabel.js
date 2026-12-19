// Pure text for the "who is Lym talking to" badge (no DOM, no window).
// solo -> null (badge hidden). Unknown ids fall to "khách" (closed side).
const LOCK = ' · chuyện riêng đang khoá';

// 2.3l: a relative added in the family tree may have no name yet: real name,
// else the role ("dì"), from people:list's relationToOwner.
function roleOf(p) {
  const r = p?.relationToOwner;
  return r && r.key !== 'acquaintance' && typeof r.vi === 'string' ? r.vi.trim() : '';
}

function shownName(p) {
  const pick = (v) => (typeof v === 'string' ? v.trim() : '');
  return pick(p?.displayName) || pick(p?.realName) || roleOf(p);
}

// Button text in the chat's "who is listening" picker.
export function personLabel(p) {
  const pick = (v) => (typeof v === 'string' ? v.trim() : '');
  const name = pick(p?.displayName) || pick(p?.realName);
  if (name) return name;
  const role = roleOf(p);
  return role ? `${role} (chưa đặt tên)` : 'Người thân';
}

function nameOf(id, doc) {
  const p = Array.isArray(doc?.people) ? doc.people.find((x) => x && x.id === id) : null;
  return shownName(p) || 'khách';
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
