// Which turns show in the HUD in the middle of the screen (his line, "đang
// nghĩ…", her reply): his spoken turns and, since 09/12/2026, his typed ones.
const HUD_SOURCES = new Set(['voice', 'text']);

export function showsOnHud(source) {
  return HUD_SOURCES.has(source);
}
