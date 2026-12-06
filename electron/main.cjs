const { app, BrowserWindow, ipcMain, dialog, screen, session } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const {
  APP_ROOT,
  DEFAULT_WIN_WIDTH,
  DEFAULT_WIN_HEIGHT,
  MIN_WIN_WIDTH,
  MAX_WIN_WIDTH,
  MIN_WIN_HEIGHT,
  MAX_WIN_HEIGHT,
  clampNum,
  clampWindowSize,
  loadConfig,
  saveConfigFile
} = require('./services/configStore.cjs');
const memoryStore = require('./services/memoryStore.cjs');
const telemetry = require('./services/telemetry.cjs');
const ttsService = require('./services/ttsService.cjs');
const sttService = require('./services/sttService.cjs');
const screenService = require('./services/screenService.cjs');
const llmService = require('./services/llmService.cjs');

const EDGE_MARGIN = 16;

let mainWindow = null;
let settingsWindow = null;
let chatWindow = null;
let hudWindow = null;
let cursorTrackTimer = null;
let lastSentCursor = { x: 0, y: 0 };
let currentWinSize = { width: DEFAULT_WIN_WIDTH, height: DEFAULT_WIN_HEIGHT };
let dragState = null;
let resizeState = null;

const activeTurnControllers = new Map();

function broadcastToWindows(channel, payload) {
  [mainWindow, settingsWindow, chatWindow, hudWindow].forEach((win) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  });
}

function getOrCreateTurnController(turnId) {
  if (turnId === undefined || turnId === null) return new AbortController();
  let ctrl = activeTurnControllers.get(turnId);
  if (!ctrl) {
    ctrl = new AbortController();
    activeTurnControllers.set(turnId, ctrl);
  }
  return ctrl;
}

function abortTurn(turnId) {
  if (turnId === undefined || turnId === null) {
    for (const ctrl of activeTurnControllers.values()) {
      ctrl.abort();
    }
    activeTurnControllers.clear();
    return;
  }
  const ctrl = activeTurnControllers.get(turnId);
  if (ctrl) {
    ctrl.abort();
    activeTurnControllers.delete(turnId);
  }
}

function getCornerPosition(side, width = currentWinSize.width, height = currentWinSize.height) {
  const { workArea } = screen.getPrimaryDisplay();
  const x =
    side === 'right'
      ? workArea.x + workArea.width - width - EDGE_MARGIN
      : workArea.x + EDGE_MARGIN;
  const y = workArea.y + workArea.height - height;
  return { x: Math.round(x), y: Math.round(y) };
}

function createWindow() {
  const cfg = loadConfig();
  currentWinSize = clampWindowSize(cfg.windowWidth, cfg.windowHeight);
  const pos = getCornerPosition(cfg.corner || 'left', currentWinSize.width, currentWinSize.height);

  mainWindow = new BrowserWindow({
    width: currentWinSize.width,
    height: currentWinSize.height,
    minWidth: MIN_WIN_WIDTH,
    minHeight: MIN_WIN_HEIGHT,
    maxWidth: MAX_WIN_WIDTH,
    maxHeight: MAX_WIN_HEIGHT,
    x: pos.x,
    y: pos.y,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: false,
    alwaysOnTop: Boolean(cfg.alwaysOnTop),
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (cfg.alwaysOnTop) {
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
  }

  mainWindow.setIgnoreMouseEvents(true, { forward: true });

  const distHtml = path.join(APP_ROOT, 'dist', 'index.html');
  mainWindow.loadFile(distHtml);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    createHudWindow();
    startCursorTracker();
  });

  mainWindow.on('closed', () => {
    stopCursorTracker();
    mainWindow = null;
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.close();
    }
    if (chatWindow && !chatWindow.isDestroyed()) {
      chatWindow.close();
    }
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.close();
    }
  });
}

function startCursorTracker() {
  stopCursorTracker();
  cursorTrackTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible()) return;
    const cursor = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    const anchorX = bounds.x + bounds.width * 0.5;
    const anchorY = bounds.y + bounds.height * 0.32;
    const nx = Math.max(-1, Math.min(1, (cursor.x - anchorX) / 550));
    const ny = Math.max(-1, Math.min(1, (cursor.y - anchorY) / 420));

    if (
      Math.abs(nx - lastSentCursor.x) > 0.005 ||
      Math.abs(ny - lastSentCursor.y) > 0.005
    ) {
      lastSentCursor = { x: nx, y: ny };
      mainWindow.webContents.send('cursor:position', lastSentCursor);
    }
  }, 40);
}

