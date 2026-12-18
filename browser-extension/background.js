importScripts('adapters/youtube.js', 'adapters/facebook.js', 'adapters/zalo.js');

const STORAGE_KEY = 'yuiismBridgeConfig';
// Khoá cũ trước khi đổi tên dự án thành Yuiism: đọc lại để không mất mã khoá đã dán.
const LEGACY_STORAGE_KEY = 'lymBridgeConfig';
const DEFAULT_PORT = 17325;

let bridgeConfig = {
  port: DEFAULT_PORT,
  token: '',
  paused: false,
  useDebugger: true,
  autoDetachSec: 15,
  maxElements: 60,
  // blockedDomains: danh sách anh nhập trong popup; appBlockedDomains: danh sách app đồng bộ sang.
  // Hai danh sách giữ riêng và cùng có hiệu lực, để app đồng bộ không xoá mất danh sách của popup.
  blockedDomains: '',
  appBlockedDomains: ''
};

let ws = null;
let connecting = false;
let reconnectTimer = null;
let pingTimer = null;
let reconnectAttempt = 0;
let lastError = '';

const attachedTabs = new Set();
const detachTimers = new Map();

function sanitizeConfig(raw = {}, fallback = bridgeConfig) {
  return {
    port: Math.max(1024, Math.min(65535, Math.round(Number(raw.port ?? fallback.port) || DEFAULT_PORT))),
    token: String(raw.token !== undefined ? raw.token : fallback.token).trim(),
    paused: raw.paused !== undefined ? Boolean(raw.paused) : Boolean(fallback.paused),
    useDebugger: raw.useDebugger !== undefined ? Boolean(raw.useDebugger) : fallback.useDebugger !== false,
    autoDetachSec: Math.max(
      0,
      Math.min(120, Math.round(Number(raw.autoDetachSec ?? fallback.autoDetachSec ?? 15)))
    ),
    maxElements: Math.max(
      20,
      Math.min(120, Math.round(Number(raw.maxElements ?? fallback.maxElements ?? 60)))
    ),
    blockedDomains: String(
      raw.blockedDomains !== undefined ? raw.blockedDomains : fallback.blockedDomains || ''
    ).trim(),
    appBlockedDomains: String(
      raw.appBlockedDomains !== undefined ? raw.appBlockedDomains : fallback.appBlockedDomains || ''
    ).trim()
  };
}

async function loadStoredConfig() {
  const res = await chrome.storage.local.get([STORAGE_KEY, LEGACY_STORAGE_KEY]);
  bridgeConfig = sanitizeConfig(res?.[STORAGE_KEY] || res?.[LEGACY_STORAGE_KEY] || {}, bridgeConfig);
  return bridgeConfig;
}

async function saveStoredConfig(partial = {}) {
  const current = await loadStoredConfig();
  bridgeConfig = sanitizeConfig(partial, current);
  await chrome.storage.local.set({ [STORAGE_KEY]: bridgeConfig });
  return bridgeConfig;
}

function updateBadge() {
  if (!bridgeConfig.token) {
    chrome.action.setBadgeText({ text: 'KEY' });
    chrome.action.setBadgeBackgroundColor({ color: '#64748b' });
    return;
  }
  if (ws && ws.readyState === WebSocket.OPEN) {
    if (bridgeConfig.paused) {
      chrome.action.setBadgeText({ text: 'PAUSE' });
      chrome.action.setBadgeBackgroundColor({ color: '#d97706' });
    } else {
      chrome.action.setBadgeText({ text: 'ON' });
      chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    }
    return;
  }
  chrome.action.setBadgeText({ text: 'OFF' });
  chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
}

function stopTimers() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
}

function scheduleReconnect() {
  if (reconnectTimer || !bridgeConfig.token) return;
  const delay = Math.min(15000, 1500 * Math.pow(1.4, reconnectAttempt));
  reconnectAttempt = Math.min(reconnectAttempt + 1, 6);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWebSocket();
  }, delay);
}

async function sendCurrentStatus() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  let tabCount = 0;
  try {
    const tabs = await chrome.tabs.query({});
    tabCount = tabs.length;
  } catch {
    tabCount = 0;
  }
  try {
    ws.send(
      JSON.stringify({
        type: 'status',
        paused: Boolean(bridgeConfig.paused),
        tabCount,
        debuggerAttachedCount: attachedTabs.size,
        browser: 'Opera Extension',
        version: chrome.runtime.getManifest().version
      })
    );
  } catch {
    // ignore
  }
}

function clearDetachTimer(tabId) {
  const existing = detachTimers.get(tabId);
  if (existing) {
    clearTimeout(existing);
    detachTimers.delete(tabId);
  }
}

async function detachTab(tabId) {
  clearDetachTimer(tabId);
  if (!attachedTabs.has(tabId)) return;
  attachedTabs.delete(tabId);
  try {
    await chrome.debugger.detach({ tabId });
  } catch {
    // already detached
  }
  sendCurrentStatus();
}

async function detachAllTabs() {
  for (const tabId of Array.from(attachedTabs)) {
    await detachTab(tabId);
  }
}

function scheduleAutoDetach(tabId) {
  clearDetachTimer(tabId);
  if (!bridgeConfig.autoDetachSec || bridgeConfig.autoDetachSec <= 0) return;
  const timer = setTimeout(() => {
    detachTimers.delete(tabId);
    detachTab(tabId);
  }, bridgeConfig.autoDetachSec * 1000);
  detachTimers.set(tabId, timer);
}

