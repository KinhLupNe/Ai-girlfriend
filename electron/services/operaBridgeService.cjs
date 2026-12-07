const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');
const { APP_ROOT } = require('./configStore.cjs');

let httpServer = null;
let wss = null;
let activeClient = null;
let currentPort = 17325;
let currentToken = '';
let statusListener = null;
let lastError = '';
let reqSeq = 0;

const pendingRequests = new Map();

let clientMeta = {
  connected: false,
  paused: false,
  tabCount: 0,
  debuggerAttachedCount: 0,
  browser: '',
  version: '',
  connectedAt: null
};

let bridgeRuntimeOptions = {
  useDebugger: true,
  autoDetachSec: 15,
  maxElements: 60,
  blockedDomains: ''
};

function sanitizeRuntimeOptions(opts = {}) {
  return {
    useDebugger: opts.useDebugger !== false,
    autoDetachSec: Math.max(0, Math.min(120, Math.round(Number(opts.autoDetachSec ?? 15)))),
    maxElements: Math.max(20, Math.min(120, Math.round(Number(opts.maxElements ?? 60)))),
    blockedDomains: String(opts.blockedDomains || '').trim()
  };
}

function sendConfigSyncToClient(ws = activeClient) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(
      JSON.stringify({
        type: 'sync_config',
        config: bridgeRuntimeOptions
      })
    );
  } catch {
    // ignore
  }
}

function getExtensionDir() {
  return path.join(APP_ROOT, 'browser-extension');
}

function tokensEqual(a, b) {
  const sa = Buffer.from(String(a || ''), 'utf8');
  const sb = Buffer.from(String(b || ''), 'utf8');
  if (sa.length === 0 || sa.length !== sb.length) return false;
  return crypto.timingSafeEqual(sa, sb);
}

function getStatus() {
  const listening = Boolean(httpServer && httpServer.listening);
  return {
    running: Boolean(httpServer),
    listening,
    port: currentPort,
    connected: Boolean(activeClient && activeClient.readyState === 1 && clientMeta.connected),
    paused: Boolean(clientMeta.paused),
    tabCount: Number(clientMeta.tabCount || 0),
    debuggerAttachedCount: Number(clientMeta.debuggerAttachedCount || 0),
    browser: clientMeta.browser || '',
    version: clientMeta.version || '',
    connectedAt: clientMeta.connectedAt,
    options: { ...bridgeRuntimeOptions },
    extensionDir: getExtensionDir(),
    error: lastError
  };
}

function notifyStatus() {
  if (typeof statusListener === 'function') {
    try {
      statusListener(getStatus());
    } catch {
      // ignore listener errors
    }
  }
}

function rejectAllPending(reason) {
  for (const [id, pending] of pendingRequests.entries()) {
    clearTimeout(pending.timer);
    pendingRequests.delete(id);
    pending.resolve({ ok: false, error: reason });
  }
}

function isAllowedExtensionOrigin(originHeader) {
  const origin = String(originHeader || '').trim();
  if (!origin) return true;
  return /^(chrome-extension|extension|moz-extension):\/\//i.test(origin);
}

async function startBridge({ port = 17325, token = '', options = {}, onStatusChange } = {}) {
  if (typeof onStatusChange === 'function') {
    statusListener = onStatusChange;
  }
  bridgeRuntimeOptions = sanitizeRuntimeOptions({ ...bridgeRuntimeOptions, ...options });
  const targetPort = Math.max(1024, Math.min(65535, Math.round(Number(port) || 17325)));
  currentToken = String(token || '').trim();

  if (httpServer && currentPort === targetPort) {
    sendConfigSyncToClient();
    return getStatus();
  }

  await stopBridge();
  currentPort = targetPort;
  lastError = '';

  httpServer = http.createServer((_req, res) => {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Lym Opera Extension Bridge');
  });

  wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    if (!isAllowedExtensionOrigin(req.headers?.origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    let reqToken = '';
    try {
      const parsed = new URL(req.url || '/', `http://127.0.0.1:${currentPort}`);
      reqToken = parsed.searchParams.get('token') || '';
    } catch {
      reqToken = '';
    }

    if (!tokensEqual(reqToken, currentToken)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    if (activeClient && activeClient !== ws) {
      try {
        activeClient.close(4000, 'Replaced by newer extension connection');
      } catch {
        // ignore
      }
    }

    activeClient = ws;
    clientMeta = {
      connected: true,
      paused: false,
      tabCount: 0,
      debuggerAttachedCount: 0,
      browser: 'Opera Extension',
      version: '',
      connectedAt: Date.now()
    };
    sendConfigSyncToClient(ws);
    notifyStatus();

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw || ''));
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        if (ws.readyState === 1) {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
        return;
      }

      if (msg.type === 'status' || msg.type === 'hello') {
        if (typeof msg.paused === 'boolean') clientMeta.paused = msg.paused;
        if (typeof msg.tabCount === 'number') clientMeta.tabCount = msg.tabCount;
        if (typeof msg.debuggerAttachedCount === 'number') {
          clientMeta.debuggerAttachedCount = msg.debuggerAttachedCount;
        }
        if (msg.browser) clientMeta.browser = String(msg.browser);
        if (msg.version) clientMeta.version = String(msg.version);
        notifyStatus();
        return;
      }

      if (msg.type === 'result' && msg.id !== undefined) {
        const pending = pendingRequests.get(msg.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        pendingRequests.delete(msg.id);
        pending.resolve(msg.payload && typeof msg.payload === 'object' ? msg.payload : msg);
      }
    });

    ws.on('close', () => {
      if (activeClient === ws) {
        activeClient = null;
        clientMeta = {
          connected: false,
          paused: false,
          tabCount: 0,
          browser: '',
          version: '',
          connectedAt: null
        };
        rejectAllPending('Opera Extension vừa ngắt kết nối.');
        notifyStatus();
      }
    });

    ws.on('error', () => {
      // handled on close
    });
  });

  return await new Promise((resolve) => {
    httpServer.once('error', (err) => {
      lastError = `Không mở được cổng WebSocket ${currentPort}: ${err.message}`;
      try {
        httpServer.close();
      } catch {
        // ignore
      }
      httpServer = null;
      wss = null;
      notifyStatus();
      resolve(getStatus());
    });

    httpServer.listen(currentPort, '127.0.0.1', () => {
      lastError = '';
      notifyStatus();
      resolve(getStatus());
    });
  });
}