function stopCursorTracker() {
  if (cursorTrackTimer) {
    clearInterval(cursorTrackTimer);
    cursorTrackTimer = null;
  }
}

function createHudWindow() {
  if (hudWindow && !hudWindow.isDestroyed()) return hudWindow;
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.min(680, Math.max(360, workArea.width - 60));
  const height = 190;
  const x = Math.round(workArea.x + (workArea.width - width) / 2);
  const y = Math.round(workArea.y + workArea.height - height - 16);

  hudWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  hudWindow.setAlwaysOnTop(true, 'screen-saver');
  hudWindow.setIgnoreMouseEvents(true);

  const hudHtml = path.join(APP_ROOT, 'dist', 'hud.html');
  hudWindow.loadFile(hudHtml);

  hudWindow.on('closed', () => {
    hudWindow = null;
  });

  return hudWindow;
}

function getChatWindowPlacement(chatWidth = 460, chatHeight = 620) {
  const { workArea } =
    mainWindow && !mainWindow.isDestroyed()
      ? screen.getDisplayMatching(mainWindow.getBounds())
      : screen.getPrimaryDisplay();

  const mainBounds =
    mainWindow && !mainWindow.isDestroyed()
      ? mainWindow.getBounds()
      : { x: workArea.x + EDGE_MARGIN, y: workArea.y + workArea.height - 660, width: 460, height: 660 };

  const mainCenterX = mainBounds.x + mainBounds.width / 2;
  const screenCenterX = workArea.x + workArea.width / 2;

  const preferredX =
    mainCenterX <= screenCenterX
      ? mainBounds.x + mainBounds.width + 14
      : mainBounds.x - chatWidth - 14;

  const x = clampNum(
    preferredX,
    workArea.x + 8,
    workArea.x + workArea.width - chatWidth - 8
  );
  const y = clampNum(
    mainBounds.y + mainBounds.height - chatHeight,
    workArea.y + 8,
    workArea.y + workArea.height - chatHeight - 8
  );
  return { x, y, width: chatWidth, height: chatHeight };
}

function toggleChatWindow() {
  if (chatWindow && !chatWindow.isDestroyed()) {
    chatWindow.close();
    return { open: false };
  }

  const cfg = loadConfig();
  const placement = getChatWindowPlacement(460, 620);

  chatWindow = new BrowserWindow({
    width: placement.width,
    height: placement.height,
    minWidth: 340,
    minHeight: 420,
    x: placement.x,
    y: placement.y,
    frame: false,
    resizable: true,
    alwaysOnTop: Boolean(cfg.alwaysOnTop),
    backgroundColor: '#110f1d',
    autoHideMenuBar: true,
    show: false,
    title: `Trò chuyện với ${cfg.characterName || 'Lym'}`,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (cfg.alwaysOnTop) {
    chatWindow.setAlwaysOnTop(true, 'screen-saver');
  }

  const chatHtml = path.join(APP_ROOT, 'dist', 'chat.html');
  chatWindow.loadFile(chatHtml);

  chatWindow.once('ready-to-show', () => {
    chatWindow.show();
    chatWindow.focus();
  });

  chatWindow.on('closed', () => {
    chatWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:window-state', { open: false });
    }
  });

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('chat:window-state', { open: true });
  }
  return { open: true };
}

function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (settingsWindow.isMinimized()) settingsWindow.restore();
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 940,
    height: 660,
    minWidth: 760,
    minHeight: 520,
    title: 'Cài đặt Lym Companion',
    backgroundColor: '#11131a',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const settingsHtml = path.join(APP_ROOT, 'dist', 'settings.html');
  settingsWindow.loadFile(settingsHtml);

  settingsWindow.once('ready-to-show', () => {
    settingsWindow.show();
    settingsWindow.focus();
  });

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