async function ensureDebuggerAttached(tabId) {
  if (!bridgeConfig.useDebugger) return false;
  clearDetachTimer(tabId);
  if (attachedTabs.has(tabId)) return true;
  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    attachedTabs.add(tabId);
    sendCurrentStatus();
    return true;
  } catch (err) {
    const msg = String(err?.message || '');
    if (/already attached/i.test(msg)) {
      attachedTabs.add(tabId);
      return true;
    }
    return false;
  }
}

chrome.debugger.onDetach.addListener((source) => {
  if (source?.tabId !== undefined) {
    clearDetachTimer(source.tabId);
    attachedTabs.delete(source.tabId);
    sendCurrentStatus();
  }
});

async function hardwareClickAt(tabId, x, y) {
  const px = Math.round(Number(x) || 0);
  const py = Math.round(Number(y) || 0);
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: px,
    y: py
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: px,
    y: py,
    button: 'left',
    clickCount: 1
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: px,
    y: py,
    button: 'left',
    clickCount: 1
  });
}

async function hardwareInsertText(tabId, text) {
  await chrome.debugger.sendCommand({ tabId }, 'Input.insertText', {
    text: String(text ?? '')
  });
}

const KEY_DEFS = {
  enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
  escape: { key: 'Escape', code: 'Escape', vk: 27 },
  esc: { key: 'Escape', code: 'Escape', vk: 27 },
  tab: { key: 'Tab', code: 'Tab', vk: 9 },
  backspace: { key: 'Backspace', code: 'Backspace', vk: 8 },
  delete: { key: 'Delete', code: 'Delete', vk: 46 },
  space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
  arrowdown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
  arrowup: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  arrowleft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
  arrowright: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
  home: { key: 'Home', code: 'Home', vk: 36 },
  end: { key: 'End', code: 'End', vk: 35 }
};

async function hardwarePressKey(tabId, rawKey = 'Enter') {
  const trimmed = String(rawKey || 'Enter').trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'ctrl+a' || lower === 'control+a') {
    await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      modifiers: 2,
      key: 'a',
      code: 'KeyA',
      windowsVirtualKeyCode: 65,
      nativeVirtualKeyCode: 65
    });
    await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      modifiers: 2,
      key: 'a',
      code: 'KeyA',
      windowsVirtualKeyCode: 65,
      nativeVirtualKeyCode: 65
    });
    return;
  }

  const def = KEY_DEFS[lower] || {
    key: trimmed,
    code: trimmed.length === 1 ? `Key${trimmed.toUpperCase()}` : trimmed,
    vk: trimmed.length === 1 ? trimmed.toUpperCase().charCodeAt(0) : 0,
    text: trimmed.length === 1 ? trimmed : undefined
  };

  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: def.text ? 'keyDown' : 'rawKeyDown',
    key: def.key,
    code: def.code,
    windowsVirtualKeyCode: def.vk,
    nativeVirtualKeyCode: def.vk,
    ...(def.text ? { text: def.text, unmodifiedText: def.text } : {})
  });
  await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: def.key,
    code: def.code,
    windowsVirtualKeyCode: def.vk,
    nativeVirtualKeyCode: def.vk
  });
}

async function connectWebSocket(force = false) {
  await loadStoredConfig();
  updateBadge();

  if (!bridgeConfig.token) {
    lastError = 'Chưa nhập Bridge Token từ Cài đặt của Yuiism.';
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
      ws = null;
    }
    return;
  }

  if (!force && (connecting || (ws && ws.readyState === WebSocket.OPEN))) {
    return;
  }

  stopTimers();
  if (ws) {
    try {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      ws.close();
    } catch {
      // ignore
    }
    ws = null;
  }

  connecting = true;
  const url = `ws://127.0.0.1:${bridgeConfig.port}/?token=${encodeURIComponent(bridgeConfig.token)}`;

  try {
    const socket = new WebSocket(url);
    ws = socket;

    socket.onopen = async () => {
      connecting = false;
      reconnectAttempt = 0;
      lastError = '';
      updateBadge();
      await sendCurrentStatus();
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
          } catch {
            // ignore
          }
        }
      }, 20000);
    };

    socket.onmessage = async (event) => {
      let msg;
      try {
        msg = JSON.parse(String(event.data || ''));
      } catch {
        return;
      }

      if (msg.type === 'sync_config' && msg.config) {
        // Danh sách chặn của app lưu riêng, không ghi đè danh sách anh tự nhập trong popup.
        const { blockedDomains: appBlocked, appBlockedDomains: _ignored, ...rest } = msg.config;
        await saveStoredConfig({ ...rest, appBlockedDomains: String(appBlocked || '') });
        if (!bridgeConfig.useDebugger) {
          await detachAllTabs();
        }
        updateBadge();
        await sendCurrentStatus();
        return;
      }

      if (msg.type !== 'command' || !msg.id) return;
      const payload = await enqueueCommand(msg.action, msg.params || {});
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            type: 'result',
            id: msg.id,
            payload
          })
        );
      }
    };

    socket.onerror = () => {
      lastError = `Không kết nối được tới ws://127.0.0.1:${bridgeConfig.port} (kiểm tra app đã mở và Token khớp chưa).`;
    };

    socket.onclose = (ev) => {
      connecting = false;
      if (ws === socket) {
        ws = null;
      }
      stopTimers();
      if (ev.code === 4001 || ev.code === 1008) {
        lastError = 'Token không khớp với Yuiism.';
      } else if (!lastError && ev.code !== 1000) {
        lastError = 'Mất kết nối tới Yuiism, đang thử nối lại...';
      }
      updateBadge();
      if (bridgeConfig.token && ev.code !== 4000) {
        scheduleReconnect();
      }
    };
  } catch (err) {
    connecting = false;
    lastError = err?.message || 'Lỗi khởi tạo WebSocket.';
    updateBadge();
    scheduleReconnect();
  }
}