async function stopBridge() {
  rejectAllPending('Opera Extension Bridge đã dừng.');
  if (activeClient) {
    try {
      activeClient.close(1000, 'Server stopping');
    } catch {
      // ignore
    }
    activeClient = null;
  }
  clientMeta = {
    connected: false,
    paused: false,
    tabCount: 0,
    browser: '',
    version: '',
    connectedAt: null
  };

  if (wss) {
    try {
      wss.close();
    } catch {
      // ignore
    }
    wss = null;
  }

  if (httpServer) {
    const srv = httpServer;
    httpServer = null;
    await new Promise((resolve) => {
      try {
        srv.close(() => resolve());
      } catch {
        resolve();
      }
    });
  }
  notifyStatus();
}

async function updateConfig({ port, token, options } = {}) {
  if (options && typeof options === 'object') {
    bridgeRuntimeOptions = sanitizeRuntimeOptions({ ...bridgeRuntimeOptions, ...options });
  }
  const nextToken = token !== undefined ? String(token || '').trim() : currentToken;
  const nextPort =
    port !== undefined
      ? Math.max(1024, Math.min(65535, Math.round(Number(port) || 17325)))
      : currentPort;

  const tokenChanged = nextToken !== currentToken;
  const portChanged = nextPort !== currentPort;
  currentToken = nextToken;

  if (tokenChanged && activeClient && !portChanged) {
    try {
      activeClient.close(4001, 'Bridge token changed');
    } catch {
      // ignore
    }
  }

  if (!httpServer || portChanged) {
    return await startBridge({ port: nextPort, token: currentToken, options: bridgeRuntimeOptions });
  }

  sendConfigSyncToClient();
  notifyStatus();
  return getStatus();
}

async function executeBrowserAction({
  action = 'list_tabs',
  ref = '',
  url = '',
  selector = '',
  text = '',
  tab_id = '',
  scroll_y = 500,
  press_enter = false,
  clear_first = false,
  key = '',
  ms = 1000,
  mode = 'interactive',
  active = true,
  timeout_ms,
  ...restParams
} = {}) {
  const timeoutMs = Math.max(3000, Math.min(45000, Number(timeout_ms) || 12000));
  if (!activeClient || activeClient.readyState !== 1 || !clientMeta.connected) {
    return {
      ok: false,
      error:
        'Chưa kết nối được Opera Extension. Hãy cài/reload thư mục browser-extension trong opera://extensions và dán Bridge Token từ Cài đặt vào popup Extension.'
    };
  }
  if (clientMeta.paused) {
    return {
      ok: false,
      error:
        'Opera Extension đang ở chế độ Tạm dừng. Bấm "Tiếp tục" trong popup Extension trên Opera nếu muốn cho phép điều khiển.'
    };
  }

  const id = `cmd_${Date.now()}_${++reqSeq}`;
  const normalizedAction = String(action || 'list_tabs').trim().toLowerCase();

  return await new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(id);
      resolve({
        ok: false,
        action: normalizedAction,
        error: `Timeout ${Math.round(timeoutMs / 1000)}s khi chờ Opera Extension thực hiện "${normalizedAction}".`
      });
    }, timeoutMs);

    pendingRequests.set(id, { resolve, timer });

    try {
      activeClient.send(
        JSON.stringify({
          type: 'command',
          id,
          action: normalizedAction,
          params: {
            ...restParams,
            ref,
            url,
            selector,
            text,
            tab_id,
            scroll_y,
            press_enter: Boolean(press_enter),
            clear_first: Boolean(clear_first),
            key,
            ms,
            mode,
            active: active !== false,
            timeout_ms: timeoutMs
          }
        })
      );
    } catch (err) {
      clearTimeout(timer);
      pendingRequests.delete(id);
      resolve({
        ok: false,
        action: normalizedAction,
        error: err?.message || 'Không gửi được lệnh tới Opera Extension.'
      });
    }
  });
}

module.exports = {
  getExtensionDir,
  startBridge,
  stopBridge,
  updateConfig,
  getStatus,
  executeBrowserAction
};