function registerIpcHandlers() {
  // Window controls
  ipcMain.on('window:set-ignore-mouse', (_event, ignore) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (ignore) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  });

  ipcMain.on('window:drag-start', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const startCursor = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    dragState = {
      startCursor,
      startX: bounds.x,
      startY: bounds.y,
      width: currentWinSize.width,
      height: currentWinSize.height,
      lastX: bounds.x,
      lastY: bounds.y
    };
  });

  ipcMain.on('window:drag-step', () => {
    if (!mainWindow || mainWindow.isDestroyed() || !dragState) return;
    const cursor = screen.getCursorScreenPoint();
    const nextX = Math.round(dragState.startX + (cursor.x - dragState.startCursor.x));
    const nextY = Math.round(dragState.startY + (cursor.y - dragState.startCursor.y));
    if (nextX === dragState.lastX && nextY === dragState.lastY) return;
    dragState.lastX = nextX;
    dragState.lastY = nextY;
    mainWindow.setBounds({
      x: nextX,
      y: nextY,
      width: dragState.width,
      height: dragState.height
    });
  });

  ipcMain.on('window:drag-end', () => {
    dragState = null;
  });

  ipcMain.on('window:resize-start', (_event, corner) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const startCursor = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    const startBounds = {
      x: bounds.x,
      y: bounds.y,
      width: currentWinSize.width,
      height: currentWinSize.height
    };
    resizeState = {
      corner: corner || 'br',
      startCursor,
      startBounds,
      lastBounds: { ...startBounds }
    };
    mainWindow.setResizable(true);
  });

  ipcMain.on('window:resize-step', () => {
    if (!mainWindow || mainWindow.isDestroyed() || !resizeState) return;
    const cursor = screen.getCursorScreenPoint();
    const dx = cursor.x - resizeState.startCursor.x;
    const dy = cursor.y - resizeState.startCursor.y;
    const { startBounds, corner } = resizeState;

    let x = startBounds.x;
    let y = startBounds.y;
    let width = startBounds.width;
    let height = startBounds.height;

    if (corner === 'br' || corner === 'tr') {
      width = clampNum(startBounds.width + dx, MIN_WIN_WIDTH, MAX_WIN_WIDTH);
    } else {
      width = clampNum(startBounds.width - dx, MIN_WIN_WIDTH, MAX_WIN_WIDTH);
      x = startBounds.x + (startBounds.width - width);
    }

    if (corner === 'br' || corner === 'bl') {
      height = clampNum(startBounds.height + dy, MIN_WIN_HEIGHT, MAX_WIN_HEIGHT);
    } else {
      height = clampNum(startBounds.height - dy, MIN_WIN_HEIGHT, MAX_WIN_HEIGHT);
      y = startBounds.y + (startBounds.height - height);
    }

    const last = resizeState.lastBounds;
    if (x === last.x && y === last.y && width === last.width && height === last.height) {
      return;
    }

    const nextBounds = { x, y, width, height };
    resizeState.lastBounds = nextBounds;
    currentWinSize = { width, height };
    mainWindow.setBounds(nextBounds);
  });

  ipcMain.handle('window:resize-end', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setResizable(false);
    }
    resizeState = null;
    const cfg = loadConfig();
    cfg.windowWidth = currentWinSize.width;
    cfg.windowHeight = currentWinSize.height;
    const saved = saveConfigFile(cfg);
    broadcastToWindows('config:updated', saved);
    return { ...currentWinSize };
  });

  ipcMain.handle('window:set-size', (_event, size = {}) => {
    const next = clampWindowSize(size.width, size.height);
    if (mainWindow && !mainWindow.isDestroyed()) {
      const bounds = mainWindow.getBounds();
      const { workArea } = screen.getPrimaryDisplay();
      const centerX = bounds.x + currentWinSize.width / 2;
      const bottomY = bounds.y + currentWinSize.height;
      const nextX = clampNum(
        centerX - next.width / 2,
        workArea.x,
        workArea.x + workArea.width - next.width
      );
      const nextY = clampNum(
        bottomY - next.height,
        workArea.y,
        workArea.y + workArea.height - next.height
      );
      mainWindow.setResizable(true);
      mainWindow.setBounds({
        x: nextX,
        y: nextY,
        width: next.width,
        height: next.height
      });
      mainWindow.setResizable(false);
    }
    currentWinSize = next;
    const cfg = loadConfig();
    cfg.windowWidth = next.width;
    cfg.windowHeight = next.height;
    const saved = saveConfigFile(cfg);
    broadcastToWindows('config:updated', saved);
    return { ...currentWinSize };
  });

  ipcMain.handle('window:get-bounds', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    return mainWindow.getBounds();
  });

  ipcMain.handle('window:snap-corner', (_event, side) => {
    const cfg = loadConfig();
    const targetSide = side === 'right' ? 'right' : 'left';
    cfg.corner = targetSide;
    const saved = saveConfigFile(cfg);

    if (mainWindow && !mainWindow.isDestroyed()) {
      const pos = getCornerPosition(targetSide, currentWinSize.width, currentWinSize.height);
      mainWindow.setBounds({
        x: pos.x,
        y: pos.y,
        width: currentWinSize.width,
        height: currentWinSize.height
      });
    }
    broadcastToWindows('config:updated', saved);
    return targetSide;
  });

  ipcMain.handle('window:set-always-on-top', (_event, flag) => {
    const cfg = loadConfig();
    cfg.alwaysOnTop = Boolean(flag);
    const saved = saveConfigFile(cfg);

    if (mainWindow && !mainWindow.isDestroyed()) {
      if (saved.alwaysOnTop) {
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
      } else {
        mainWindow.setAlwaysOnTop(false);
      }
    }
    broadcastToWindows('config:updated', saved);
    return saved.alwaysOnTop;
  });

  ipcMain.on('window:close', () => {
    app.quit();
  });

  // Settings window
  ipcMain.handle('settings:open', () => {
    openSettingsWindow();
    return true;
  });

  // Floating Chat Window
  ipcMain.handle('chat:toggle', () => toggleChatWindow());
  ipcMain.handle('chat:close', () => {
    if (chatWindow && !chatWindow.isDestroyed()) {
      chatWindow.close();
    }
    return { open: false };
  });
  ipcMain.handle('chat:set-pin', (_event, flag) => {
    const pinned = Boolean(flag);
    if (chatWindow && !chatWindow.isDestroyed()) {
      if (pinned) chatWindow.setAlwaysOnTop(true, 'screen-saver');
      else chatWindow.setAlwaysOnTop(false);
    }
    return pinned;
  });
  ipcMain.on('chat:send-from-window', (_event, payload = {}) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:external-send', payload);
    }
  });
  ipcMain.on('chat:interrupt-from-window', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:external-interrupt');
    }
  });
  ipcMain.on('chat:push-live', (_event, payload = {}) => {
    if (chatWindow && !chatWindow.isDestroyed()) {
      chatWindow.webContents.send('chat:live-event', payload);
    }
  });

  // Bottom-center HUD
  ipcMain.on('hud:push', (_event, payload = {}) => {
    if (!hudWindow || hudWindow.isDestroyed()) {
      createHudWindow();
    }
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.webContents.send('hud:event', payload);
    }
  });

  // File & model operations
  ipcMain.handle('file:pick-vrm', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Chọn file nhân vật .VRM',
      defaultPath: 'd:\\My gf\\models',
      filters: [{ name: 'VRM Model', extensions: ['vrm'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const selected = res.filePaths[0];
    const cfg = loadConfig();
    cfg.defaultVrmPath = selected;
    const saved = saveConfigFile(cfg);
    broadcastToWindows('config:updated', saved);
    return selected;
  });

  ipcMain.handle('file:pick-vrma', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Chọn file hoạt họa .VRMA',
      filters: [{ name: 'VRM Animation', extensions: ['vrma'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('file:read-binary', async (_event, filePath) => {
    if (!filePath || !fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy file: ${filePath}`);
    }
    const buf = await fs.promises.readFile(filePath);
    return new Uint8Array(buf);
  });

  // Config & Export/Import
  ipcMain.handle('config:get', () => loadConfig());

  ipcMain.handle('config:save', (_event, incoming) => {
    const saved = saveConfigFile(incoming);
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (saved.alwaysOnTop) {
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
      } else {
        mainWindow.setAlwaysOnTop(false);
      }
      const nextSize = clampWindowSize(saved.windowWidth, saved.windowHeight);
      if (nextSize.width !== currentWinSize.width || nextSize.height !== currentWinSize.height) {
        currentWinSize = nextSize;
        const pos = getCornerPosition(saved.corner || 'left', nextSize.width, nextSize.height);
        mainWindow.setResizable(true);
        mainWindow.setBounds({ x: pos.x, y: pos.y, width: nextSize.width, height: nextSize.height });
        mainWindow.setResizable(false);
      }
    }
    broadcastToWindows('config:updated', saved);
    return saved;
  });

  ipcMain.handle('config:export', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || settingsWindow || mainWindow;
    const res = await dialog.showSaveDialog(owner, {
      title: 'Xuất cấu hình Lym Companion',
      defaultPath: 'lym-config.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    const cfg = loadConfig();
    await fs.promises.writeFile(res.filePath, JSON.stringify(cfg, null, 2), 'utf-8');
    return { ok: true, filePath: res.filePath };
  });

  ipcMain.handle('config:import', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || settingsWindow || mainWindow;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Nhập cấu hình Lym Companion',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    try {
      const raw = JSON.parse(await fs.promises.readFile(res.filePaths[0], 'utf-8'));
      const saved = saveConfigFile(raw);
      broadcastToWindows('config:updated', saved);
      return { ok: true, config: saved };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Memory
  ipcMain.handle('memory:get', () => memoryStore.loadMemory());

  ipcMain.handle('memory:clear-history', () => {
    const mem = memoryStore.clearHistory();
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:add-fact', (_event, text) => {
    const nowInfo = llmService.formatNow();
    const mem = memoryStore.addFact(text, `${nowInfo.date} ${nowInfo.time}`);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:update-fact', (_event, { index, text } = {}) => {
    const mem = memoryStore.updateFact(index, text);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:delete-fact', (_event, index) => {
    const mem = memoryStore.deleteFact(index);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  // Streaming Chat & Abort
  ipcMain.handle('ai:chat-stream', async (event, payload = {}) => {
    const turnId = payload.turnId ?? Date.now();
    const cfg = loadConfig();
    const controller = getOrCreateTurnController(turnId);

    try {
      const result = await llmService.streamChatTurn({
        turnId,
        payload,
        cfg,
        signal: controller.signal,
        onDelta: (delta) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:stream-chunk', { turnId, delta });
          }
        }
      });
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
      return { ok: true, ...result };
    } catch (err) {
      if (controller.signal.aborted || err.name === 'AbortError') {
        return { ok: false, aborted: true, turnId };
      }
      telemetry.recordError({ module: 'llm', message: err.message });
      return { ok: false, error: err.message, turnId };
    } finally {
      activeTurnControllers.delete(turnId);
    }
  });

  // Backwards-compatible non-stream wrapper if anything calls ai:chat
  ipcMain.handle('ai:chat', async (_event, payload = {}) => {
    const cfg = loadConfig();
    try {
      const res = await llmService.streamChatTurn({
        turnId: Date.now(),
        payload,
        cfg
      });
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
      return res;
    } catch (err) {
      telemetry.recordError({ module: 'llm', message: err.message });
      throw err;
    }
  });

  ipcMain.handle('ai:abort-turn', (_event, turnId) => {
    abortTurn(turnId);
    return true;
  });

  ipcMain.handle('ai:fetch-models', (_event, payload = {}) => llmService.fetchLlmModels(payload));
  ipcMain.handle('ai:test-connection', (_event, cfgOverride = {}) => {
    const cfg = { ...loadConfig(), ...cfgOverride };
    return llmService.testLlmConnection(cfg);
  });

  // STT
  ipcMain.handle('stt:transcribe', async (_event, payload = {}) => {
    const cfg = loadConfig();
    const controller = getOrCreateTurnController(payload.turnId);
    try {
      const res = await sttService.transcribeWav(payload.wavBytes, cfg, controller.signal);
      if (!res.ok && !res.aborted) {
        telemetry.recordError({ module: 'stt', message: res.error });
      }
      return res;
    } catch (err) {
      if (err.name === 'AbortError') return { ok: false, aborted: true };
      telemetry.recordError({ module: 'stt', message: err.message });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('stt:test-connection', (_event, cfgOverride = {}) => {
    const cfg = { ...loadConfig(), ...cfgOverride };
    return sttService.testSttConnection(cfg);
  });

  // TTS
  ipcMain.handle('tts:synthesize', async (_event, payload = {}) => {
    const cfg = loadConfig();
    const controller = getOrCreateTurnController(payload.turnId);
    const res = await ttsService.synthesizeSpeech(payload.text, cfg, controller.signal);
    if (!res.ok && !res.aborted) {
      telemetry.recordError({ module: 'tts', message: res.error });
    }
    return res;
  });

  ipcMain.handle('tts:test', async (_event, cfgOverride = {}) => {
    const cfg = { ...loadConfig(), ...cfgOverride };
    const sampleText = 'Hừ, nghe rõ giọng của em chưa đấy đồ ngốc?';
    try {
      if (cfg.ttsProvider === 'minimax') {
        return await ttsService.synthesizeMiniMax(sampleText, cfg);
      }
      return await ttsService.synthesizeEdgeTts(sampleText, cfg);
    } catch (err) {
      telemetry.recordError({ module: 'tts', message: err.message });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('tts:fetch-minimax-voices', (_event, payload = {}) => {
    const aliases = loadConfig().minimaxVoiceAliases || {};
    return ttsService.fetchMinimaxVoices(payload, aliases);
  });

  ipcMain.handle('tts:preview-voice', async (_event, payload = {}) => {
    const voiceId = (payload.voiceId || '').trim();
    if (!voiceId) return { ok: false, error: 'Thiếu Voice ID.' };
    const cfg = {
      ...loadConfig(),
      ...payload,
      minimaxVoiceId: voiceId
    };
    try {
      return await ttsService.synthesizeMiniMax(
        'Xin chào anh, đây là giọng nói của em nè~',
        cfg
      );
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('tts:save-voice-alias', (_event, payload = {}) => {
    const voiceId = (payload.voiceId || '').trim();
    if (!voiceId) return loadConfig().minimaxVoiceAliases || {};
    const alias = (payload.alias || '').trim();
    const cfg = loadConfig();
    const aliases = { ...(cfg.minimaxVoiceAliases || {}) };
    if (alias) {
      aliases[voiceId] = alias;
    } else {
      delete aliases[voiceId];
    }
    cfg.minimaxVoiceAliases = aliases;
    if (cfg.minimaxVoiceId === voiceId && alias) {
      cfg.minimaxVoiceName = alias;
    }
    const saved = saveConfigFile(cfg);
    broadcastToWindows('config:updated', saved);
    return aliases;
  });

  // Smart Screen Watch
  ipcMain.handle('screen:list-sources', async () => {
    try {
      return { ok: true, sources: await screenService.listSources() };
    } catch (err) {
      telemetry.recordError({ module: 'vision', message: err.message });
      return { ok: false, error: err.message, sources: [] };
    }
  });

  ipcMain.handle('screen:capture-once', async (_event, sourceId) => {
    const cfg = loadConfig();
    try {
      const shot = await screenService.captureOnce(sourceId || cfg.visionSourceId);
      return { ok: true, ...shot };
    } catch (err) {
      telemetry.recordError({ module: 'vision', message: err.message });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('screen:evaluate-watch', async (_event, payload = {}) => {
    const cfg = loadConfig();
    if (!cfg.llmApiKey || !cfg.llmApiKey.trim()) {
      return { ok: false, skipped: true, reason: 'no_api_key' };
    }

    try {
      if (payload.resetCache) {
        screenService.resetDiffCache();
      }
      const shot = await screenService.captureSourceWithDiff(
        payload.sourceId || cfg.visionSourceId
      );
      const effectiveMode = payload.mode || cfg.visionMode || 'smart';
      const threshold = Number(cfg.visionDiffThreshold ?? 6);
      const effectiveThreshold =
        effectiveMode === 'active' ? Math.min(threshold, 2) : threshold;
      if (shot.diffPercent < effectiveThreshold && !payload.force) {
        return {
          ok: true,
          skipped: true,
          reason: 'low_diff',
          diffPercent: shot.diffPercent,
          sourceName: shot.sourceName
        };
      }

      const decision = await llmService.evaluateScreenWatch({
        base64Img: shot.base64,
        sourceName: shot.sourceName,
        lastSceneSummary: payload.lastSceneSummary || '',
        mode: effectiveMode,
        cfg
      });

      if ((decision.should_speak || decision.need_ask) && decision.reply) {
        broadcastToWindows('memory:updated', memoryStore.loadMemory());
      }

      return {
        ok: true,
        skipped: false,
        diffPercent: shot.diffPercent,
        sourceName: shot.sourceName,
        fellBack: shot.fellBack,
        ...decision
      };
    } catch (err) {
      telemetry.recordError({ module: 'vision', message: err.message });
      return { ok: false, error: err.message };
    }
  });

  // Telemetry
  ipcMain.handle('telemetry:get', () => telemetry.getSnapshot());
  ipcMain.handle('telemetry:clear', () => {
    telemetry.clear();
    return telemetry.getSnapshot();
  });
  ipcMain.on('telemetry:record-latency', (_event, entry) => telemetry.recordLatency(entry));
  ipcMain.on('telemetry:record-error', (_event, entry) => telemetry.recordError(entry));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      if (permission === 'media' || permission === 'audioCapture' || permission === 'display-capture') {
        callback(true);
        return;
      }
      callback(false);
    });

    registerIpcHandlers();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