function isRestrictedUrl(url = '') {
  return /^(chrome|opera|edge|about|devtools|chrome-extension|view-source):/i.test(String(url || '').trim());
}

function getBlockedMatch(url = '') {
  const list = `${bridgeConfig.blockedDomains || ''},${bridgeConfig.appBlockedDomains || ''}`
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return '';
  const target = String(url || '').toLowerCase();
  for (const item of list) {
    if (target.includes(item)) return item;
  }
  return '';
}

function normalizeTargetUrl(rawUrl = '') {
  const text = String(rawUrl || '').trim();
  if (!text) return '';
  if (/^(https?:|about:|opera:|chrome:)/i.test(text)) return text;
  return `https://${text}`;
}

async function pickTargetTab(tabId) {
  if (tabId !== undefined && tabId !== null && String(tabId).trim() !== '') {
    const numericId = Number(tabId);
    if (!Number.isFinite(numericId)) {
      throw new Error(`tab_id không hợp lệ: ${tabId}`);
    }
    const tab = await chrome.tabs.get(numericId);
    if (!tab) throw new Error(`Không tìm thấy tab ${tabId}.`);
    return tab;
  }

  let tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tabs.length === 0) tabs = await chrome.tabs.query({ active: true });
  if (tabs.length === 0) tabs = await chrome.tabs.query({});
  if (tabs.length === 0) throw new Error('Opera chưa có tab nào đang mở.');
  return tabs[0];
}

// Chờ tab tải xong. Tab đã "complete" sẵn thì chỉ đợi thêm 300ms xem có lượt tải mới bắt đầu
// không (gọi ngay sau tabs.update), thay vì luôn ngồi chờ hết timeout như trước.
// Trả về { loaded } để nơi gọi biết trang có tải xong thật không.
function waitForTabLoad(tabId, timeoutMs = 4500) {
  return new Promise((resolve) => {
    let done = false;
    let sawLoading = false;
    let graceTimer = null;
    const finish = (loaded) => {
      if (done) return;
      done = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      clearTimeout(timer);
      clearTimeout(graceTimer);
      resolve({ loaded });
    };
    const onUpdated = (updatedId, info) => {
      if (updatedId !== tabId) return;
      if (info.status === 'loading') {
        sawLoading = true;
        clearTimeout(graceTimer);
      } else if (info.status === 'complete') {
        finish(true);
      }
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs
      .get(tabId)
      .then((t) => {
        if (done) return;
        if (t?.status === 'loading') {
          sawLoading = true;
        } else if (t?.status === 'complete' && !sawLoading) {
          graceTimer = setTimeout(() => {
            if (!sawLoading) finish(true);
          }, 300);
        }
      })
      .catch(() => finish(false));
  });
}

// Điều hướng tab rồi chờ đúng lượt tải MỚI (đăng ký lắng nghe trước khi điều hướng nên
// không bị nhầm trạng thái "complete" của trang cũ).
function navigateTab(tabId, url, timeoutMs = 6000) {
  return new Promise((resolve) => {
    let done = false;
    let sawLoading = false;
    const finish = (loaded) => {
      if (done) return;
      done = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      clearTimeout(timer);
      resolve({ loaded });
    };
    const onUpdated = (updatedId, info) => {
      if (updatedId !== tabId) return;
      if (info.status === 'loading') sawLoading = true;
      else if (info.status === 'complete' && sawLoading) finish(true);
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    const timer = setTimeout(() => finish(false), timeoutMs);
    chrome.tabs.update(tabId, { url }).catch(() => finish(false));
  });
}

async function runSnapshotInTab(tab, maxElements, mode = 'interactive') {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [maxElements, mode],
    func: (limit, readMode) => {
      const refs = new Map();
      window.__yuiismRefs = refs;

      const vh = window.innerHeight || 800;
      const vw = window.innerWidth || 1200;

      function isVisible(el) {
        if (!el || !el.isConnected) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
          return false;
        }
        return true;
      }

      function getCleanText(el) {
        return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      }

      function getElementLabel(el) {
        const aria = el.getAttribute('aria-label') || el.getAttribute('title') || '';
        const ph = el.getAttribute('placeholder') || '';
        const txt = getCleanText(el);
        const val = typeof el.value === 'string' && el.tagName !== 'BUTTON' ? el.value : '';
        const label = aria || ph || txt || val || el.getAttribute('name') || el.id || '';
        return label.replace(/\s+/g, ' ').trim().slice(0, 75);
      }

      function getRoleTag(el) {
        const tag = el.tagName.toLowerCase();
        const role = (el.getAttribute('role') || '').toLowerCase();
        if (role === 'textbox' || el.isContentEditable) return 'textbox';
        if (role === 'searchbox' || el.type === 'search') return 'searchbox';
        if (tag === 'input') return `input:${el.type || 'text'}`;
        if (tag === 'textarea') return 'textbox';
        if (tag === 'a') return 'link';
        if (tag === 'button' || role === 'button') return 'button';
        return role || tag;
      }

      function getContextHint(el) {
        let cur = el.parentElement;
        for (let depth = 0; depth < 7 && cur; depth += 1) {
          const role = (cur.getAttribute('role') || '').toLowerCase();
          const aria = (cur.getAttribute('aria-label') || '').trim();
          if (role === 'dialog' || role === 'region') {
            if (aria && aria.length <= 50) return aria;
            const heading = cur.querySelector('h1, h2, h3, h4, span[dir="auto"]');
            const hText = heading ? getCleanText(heading).slice(0, 42) : '';
            if (hText) return hText;
          }
          if (cur.tagName && cur.tagName.toLowerCase() === 'ytd-video-renderer') {
            return 'YouTube video';
          }
          cur = cur.parentElement;
        }
        return '';
      }

      const selectorQuery = [
        'ytd-video-renderer a#video-title',
        'ytd-compact-video-renderer a#video-title',
        '[role="textbox"]',
        '[contenteditable="true"]',
        'input:not([type="hidden"])',
        'textarea',
        'select',
        'button',
        '[role="button"]',
        'a[href]'
      ].join(', ');

      const rawNodes = Array.from(document.querySelectorAll(selectorQuery));
      const seenNodes = new Set();
      const scored = [];

      for (const el of rawNodes) {
        if (seenNodes.has(el)) continue;
        seenNodes.add(el);
        if (!isVisible(el)) continue;

        const rect = el.getBoundingClientRect();
        if (rect.bottom < -300 || rect.top > vh * 2.8) continue;

        const roleTag = getRoleTag(el);
        const label = getElementLabel(el);
        if (!label && !roleTag.includes('input') && roleTag !== 'textbox' && roleTag !== 'searchbox') {
          continue;
        }

        let score = 0;
        const inViewport = rect.top >= -20 && rect.bottom <= vh + 20 && rect.left >= -20 && rect.right <= vw + 20;
        if (inViewport) score += 40;
        if (roleTag === 'textbox' || roleTag === 'searchbox' || roleTag.startsWith('input')) score += 60;
        if (el.id === 'video-title') score += 70;
        if (roleTag === 'button') score += 25;
        if (/gửi|send|tìm|search|play|phát|nhắn|message/i.test(label)) score += 35;
        // Deprioritize tiny left-sidebar nav links on desktop layouts
        if (rect.left < 120 && roleTag === 'link' && !label.includes(' ')) score -= 15;

        scored.push({
          el,
          score,
          top: rect.top,
          roleTag,
          label,
          ctx: getContextHint(el)
        });
      }

      scored.sort((a, b) => b.score - a.score || a.top - b.top);
      const picked = scored.slice(0, limit);

      const elements = picked.map((item, i) => {
        const ref = `e${i + 1}`;
        refs.set(ref, item.el);
        const ctxPart = item.ctx ? ` [trong: ${item.ctx}]` : '';
        return `[${ref}] ${item.roleTag} "${item.label}"${ctxPart}`;
      });

      const bodyText = (document.body?.innerText || '')
        .replace(/\s+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      return {
        ok: true,
        title: document.title || '',
        url: location.href || '',
        elementCount: elements.length,
        elements,
        ...(readMode === 'read'
          ? { text: bodyText.slice(0, 5000) }
          : { pageSummary: bodyText.slice(0, 420) })
      };
    }
  });
  return result;
}

