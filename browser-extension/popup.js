const inputPort = document.getElementById('input-port');
const inputToken = document.getElementById('input-token');
const chkDebugger = document.getElementById('chk-debugger');
const inputDetach = document.getElementById('input-detach');
const inputMaxEl = document.getElementById('input-max-el');
const inputBlocked = document.getElementById('input-blocked');
const appBlockedNote = document.getElementById('app-blocked-note');
const EXT_VERSION = chrome.runtime.getManifest().version;

// Ô số để trống nghĩa là "dùng mặc định", không phải 0 (0 = tắt tự gỡ debugger).
function numberOrDefault(input, fallback) {
  const raw = String(input.value ?? '').trim();
  if (raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

const btnSave = document.getElementById('btn-save');
const btnSavePrefs = document.getElementById('btn-save-prefs');
const btnPause = document.getElementById('btn-pause');
const btnTestSnap = document.getElementById('btn-test-snap');
const snapPreview = document.getElementById('snap-preview');
const statusPill = document.getElementById('status-pill');
const statusNote = document.getElementById('status-note');
const subMeta = document.getElementById('sub-meta');

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.pane;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.pane').forEach((p) => {
      p.classList.toggle('active', p.id === `pane-${target}`);
    });
  });
});

function renderState(res = {}) {
  const cfg = res.config || {};
  inputPort.value = cfg.port || 17325;
  inputToken.value = cfg.token || '';
  chkDebugger.checked = cfg.useDebugger !== false;
  inputDetach.value = cfg.autoDetachSec ?? 15;
  inputMaxEl.value = cfg.maxElements ?? 60;
  inputBlocked.value = cfg.blockedDomains || '';
  if (appBlockedNote) {
    const appList = String(cfg.appBlockedDomains || '').trim();
    appBlockedNote.style.display = appList ? 'block' : 'none';
    appBlockedNote.textContent = appList ? `App Lym Companion chặn thêm: ${appList}` : '';
  }

  const dbgCount = Number(res.debuggerAttachedCount || 0);
  subMeta.textContent = cfg.useDebugger !== false
    ? `v${EXT_VERSION} · Phần cứng${dbgCount > 0 ? ` (${dbgCount} tab đang gắn)` : ''}`
    : `v${EXT_VERSION} · DOM thường`;

  btnPause.textContent = cfg.paused ? 'Tiếp tục' : 'Tạm dừng';

  statusNote.className = 'status-note';
  if (!cfg.token) {
    statusPill.textContent = 'Thiếu Token';
    statusPill.className = 'pill';
    statusNote.textContent = 'Mở Cài đặt Lym Companion → Công cụ để copy Bridge Token rồi dán vào đây.';
    return;
  }

  if (res.connected) {
    if (cfg.paused) {
      statusPill.textContent = 'Tạm dừng';
      statusPill.className = 'pill paused';
      statusNote.textContent = 'Đã nối với app nhưng đang tạm dừng cho phép thao tác.';
    } else {
      statusPill.textContent = 'Đã kết nối';
      statusPill.className = 'pill ok';
      statusNote.textContent = `Đang kết nối Lym Companion tại cổng ${cfg.port}.`;
    }
  } else {
    statusPill.textContent = 'Chưa kết nối';
    statusPill.className = 'pill err';
    statusNote.className = 'status-note err';
    statusNote.textContent =
      res.lastError || `Chưa nối được cổng ${cfg.port}. Hãy mở Lym Companion trước nhé.`;
  }
}

async function refreshState() {
  const res = await chrome.runtime.sendMessage({ type: 'get_state' });
  renderState(res);
}

async function saveAllConfig() {
  statusNote.textContent = 'Đang lưu & đồng bộ...';
  const res = await chrome.runtime.sendMessage({
    type: 'save_config',
    payload: {
      port: Number(inputPort.value) || 17325,
      token: inputToken.value.trim(),
      useDebugger: chkDebugger.checked,
      autoDetachSec: numberOrDefault(inputDetach, 15),
      maxElements: numberOrDefault(inputMaxEl, 60),
      blockedDomains: inputBlocked.value.trim()
    }
  });
  renderState(res);
  setTimeout(refreshState, 500);
}

btnSave.addEventListener('click', saveAllConfig);
btnSavePrefs.addEventListener('click', saveAllConfig);

btnPause.addEventListener('click', async () => {
  const res = await chrome.runtime.sendMessage({ type: 'toggle_pause' });
  renderState(res);
});

btnTestSnap.addEventListener('click', async () => {
  snapPreview.style.display = 'block';
  snapPreview.textContent = 'Đang quét phần tử trên tab hiện tại...';
  const res = await chrome.runtime.sendMessage({ type: 'test_snapshot' });
  if (res?.ok) {
    const preview = (res.elements || []).slice(0, 12).join('\n');
    snapPreview.textContent = `Tìm thấy ${res.elementCount || 0} phần tử (${res.title}):\n${preview}`;
  } else {
    snapPreview.textContent = res?.error || 'Không chụp được snapshot.';
  }
});

refreshState();
