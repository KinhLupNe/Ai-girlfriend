// One small line in the chat under her reply: which tools she really used
// (anh muốn 09/12/2026). Gestures are not "used a tool" for him: left out.
// Labels mirror electron/services/turnTrace.cjs.
const LABELS = {
  youtube_action: 'YouTube',
  media_control: 'điều khiển nhạc',
  run_powershell: 'PowerShell',
  web_search: 'tìm web',
  read_webpage: 'đọc trang web',
  opera_browser: 'trình duyệt',
  facebook_action: 'Facebook',
  zalo_action: 'Zalo'
};

export function toolNoteText(tools) {
  const names = [...new Set((Array.isArray(tools) ? tools : []).filter((t) => t && t !== 'vrm_action'))];
  if (!names.length) return '';
  return `🔧 Lym đã dùng: ${names.map((t) => LABELS[t] || t).join(', ')}`;
}