// Khớp theo TÊN MIỀN của tab (đúng domain hoặc subdomain của nó), không khớp chuỗi con trong
// URL: trước đây trang Google "?q=youtube.com" hay music.youtube.com cũng bị coi là tab YouTube.
function tabHostMatches(rawUrl, domains, excludeHosts) {
  let host = '';
  try {
    host = new URL(String(rawUrl || '')).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!host || excludeHosts.includes(host)) return false;
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

function pickDefaultSiteTab(tabs) {
  return (
    tabs.find((t) => t.active && t.windowId === lastFocusedWindowId) ||
    tabs.find((t) => t.active) ||
    tabs.slice().sort((a, b) => (Number(b.lastAccessed) || 0) - (Number(a.lastAccessed) || 0))[0]
  );
}

let lastFocusedWindowId = null;
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) lastFocusedWindowId = windowId;
});

// opts.activate=false: không chuyển tab/giật focus (VD: chỉ tạm dừng nhạc).
// opts.createIfMissing=false: không có tab thì trả về null thay vì mở tab mới.
// opts.pick(tabs): tự chọn tab trong số tab khớp. opts.excludeHosts: subdomain không dùng được.
async function findOrOpenSiteTab(domains = [], defaultUrl = '', opts = {}) {
  const { activate = true, createIfMissing = true, pick, excludeHosts = [] } = opts || {};
  const allTabs = await chrome.tabs.query({});
  const lowerDomains = domains.map((d) => String(d || '').toLowerCase().trim()).filter(Boolean);
  const lowerExclude = excludeHosts.map((h) => String(h || '').toLowerCase().trim()).filter(Boolean);
  const matching = allTabs.filter((t) => tabHostMatches(t.url || t.pendingUrl, lowerDomains, lowerExclude));

  if (matching.length > 0) {
    const chosen = (typeof pick === 'function' && pick(matching)) || pickDefaultSiteTab(matching) || matching[0];
    const blocked = getBlockedMatch(chosen.url);
    if (blocked) {
      throw new Error(`Trang này chứa tên miền bị chặn (${blocked}).`);
    }
    if (activate) {
      await chrome.tabs.update(chosen.id, { active: true });
      if (chosen.windowId) {
        await chrome.windows.update(chosen.windowId, { focused: true }).catch(() => {});
      }
    }
    return chosen;
  }

  if (!createIfMissing) return null;

  const targetUrl = normalizeTargetUrl(defaultUrl);
  const blocked = getBlockedMatch(targetUrl);
  if (blocked) {
    throw new Error(`URL mặc định chứa tên miền bị chặn (${blocked}).`);
  }
  const created = await chrome.tabs.create({ url: targetUrl, active: true });
  if (created?.id) {
    await waitForTabLoad(created.id, 5000);
    return await chrome.tabs.get(created.id).catch(() => created);
  }
  return created;
}

const adapterCtx = {
  findOrOpenSiteTab,
  waitForTabLoad,
  navigateTab,
  ensureDebuggerAttached,
  scheduleAutoDetach,
  hardwareClickAt,
  hardwareInsertText,
  hardwarePressKey,
  getBlockedMatch,
  isRestrictedUrl,
  get bridgeConfig() {
    return bridgeConfig;
  },
  sleep: (ms) => new Promise((r) => setTimeout(r, ms))
};

// ---------- Hàm chạy TRONG trang cho click/type (tự chứa, không dùng biến bên ngoài) ----------

// Tìm phần tử cần bấm theo ref -> selector -> chữ trên nút, ghi nhớ vào window.__yuiismLastTarget.
function pageLocateTarget(rArg, sArg, tArg) {
  let el = null;
  if (rArg) {
    el = window.__yuiismRefs instanceof Map ? window.__yuiismRefs.get(rArg) || null : null;
    if (!el || !el.isConnected) {
      return { ok: false, error: `Không còn phần tử ${rArg} (trang đã thay đổi). Hãy gọi snapshot_page lấy ref mới.` };
    }
  } else if (sArg) {
    try {
      el = document.querySelector(sArg);
    } catch {
      return { ok: false, error: `Selector không hợp lệ: ${sArg}` };
    }
    if (!el) return { ok: false, error: `Không thấy phần tử khớp selector "${sArg}".` };
  } else if (tArg) {
    const needle = String(tArg).toLowerCase();
    const candidates = Array.from(
      document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"]')
    ).filter((node) => {
      const r = node.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    });
    const labelOf = (node) =>
      (node.innerText || node.value || node.getAttribute('aria-label') || node.getAttribute('title') || '')
        .trim()
        .toLowerCase();
    el =
      candidates.find((node) => labelOf(node) === needle) ||
      candidates.find((node) => labelOf(node).includes(needle)) ||
      null;
    if (!el) return { ok: false, error: `Không thấy nút/link nào có chữ "${tArg}". Hãy gọi snapshot_page lấy ref.` };
  }
  if (!el || !el.isConnected) {
    return { ok: false, error: 'Không tìm thấy phần tử phù hợp (hãy gọi snapshot_page để lấy ref mới nhất).' };
  }
  window.__yuiismLastTarget = el;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const rect = el.getBoundingClientRect();
  return {
    ok: true,
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    tag: el.tagName,
    text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 80)
  };
}

function pageDomClickTarget() {
  const el = window.__yuiismLastTarget;
  if (!el || !el.isConnected) return { clicked: false };
  el.click();
  return { clicked: true };
}

// Tìm ô nhập liệu. Chỉ dùng ô đang focus khi KHÔNG có ref/selector: có ref mà ref hỏng thì báo lỗi,
// không gõ bừa vào ô nào đó đang focus.
function pageLocateInput(rArg, sArg) {
  const isEditable = (node) => {
    if (!node || !node.isConnected) return false;
    if (node.isContentEditable) return true;
    if (node.tagName === 'TEXTAREA') return !node.disabled && !node.readOnly;
    if (node.tagName === 'INPUT') {
      const bad = ['button', 'submit', 'checkbox', 'radio', 'file', 'hidden', 'image', 'reset', 'range', 'color'];
      return !bad.includes(String(node.type || 'text').toLowerCase()) && !node.disabled && !node.readOnly;
    }
    return false;
  };
  let el = null;
  if (rArg) {
    el = window.__yuiismRefs instanceof Map ? window.__yuiismRefs.get(rArg) || null : null;
    if (!el || !el.isConnected) {
      return { ok: false, error: `Không còn phần tử ${rArg} (trang đã thay đổi). Hãy gọi snapshot_page lấy ref mới.` };
    }
  } else if (sArg) {
    try {
      el = document.querySelector(sArg);
    } catch {
      return { ok: false, error: `Selector không hợp lệ: ${sArg}` };
    }
    if (!el) return { ok: false, error: `Không thấy ô nhập liệu khớp selector "${sArg}".` };
  } else {
    const active = document.activeElement;
    el = isEditable(active)
      ? active
      : document.querySelector(
          '[role="textbox"][contenteditable="true"], input[type="search"], input[name="search_query"], textarea, input[type="text"]'
        );
  }
  if (!isEditable(el)) {
    // ref có thể trỏ vào khung bao quanh ô nhập -> thử ô nhập bên trong nó.
    const inner = el && el.querySelector ? el.querySelector('[contenteditable="true"], textarea, input') : null;
    if (isEditable(inner)) el = inner;
    else {
      return {
        ok: false,
        error: 'Không tìm thấy ô nhập liệu phù hợp (hãy gọi snapshot_page để lấy ref của ô chat/tìm kiếm).'
      };
    }
  }
  window.__yuiismLastTarget = el;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  el.focus();
  const rect = el.getBoundingClientRect();
  return {
    ok: true,
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    tag: el.tagName,
    label: (el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').slice(0, 60)
  };
}

function pageDomTypeTarget(vArg, enterArg, clearArg) {
  const el = window.__yuiismLastTarget;
  if (!el || !el.isConnected) return { typed: false, error: 'Ô nhập liệu đã biến mất khỏi trang.' };
  el.focus();
  if (el.isContentEditable) {
    if (clearArg) document.execCommand('selectAll', false);
    document.execCommand('insertText', false, vArg);
  } else {
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const desc = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
    const nextVal = clearArg ? vArg : `${el.value || ''}${vArg}`;
    if (desc && typeof desc.set === 'function') desc.set.call(el, nextVal);
    else el.value = nextVal;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const current = el.isContentEditable ? el.innerText || el.textContent || '' : el.value || '';
  if (vArg && !current.includes(vArg.slice(0, 20))) {
    return { typed: false, error: 'Đã gõ nhưng ô nhập liệu không nhận chữ (trang chặn nhập bằng DOM). Hãy bật Debugger trong popup.' };
  }
  if (enterArg) {
    const evInit = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    el.dispatchEvent(new KeyboardEvent('keydown', evInit));
    el.dispatchEvent(new KeyboardEvent('keypress', evInit));
    el.dispatchEvent(new KeyboardEvent('keyup', evInit));
    const scope = el.closest('[role="dialog"], form') || el.parentElement;
    const sendBtn = scope
      ? scope.querySelector('button[type="submit"], [aria-label*="Gửi"], [aria-label*="Send"], [aria-label*="Tìm"]')
      : null;
    if (sendBtn) sendBtn.click();
    else if (el.form && typeof el.form.requestSubmit === 'function') el.form.requestSubmit();
  }
  return { typed: true };
}

// Chạy lần lượt từng lệnh: hai lệnh cùng điều khiển một tab (VD: 2 lần gửi Zalo) chạy song song
// sẽ gõ chữ của lệnh này vào chat của lệnh kia. Lệnh nào chờ trong hàng quá hạn app đợi
// (app đã báo timeout cho AI rồi) thì bỏ qua, không chạy muộn để tránh gửi trùng.
let commandQueue = Promise.resolve();

function enqueueCommand(action, params = {}) {
  const receivedAt = Date.now();
  const budgetMs = Number(params.timeout_ms) || 12000;
  const run = async () => {
    const waited = Date.now() - receivedAt;
    if (waited > budgetMs - 1000) {
      return {
        ok: false,
        action: String(action || ''),
        skipped: true,
        error: 'Em bỏ qua lệnh này vì nó phải chờ lệnh trước quá lâu (app đã hết hạn chờ), để không làm trễ hay gửi trùng.'
      };
    }
    try {
      return await handleCommand(action, params);
    } catch (err) {
      return { ok: false, action: String(action || ''), error: err?.message || String(err) };
    }
  };
  const job = commandQueue.then(run, run);
  commandQueue = job.catch(() => {});
  return job;
}

async function handleCommand(action = 'list_tabs', params = {}) {
  if (bridgeConfig.paused) {
    return { ok: false, action, error: 'Extension đang tạm dừng trong popup Opera.' };
  }

  const normalized = String(action || 'list_tabs').trim().toLowerCase();

  try {
    if (normalized.includes(':')) {
      const [site, subAction] = normalized.split(':');
      const adapter = self.LymAdapters?.[site];
      if (typeof adapter === 'function') {
        return await adapter(subAction, params, adapterCtx);
      }
      return { ok: false, action: normalized, error: `Không tìm thấy adapter cho "${site}".` };
    }

    if (normalized === 'list_tabs') {
      const tabs = await chrome.tabs.query({});
      const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const activeTabId = activeTabs[0]?.id ?? null;
      return {
        ok: true,
        action: 'list_tabs',
        activeTabId: activeTabId !== null ? String(activeTabId) : '',
        tabCount: tabs.length,
        tabs: tabs.slice(0, 30).map((t) => ({
          id: String(t.id),
          active: Boolean(t.active),
          title: String(t.title || ''),
          url: String(t.url || '')
        }))
      };
    }

    if (normalized === 'wait') {
      const waitMs = Math.max(200, Math.min(5000, Math.round(Number(params.ms) || 1000)));
      await new Promise((r) => setTimeout(r, waitMs));
      return { ok: true, action: 'wait', ms: waitMs };
    }

    if (normalized === 'open_url') {
      const targetUrl = normalizeTargetUrl(params.url);
      if (!targetUrl) {
        return { ok: false, action: 'open_url', error: 'Thiếu url cần mở.' };
      }
      const blocked = getBlockedMatch(targetUrl);
      if (blocked) {
        return { ok: false, action: 'open_url', error: `URL chứa tên miền bị chặn (${blocked}).` };
      }
      const created = await chrome.tabs.create({
        url: targetUrl,
        active: params.active !== false
      });
      if (created?.id && params.active !== false) {
        await waitForTabLoad(created.id, 3000);
      }
      const latest = created?.id ? await chrome.tabs.get(created.id).catch(() => created) : created;
      return {
        ok: true,
        action: 'open_url',
        tab: {
          id: String(latest.id),
          title: String(latest.title || ''),
          url: String(latest.url || targetUrl)
        }
      };
    }

    if (normalized === 'switch_tab') {
      let targetTab = null;
      if (params.tab_id) {
        targetTab = await pickTargetTab(params.tab_id);
      } else {
        const needle = String(params.text || params.url || '').trim().toLowerCase();
        if (!needle) {
          // Chuỗi rỗng khớp mọi tab -> trước đây luôn nhảy sang tab đầu tiên.
          return { ok: false, action: 'switch_tab', error: 'Cần tab_id hoặc text (tên/URL tab) để chuyển tab.' };
        }
        const tabs = await chrome.tabs.query({});
        targetTab =
          tabs.find(
            (t) =>
              (t.title || '').toLowerCase().includes(needle) ||
              (t.url || '').toLowerCase().includes(needle)
          ) || null;
        if (!targetTab) {
          return { ok: false, action: 'switch_tab', error: `Không tìm thấy tab khớp "${needle}".` };
        }
      }
      await chrome.tabs.update(targetTab.id, { active: true });
      if (targetTab.windowId) {
        await chrome.windows.update(targetTab.windowId, { focused: true }).catch(() => {});
      }
      return {
        ok: true,
        action: 'switch_tab',
        tab: {
          id: String(targetTab.id),
          title: String(targetTab.title || ''),
          url: String(targetTab.url || '')
        }
      };
    }

    if (normalized === 'close_tab') {
      if (params.tab_id === undefined || params.tab_id === null || String(params.tab_id).trim() === '') {
        // Không đoán: thiếu tab_id mà đóng "tab đang mở" rất dễ đóng nhầm tab anh đang làm việc.
        return {
          ok: false,
          action: 'close_tab',
          error: 'Cần tab_id của tab muốn đóng (gọi list_tabs; tab đang xem là activeTabId).'
        };
      }
      const tab = await pickTargetTab(params.tab_id);
      await detachTab(tab.id);
      await chrome.tabs.remove(tab.id);
      return {
        ok: true,
        action: 'close_tab',
        closedTabId: String(tab.id),
        title: String(tab.title || '')
      };
    }

    const tab = await pickTargetTab(params.tab_id);
    const blockedTab = getBlockedMatch(tab.url);
    if (blockedTab) {
      return { ok: false, action: normalized, error: `Tab hiện tại thuộc tên miền bị chặn (${blockedTab}).` };
    }

    if (normalized === 'navigate') {
      const targetUrl = normalizeTargetUrl(params.url);
      if (!targetUrl) {
        return { ok: false, action: 'navigate', error: 'Thiếu url cần điều hướng.' };
      }
      const blocked = getBlockedMatch(targetUrl);
      if (blocked) {
        return { ok: false, action: 'navigate', error: `URL chứa tên miền bị chặn (${blocked}).` };
      }
      const nav = await navigateTab(tab.id, targetUrl, 6000);
      const updated = await chrome.tabs.get(tab.id).catch(() => tab);
      return {
        ok: true,
        action: 'navigate',
        loaded: nav.loaded,
        tabId: String(tab.id),
        title: String(updated.title || ''),
        url: String(updated.url || targetUrl)
      };
    }

    if (normalized === 'go_back') {
      await chrome.tabs.goBack(tab.id);
      await new Promise((r) => setTimeout(r, 700));
      const updated = await chrome.tabs.get(tab.id).catch(() => tab);
      return {
        ok: true,
        action: 'go_back',
        tabId: String(tab.id),
        title: String(updated.title || ''),
        url: String(updated.url || '')
      };
    }

    if (isRestrictedUrl(tab.url)) {
      return {
        ok: false,
        action: normalized,
        error: `Tab hiện tại (${tab.url}) là trang hệ thống nên trình duyệt không cho phép đọc/thao tác DOM. Hãy chuyển sang một tab trang web bình thường.`
      };
    }

    if (normalized === 'snapshot_page' || normalized === 'read_page') {
      const effectiveMode =
        normalized === 'read_page' && params.mode !== 'interactive'
          ? 'read'
          : params.mode || 'interactive';
      const result = await runSnapshotInTab(tab, bridgeConfig.maxElements || 60, effectiveMode);
      return {
        action: 'snapshot_page',
        tabId: String(tab.id),
        ...(result || { ok: false, error: 'Không chụp được snapshot trang.' })
      };
    }

    if (normalized === 'click') {
      const refArg = String(params.ref || '').trim();
      const selArg = String(params.selector || '').trim();
      const textArg = String(params.text || '').trim();
      if (!refArg && !selArg && !textArg) {
        return { ok: false, action: 'click', error: 'Cần ref, selector hoặc text của phần tử cần bấm.' };
      }

      // Gắn debugger TRƯỚC khi đo toạ độ: lần gắn đầu Opera hiện thanh "đang gỡ lỗi" làm trang dịch xuống.
      const attached = bridgeConfig.useDebugger ? await ensureDebuggerAttached(tab.id) : false;
      if (attached) await new Promise((r) => setTimeout(r, 120));

      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [refArg, selArg, textArg],
        func: pageLocateTarget
      });
      if (!result?.ok) {
        if (attached) scheduleAutoDetach(tab.id);
        return { action: 'click', tabId: String(tab.id), ...(result || { ok: false, error: 'Lỗi click' }) };
      }

      let mode = 'dom';
      let clicked = false;
      if (attached) {
        try {
          await hardwareClickAt(tab.id, result.x, result.y);
          mode = 'hardware';
          clicked = true;
        } catch {
          clicked = false;
        }
        scheduleAutoDetach(tab.id);
      }
      if (!clicked) {
        const [{ result: domRes }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: pageDomClickTarget
        });
        clicked = Boolean(domRes?.clicked);
        mode = 'dom';
      }
      if (!clicked) {
        return {
          ok: false,
          action: 'click',
          tabId: String(tab.id),
          error: 'Không bấm được phần tử (phần tử đã biến mất). Hãy gọi snapshot_page lấy ref mới.'
        };
      }

      await new Promise((r) => setTimeout(r, 380));
      const latest = await chrome.tabs.get(tab.id).catch(() => tab);
      return {
        ok: true,
        action: 'click',
        tabId: String(tab.id),
        mode,
        tag: result.tag,
        text: result.text,
        url: String(latest.url || '')
      };
    }

    if (normalized === 'type') {
      const refArg = String(params.ref || '').trim();
      const selArg = String(params.selector || '').trim();
      const val = String(params.text ?? '');
      const pressEnter = Boolean(params.press_enter);
      const clearFirst = Boolean(params.clear_first);

      const attached = bridgeConfig.useDebugger ? await ensureDebuggerAttached(tab.id) : false;
      if (attached) await new Promise((r) => setTimeout(r, 120));

      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [refArg, selArg],
        func: pageLocateInput
      });
      if (!result?.ok) {
        if (attached) scheduleAutoDetach(tab.id);
        return { action: 'type', tabId: String(tab.id), ...(result || { ok: false, error: 'Lỗi nhập liệu' }) };
      }

      let mode = 'dom';
      let typed = false;
      if (attached) {
        try {
          await hardwareClickAt(tab.id, result.x, result.y);
          await new Promise((r) => setTimeout(r, 60));
          if (clearFirst) {
            await hardwarePressKey(tab.id, 'Ctrl+A');
            await hardwarePressKey(tab.id, 'Backspace');
          }
          await hardwareInsertText(tab.id, val);
          await new Promise((r) => setTimeout(r, 60));
          if (pressEnter) {
            await hardwarePressKey(tab.id, 'Enter');
          }
          mode = 'hardware';
          typed = true;
        } catch {
          typed = false;
        }
        scheduleAutoDetach(tab.id);
      }
      if (!typed) {
        // Không gắn được debugger (hoặc lỗi giữa chừng) -> gõ bằng DOM thay vì báo "xong" mà chưa gõ gì.
        const [{ result: domRes }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          args: [val, pressEnter, clearFirst],
          func: pageDomTypeTarget
        });
        typed = Boolean(domRes?.typed);
        mode = 'dom';
        if (!typed) {
          return {
            ok: false,
            action: 'type',
            tabId: String(tab.id),
            error: domRes?.error || 'Không gõ được chữ vào ô nhập liệu.'
          };
        }
      }

      await new Promise((r) => setTimeout(r, pressEnter ? 450 : 120));
      return {
        ok: true,
        action: 'type',
        tabId: String(tab.id),
        mode,
        target: result.label || result.tag,
        length: val.length,
        pressedEnter: pressEnter
      };
    }

    if (normalized === 'press_key') {
      const keyArg = String(params.key || 'Enter').trim();
      const attached = await ensureDebuggerAttached(tab.id);
      if (!attached) {
        return {
          ok: false,
          action: 'press_key',
          error: 'press_key yêu cầu bật chế độ Debugger phần cứng (useDebugger).'
        };
      }
      await hardwarePressKey(tab.id, keyArg);
      scheduleAutoDetach(tab.id);
      await new Promise((r) => setTimeout(r, 250));
      return { ok: true, action: 'press_key', tabId: String(tab.id), key: keyArg };
    }

    if (normalized === 'scroll') {
      const deltaY = Number.isFinite(Number(params.scroll_y)) ? Number(params.scroll_y) : 500;
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [deltaY],
        func: (dy) => {
          window.scrollBy({ top: dy, behavior: 'smooth' });
          return { ok: true, scrollY: window.scrollY, innerHeight: window.innerHeight };
        }
      });
      return {
        action: 'scroll',
        tabId: String(tab.id),
        deltaY,
        ...(result || { ok: true })
      };
    }

    return {
      ok: false,
      error: `Hành động không hỗ trợ: "${action}".`
    };
  } catch (err) {
    return {
      ok: false,
      action: normalized,
      error: err?.message || String(err)
    };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (msg?.type === 'get_state') {
      await loadStoredConfig();
      sendResponse({
        config: bridgeConfig,
        connected: Boolean(ws && ws.readyState === WebSocket.OPEN),
        debuggerAttachedCount: attachedTabs.size,
        lastError
      });
      return;
    }

    if (msg?.type === 'save_config') {
      const prevPort = bridgeConfig.port;
      const prevToken = bridgeConfig.token;
      await saveStoredConfig(msg.payload || {});
      if (!bridgeConfig.useDebugger) {
        await detachAllTabs();
      }
      lastError = '';
      if (bridgeConfig.port !== prevPort || bridgeConfig.token !== prevToken || !ws || ws.readyState !== WebSocket.OPEN) {
        await connectWebSocket(true);
      } else {
        updateBadge();
        await sendCurrentStatus();
      }
      sendResponse({
        ok: true,
        config: bridgeConfig,
        connected: Boolean(ws && ws.readyState === WebSocket.OPEN),
        debuggerAttachedCount: attachedTabs.size,
        lastError
      });
      return;
    }

    if (msg?.type === 'toggle_pause') {
      await saveStoredConfig({ paused: !bridgeConfig.paused });
      if (bridgeConfig.paused) {
        await detachAllTabs();
      }
      updateBadge();
      await sendCurrentStatus();
      sendResponse({
        ok: true,
        config: bridgeConfig,
        connected: Boolean(ws && ws.readyState === WebSocket.OPEN),
        debuggerAttachedCount: attachedTabs.size,
        lastError
      });
      return;
    }

    if (msg?.type === 'test_snapshot') {
      const res = await handleCommand('snapshot_page', { mode: 'interactive' });
      sendResponse(res);
    }
  })();
  return true;
});

chrome.alarms.create('yuiism_bridge_keepalive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'yuiism_bridge_keepalive') {
    connectWebSocket(false);
  }
});

let tabNotifyTimer = null;
function scheduleTabCountSync() {
  if (tabNotifyTimer) clearTimeout(tabNotifyTimer);
  tabNotifyTimer = setTimeout(() => {
    tabNotifyTimer = null;
    sendCurrentStatus();
  }, 400);
}

chrome.tabs.onCreated.addListener(scheduleTabCountSync);
chrome.tabs.onRemoved.addListener((tabId) => {
  clearDetachTimer(tabId);
  attachedTabs.delete(tabId);
  scheduleTabCountSync();
});

chrome.runtime.onInstalled.addListener(() => connectWebSocket(false));
chrome.runtime.onStartup.addListener(() => connectWebSocket(false));
connectWebSocket(false);
