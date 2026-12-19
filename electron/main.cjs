const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  screen,
  session,
  shell,
  nativeImage,
  desktopCapturer,
  globalShortcut,
  powerMonitor
} = require('electron');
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
  DATA_DIR,
  clampNum,
  clampWindowSize,
  generateBridgeToken,
  loadConfig,
  saveConfigFile,
  DEFAULT_CONFIG
} = require('./services/configStore.cjs');
const memoryStore = require('./services/memoryStore.cjs');
const characterStore = require('./services/characterStore.cjs');
const configShare = require('./services/configShare.cjs');

// 2.3k: động tác chỉ ở máy anh (file VRoid, bài nhảy không được phân phối lại).
const MOTION_DIR = path.join(DATA_DIR, 'dong-tac');

async function listLocalMotions() {
  const out = [];
  async function walk(dir, rel) {
    let entries = [];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory() && r.split('/').length < 3) await walk(path.join(dir, e.name), r);
      else if (e.isFile() && /\.vrma$/i.test(e.name)) out.push(r);
    }
  }
  await walk(MOTION_DIR, '');
  return out.sort();
}
const memoryConsolidator = require('./services/memoryConsolidator.cjs');
const factExtractor = require('./services/factExtractor.cjs');
const selfMemoryStore = require('./services/selfMemoryStore.cjs');
const moodService = require('./services/moodService.cjs');
const personaExpression = require('./services/personaExpression.cjs');
const telemetry = require('./services/telemetry.cjs');
const usageTracker = require('./services/usageTracker.cjs');
const ttsService = require('./services/ttsService.cjs');
const sttService = require('./services/sttService.cjs');
const screenService = require('./services/screenService.cjs');
const llmService = require('./services/llmService.cjs');
const liveService = require('./services/liveService.cjs');
// 2.3h Live Duplex (nút DUPLEX riêng): cùng giao diện với liveService.
const duplexService = require('./services/liveDuplexService.cjs');

// Nhân vật luôn nổi trên cùng kể cả khi chơi game (anh muốn 18/12/2026): người gác đặt
// lại mức ghim mỗi 1,5 giây vì game được bấm vào có thể giành vị trí trên cùng.
let topmostEnabled = false;
const topmostGuard = require('./services/topmostGuard.cjs').createTopmostGuard({
  getWindows: () => [mainWindow, hudWindow],
  enabled: () => topmostEnabled
});

// Ngắt cả Live lẫn Duplex (chỉ một cái chạy một lúc).
function disconnectAnyLive(opts) {
  const a = liveService.disconnect(opts).catch(() => {});
  const b = duplexService.disconnect(opts).catch(() => {});
  return Promise.all([a, b]);
}

function anyLiveConnected() {
  return liveService.getStatus().status !== 'disconnected' || duplexService.getStatus().status !== 'disconnected';
}
const voiceDirection = require('./services/voiceDirection.cjs');
const operaBridgeService = require('./services/operaBridgeService.cjs');
const toolRegistry = require('./services/toolRegistry.cjs');

const SHELL_CONFIRM_TIMEOUT_MS = 60000;

async function confirmShellCommand({ command = '', cwd = '' } = {}) {
  const owner =
    (mainWindow && !mainWindow.isDestroyed() && mainWindow) ||
    (chatWindow && !chatWindow.isDestroyed() && chatWindow) ||
    null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SHELL_CONFIRM_TIMEOUT_MS);
  try {
    const opts = {
      type: 'warning',
      title: 'Lym muốn chạy lệnh PowerShell',
      message: 'Cho phép chạy lệnh PowerShell ngầm này trên máy anh?',
      detail: `${String(command).slice(0, 1500)}${cwd ? `\n\nThư mục: ${cwd}` : ''}\n\n(Tự từ chối sau ${Math.round(SHELL_CONFIRM_TIMEOUT_MS / 1000)} giây nếu không chọn.)`,
      buttons: ['Không chạy', 'Chạy lệnh'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      signal: controller.signal
    };
    const res = owner ? await dialog.showMessageBox(owner, opts) : await dialog.showMessageBox(opts);
    return !controller.signal.aborted && res.response === 1;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function getBridgeRuntimeOptions(cfg = {}) {
  return {
    useDebugger: cfg.operaUseDebugger !== false,
    autoDetachSec: cfg.operaAutoDetachSec ?? 15,
    maxElements: cfg.operaMaxElements ?? 60,
    blockedDomains: cfg.operaBlockedDomains || ''
  };
}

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
// 2.3f: memory jobs wait until she has said her reply (or was cut off), and
// what each turn saved, so a cut can trim it.
const turnJobs = require('./services/pendingTurnJobs.cjs').createPendingTurnJobs();

let currentRegisteredMicHotkey = '';
function registerMicGlobalHotkey(hotkey = '') {
  try {
    if (currentRegisteredMicHotkey) {
      globalShortcut.unregister(currentRegisteredMicHotkey);
      currentRegisteredMicHotkey = '';
    }
  } catch {
    currentRegisteredMicHotkey = '';
  }
  const clean = String(hotkey || '').trim();
  if (!clean) return false;
  try {
    const ok = globalShortcut.register(clean, () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('mic:global-hotkey', { hotkey: clean });
      }
    });
    if (ok) {
      currentRegisteredMicHotkey = clean;
    }
    return ok;
  } catch {
    return false;
  }
}

function broadcastToWindows(channel, payload) {
  [mainWindow, settingsWindow, chatWindow, hudWindow].forEach((win) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  });
}

// Fixed support card (2.2I-AT): chat window and HUD, independent of the model.
// If the chat window is closed, open it and deliver the card once it has loaded
// (after its own history render, hence the short delay).
// Last time he said something to Lym (chat). Lym only starts a conversation
// after he has spoken once since the app opened (stage 2.2I).
let lastUserTurnAt = 0;
// Last time he typed in the chat window: Lym waits for his line (stage 2.2I).
let lastTypingAt = 0;
const TYPING_WINDOW_MS = 60 * 1000;
// A proactive turn in flight: his own line cancels it (review 2.2I).
let proactiveController = null;
function noteUserTurn({ clearAwaiting = true } = {}) {
  lastUserTurnAt = Date.now();
  if (proactiveController) proactiveController.abort();
  if (!clearAwaiting) return; // a chat turn clears it after the reply, with the AI's reading
  try {
    const store = require('./services/proactiveStore.cjs').defaultStore();
    const state = store.read();
    if (state.awaitingReply) store.write(require('./services/proactiveService.cjs').afterUserTurn(state));
  } catch {
    // the proactive loop must never break a chat turn
  }
}

// After his chat turn: what he said about Lym's proactive talk (hẹn sau, đừng
// nhắn, rủ nói chuyện, ngồi cùng; read by the model) updates the state, and the
// idle loop is told when to ask next (stage 2.2I addendum).
// Turn traces for the "luồng xử lý" window (stage 2.3c): each step of a turn,
// which model answered, what failed. Kept on this machine only.
const {
  createTurnTraceStore,
  chatTraceTitle,
  userTextSummary,
  redactTrace,
  shortModel,
  shortError,
  proactiveSummary,
  attemptLine,
  memorySummary,
  memoryChangeLines,
  decisionSummary
} = require('./services/turnTrace.cjs');
let traceWindow = null;
const turnTraces = createTurnTraceStore({
  filePath: path.join(telemetry.getLogDir(), 'turn-traces.json'),
  onChange: (id) => {
    if (traceWindow && !traceWindow.isDestroyed()) traceWindow.webContents.send('trace:updated', { id });
  }
});

// Background memory jobs as "Lym ghi nhớ" turns (anh muốn 09/12/2026). Jobs
// within 90 seconds of each other share one turn.
let memoryTrace = { id: null, at: 0 };
function traceMemory(stageId, patch) {
  try {
    const nowTs = Date.now();
    if (!memoryTrace.id || nowTs - memoryTrace.at > 90 * 1000 || !turnTraces.get(memoryTrace.id)) {
      memoryTrace = { id: turnTraces.start({ kind: 'memory', turnId: `mem-${nowTs}`, title: 'Lym ghi nhớ' }), at: nowTs };
    }
    memoryTrace.at = nowTs;
    turnTraces.stage(memoryTrace.id, stageId, patch);
    turnTraces.finish(memoryTrace.id);
  } catch {
    // trace only
  }
}

// The appraisal chain's attempts, as one line: "3.1 Flash Lite 503 quá tải → Gemma 26B · buon|ru_noi_chuyen".
function traceAppraisal(turnId, info = {}) {
  try {
    const fails = (Array.isArray(info.errors) ? info.errors : []).map((e) => {
      const text = String(e);
      const i = text.indexOf(': ');
      const model = i > 0 ? shortModel(text.slice(0, i)) : '';
      const reason = i > 0 ? text.slice(i + 2) : text;
      return `${model} ${/bỏ qua/.test(reason) ? 'đang nghỉ' : shortError(reason)}`.trim();
    });
    const a = info.appraisal;
    const steps = [...fails];
    if (info.model) steps.push(shortModel(info.model));
    turnTraces.stage(turnId, 'appraisal', {
      state: a ? 'done' : 'error',
      model: info.model || '',
      summary: `${steps.join(' → ') || 'không model nào'}${a ? ` · ${a.state}|${a.cues.join(',')}` : ''}`,
      error: a ? '' : info.model ? 'không đọc được nhãn' : 'cả chuỗi lỗi',
      detail: { raw: info.raw || '', errors: info.errors || [] }
    });
  } catch {
    // trace only
  }
}

// The renderer uses the same turn id as main for chat turns and proactive
// messages. Anything else it speaks (screen comments) has no trace.
function resolveVoiceTrace(turnId) {
  try {
    const direct = turnTraces.get(turnId);
    return direct && !direct.fromFile ? direct.id : null;
  } catch {
    return null;
  }
}

// End of a turn as the renderer saw it: first audio and total time.
function traceLatency(entry = {}) {
  try {
    const id = resolveVoiceTrace(entry.turnId);
    if (!id) return;
    const t = turnTraces.get(id);
    const voice = t?.stages?.voice;
    // Times as "sau X" from when he sent the line (the trace start). The
    // renderer reports times from its own turn start; turn them into clock time.
    const nowTs = Date.now();
    const sec = (ms) => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
    const total = Number(entry.totalMs) || 0;
    const provider = String(voice?.summary || '').split(' · ')[0];
    if (Number.isFinite(entry.ttsFirstAudioMs)) {
      const firstAudioAt = nowTs - total + entry.ttsFirstAudioMs;
      turnTraces.stage(id, 'voice', {
        state: voice?.state === 'error' ? 'error' : 'done',
        summary: `${provider ? `${provider} · ` : ''}nghe tiếng đầu sau ${sec(firstAudioAt - t.startedAt)} · đọc xong sau ${sec(nowTs - t.startedAt)}`
      });
    } else if (!voice || voice.state === 'pending' || voice.state === 'running') {
      turnTraces.stage(id, 'voice', { state: 'done', summary: 'không đọc (giọng đang tắt hoặc lỗi)' });
    }
    const n = (String(t?.stages?.split?.summary || '').match(/(\d+) tin/) || [])[1];
    turnTraces.stage(id, 'screen', { state: 'done', summary: `hiện xong${n ? ` ${n} tin` : ''} · cả lượt ${sec(nowTs - t.startedAt)}` });
  } catch {
    // trace only
  }
}

// 2.3d: key rotation. Only the last 4 characters of a key are ever shown.
let lastChatTraceTurn = null;
require('./services/keyRotation.cjs').setRotationHooks({
  resetRouter: () => require('./services/modelRouter.cjs').defaultRouter.resetAll(),
  onRotated: (e) => {
    try {
      telemetry.recordEvent('llm', `Đổi key: ${e.from} → ${e.to} (key số ${e.index}/${e.total}; ${e.why})`, 'warn');
      if (lastChatTraceTurn != null) turnTraces.note(lastChatTraceTurn, 'chat_model', `key ${e.from} ${e.why} → đổi sang key số ${e.index} (${e.to})`);
      if (hudWindow && !hudWindow.isDestroyed()) {
        hudWindow.webContents.send('hud:event', { type: 'toast', text: `🔑 Key đang dùng ${e.why}, em chuyển sang key số ${e.index}`, ms: 6000 });
      }
      broadcastToWindows('config:updated', loadEffectiveConfig());
    } catch {
      // never break a turn
    }
  }
});

function applyProactiveSignals(appraisal, cfg, traceTurnId = null, late = false) {
  try {
    const proactive = require('./services/proactiveService.cjs');
    const store = require('./services/proactiveStore.cjs').defaultStore();
    const nowTs = Date.now();
    const state = proactive.applyUserSignals(store.read(), { appraisal, nowTs, adaptive: cfg.proactiveAdaptive !== false });
    store.write(state);
    const mode = proactive.modeOf(state, nowTs, cfg);
    if (appraisal?.cues?.length) telemetry.recordEvent('proactive', `kiểu: ${mode}`, 'info');
    const delayMs = proactive.nextDelayFor(state, cfg, nowTs);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('proactive:reschedule', { delayMs, mode });
    }
    if (traceTurnId != null) {
      turnTraces.stage(traceTurnId, 'mood_proactive', {
        state: 'done',
        summary: `kiểu: ${mode} · lần kiểm chủ động tới: ${Math.round(delayMs / 1000)}s nữa${late ? ' (nhãn chấm câu về muộn)' : ''}`
      });
    }
  } catch {
    // the proactive loop must never break a chat turn
  }
}

// `card` / `hudText`: the neutral versions when someone else is listening (2.2L).
function showSupportCard(card = null, hudText = '') {
  if (!card) card = require('./services/safety.cjs').SUPPORT_CARD;
  const deliver = () => {
    if (chatWindow && !chatWindow.isDestroyed()) chatWindow.webContents.send('chat:live-event', { type: 'support_card', card });
  };
  if (chatWindow && !chatWindow.isDestroyed()) {
    deliver();
  } else {
    toggleChatWindow();
    if (chatWindow && !chatWindow.isDestroyed()) {
      chatWindow.webContents.once('did-finish-load', () => setTimeout(deliver, 1200));
    }
  }
  if (!hudWindow || hudWindow.isDestroyed()) createHudWindow();
  if (hudWindow && !hudWindow.isDestroyed()) hudWindow.webContents.send('hud:event', hudText ? { type: 'support', text: hudText } : { type: 'support' });
}

function hudToast(text, ms = 9000) {
  if (!hudWindow || hudWindow.isDestroyed()) createHudWindow();
  if (hudWindow && !hudWindow.isDestroyed()) hudWindow.webContents.send('hud:event', { type: 'toast', text, ms });
}

const ttsErrorGate = ttsService.createTtsErrorGate();

function notifyFallback(moduleName, res) {
  if (!res?.usedFallback) return;
  broadcastToWindows('ops:notice', {
    level: 'warn',
    module: moduleName,
    message: `${String(moduleName).toUpperCase()} đang dùng dự phòng: ${res.fallbackTo || 'fallback'}`,
    ts: Date.now()
  });
}

function loadEffectiveConfig() {
  const cfg = loadConfig();
  characterStore.ensureInitialized(cfg);
  const activeChar = characterStore.getActiveCharacter(cfg);
  return {
    ...cfg,
    activeCharacterId: activeChar.id,
    characterName: activeChar.name,
    badgePrefix: activeChar.badgePrefix,
    personality: activeChar.personality,
    systemPrompt: activeChar.systemPrompt,
    defaultVrmPath: activeChar.vrmPath || cfg.defaultVrmPath,
    activeCharacterAvatar: activeChar.avatar || '',
    activeCharacterVoiceOverride: Boolean(activeChar.voiceOverride),
    expressionOpenness: activeChar.expressionOpenness,
    expressionTeasing: activeChar.expressionTeasing
  };
}

function loadRuntimeTtsConfig() {
  const cfg = loadEffectiveConfig();
  const activeChar = characterStore.getActiveCharacter(cfg);
  if (!activeChar.voiceOverride) return cfg;
  return {
    ...cfg,
    ttsProvider: activeChar.ttsProvider || cfg.ttsProvider,
    minimaxVoiceId: activeChar.minimaxVoiceId || cfg.minimaxVoiceId,
    minimaxVoiceName: activeChar.minimaxVoiceName || cfg.minimaxVoiceName,
    minimaxSpeed: activeChar.minimaxSpeed ?? cfg.minimaxSpeed,
    fishVoiceId: activeChar.fishVoiceId || cfg.fishVoiceId,
    fishVoiceName: activeChar.fishVoiceName || cfg.fishVoiceName
  };
}

const extractionTimers = new Map(); // "char:conv" -> idle/retry timeout
const extractionFailures = new Map(); // "char:conv" -> consecutive failed runs (for backoff)
const extractionReruns = new Map(); // "char:conv" -> reason of a run that hit "busy" and must run after

// Drop scheduled runs for a deleted character or conversation, so a stale timer
// never fires and extracts the active conversation instead.
function clearExtractionTimers({ charId = '', convId = '' } = {}) {
  if (!charId && !convId) return;
  for (const key of new Set([...extractionTimers.keys(), ...extractionFailures.keys(), ...extractionReruns.keys()])) {
    const [c, v] = key.split(':');
    if ((charId && c !== charId) || (convId && v !== convId)) continue;
    clearTimeout(extractionTimers.get(key));
    extractionTimers.delete(key);
    extractionFailures.delete(key);
    extractionReruns.delete(key);
  }
}

// An idle-extraction timer must not fire while a reply waits to be said (2.3f).
function stopExtractionTimer(charId, convId) {
  const key = `${charId}:${convId}`;
  clearTimeout(extractionTimers.get(key));
  extractionTimers.delete(key);
}

function armExtractionTimer(charId, convId, delayMs, reason) {
  const key = `${charId}:${convId}`;
  clearTimeout(extractionTimers.get(key));
  const timer = setTimeout(() => {
    extractionTimers.delete(key);
    runBackgroundExtraction(charId, convId, reason);
  }, delayMs);
  timer.unref?.();
  extractionTimers.set(key, timer);
}

async function runBackgroundExtraction(charId, convId, reason) {
  try {
    if (!charId || !convId) {
      // Manual "Quét ngay": pin the active character/conversation so keys match.
      const view = characterStore.getCharacterMemoryView(charId, convId, loadEffectiveConfig());
      charId = view.characterId;
      convId = view.conversationId;
    }
    const res = await factExtractor.extractConversation({
      charId,
      convId,
      cfg: loadEffectiveConfig(),
      reason
    });
    const key = `${charId}:${convId}`;
    if (res?.reason === 'busy') {
      // Another run is in flight (e.g. a goodbye arrived mid-run): run again right
      // after it finishes instead of waiting for the 10-minute idle timer.
      extractionReruns.set(key, reason);
      return res;
    }
    const rerunReason = extractionReruns.get(key);
    if (rerunReason) {
      extractionReruns.delete(key);
      setImmediate(() => runBackgroundExtraction(charId, convId, rerunReason));
    }
    if (res?.ok && !res.skipped) {
      traceMemory('mem_extract', {
        state: 'done',
        model: res.model || '',
        summary: memorySummary(res.changes),
        detail: { 'các mục': memoryChangeLines(res.changes) }
      });
      extractionFailures.delete(key);
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
      // New facts start unlabelled (`owner`): label them in the background.
      maybeRunPrivacyClassification(charId);
    } else if (res && !res.ok && !res.skipped && charId && convId) {
      traceMemory('mem_extract', { state: 'error', error: String(res.reason || res.message || 'lỗi').slice(0, 80), summary: 'sẽ thử lại sau' });
      // Models busy / bad output: keep the cursor and try again later, backing off 5 → 15 → 60 min.
      const fails = (extractionFailures.get(key) || 0) + 1;
      extractionFailures.set(key, fails);
      armExtractionTimer(charId, convId, factExtractor.extractionRetryDelay(fails), 'retry');
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    } else if (res?.reason === 'skipped_batch') {
      extractionFailures.delete(key);
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    }
    return res;
  } catch (err) {
    telemetry.recordEvent('memory', `Auto-extraction error: ${err.message}`, 'warn');
    return { ok: false, error: err.message };
  }
}

// Who may hear each memory (stage 2.2L, spec §24.2): runs only once he has
// someone under "Người thân", never twice at once (a request mid-run runs once
// after). Logs counts only, never fact text.
const privacyRunner = require('./services/privacyClassifier.cjs').createPrivacyRunner({
  store: characterStore,
  hasPeople: () => require('./services/peopleStore.cjs').createPeopleStore({ dataDir: DATA_DIR }).load().people.length > 0,
  getCfg: () => loadEffectiveConfig(),
  log: (counts, info) =>
    telemetry.recordEvent(
      'memory',
      `Phân loại chuyện được kể: ${info?.pending || 0} mẩu chờ; chỉ anh ${counts.owner}, người nhà ${counts.family}, ai cũng được ${counts.anyone}`,
      'info'
    ),
  onApplied: () => broadcastToWindows('memory:updated', memoryStore.loadMemory())
});

// After a fact extraction (charId) or, with no charId, for the active
// character. The people IPC (task 10/12) calls this once when he adds his
// first person, so the old memories get labelled then.
function maybeRunPrivacyClassification(charId = null) {
  setImmediate(() => {
    privacyRunner.run(charId).then(
      (res) => {
        if (res && res.ok === false && res.error) telemetry.recordEvent('memory', 'Phân loại chuyện được kể lỗi', 'warn');
      },
      () => {}
    );
  });
}

// ---- Who is listening (stage 2.2L, task 10) ----
// One global state and people list in DATA_DIR: switching character or
// conversation never resets a restricted state (design 9.2). Logs carry
// modes and counts only, never names or what was said.
const audienceState = require('./services/audienceState.cjs');
const guestCare = require('./services/guestCare.cjs');
const GUEST_SUPPORT_HUD = guestCare.GUEST_SUPPORT_HUD;
let audienceStoreCache = { idleMs: 0, store: null };
// A guest said something worrying this call: he is told once he is alone again (design 23).
let pendingOwnerNotice = '';
// A Live line that switched to a guest: the chat path gets it next and must not re-read it.
let pendingLiveSwitch = null;

function getPeopleStore() {
  return require('./services/peopleStore.cjs').createPeopleStore({ dataDir: DATA_DIR });
}

// personId → the name he uses in "Người thân", to label guests' rows in his own
// prompts (final review I1). The people file is read only if a guest row needs it.
function speakerNameOf() {
  let doc = null;
  return (id) => {
    if (!doc) {
      try {
        doc = getPeopleStore().load();
      } catch {
        doc = { people: [] };
      }
    }
    const p = (Array.isArray(doc.people) ? doc.people : []).find((x) => x && x.id === id);
    return p ? p.displayName : '';
  };
}

function getAudienceStore(cfg = loadEffectiveConfig()) {
  const minutes = Number(cfg?.audienceIdleMinutes);
  const idleMs = (Number.isFinite(minutes) && minutes > 0 ? minutes : 10) * 60000;
  if (!audienceStoreCache.store || audienceStoreCache.idleMs !== idleMs) {
    audienceStoreCache = { idleMs, store: audienceState.createAudienceStore({ dataDir: DATA_DIR, idleMs }) };
  }
  return audienceStoreCache.store;
}

// After any change: tell every window, end Live while someone else listens,
// and give him the pending notice once he is alone.
function noteAudience(prev, next) {
  const t = audienceState.audienceTransition(prev, next);
  if (t.changed) {
    // The HUD window hosts the always-on label; make sure it exists while restricted.
    if (next.mode !== 'solo' && (!hudWindow || hudWindow.isDestroyed())) createHudWindow();
    broadcastToWindows('audience:changed', next);
    telemetry.recordEvent('audience', `người nghe: ${prev?.mode || '?'} → ${next.mode}`, 'info');
    if (next.mode !== 'solo' && anyLiveConnected()) {
      disconnectAnyLive({ keepResume: false });
    }
  }
  if (next.mode === 'solo' && pendingOwnerNotice) {
    hudToast(guestCare.ownerNoticeLine(pendingOwnerNotice), 12000);
    pendingOwnerNotice = '';
  }
  return next;
}

// Current state after the idle check.
function tickAudience(cfg) {
  try {
    const store = getAudienceStore(cfg);
    const prev = store.get();
    return noteAudience(prev, store.tick());
  } catch {
    // Unreadable state: someone else may be listening (closed side).
    return { mode: 'guest', personId: null, present: ['owner', 'stranger'], segmentStartTs: Date.now(), expectNext: null };
  }
}

// Back to solo after the quiet time even when no IPC asks (the label and his
// notice must not wait for the next turn). Only the idle rule runs here.
let audienceIdleTimer = null;
function startAudienceIdleTimer() {
  if (audienceIdleTimer) return;
  audienceIdleTimer = setInterval(() => {
    try {
      tickAudience(loadEffectiveConfig());
    } catch {
      // next minute
    }
  }, 60 * 1000);
  if (typeof audienceIdleTimer.unref === 'function') audienceIdleTimer.unref();
}

// Who listens to this chat turn and who said it, decided before anything
// reads his line. Applies the line's events (switch, handback, speaker…).
function audienceForTurn(payload = {}, cfg = {}) {
  let state = tickAudience(cfg);
  if (payload.isGreeting) return { state, speaker: 'owner', doc: null };
  const text = String(payload.text || '').trim();
  try {
    const store = getAudienceStore(cfg);
    // The line Live handed over: its switch is already applied.
    if (pendingLiveSwitch && pendingLiveSwitch.text === text && Date.now() - pendingLiveSwitch.at < 60000) {
      pendingLiveSwitch = null;
      return { state: noteAudience(state, store.apply({ type: 'turn' })), speaker: 'owner', doc: null };
    }
    const doc = getPeopleStore().load();
    const res = audienceState.resolveTurnAudience({
      text,
      inputSource: payload.inputSource,
      state,
      doc,
      cfg,
      now: Date.now()
    });
    const prev = state;
    for (const ev of res.events) state = store.apply(ev, { ownerLikePresent: res.ownerLikePresent });
    noteAudience(prev, state);
    if (res.invite) handleAddressInvite(res.invite, doc, cfg);
    // The reply to a goodbye or handback still goes to the guest (turnState);
    // the stored state already counts from the next line.
    return { state: res.turnState || state, speaker: res.speaker, doc };
  } catch {
    telemetry.recordEvent('audience', 'lỗi xác định người nghe', 'warn');
    // Voice: this turn only goes to an unknown guest (not saved); typed: unchanged.
    const fallback = audienceState.turnAudienceOnError(state, { inputSource: payload.inputSource, now: Date.now() });
    return { state: fallback.state, speaker: fallback.speaker, doc: null };
  }
}

// "gọi mẹ đi con" (design 9.5): allowed → stage 2 from the next turn; not yet → ask him.
function handleAddressInvite(invite, doc, cfg) {
  try {
    const person = (doc?.people || []).find((p) => p.id === invite.personId);
    if (!person) return;
    if (invite.allowed) {
      getPeopleStore().setStage(person.id, characterStore.getActiveCharacter(cfg).id, 2);
      telemetry.recordEvent('audience', 'nâng xưng hô theo lời mời', 'info');
      broadcastToWindows('people:updated', {});
    } else {
      hudToast(audienceState.inviteNotice(person.displayName, invite.word), 12000);
      telemetry.recordEvent('audience', 'lời mời đổi xưng hô chờ anh duyệt', 'info');
    }
  } catch {
    // never break a turn
  }
}

// What a restricted turn needs around the reply: the segment view (never raw
// history), labels, the address pair for the safety block, the name for his notice.
function guestTurnContext(aud) {
  const { buildAudienceView } = require('./services/audienceGate.cjs');
  const audienceContext = require('./services/audienceContext.cjs');
  const doc = aud.doc || getPeopleStore().load();
  const memory = memoryStore.loadMemory();
  const view = buildAudienceView({ audience: aud.state, people: doc, memory, charId: memory.characterId });
  const ownerName = String(doc.owner?.name || '');
  const listener = view.listener || { id: null, frame: 'stranger' };
  const isOwner = aud.speaker === 'owner';
  // Same rule as the saved row (llmService.audienceRowSpeaker): unsure → the primary guest or a stranger.
  const present = Array.isArray(view.present) ? view.present : [];
  const known = typeof aud.speaker === 'string' && !['owner', 'guest', 'stranger', 'unknown'].includes(aud.speaker) && present.includes(aud.speaker);
  const rowSpeaker = isOwner ? 'owner' : known ? aud.speaker : listener.id || 'stranger';
  const labelOf = (row) => audienceContext.speakerLabel(row, { view, ownerName });
  const person = isOwner ? null : (doc.people || []).find((p) => p.id === rowSpeaker);
  return {
    view,
    ownerName,
    isOwner,
    label: labelOf({ speaker: rowSpeaker }),
    labelOf,
    address: isOwner ? { self: 'em', other: 'anh' } : audienceContext.addressOf(listener, audienceContext.guestFrameOf(listener)),
    noticeName: person?.displayName || 'khách'
  };
}

// Live saw a switch in his line (design 14, first stage): end Live, apply the
// switch, and send the same line through the guarded chat path.
async function handleLiveAudienceSwitch(evt = {}) {
  try {
    await disconnectAnyLive({ keepResume: false });
    const store = getAudienceStore();
    const prev = store.get();
    noteAudience(prev, store.apply({ type: 'switch', personId: evt.personId || null }, { ownerLikePresent: true }));
    telemetry.recordEvent('audience', 'Live: bắt lời chuyển, sang chat thường', 'info');
    const text = String(evt.text || '').trim();
    if (!text) return;
    pendingLiveSwitch = { text, at: Date.now() };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:external-send', { text, inputSource: evt.typed ? 'typed' : 'voice', fromLive: true });
    }
  } catch {
    // the state is already restricted or Live is gone; nothing else to do
  }
}

// Called after every chat turn (Standard and Live). Extracts right away when
// there is a hint, a goodbye, or enough new turns; otherwise waits for 10 idle minutes.
function maybeRunBackgroundExtraction(charId, convId, { isFarewell = false } = {}) {
  if (!charId || !convId) return;
  // Deleted too, or the idle timer below is never armed again (2.3f).
  stopExtractionTimer(charId, convId);
  setImmediate(async () => {
    try {
      const cfg = loadEffectiveConfig();
      const slice = characterStore.getExtractionSlice(charId, convId, cfg);
      const hasHints = slice.hints.length > 0;
      if (
        factExtractor.shouldExtract({
          unextractedUserTurns: slice.unextractedUserTurns,
          hasHints,
          isFarewell,
          idleMs: 0
        })
      ) {
        await runBackgroundExtraction(charId, convId, isFarewell ? 'farewell' : hasHints ? 'hint' : 'turns');
      }
      const after = characterStore.getExtractionSlice(charId, convId, cfg);
      if (after.unextractedUserTurns > 0 && !extractionTimers.has(`${charId}:${convId}`)) {
        armExtractionTimer(charId, convId, factExtractor.EXTRACT_IDLE_MS, 'idle');
      }
    } catch (err) {
      telemetry.recordEvent('memory', `Auto-extraction error: ${err.message}`, 'warn');
    }
  });
}

function maybeRunBackgroundConsolidation(charId, convId) {
  if (!charId || !convId) return;
  setImmediate(async () => {
    try {
      const cfg = loadEffectiveConfig();
      const memView = characterStore.getCharacterMemoryView(charId, convId, cfg);
      if (!memoryConsolidator.shouldAutoConsolidate(memView, cfg)) return;
      const res = await memoryConsolidator.consolidateConversation({
        charId,
        convId,
        cfg,
        force: false
      });
      if (res?.ok) {
        traceMemory('mem_consolidate', {
          state: 'done',
          summary: `nén ${res.compressedMessages || 0} tin cũ thành tóm tắt${res.episodeAdded ? ', thêm 1 mục nhật ký' : ''}`
        });
        broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
        broadcastToWindows('memory:updated', memoryStore.loadMemory());
        maybeRunReflection(charId);
      } else if (res && !res.skipped) {
        traceMemory('mem_consolidate', { state: 'error', error: String(res.error || res.reason || 'lỗi').slice(0, 80) });
      }
    } catch (err) {
      telemetry.recordEvent('memory', `Auto-consolidation error: ${err.message}`, 'warn');
    }
  });
}

// After a consolidation: Lym looks back over the episode log and proposes up
// to three insights about the two of them, which wait for his approval in
// Settings (stage 2.2I). Background memory model chain, at most once a day.
let reflectionRunning = false;
function maybeRunReflection(charId) {
  if (!charId || reflectionRunning) return;
  const reflection = require('./services/reflectionService.cjs');
  const store = reflection.defaultStore();
  const cfg = loadEffectiveConfig();
  const view = characterStore.getCharacterMemoryView(charId, null, cfg);
  if (!reflection.shouldReflect({ episodes: view.episodes || [], store: store.read(charId), nowTs: Date.now() })) return;
  reflectionRunning = true;
  setImmediate(async () => {
    try {
      const res = await reflection.runReflection({
        charId,
        cfg,
        charName: view.characterName || 'Lym',
        store,
        loadEpisodes: () => view.episodes || [],
        loadCurrentSelf: () => require('./services/selfMemoryStore.cjs').read(charId)?.currentSelf?.text || ''
      });
      telemetry.recordEvent('memory', `Tự ngẫm: ${res.ok ? `${res.added} nhận định chờ duyệt` : `hoãn (${res.reason})`}`, res.ok ? 'info' : 'warn');
      traceMemory(
        'mem_reflect',
        res.ok ? { state: 'done', summary: `${res.added} nhận định chờ anh duyệt trong Cài đặt` } : { state: 'error', error: `hoãn (${res.reason})` }
      );
      if (res.ok && res.added > 0) {
        broadcastToWindows('memory:updated', memoryStore.loadMemory());
        // One small line on the HUD; nothing is said into the chat.
        if (hudWindow && !hudWindow.isDestroyed()) {
          hudWindow.webContents.send('hud:event', {
            type: 'toast',
            text: '💭 Lym vừa ngẫm ra vài điều về hai đứa, anh xem trong Cài đặt → Trí nhớ nhé.',
            ms: 8000
          });
        }
      }
    } catch (err) {
      telemetry.recordEvent('memory', `Tự ngẫm lỗi: ${err.message}`, 'warn');
    } finally {
      reflectionRunning = false;
    }
  });
}

function loadActiveMood() {
  const cfg = loadConfig();
  characterStore.ensureInitialized(cfg);
  const activeChar = characterStore.getActiveCharacter(cfg);
  return moodService.getMood(activeChar.id, activeChar.personality);
}

function broadcastCharacterState() {
  const rawCfg = loadConfig();
  const effective = loadEffectiveConfig();
  broadcastToWindows('config:updated', effective);
  broadcastToWindows('characters:updated', characterStore.listCharacters(rawCfg));
  broadcastToWindows('conversations:updated', characterStore.listConversations(null, rawCfg));
  broadcastToWindows('memory:updated', memoryStore.loadMemory());
  broadcastToWindows('mood:updated', loadActiveMood());
  return effective;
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
  topmostEnabled = Boolean(cfg.alwaysOnTop);
  topmostGuard.start();
  // Anh bấm vào game: cửa sổ nhân vật mất tiêu điểm, đặt lại lên trên ngay.
  mainWindow.on('blur', () => setTimeout(() => topmostGuard.tick(), 150));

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

  const cfg = loadEffectiveConfig();
  const placement = getChatWindowPlacement(500, 620);

  chatWindow = new BrowserWindow({
    width: placement.width,
    height: placement.height,
    minWidth: 380,
    minHeight: 440,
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

// The "luồng xử lý" window (2.3c): one at a time; opening again brings it forward.
function openTraceWindow() {
  if (traceWindow && !traceWindow.isDestroyed()) {
    if (traceWindow.isMinimized()) traceWindow.restore();
    traceWindow.show();
    traceWindow.focus();
    return { open: true };
  }
  traceWindow = new BrowserWindow({
    width: 1000,
    height: 660,
    minWidth: 640,
    minHeight: 420,
    backgroundColor: '#0d1117',
    autoHideMenuBar: true,
    show: false,
    title: 'Lym · Luồng xử lý',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  traceWindow.loadFile(path.join(APP_ROOT, 'dist', 'trace.html'));
  traceWindow.once('ready-to-show', () => traceWindow?.show());
  traceWindow.on('closed', () => {
    traceWindow = null;
  });
  return { open: true };
}

function openSettingsWindow(options = null) {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (settingsWindow.isMinimized()) settingsWindow.restore();
    settingsWindow.show();
    settingsWindow.focus();
    if (options && typeof options === 'object') {
      settingsWindow.webContents.send('settings:navigate', options);
    }
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 940,
    height: 660,
    minWidth: 760,
    minHeight: 520,
    title: 'Cài đặt Yuiism',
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

  if (options && typeof options === 'object') {
    settingsWindow.webContents.once('did-finish-load', () => {
      if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.webContents.send('settings:navigate', options);
      }
    });
  }

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

function registerIpcHandlers() {
  toolRegistry.setShellConfirmHandler(confirmShellCommand);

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

    topmostEnabled = Boolean(saved.alwaysOnTop);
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
  ipcMain.handle('settings:open', (_event, options = null) => {
    openSettingsWindow(options);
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
  ipcMain.on('chat:toggle-mic-from-window', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:external-toggle-mic');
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
  ipcMain.handle('file:pick-vrm', async (event, options = {}) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Chọn file nhân vật .VRM',
      defaultPath: 'd:\\My gf\\models',
      filters: [{ name: 'VRM Model', extensions: ['vrm'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const selected = res.filePaths[0];
    if (options?.updateActive !== false) {
      const cfg = loadConfig();
      cfg.defaultVrmPath = selected;
      saveConfigFile(cfg);
      const activeChar = characterStore.getActiveCharacter(cfg);
      characterStore.updateCharacter(activeChar.id, { vrmPath: selected }, cfg);
      broadcastCharacterState();
    }
    return selected;
  });

  ipcMain.handle('file:pick-avatar', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || settingsWindow || mainWindow;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Chọn ảnh đại diện nhân vật',
      filters: [{ name: 'Ảnh (PNG, JPG, WebP)', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    try {
      const img = nativeImage.createFromPath(res.filePaths[0]);
      if (img.isEmpty()) return { ok: false, error: 'Không đọc được file ảnh.' };
      const resized = img.resize({ width: 128 });
      const dataUrl = `data:image/jpeg;base64,${resized.toJPEG(85).toString('base64')}`;
      return { ok: true, dataUrl };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('file:pick-vrma', async (event, opts = {}) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Chọn file hoạt họa .VRMA',
      // 2.3k: mở sẵn thư mục động tác của Lym (data/dong-tac) nếu có.
      ...(fs.existsSync(MOTION_DIR) ? { defaultPath: MOTION_DIR } : {}),
      filters: [{ name: 'VRM Animation', extensions: ['vrma'] }],
      // Ô động tác trong Cài đặt chọn được nhiều file một lúc (trả về danh sách).
      properties: opts && opts.multi ? ['openFile', 'multiSelections'] : ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return null;
    return opts && opts.multi ? res.filePaths : res.filePaths[0];
  });

  ipcMain.handle('file:read-binary', async (_event, filePath) => {
    if (!filePath || !fs.existsSync(filePath)) {
      throw new Error(`Không tìm thấy file: ${filePath}`);
    }
    const buf = await fs.promises.readFile(filePath);
    return new Uint8Array(buf);
  });

  // Config & Export/Import
  ipcMain.handle('config:get', () => loadEffectiveConfig());

  // Áp phần chạy ngay của cấu hình vừa lưu (dùng chung cho Lưu và Nhập file, rà soát 2.3i).
  async function applyHotkeyAndBridge(saved) {
    registerMicGlobalHotkey(saved.micGlobalHotkey);
    await operaBridgeService.updateConfig({
      port: saved.operaBridgePort,
      token: saved.operaBridgeToken,
      options: getBridgeRuntimeOptions(saved)
    });
  }

  function applyWindowConfig(saved) {
    topmostEnabled = Boolean(saved.alwaysOnTop);
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (saved.alwaysOnTop) {
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
      } else {
        mainWindow.setAlwaysOnTop(false);
      }
    }
  }

  ipcMain.handle('config:save', async (_event, incoming = {}) => {
    const syncActiveChar = incoming._skipCharSync !== true;
    const cleanIncoming = { ...incoming };
    delete cleanIncoming._skipCharSync;
    if (!String(cleanIncoming.operaBridgeToken || '').trim()) {
      const existing = loadConfig();
      cleanIncoming.operaBridgeToken = existing.operaBridgeToken || generateBridgeToken();
    }
    const saved = saveConfigFile(cleanIncoming);
    await applyHotkeyAndBridge(saved);

    const activeChar = syncActiveChar ? characterStore.getActiveCharacter(saved) : null;
    // Form gửi lên được nạp khi nhân vật khác đang active (vd đổi nhân vật ở cửa sổ Chat
    // trong lúc Settings còn thay đổi chưa lưu) => không được ghi tên/prompt/VRM cũ đè lên.
    const formCharId = String(incoming.activeCharacterId || '').trim();
    const formIsStale = Boolean(activeChar && formCharId && formCharId !== activeChar.id);
    if (formIsStale) {
      telemetry.recordEvent(
        'config',
        `Bỏ qua đồng bộ hồ sơ nhân vật: form thuộc ${formCharId}, nhân vật đang active là ${activeChar.id}`,
        'warn'
      );
    }
    if (activeChar && !formIsStale) {
      characterStore.updateCharacter(
        activeChar.id,
        {
          name: saved.characterName,
          badgePrefix: saved.badgePrefix,
          personality: saved.personality,
          systemPrompt: saved.systemPrompt,
          vrmPath: saved.defaultVrmPath
        },
        saved
      );
    }

    applyWindowConfig(saved);
    if (mainWindow && !mainWindow.isDestroyed()) {
      const nextSize = clampWindowSize(saved.windowWidth, saved.windowHeight);
      if (nextSize.width !== currentWinSize.width || nextSize.height !== currentWinSize.height) {
        currentWinSize = nextSize;
        const pos = getCornerPosition(saved.corner || 'left', nextSize.width, nextSize.height);
        mainWindow.setResizable(true);
        mainWindow.setBounds({ x: pos.x, y: pos.y, width: nextSize.width, height: nextSize.height });
        mainWindow.setResizable(false);
      }
    }
    const effective = loadEffectiveConfig();
    broadcastToWindows('config:updated', effective);
    broadcastToWindows('characters:updated', characterStore.listCharacters(saved));
    return effective;
  });

  ipcMain.handle('config:export', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || settingsWindow || mainWindow;
    const res = await dialog.showSaveDialog(owner, {
      title: 'Xuất cấu hình Yuiism',
      defaultPath: 'yuiism-cau-hinh.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      const cfg = loadConfig();
      const shareFile = configShare.buildShareFile(cfg, characterStore.getActiveCharacter(cfg));
      await fs.promises.writeFile(res.filePath, JSON.stringify(shareFile, null, 2), 'utf-8');
      return { ok: true, filePath: res.filePath };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('config:import', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || settingsWindow || mainWindow;
    const res = await dialog.showOpenDialog(owner, {
      title: 'Nhập cấu hình Yuiism',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    try {
      let raw;
      try {
        raw = JSON.parse(await fs.promises.readFile(res.filePaths[0], 'utf-8'));
      } catch {
        throw new Error('Không đọc được file: file không phải JSON hoặc bị hỏng.');
      }
      const summary = configShare.summarizeShareFile(raw, DEFAULT_CONFIG);
      const lines = [
        summary.characterName ? `Nhân vật: ${summary.characterName} (tạo thành nhân vật mới)` : 'Không kèm nhân vật',
        summary.chatModel ? `Model chat: ${summary.chatModel}` : '',
        `API key: ${summary.keys.length ? summary.keys.join(', ') : 'không có'}`,
        ...(summary.endpoints.length
          ? ['', 'Chú ý, file đặt địa chỉ dịch vụ khác mặc định (mọi câu chat sẽ gửi tới đây):', ...summary.endpoints]
          : []),
        '',
        'Ký ức, chat, người thân, công tắc an toàn (lệnh máy tính, hỏi trước khi gửi) trên máy này giữ nguyên.'
      ].filter(Boolean);
      const ask = await dialog.showMessageBox(owner, {
        type: 'question',
        buttons: ['Nhập', 'Huỷ'],
        defaultId: 0,
        cancelId: 1,
        title: 'Nhập cấu hình',
        message: 'Nhập cấu hình này? Cài đặt hiện tại sẽ được thay (trừ đường dẫn và thiết bị trên máy này).',
        detail: lines.join('\n')
      });
      if (ask.response !== 0) return { ok: false, canceled: true };
      const next = configShare.applyShareFile(loadConfig(), raw);
      const character = configShare.characterFromShare(raw);
      if (character) {
        // Đổi nhân vật đang dùng: ngắt lượt đang chạy và phiên Live như khi đổi nhân vật tay.
        abortTurn();
        disconnectAnyLive();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('chat:external-interrupt');
        }
        // Tạo nhân vật trước, lỗi thì cấu hình cũ còn nguyên.
        characterStore.createCharacter(character, next);
      }
      const saved = saveConfigFile(next);
      await applyHotkeyAndBridge(saved);
      applyWindowConfig(saved);
      broadcastCharacterState();
      return { ok: true, config: loadEffectiveConfig(), characterName: character ? character.name : '' };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Characters & Multi-Conversations
  ipcMain.handle('characters:list', () => characterStore.listCharacters(loadConfig()));

  ipcMain.handle('characters:create', (_event, payload = {}) => {
    const cfg = loadConfig();
    const res = characterStore.createCharacter(payload, cfg);
    broadcastCharacterState();
    return res;
  });

  ipcMain.handle('characters:update', (_event, { id, patch } = {}) => {
    const cfg = loadConfig();
    const res = characterStore.updateCharacter(id, patch, cfg);
    if (res?.ok) {
      const effective = loadEffectiveConfig();
      broadcastToWindows('config:updated', effective);
      broadcastToWindows('characters:updated', {
        characters: res.characters,
        activeCharacterId: res.activeCharacterId
      });
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    }
    return res;
  });

  ipcMain.handle('characters:restore-persona', (_event, { id, versionId } = {}) => {
    const cfg = loadConfig();
    const res = characterStore.restorePersonaVersion(id, versionId, cfg);
    if (res?.ok) {
      broadcastToWindows('config:updated', loadEffectiveConfig());
      broadcastToWindows('characters:updated', {
        characters: res.characters,
        activeCharacterId: res.activeCharacterId
      });
    }
    return res;
  });

  // Settings preview: how Lym would express herself with these values at the
  // active character's current closeness.
  ipcMain.handle('persona:preview', (_event, { personality, openness, teasing } = {}) => {
    const cfg = loadEffectiveConfig();
    const mood = moodService.getMood(cfg.activeCharacterId, personality || cfg.personality);
    const turnCfg = {
      ...cfg,
      personality: personality || cfg.personality,
      expressionOpenness: openness,
      expressionTeasing: teasing
    };
    const tierId = mood?.relationshipTier?.id;
    const sliders = personaExpression.normalizeSliders({ openness, teasing }, turnCfg.personality);
    return {
      tierLabel: mood?.relationshipTier?.label || '',
      sliders,
      expression: personaExpression.describeExpression({ personality: turnCfg.personality, tierId, sliders }),
      card: personaExpression.personaForTurn({ cfg: turnCfg, mood }).personaCard
    };
  });

  ipcMain.handle('characters:duplicate', (_event, id) => {
    const cfg = loadConfig();
    const res = characterStore.duplicateCharacter(id, cfg);
    broadcastToWindows('characters:updated', characterStore.listCharacters(cfg));
    return res;
  });

  ipcMain.handle('characters:delete', (_event, id) => {
    const cfg = loadConfig();
    const res = characterStore.deleteCharacter(id, cfg);
    if (res?.ok) {
      clearExtractionTimers({ charId: String(id || '') });
      broadcastCharacterState();
    }
    return res;
  });

  ipcMain.handle('characters:switch', (_event, id) => {
    abortTurn();
    disconnectAnyLive();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:external-interrupt');
    }
    const cfg = loadConfig();
    const res = characterStore.switchCharacter(id, cfg);
    if (res?.ok) {
      broadcastCharacterState();
    }
    return res;
  });

  ipcMain.handle('conversations:list', (_event, charId = null) =>
    characterStore.listConversations(charId, loadConfig())
  );

  ipcMain.handle('conversations:create', (_event, payload = {}) => {
    abortTurn();
    disconnectAnyLive();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:external-interrupt');
    }
    const cfg = loadConfig();
    const res = characterStore.createConversation(payload, cfg);
    broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
    broadcastToWindows('memory:updated', memoryStore.loadMemory());
    return res;
  });

  ipcMain.handle('conversations:select', (_event, payload = {}) => {
    abortTurn();
    disconnectAnyLive();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chat:external-interrupt');
    }
    const cfg = loadConfig();
    const res = characterStore.selectConversation(payload, cfg);
    if (res?.ok) {
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    }
    return res;
  });

  ipcMain.handle('conversations:rename', (_event, payload = {}) => {
    const cfg = loadConfig();
    const res = characterStore.renameConversation(payload, cfg);
    if (res?.ok) {
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    }
    return res;
  });

  ipcMain.handle('conversations:update-meta', (_event, payload = {}) => {
    const cfg = loadConfig();
    const res = characterStore.updateConversationMeta(payload, cfg);
    if (res?.ok) {
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    }
    return res;
  });

  ipcMain.handle('conversations:delete', (_event, payload = {}) => {
    abortTurn();
    const cfg = loadConfig();
    const res = characterStore.deleteConversation(payload, cfg);
    if (res?.ok) {
      clearExtractionTimers({
        charId: String(payload.characterId || ''),
        convId: String(payload.conversationId || '')
      });
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    }
    return res;
  });

  // Memory
  ipcMain.handle('memory:get', () => memoryStore.loadMemory());

  ipcMain.handle('memory:clear-history', () => {
    const mem = memoryStore.clearHistory();
    broadcastToWindows('conversations:updated', characterStore.listConversations(null, loadConfig()));
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:add-fact', (_event, text) => {
    const nowInfo = llmService.formatNow();
    const mem = memoryStore.addFact(text, `${nowInfo.date} ${nowInfo.time}`);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:update-fact', (_event, { id, text } = {}) => {
    const mem = memoryStore.updateFact(id, text);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:delete-fact', (_event, id) => {
    const mem = memoryStore.deleteFact(id);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  // Who may hear a fact about him (Settings → Lym's memory, spec 24.3).
  ipcMain.handle('memory:set-fact-audience', (_event, { id, audience } = {}) => {
    const mem = memoryStore.setFactAudience(id, audience);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:toggle-pin-fact', (_event, id) => {
    const mem = memoryStore.togglePinFact(id);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:delete-episode', (_event, episodeId) => {
    const mem = memoryStore.deleteEpisode(episodeId);
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  ipcMain.handle('memory:clear-episodes', () => {
    const mem = memoryStore.clearEpisodes();
    broadcastToWindows('memory:updated', mem);
    return mem;
  });

  const activeMemoryCharId = () => memoryStore.loadMemory().characterId;
  const broadcastMemory = () => {
    const mem = memoryStore.loadMemory();
    broadcastToWindows('memory:updated', mem);
    return mem;
  };

  ipcMain.handle('memory:self-add', (_event, { kind, text, date } = {}) => {
    const item = selfMemoryStore.addItem(activeMemoryCharId(), { kind, text, date, source: 'user' });
    const mem = broadcastMemory();
    return item ? mem : { ...mem, error: 'self_add_rejected' };
  });

  ipcMain.handle('memory:self-update', (_event, { id, patch } = {}) => {
    const safe = {};
    if (patch && typeof patch === 'object') {
      for (const key of ['text', 'date', 'status', 'pinned', 'kind']) {
        if (key in patch) safe[key] = patch[key];
      }
    }
    // A manual edit makes the item the user's own: background passes leave it alone.
    selfMemoryStore.updateItem(activeMemoryCharId(), id, { ...safe, source: 'user' });
    return broadcastMemory();
  });

  ipcMain.handle('memory:self-delete', (_event, id) => {
    selfMemoryStore.deleteItem(activeMemoryCharId(), id);
    return broadcastMemory();
  });

  // Lym's insights about the two of them wait for his approval (stage 2.2I).
  ipcMain.handle('memory:insight', (_event, { action, id, text } = {}) => {
    const res = require('./services/reflectionService.cjs').applyInsightAction({
      charId: activeMemoryCharId(),
      action: String(action || ''),
      id: String(id || ''),
      text: String(text || '')
    });
    const mem = broadcastMemory();
    return res.ok ? mem : { ...mem, error: res.reason };
  });

  ipcMain.handle('memory:set-current-self', (_event, text) => {
    selfMemoryStore.setCurrentSelf(activeMemoryCharId(), text);
    return broadcastMemory();
  });

  ipcMain.handle('memory:extract-now', async () => {
    const res = await runBackgroundExtraction(null, null, 'manual');
    broadcastToWindows('memory:updated', memoryStore.loadMemory());
    return res;
  });

  ipcMain.handle('memory:consolidate', async (_event, { force = true } = {}) => {
    const cfg = loadEffectiveConfig();
    const res = await memoryConsolidator.consolidateConversation({
      charId: null,
      convId: null,
      cfg,
      force
    });
    if (res?.ok) {
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    }
    return res;
  });

  // Mood & Relationship State
  ipcMain.handle('mood:get', (_event, charId = null) => {
    const cfg = loadConfig();
    characterStore.ensureInitialized(cfg);
    const target = charId
      ? characterStore.getCharacter(charId, cfg) || characterStore.getActiveCharacter(cfg)
      : characterStore.getActiveCharacter(cfg);
    return moodService.getMood(target.id, target.personality);
  });

  ipcMain.handle('mood:set', (_event, { charId = null, pleasure, energy, affection } = {}) => {
    const cfg = loadConfig();
    characterStore.ensureInitialized(cfg);
    const activeChar = characterStore.getActiveCharacter(cfg);
    const target = charId ? characterStore.getCharacter(charId, cfg) || activeChar : activeChar;
    const updated = moodService.setMood(
      target.id,
      { pleasure, energy, affection },
      target.personality
    );
    if (target.id === activeChar.id) {
      broadcastToWindows('mood:updated', updated);
    }
    return updated;
  });

  ipcMain.handle('mood:reset', (_event, charId = null) => {
    const cfg = loadConfig();
    characterStore.ensureInitialized(cfg);
    const activeChar = characterStore.getActiveCharacter(cfg);
    const target = charId ? characterStore.getCharacter(charId, cfg) || activeChar : activeChar;
    const reset = moodService.resetMood(target.id, target.personality);
    if (target.id === activeChar.id) {
      broadcastToWindows('mood:updated', reset);
    }
    return reset;
  });

  // Streaming Chat & Abort
  ipcMain.handle('ai:chat-stream', async (event, payload = {}) => {
    const turnId = payload.turnId ?? Date.now();
    const cfg = loadEffectiveConfig();
    const controller = getOrCreateTurnController(turnId);
    lastChatTraceTurn = turnId;
    turnTraces.start({
      kind: payload.isGreeting ? 'greeting' : 'chat',
      turnId,
      title: chatTraceTitle({ isGreeting: payload.isGreeting, attachScreen: payload.attachScreen })
    });
    if (!payload.isGreeting) {
      turnTraces.stage(turnId, 'user_text', { state: 'done', summary: userTextSummary(String(payload.text || '').length), detail: { text: payload.text || '' } });
      // The appraisal chain only runs on a line with words in it.
      if (String(payload.text || '').trim()) turnTraces.stage(turnId, 'appraisal', { state: 'running' });
      else turnTraces.stage(turnId, 'appraisal', { state: 'done', summary: 'không có chữ để chấm' });
    }
    if (!payload.isGreeting) noteUserTurn({ clearAwaiting: false });

    // 2.2L: who is listening, decided before any model reads the line. While
    // someone else listens: no appraisal of his, no action decision, no
    // proactive signals, no memory jobs; the guest's line is appraised instead.
    const aud = audienceForTurn(payload, cfg);
    const plan = guestCare.guestTurnPlan({
      text: payload.text || '',
      state: aud.state,
      isGreeting: Boolean(payload.isGreeting),
      speaker: aud.speaker
    });
    const restricted = plan.restricted;
    // 2.2L: màn hình là của anh. Con mắt bật cả lúc có khách thì câu khách không kèm ảnh.
    if (restricted && payload.attachScreen) payload.attachScreen = false;
    // 2.3g: có khách thì mắt bật cũng không tự xem.
    if (restricted) payload.eyeOn = false;
    let guestCtx = null;
    let guestSafety = null;
    let cardShownBefore = false;
    if (restricted) {
      // The line may be the guest's: a neutral title, never "anh gõ" (F7).
      turnTraces.retitle(turnId, chatTraceTitle({ attachScreen: payload.attachScreen, restricted: true }));
      turnTraces.stage(turnId, 'user_text', { summary: userTextSummary(String(payload.text || '').length, true) });
      if (plan.runGuestAppraisal || plan.crisisNow) {
        try {
          guestCtx = guestTurnContext(aud);
        } catch {
          guestCtx = null;
        }
      }
      if (plan.crisisNow) {
        cardShownBefore = true;
        guestSafety = {
          crisis: true,
          block: guestCare.guestSafetyBlock({ address: guestCtx?.address || null, ownerName: guestCtx?.ownerName || '' })
        };
        telemetry.recordEvent('audience', 'safety: crisis trước lượt (có khách)', 'warn');
        showSupportCard(guestCare.SUPPORT_CARD_ANYONE, GUEST_SUPPORT_HUD);
        if (guestCtx && !guestCtx.isOwner) pendingOwnerNotice = guestCtx.noticeName;
      }
    } else {
      cardShownBefore = require('./services/safety.cjs').cardBeforeReply(payload);
      if (cardShownBefore) showSupportCard();
    }

    // His line is read by a separate model chain (3.1 → Gemma, never the chat
    // model), started now so it runs alongside the reply (bổ sung 2, 08/12/2026).
    const appraisalService = require('./services/appraisalService.cjs');
    const appraisalPromise = payload.isGreeting || restricted
      ? null
      : appraisalService.appraiseTurn({
          cfg,
          userText: payload.text || '',
          history: memoryStore.loadMemory().recentMessages || [],
          onTrace: (info) => traceAppraisal(turnId, info)
        });

    // The guest's line on the same chain, never awaited; it never touches
    // Lym's mood towards him. A crisis read late still shows the card once.
    if (restricted && plan.runGuestAppraisal && guestCtx) {
      guestCare
        .appraiseGuestTurn({
          cfg,
          text: payload.text || '',
          history: guestCtx.view.history || [],
          personLabel: guestCtx.label,
          labelOf: guestCtx.labelOf,
          onTrace: (info) => traceAppraisal(turnId, info)
        })
        .then((res) => {
          const a = res?.appraisal || null;
          telemetry.recordEvent('audience', `khách: ${a ? `${a.state}|${a.cues.join(',')}` : 'không có nhãn'}`, 'info');
          if (guestCare.lateGuestCrisis({ appraisal: a, cardShown: cardShownBefore })) {
            cardShownBefore = true;
            telemetry.recordEvent('audience', 'safety: crisis (khách, AI đọc ra)', 'warn');
            showSupportCard(guestCare.SUPPORT_CARD_ANYONE, GUEST_SUPPORT_HUD);
            if (!guestCtx.isOwner) pendingOwnerNotice = guestCtx.noticeName;
          }
        }, () => {});
    } else if (restricted && !payload.isGreeting && String(payload.text || '').trim()) {
      turnTraces.stage(
        turnId,
        'appraisal',
        plan.runGuestAppraisal
          ? { state: 'error', error: 'không dựng được ngữ cảnh khách' }
          : { state: 'done', summary: 'câu của anh khi có người khác: không chấm' }
      );
    }

    // 2.2M (ý số 8): Gemini Decision 1 reads whether he asked for a job, in
    // parallel with the reply; the turn only acts on it when it matters.
    // 2.3g: mắt bật thì hỏi thêm "câu này có nói về màn hình không" trong cùng lượt gọi.
    let actionDecisionPromise = null;
    let screenDecisionPromise = null;
    // 2.3k: "anh có bảo Lym biểu diễn không" đi kèm lượt gọi Decision của quyết việc.
    let performPromise = null;
    const askAction = !payload.isGreeting && !restricted && cfg.actionDecisionEnabled !== false && String(payload.text || '').trim();
    const askScreen = require('./services/screenDecision.cjs').needsScreenDecision({
      eyeOn: payload.eyeOn,
      explicit: payload.attachScreen,
      text: payload.text,
      restricted,
      isGreeting: payload.isGreeting,
      decisionEnabled: require('./services/screenDecision.cjs').screenDecisionUsable(cfg)
    });
    if (askAction || askScreen) {
      if (askAction) turnTraces.stage(turnId, 'action_decision', { state: 'running' });
      if (askScreen) turnTraces.stage(turnId, 'look_screen', { state: 'running' });
      const decisionPromise = require('./services/decisionService.cjs').decideAction({
        cfg,
        history: memoryStore.loadMemory().recentMessages || [],
        userText: payload.text || '',
        askScreen,
        askPerform: true
      });
      performPromise = decisionPromise.then((raw) => (raw && raw.perform) || null, () => null);
      if (askAction) {
        actionDecisionPromise = decisionPromise.then((raw) => {
          // Chỉ phần quyết việc: kết quả chỉ có màn hình thì coi như không quyết được.
          const d = raw && raw.actionAsked ? raw : null;
          turnTraces.stage(turnId, 'action_decision', d ? { state: 'done', model: 'gemini-decision-1', summary: decisionSummary(d) } : { state: 'error', error: decisionSummary(null) });
          return d;
        });
      }
      if (askScreen) screenDecisionPromise = decisionPromise;
    }

    // One automatic retry when the model servers are overloaded or slow, but
    // only if nothing was shown or done yet (no text streamed, no tool run).
    const llmErrors = require('./services/llmErrors.cjs');
    let streamedOrActed = false;
    try {
      const KEY_KINDS = new Set(['quota', 'auth']);
      const result = await llmErrors.withOneRetry((attempt) => llmService.streamChatTurn({
        turnId,
        payload,
        speakerName: speakerNameOf(),
        // 2.3d: a retry after a key switch reads the new key.
        cfg: attempt ? loadEffectiveConfig() : cfg,
        signal: controller.signal,
        onDelta: (delta) => {
          streamedOrActed = true;
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:stream-chunk', { turnId, delta });
          }
        },
        onToolEvent: (evt) => {
          streamedOrActed = true;
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:tool-event', evt);
          }
          broadcastToWindows('chat:live-event', {
            type: 'tool',
            turnId,
            toolName: evt.toolName,
            label: evt.label,
            phase: evt.phase,
            ok: evt.ok
          });
        },
        onVrmAction: (action) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('vrm:tool-action', { turnId, ...action });
          }
        },
        appraisalPromise,
        actionDecisionPromise,
        screenDecisionPromise,
        onScreenAttached: () => {
          if (!event.sender.isDestroyed()) event.sender.send('ai:screen-attached', { turnId });
          broadcastToWindows('chat:live-event', { type: 'screen_attached', turnId });
        },
        trace: {
          startedAt: turnTraces.get(turnId)?.startedAt,
          stage: (stageId, patch) => turnTraces.stage(turnId, stageId, patch),
          note: (stageId, text) => turnTraces.note(turnId, stageId, text)
        },
        // Solo passes nothing here: the owner's path stays exactly as before.
        ...(restricted ? { audience: aud.state, peopleStore: getPeopleStore(), guestSafety, speaker: aud.speaker } : {})
      }), {
        canRetry: () => !streamedOrActed && !controller.signal.aborted,
        // 2.3d: the key ran out or was bad and the app switched to another key: retry at once.
        retryIf: (kind) =>
          llmErrors.shouldRetry(kind) || (KEY_KINDS.has(kind) && loadEffectiveConfig().llmApiKey !== cfg.llmApiKey),
        delayFor: (kind) => (KEY_KINDS.has(kind) ? 0 : 5000),
        onRetry: (kind) => {
          if (KEY_KINDS.has(kind)) {
            telemetry.recordEvent('llm', `Thử lại lượt chat bằng key mới (${kind})`, 'warn');
            turnTraces.note(turnId, 'chat_model', 'key cũ lỗi → thử lại cả lượt ngay bằng key mới');
            return;
          }
          telemetry.recordEvent('llm', `Tự thử lại lượt chat sau 5 giây (${kind})`, 'warn');
          turnTraces.note(turnId, 'chat_model', attemptLine({ type: 'whole_retry', kind, delayMs: 5000 }));
          if (hudWindow && !hudWindow.isDestroyed()) {
            hudWindow.webContents.send('hud:event', { type: 'toast', text: '⏳ Máy chủ AI đang bận, em thử lại một lần nhé…', ms: 6000 });
          }
        }
      });
      // The model read a crisis in his line that the keyword net missed.
      if (result.supportCardNow) showSupportCard(restricted ? guestCare.SUPPORT_CARD_ANYONE : null, restricted ? GUEST_SUPPORT_HUD : '');
      if (plan.runProactiveSignals && !result.appraisalPending) applyProactiveSignals(result.appraisal, cfg, turnId);
      if (plan.runProactiveSignals && result.appraisalPending) {
        // The chain answered after the reply: apply what it read now.
        appraisalPromise.then((res) => {
          const late = appraisalService.lateAppraisalEffects({
            appraisal: res?.appraisal || null,
            crisisShown: cardShownBefore || Boolean(result.crisis)
          });
          if (late.cardNow) {
            telemetry.recordEvent('llm', 'safety: crisis (AI đọc ra, về muộn)', 'warn');
            showSupportCard();
          }
          if (late.state) moodService.noteUserState(result.targetCharId, cfg.personality, late.state);
          telemetry.recordEvent('llm', `anh (về muộn): ${res?.appraisal ? `${res.appraisal.state}|${res.appraisal.cues.join(',')}` : 'không có nhãn'}`, 'info');
          applyProactiveSignals(res?.appraisal || null, cfg, turnId, true);
        }, () => applyProactiveSignals(null, cfg, turnId, true));
      }
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
      broadcastToWindows('mood:updated', result.mood || loadActiveMood());
      notifyFallback('llm', result);
      // The renderer says whether she will speak (the voice may be switched
      // while the model thinks); older callers fall back to the config.
      const ttsOn = typeof payload.ttsEnabled === 'boolean' ? payload.ttsEnabled : cfg.ttsEnabled !== false;
      const hasReply = !result.silent && Boolean(result.reply);
      const voiced = ttsOn && hasReply;
      if (hasReply) {
        turnJobs.rememberReply(turnId, { charId: result.targetCharId, convId: result.targetConvId, reply: result.reply });
      }
      if (plan.runMemoryJobs) {
        const runMemoryJobs = () => {
          maybeRunBackgroundExtraction(result.targetCharId, result.targetConvId, {
            isFarewell: Boolean(result.isFarewell)
          });
          maybeRunBackgroundConsolidation(result.targetCharId, result.targetConvId);
        };
        // 2.3f: voice on, she has not said it yet: wait until she has said it
        // all or he cut her off, so messages she never said stay out of memory.
        if (voiced) {
          stopExtractionTimer(result.targetCharId, result.targetConvId);
          turnJobs.defer(turnId, runMemoryJobs);
        } else {
          runMemoryJobs();
        }
      }
      turnTraces.finish(turnId);
      // 2.3k: lời anh bảo biểu diễn (Decision thường xong trước câu trả lời; chờ tối đa 0,4 s).
      const perform = performPromise
        ? await Promise.race([performPromise, new Promise((resolve) => setTimeout(() => resolve(null), 400))])
        : null;
      return { ok: true, ...result, perform };
    } catch (err) {
      if (controller.signal.aborted || err.name === 'AbortError') {
        turnTraces.finish(turnId, { aborted: true });
        return { ok: false, aborted: true, turnId };
      }
      turnTraces.note(turnId, 'chat_model', attemptLine({ type: 'give_up', error: err.message }));
      turnTraces.finish(turnId, { error: shortError(err.message) });
      telemetry.recordError({ module: 'llm', message: err.message });
      // A sentence he understands; the technical detail stays in the log.
      const kind = llmErrors.classifyLlmError(err.message);
      return { ok: false, error: llmErrors.friendlyLlmError(kind), friendly: true, errorKind: kind, turnId };
    } finally {
      activeTurnControllers.delete(turnId);
      // 2.3g (rà soát): lượt dừng trước bước chụp thì khối "xem màn hình" không treo.
      if (askScreen && turnTraces.get(turnId)?.stages?.look_screen?.state === 'running') {
        turnTraces.stage(turnId, 'look_screen', { state: 'error', error: 'lượt dừng trước khi quyết' });
      }
    }
  });

  // Backwards-compatible non-stream wrapper if anything calls ai:chat
  ipcMain.handle('ai:chat', async (_event, payload = {}) => {
    const cfg = loadConfig();
    // 2.2L: the same listener rules as the streaming path (no guest appraisal here).
    const aud = audienceForTurn(payload, cfg);
    const restricted = aud.state.mode !== 'solo';
    const crisis = restricted && !payload.isGreeting && guestCare.guestCrisisBefore(payload.text || '');
    if (restricted) {
      if (crisis) showSupportCard(guestCare.SUPPORT_CARD_ANYONE, GUEST_SUPPORT_HUD);
    } else if (require('./services/safety.cjs').cardBeforeReply(payload)) {
      showSupportCard();
    }
    try {
      const res = await llmService.streamChatTurn({
        turnId: Date.now(),
        payload,
        cfg,
        speakerName: speakerNameOf(),
        ...(restricted
          ? {
              audience: aud.state,
              peopleStore: getPeopleStore(),
              guestSafety: crisis ? { crisis: true, block: guestCare.guestSafetyBlock({}) } : null,
              speaker: aud.speaker
            }
          : {})
      });
      // Someone else listening gets the neutral card, never his own (final review F6).
      if (res?.supportCardNow) showSupportCard(...guestCare.supportCardArgs(restricted));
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
  ipcMain.handle('ai:test-fallback', (_event, cfgOverride = {}) => {
    const cfg = { ...loadConfig(), ...cfgOverride };
    return llmService.testLlmFallbackConnection(cfg);
  });

  // VAD Offline Assets (Silero ONNX + ORT WASM)
  ipcMain.handle('vad:read-asset', async (_event, filename) => {
    const base = path.basename(String(filename || ''));
    const allowed = new Set([
      'silero_vad_v5.onnx',
      'ort-wasm-simd-threaded.wasm',
      'ort-wasm-simd-threaded.mjs'
    ]);
    if (!allowed.has(base)) {
      throw new Error(`Invalid VAD asset: ${base}`);
    }
    const candidates = [
      path.join(APP_ROOT, 'dist', 'vad', base),
      path.join(APP_ROOT, 'public', 'vad', base)
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const buf = await fs.promises.readFile(p);
        return new Uint8Array(buf);
      }
    }
    throw new Error(`VAD asset not found: ${base}`);
  });

  // 2.3k: các file .vrma đang có trong data/dong-tac (đường dẫn tương đối, dấu /).
  ipcMain.handle('motion:list-local', async () => listLocalMotions());

  // Cài đặt bấm "Đặt lại vị trí nhân vật": cửa sổ nhân vật đặt lại và lưu.
  ipcMain.handle('model:reset-transform', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, error: 'Cửa sổ nhân vật chưa mở.' };
    mainWindow.webContents.send('model:reset-transform');
    return { ok: true };
  });

  // 2.3k: Cài đặt bấm "Xem thử" một ô động tác: cửa sổ nhân vật làm động tác đó ngay.
  ipcMain.handle('motion:preview', (_event, { slot = '' } = {}) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, error: 'Cửa sổ nhân vật chưa mở.' };
    mainWindow.webContents.send('motion:play', { slot: String(slot), preview: true });
    return { ok: true };
  });

  // 2.3k: file động tác theo ô. builtin: chỉ file CC0 đi kèm app; path: chỉ đúng đường
  // dẫn anh đã chọn cho ô đó trong Cài đặt (không đọc file tuỳ ý theo yêu cầu giao diện).
  ipcMain.handle('motion:read', async (_event, { slot = '', builtin = '', local = '', path: wanted = '' } = {}) => {
    if (local) {
      // Chỉ file .vrma nằm trong data/dong-tac, không thoát ra ngoài.
      const p = path.resolve(MOTION_DIR, String(local));
      if (!p.startsWith(path.resolve(MOTION_DIR) + path.sep) || !/\.vrma$/i.test(p)) throw new Error('Đường dẫn động tác không hợp lệ.');
      return new Uint8Array(await fs.promises.readFile(p));
    }
    if (builtin) {
      const base = path.basename(String(builtin));
      if (!/^\d{3}_[a-z_]+\.vrma$/.test(base)) throw new Error(`Invalid motion asset: ${base}`);
      for (const p of [path.join(APP_ROOT, 'dist', 'animations', 'cc0', base), path.join(APP_ROOT, 'public', 'animations', 'cc0', base)]) {
        if (fs.existsSync(p)) return new Uint8Array(await fs.promises.readFile(p));
      }
      throw new Error(`Motion asset not found: ${base}`);
    }
    const saved = [].concat((loadConfig().motionSlots || {})[String(slot)] || []).map(String);
    if (!saved.includes(String(wanted)) || !/\.vrma$/i.test(String(wanted))) throw new Error('Ô động tác chưa chọn file này.');
    return new Uint8Array(await fs.promises.readFile(String(wanted)));
  });

  // 2.3j: hoạt họa đứng chờ của nhân vật (idle_loop.vrma, MIT, từ pixiv/ChatVRM).
  ipcMain.handle('anim:read-asset', async (_event, filename) => {
    const base = path.basename(String(filename || ''));
    if (base !== 'idle_loop.vrma') throw new Error(`Invalid animation asset: ${base}`);
    for (const p of [path.join(APP_ROOT, 'dist', 'animations', base), path.join(APP_ROOT, 'public', 'animations', base)]) {
      if (fs.existsSync(p)) return new Uint8Array(await fs.promises.readFile(p));
    }
    throw new Error(`Animation asset not found: ${base}`);
  });

  // STT
  ipcMain.handle('stt:transcribe', async (_event, payload = {}) => {
    // 10/12/2026: câu Lym vừa nói làm câu gợi ý cho bộ nhận giọng.
    let lastLym = '';
    try {
      const rows = memoryStore.loadMemory().recentMessages || [];
      lastLym = [...rows].reverse().find((r) => r.role === 'assistant')?.content || '';
    } catch {
      lastLym = '';
    }
    const cfg = { ...loadConfig(), sttContextText: sttService.buildSttContext(lastLym) };
    const controller = getOrCreateTurnController(payload.turnId);
    try {
      const res = await sttService.transcribeWav(payload.wavBytes, cfg, controller.signal);
      if (!res.ok && !res.aborted) {
        telemetry.recordError({ module: 'stt', message: res.error });
      }
      if (!res.ok || res.aborted || !(res.text || '').trim()) {
        activeTurnControllers.delete(payload.turnId);
      }
      notifyFallback('stt', res);
      return res;
    } catch (err) {
      activeTurnControllers.delete(payload.turnId);
      if (err.name === 'AbortError') return { ok: false, aborted: true };
      telemetry.recordError({ module: 'stt', message: err.message });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('stt:test-connection', (_event, cfgOverride = {}) => {
    const cfg = { ...loadConfig(), ...cfgOverride };
    return sttService.testSttConnection(cfg);
  });
  ipcMain.handle('stt:test-fallback', (_event, cfgOverride = {}) => {
    const cfg = { ...loadConfig(), ...cfgOverride };
    return sttService.testSttFallbackConnection(cfg);
  });

  // TTS
  ipcMain.handle('tts:synthesize', async (_event, payload = {}) => {
    const cfg = loadRuntimeTtsConfig();
    const controller = getOrCreateTurnController(payload.turnId);
    const voiceTrace = resolveVoiceTrace(payload.turnId);
    if (voiceTrace && !turnTraces.get(voiceTrace)?.stages?.voice) turnTraces.stage(voiceTrace, 'voice', { state: 'running' });
    // Live không tự viết chỉ đạo giọng: mỗi câu gắn một thẻ theo tâm trạng của Lym lúc đọc
    // (chỉ Fish dùng; MiniMax tự bỏ thẻ). 11/12/2026.
    let ttsText = payload.text;
    if (String(payload.turnId || '').startsWith('live-')) {
      try {
        ttsText = voiceDirection.withMoodVoiceTag(payload.text, loadActiveMood());
      } catch {
        ttsText = payload.text;
      }
    }
    const res = await ttsService.synthesizeSpeech(ttsText, cfg, controller.signal, {
      providerOverride: payload.providerOverride,
      emotion: payload.emotion
    });
    // Cut off (he spoke over her, a new turn started): the voice step ends here.
    if (voiceTrace && res.aborted && turnTraces.get(voiceTrace)?.stages?.voice?.state === 'running') {
      turnTraces.stage(voiceTrace, 'voice', { state: 'error', error: 'đã ngắt' });
    }
    if (voiceTrace && !res.aborted) {
      turnTraces.stage(
        voiceTrace,
        'voice',
        res.ok
          ? { model: res.provider || '', summary: ttsService.describeTtsResult(res, cfg) }
          : { state: 'error', error: String(res.error || 'lỗi').slice(0, 120) }
      );
    }
    // Giọng lai của Live (app đọc lại chữ bằng Fish/MiniMax): ghi từng câu vào lượt Live.
    if (!voiceTrace && !res.aborted && String(payload.turnId || '').startsWith('live-')) {
      // Duplex đọc bằng Fish/MiniMax cũng ghi vào lượt Duplex.
      const voiceOwner = duplexService.getStatus().status !== 'disconnected' ? duplexService : liveService;
      voiceOwner.noteVoice({
        ok: Boolean(res.ok),
        provider: res.provider || '',
        fallback: Boolean(res.usedFallback),
        text: res.ok ? ttsService.describeTtsResult(res, cfg) : '',
        error: res.ok ? '' : String(res.error || 'lỗi').slice(0, 120)
      });
    }
    if (!res.ok && !res.aborted) {
      telemetry.recordError({ module: 'tts', message: res.error });
      // 18/12 (anh chốt): bỏ VieNeu, nên Fish và MiniMax cùng không đọc được thì báo
      // thẳng lên màn hình (tối đa một lần mỗi 20 giây), không im lặng.
      if (ttsErrorGate()) hudToast(`Lym không có giọng: ${String(res.error || 'lỗi').slice(0, 160)}`, 10000);
    }
    notifyFallback('tts', res);
    return res;
  });

  ipcMain.handle('tts:test', async (_event, cfgOverride = {}) => {
    const cfg = { ...loadEffectiveConfig(), ...cfgOverride };
    const sampleText = 'Hừ, nghe rõ giọng của em chưa đấy đồ ngốc?';
    try {
      return await ttsService.testVoice(sampleText, cfg);
    } catch (err) {
      telemetry.recordError({ module: 'tts', message: err.message });
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('tts:fetch-minimax-voices', (_event, payload = {}) => {
    const aliases = loadConfig().minimaxVoiceAliases || {};
    return ttsService.fetchMinimaxVoices(payload, aliases);
  });

  ipcMain.handle('tts:fetch-fish-voices', (_event, payload = {}) => {
    const aliases = loadConfig().fishVoiceAliases || {};
    return ttsService.fetchFishVoices(payload, aliases);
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
      if (payload.provider === 'fish') {
        return await ttsService.synthesizeFish('Xin chào anh, đây là giọng nói của em nè.', {
          ...cfg,
          fishVoiceId: voiceId
        });
      }
      return await ttsService.synthesizeMiniMax(
        'Xin chào anh, đây là giọng nói của em nè~',
        cfg
      );
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Tên gợi nhớ: MiniMax và Fish (2.1f) lưu riêng vì mã giọng hai bên khác nhau.
  ipcMain.handle('tts:save-voice-alias', (_event, payload = {}) => {
    const fish = payload.provider === 'fish';
    const aliasKey = fish ? 'fishVoiceAliases' : 'minimaxVoiceAliases';
    const idKey = fish ? 'fishVoiceId' : 'minimaxVoiceId';
    const nameKey = fish ? 'fishVoiceName' : 'minimaxVoiceName';
    const voiceId = (payload.voiceId || '').trim();
    if (!voiceId) return loadConfig()[aliasKey] || {};
    const alias = (payload.alias || '').trim();
    const cfg = loadConfig();
    const aliases = { ...(cfg[aliasKey] || {}) };
    if (alias) {
      aliases[voiceId] = alias;
    } else {
      delete aliases[voiceId];
    }
    cfg[aliasKey] = aliases;
    if (cfg[idKey] === voiceId && alias) {
      cfg[nameKey] = alias;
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

  // 2.3g: Live, mắt bật: chỉ hỏi "câu này có nói về màn hình không" (1 lượt Decision 1).
  ipcMain.handle('vision:decide-screen', async (_event, { text = '' } = {}) => {
    try {
      const cfg = loadEffectiveConfig();
      if (!String(text || '').trim()) return null;
      // Tự quyết tắt, hoặc không có key Gemini để hỏi Decision: mắt bật là xem như 2.3e.
      if (!require('./services/screenDecision.cjs').screenDecisionUsable(cfg)) return { look: true, p: null, noDecision: true };
      const d = await require('./services/decisionService.cjs').decideAction({
        cfg,
        history: memoryStore.loadMemory().recentMessages || [],
        userText: String(text),
        askScreen: true,
        onlyScreen: true
      });
      const s = d && d.screen;
      telemetry.recordEvent('vision', `Live tự quyết xem màn hình: ${s ? `${s.look ? 'xem' : 'không xem'} (${Math.round(s.p * 100)}%)` : 'Decision không trả lời'}`, 'info');
      return s ? { look: s.look, p: s.p } : null;
    } catch {
      return null;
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
    const cfg = loadEffectiveConfig();
    if (!cfg.llmApiKey || !cfg.llmApiKey.trim()) {
      return { ok: false, skipped: true, reason: 'no_api_key' };
    }
    // 2.2L: no screen comments while someone else listens (his screen is his).
    if (!audienceState.canSelfStart(tickAudience(cfg))) {
      return { ok: true, skipped: true, reason: 'guest' };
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
        cfg,
        speakerName: speakerNameOf(),
        // 2.2L: someone else may have started listening while the model looked.
        stillValid: () => audienceState.canSelfStart(tickAudience(loadEffectiveConfig()))
      });
      // Checked again before the comment is handed over to be spoken.
      if (decision.dropped || ((decision.should_speak || decision.need_ask) && !audienceState.canSelfStart(tickAudience(cfg)))) {
        return { ok: true, skipped: true, reason: 'guest', diffPercent: shot.diffPercent, sourceName: shot.sourceName };
      }

      if ((decision.should_speak || decision.need_ask) && decision.reply) {
        broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
        broadcastToWindows('memory:updated', memoryStore.loadMemory());
      }
      notifyFallback('vision', decision);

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

  // Telemetry & Usage
  // Tools & Opera Extension Bridge
  ipcMain.handle('tools:opera-bridge-status', () => operaBridgeService.getStatus());
  ipcMain.handle('tools:opera-bridge-regen-token', async () => {
    const cfg = loadConfig();
    cfg.operaBridgeToken = generateBridgeToken();
    const saved = saveConfigFile(cfg);
    await operaBridgeService.updateConfig({
      port: saved.operaBridgePort,
      token: saved.operaBridgeToken,
      options: getBridgeRuntimeOptions(saved)
    });
    const effective = loadEffectiveConfig();
    broadcastToWindows('config:updated', effective);
    const status = operaBridgeService.getStatus();
    broadcastToWindows('opera-bridge:status', status);
    return { ok: true, token: saved.operaBridgeToken, status };
  });
  ipcMain.handle('tools:open-extension-dir', async () => {
    const dir = operaBridgeService.getExtensionDir();
    const errStr = await shell.openPath(dir);
    return errStr ? { ok: false, error: errStr, dir } : { ok: true, dir };
  });

  ipcMain.handle('telemetry:get', () => telemetry.getSnapshot());
  ipcMain.handle('llm:model-status', () => require('./services/modelRouter.cjs').defaultRouter.snapshot());
  ipcMain.handle('telemetry:clear', () => {
    telemetry.clear({ clearFiles: true });
    turnTraces.clear();
    return telemetry.getSnapshot();
  });
  // "Luồng xử lý" window (2.3c). Content only when the window asks for it
  // with "Ẩn nội dung" off; the list never carries content.
  ipcMain.handle('trace:list', () => turnTraces.list());
  ipcMain.handle('trace:get', (_event, id, opts = {}) => {
    const t = turnTraces.get(id);
    return opts?.hideContent === false ? t : redactTrace(t);
  });
  ipcMain.handle('trace:proactive-status', () => turnTraces.proactiveStatus());
  ipcMain.handle('trace:open-window', () => openTraceWindow());
  ipcMain.on('telemetry:record-latency', (_event, entry) => {
    telemetry.recordLatency(entry);
    traceLatency(entry);
    // 2.3f: she said it all: the memory jobs may run now, and the turn's
    // controller (made again by the voice after the chat ended) goes, or the
    // proactive check would think she is still busy.
    const turnId = entry?.turnId;
    if (turnId != null) {
      turnJobs.takeReply(turnId);
      turnJobs.release(turnId);
      activeTurnControllers.delete(turnId);
    }
  });

  // 2.3f: he spoke over her: only the messages she started saying stay in
  // the history; the rest never reach memory.
  ipcMain.on('chat:cut-reply', (_event, payload = {}) => {
    const turnId = payload.turnId;
    const keep = Math.max(0, Math.floor(Number(payload.keepTins) || 0));
    try {
      const info = turnJobs.takeReply(turnId);
      const total = info ? info.reply.split('\n').filter((s) => s.trim()).length : 0;
      if (info) {
        const cfg = loadEffectiveConfig();
        const res = characterStore.trimLastAssistantReply(info.charId, info.convId, { expected: info.reply, keepTins: keep }, cfg);
        if (res.changed) {
          telemetry.recordEvent('llm', `anh chen ngang: giữ ${keep}/${total} tin của Lym`, 'info');
          broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
          broadcastToWindows('memory:updated', memoryStore.loadMemory());
        }
      }
      const traceId = resolveVoiceTrace(turnId);
      if (traceId) {
        const said = keep === 0 ? 'Lym chưa kịp nói tin nào' : `sau tin ${keep}${total ? `/${total}` : ''}`;
        turnTraces.stage(traceId, 'voice', { state: 'done', summary: `anh chen ngang ${said}` });
        turnTraces.stage(traceId, 'screen', { state: 'done', summary: `giữ ${keep} tin đã nói` });
      }
    } catch (err) {
      telemetry.recordEvent('llm', `cắt tin khi chen ngang lỗi: ${err.message}`, 'warn');
    } finally {
      turnJobs.release(turnId);
      activeTurnControllers.delete(turnId);
    }
  });
  ipcMain.on('telemetry:record-error', (_event, entry) => telemetry.recordError(entry));
  ipcMain.handle('telemetry:open-log-dir', async () => {
    const dir = telemetry.getLogDir();
    const errStr = await shell.openPath(dir);
    if (errStr) {
      return { ok: false, error: errStr, dir };
    }
    return { ok: true, dir };
  });
  ipcMain.handle('telemetry:export-diagnostics', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || settingsWindow || mainWindow;
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const res = await dialog.showSaveDialog(owner, {
      title: 'Xuất báo cáo chẩn đoán Yuiism',
      defaultPath: `lym-diagnostics-${today}.txt`,
      filters: [{ name: 'Text Log', extensions: ['txt', 'log'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    const cfg = loadConfig();
    const configSummary = {
      characterName: cfg.characterName,
      personality: cfg.personality,
      llmBaseUrl: cfg.llmBaseUrl,
      llmModel: cfg.llmModel,
      llmFallbackEnabled: cfg.llmFallbackEnabled,
      llmFallbackBaseUrl: cfg.llmFallbackBaseUrl,
      llmFallbackModel: cfg.llmFallbackModel,
      sttProvider: cfg.sttProvider,
      sttBaseUrl: cfg.sttBaseUrl,
      sttModel: cfg.sttModel,
      sttLanguage: cfg.sttLanguage,
      sttFallbackEnabled: cfg.sttFallbackEnabled,
      sttFallbackProvider: cfg.sttFallbackProvider,
      sttFallbackModel: cfg.sttFallbackModel,
      ttsProvider: cfg.ttsProvider,
      ttsAutoFallback: cfg.ttsAutoFallback,
      ttsNormalizeEnabled: cfg.ttsNormalizeEnabled,
      minimaxModel: cfg.minimaxModel,
      visionMode: cfg.visionMode,
      visionIntervalSec: cfg.visionIntervalSec,
      visionDiffThreshold: cfg.visionDiffThreshold,
      visionCooldownSec: cfg.visionCooldownSec,
      resilienceMaxRetries: cfg.resilienceMaxRetries
    };
    return telemetry.exportDiagnosticBundle(res.filePath, {
      configSummary,
      usageSummary: usageTracker.getSummary(cfg)
    });
  });

  ipcMain.handle('usage:get', () => usageTracker.getSummary(loadConfig()));
  // Lym starts a conversation on her own (stage 2.2I). The renderer's idle
  // loop asks; main checks the clock, the machine and the daily cap, gathers
  // topics, and runs a greeting-like turn. Returns when to ask again.
  ipcMain.handle('proactive:try', async (_event, info = {}) => {
    const cfg = loadEffectiveConfig();
    const proactive = require('./services/proactiveService.cjs');
    const store = require('./services/proactiveStore.cjs').defaultStore();
    const nowTs = Date.now();
    let state = proactive.expireIgnored(store.read(), nowTs);
    store.write(state);
    let nextDelayMs = proactive.nextDelayFor(state, cfg, nowTs);
    const base = {
      nowTs,
      cfg,
      state,
      lastUserAt: lastUserTurnAt,
      idleSec: powerMonitor.getSystemIdleTime(),
      fullscreen: false,
      lymBusy: Boolean(info.lymBusy) || activeTurnControllers.size > 0,
      liveOn: Boolean(info.liveOn),
      watchOn: Boolean(info.watchOn),
      typingRecently: nowTs - lastTypingAt < TYPING_WINDOW_MS,
      userSpokeSinceStart: lastUserTurnAt > 0,
      // 2.2L: she never starts talking while someone else listens.
      guestPresent: !audienceState.canSelfStart(tickAudience(cfg))
    };
    let check = proactive.canSpeak(base);
    if (check.ok) {
      const fullscreen = await require('./services/busyCheck.cjs').foregroundFullscreen({ pid: process.pid });
      check = proactive.canSpeak({ ...base, fullscreen });
    }
    // The trace window shows the latest check, allowed or not (2.3c).
    turnTraces.setProactiveStatus({
      ok: Boolean(check.ok),
      reason: check.reason,
      mode: check.mode || proactive.modeOf(state, nowTs, cfg),
      followUpIndex: check.followUpIndex || 0,
      nextDelayMs
    });
    if (!check.ok) {
      if (check.reason === 'chat_over' || check.reason === 'followups_done') {
        // He went quiet for good: the chat is over, back to the normal pace.
        state = { ...state, chatUntil: 0 };
        store.write(state);
        nextDelayMs = proactive.nextDelayFor(state, cfg, nowTs);
      }
      telemetry.recordEvent('proactive', `bỏ qua: ${check.reason}`, 'info');
      return { spoke: false, reason: check.reason, nextDelayMs, mode: proactive.modeOf(state, nowTs, cfg) };
    }
    const mem = memoryStore.loadMemory();
    const topics = mem.shareLongTermMemory === false
      ? []
      : proactive.pickTopics({
          selfItems: mem.selfMemory?.items || [],
          // Her own world: saved opinions first, then the core's pieces (research "Cá tính riêng của Lym").
          ownItems: [
            ...(mem.selfMemory?.items || []).filter((i) => i?.kind === 'opinion').map((i) => ({ id: `opinion:${i.id}`, text: i.text })),
            ...require('./services/personaCore.cjs')
              .ownSnippets(cfg.personality)
              .map((s) => ({ id: s.id, text: s.noi_dung }))
          ],
          episodes: mem.episodes || [],
          facts: mem.facts || [],
          usedTopics: state.usedTopics,
          nowTs
        });
    const controller = new AbortController();
    proactiveController = controller;
    turnTraces.start({ kind: 'proactive', turnId: nowTs, title: 'Lym tự nhắn' });
    turnTraces.stage(nowTs, 'proactive', {
      state: 'done',
      summary: proactiveSummary({ mode: check.mode, followUpIndex: check.followUpIndex, topics }),
      detail: { topics: topics.map((t) => `(${t.kind}) ${t.text}`) }
    });
    try {
      const result = await llmService.streamChatTurn({
        turnId: nowTs,
        payload: { isGreeting: true, proactive: { topics, mode: check.mode, followUpIndex: check.followUpIndex || 1 } },
        cfg,
        speakerName: speakerNameOf(),
        signal: controller.signal,
        trace: {
          startedAt: turnTraces.get(nowTs)?.startedAt,
          stage: (stageId, patch) => turnTraces.stage(nowTs, stageId, patch),
          note: (stageId, text) => turnTraces.note(nowTs, stageId, text)
        },
        // 2.2L: someone else may have started listening while the model wrote:
        // the line is then dropped before it is saved.
        proactiveStillValid: () => audienceState.canSelfStart(tickAudience(loadEffectiveConfig()))
      });
      // Checked again just before the line is handed over to be spoken (closed side).
      if (result.proactiveDropped || !audienceState.canSelfStart(tickAudience(loadEffectiveConfig()))) {
        telemetry.recordEvent('proactive', 'bỏ: có người khác đang nghe', 'info');
        turnTraces.stage(nowTs, 'screen', { state: 'error', error: 'có người khác đang nghe, bỏ tin này' });
        turnTraces.finish(nowTs);
        return { spoke: false, reason: 'guest', nextDelayMs };
      }
      if (!proactive.resultStillValid({ startedAt: nowTs, lastUserTurnAt })) {
        telemetry.recordEvent('proactive', 'bỏ: anh vừa nói', 'info');
        turnTraces.stage(nowTs, 'screen', { state: 'error', error: 'anh vừa nói, bỏ tin này' });
        turnTraces.finish(nowTs);
        return { spoke: false, reason: 'user_spoke', nextDelayMs };
      }
      if (result.proactiveSilent) {
        telemetry.recordEvent('proactive', 'model chọn im', 'info');
        turnTraces.stage(nowTs, 'screen', { state: 'done', summary: 'không hiện (Lym chọn im)' });
        turnTraces.stage(nowTs, 'voice', { state: 'done', summary: 'không đọc' });
        turnTraces.finish(nowTs);
        // A silent company line or follow-up still uses its slot: it costs a
        // model call, and the follow-up must not be retried every minute.
        if (check.mode === 'buddy' || check.mode === 'followup') {
          state = proactive.afterProactive(store.read(), { nowTs, topicKeys: [], mode: check.mode, lastUserAt: lastUserTurnAt });
          store.write(state);
          nextDelayMs = proactive.nextDelayFor(state, cfg, nowTs);
        }
        return { spoke: false, reason: 'model_silent', nextDelayMs, mode: proactive.modeOf(state, nowTs, cfg) };
      }
      state = proactive.afterProactive(store.read(), { nowTs, topicKeys: topics.map((t) => t.key), mode: check.mode, lastUserAt: lastUserTurnAt });
      store.write(state);
      nextDelayMs = proactive.nextDelayFor(state, cfg, nowTs);
      telemetry.recordEvent('proactive', `nói (${check.mode}, ${topics.length} chuyện ứng viên)`, 'info');
      turnTraces.finish(nowTs);
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('mood:updated', result.mood || loadActiveMood());
      return { spoke: true, turn: result, nextDelayMs, mode: proactive.modeOf(state, nowTs, cfg) };
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'AbortError') {
        turnTraces.finish(nowTs, { aborted: true });
        return { spoke: false, reason: 'user_spoke', nextDelayMs };
      }
      turnTraces.finish(nowTs, { error: shortError(err.message) });
      telemetry.recordError({ module: 'proactive', message: err.message });
      return { spoke: false, reason: 'error', nextDelayMs };
    } finally {
      if (proactiveController === controller) proactiveController = null;
    }
  });

  ipcMain.on('chat:typing', () => {
    lastTypingAt = Date.now();
  });

  ipcMain.handle('wellbeing:get', () => require('./services/wellbeingStore.cjs').defaultStore().view(Date.now()));
  ipcMain.handle('usage:reset', () => {
    usageTracker.reset();
    return usageTracker.getSummary(loadConfig());
  });

  // Live Mode (Gemini 3.8 Live) và Live Duplex (2.3h): cùng callback, khác kênh sự kiện.
  const makeLiveCallbacks = (channel) => ({
    onEvent: (evt) => {
      broadcastToWindows(channel, evt);
      if (evt?.type === 'support_card') showSupportCard();
      // He spoke in Live: it counts as answering Lym's proactive message.
      if (evt?.type === 'user_turn') noteUserTurn();
      // The separate chain read his spoken line: hẹn sau, rủ nói chuyện… update the proactive loop.
      if (evt?.type === 'user_appraisal') applyProactiveSignals(evt.appraisal || null, loadEffectiveConfig(), evt.traceKey || null);
      // 2.2L: he handed Lym to someone: Live ends, the line goes through the chat path.
      if (evt?.type === 'audience_switch') handleLiveAudienceSwitch(evt);
    },
    // 2.2L: names for guests' rows in the history Live reloads (I1).
    speakerName: () => speakerNameOf(),
    // 2.2L: names from "Người thân" for spotting a switch in his Live line.
    addresseeContext: () => {
      const doc = getPeopleStore().load();
      const { resolveAliasIn } = require('./services/peopleStore.cjs');
      const state = getAudienceStore().get();
      return {
        resolveAlias: (t) => resolveAliasIn(doc, t),
        presentIds: state.present.filter((id) => id !== 'owner' && id !== 'stranger')
      };
    },
    onVrmAction: (action) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('vrm:tool-action', { turnId: 'live', ...action });
      }
    },
    onMemoryUpdated: () => {
      const cfg = loadConfig();
      broadcastToWindows('conversations:updated', characterStore.listConversations(null, cfg));
      broadcastToWindows('memory:updated', memoryStore.loadMemory());
    },
    onMoodUpdated: (mood) => broadcastToWindows('mood:updated', mood || loadActiveMood()),
    // A spoken Live turn in the "luồng xử lý" window (2.3c).
    onTrace: (evt = {}) => {
      try {
        if (evt.op === 'start') turnTraces.start({ kind: 'live', turnId: evt.key, title: 'anh nói (Live)' });
        else if (evt.op === 'stage') turnTraces.stage(evt.key, evt.stageId, evt.patch);
        else if (evt.op === 'finish') turnTraces.finish(evt.key, evt.opts || {});
        else if (evt.op === 'note') turnTraces.note(evt.key, evt.stageId, evt.text);
        else if (evt.op === 'appraisal') traceAppraisal(evt.key, evt.info);
      } catch {
        // trace only
      }
    },
    onConsolidate: (charId, convId, opts = {}) => {
      maybeRunBackgroundExtraction(charId, convId, opts);
      maybeRunBackgroundConsolidation(charId, convId);
    }
  });
  liveService.configureCallbacks(makeLiveCallbacks('live:event'));
  // Sửa lag 18/12: không chụp màn hình ở tiến trình chính nữa (desktopCapturer chặn
  // app ~0,5 s mỗi lần). Giao diện cắt khung từ luồng video và gửi qua duplex:frame.
  duplexService.configureCallbacks(makeLiveCallbacks('duplex:event'));

  ipcMain.handle('live:connect', async () => {
    const cfg = loadEffectiveConfig();
    // 2.2L (design 14): Live says things before any check, so not with guests.
    const blocked = audienceState.liveConnectBlock(tickAudience(cfg));
    if (blocked) return blocked;
    await duplexService.disconnect({ silent: true }).catch(() => {});
    return liveService.connect(cfg);
  });

  // ---- 2.3h Live Duplex ----
  ipcMain.handle('duplex:connect', async () => {
    const cfg = loadEffectiveConfig();
    // Như Live: không mở khi có khách (2.2L).
    const blocked = audienceState.liveConnectBlock(tickAudience(cfg));
    if (blocked) return blocked;
    await liveService.disconnect({ silent: true }).catch(() => {});
    return duplexService.connect(cfg);
  });
  ipcMain.handle('duplex:disconnect', async () => duplexService.disconnect());
  ipcMain.handle('duplex:status', () => duplexService.getStatus());
  ipcMain.on('duplex:send-audio', (_event, base64Pcm16k) => {
    duplexService.sendAudio(base64Pcm16k);
  });
  // Mic tắt/bật trong Duplex: tắt thì gửi tiếng câm ngay.
  ipcMain.on('duplex:mic', (_event, on) => duplexService.setMicActive(Boolean(on)));
  // Con mắt bật/tắt: bật/tắt luồng hình. Có khách thì không gửi màn hình (màn hình là của anh).
  // Trả cho giao diện nguồn màn hình và nhịp để nó tự mở luồng video.
  ipcMain.handle('duplex:screen', async (_event, on) => {
    const cfg = loadEffectiveConfig();
    const restricted = tickAudience(cfg).mode !== 'solo';
    const allowed = Boolean(on) && !restricted;
    duplexService.setScreenStreaming(allowed);
    if (!allowed) return { allowed: false, restricted };
    let sourceId = String(cfg.visionSourceId || '');
    if (!sourceId) {
      try {
        sourceId = await screenService.defaultScreenId();
      } catch {
        sourceId = '';
      }
    }
    const { duplexSettings } = require('./services/duplexProtocol.cjs');
    return { allowed: true, sourceId, frameMs: duplexSettings(cfg).frameMs };
  });
  ipcMain.on('duplex:frame', (_event, base64Jpeg) => {
    // Khách tới giữa chừng: bỏ khung (màn hình là của anh, 2.2L).
    if (getAudienceStore().get().mode !== 'solo') return;
    duplexService.acceptFrame(base64Jpeg);
  });
  // 40 giọng tiếng Việt cho Cài đặt (gọi REST thường, không mở phiên).
  ipcMain.handle('duplex:voices', async () => {
    try {
      const key = liveService.resolveLiveApiKey(loadEffectiveConfig());
      if (!key) return { ok: false, error: 'Chưa có key Gemini' };
      const voices = [];
      let token = '';
      for (let i = 0; i < 5; i += 1) {
        const url = `https://generativelanguage.googleapis.com/v1beta/voices?type=prebuilt&pageSize=1000${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`;
        const res = await fetch(url, { headers: { 'x-goog-api-key': key } });
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
        const json = await res.json();
        voices.push(...(json.voices || []));
        token = json.next_page_token;
        if (!token) break;
      }
      const vi = voices
        .filter((v) => /^vi/i.test(v.language_code || ''))
        .map((v) => ({
          id: v.id,
          label: `${v.gender === 'female' ? 'Nữ' : v.gender === 'male' ? 'Nam' : ''} · giọng ${v.pitch || '?'} · ${String(v.description || '').slice(0, 60)}`
        }));
      return { ok: true, voices: vi };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  });

  // ---- Listener state and "Người thân" (2.2L) ----
  ipcMain.handle('audience:get', () => tickAudience(loadEffectiveConfig()));

  ipcMain.handle('audience:set', (_event, arg = {}) => {
    const store = getAudienceStore();
    const prev = store.get();
    const a = arg && typeof arg === 'object' ? arg : {};
    let next;
    if (a.solo === true) next = store.apply({ type: 'manual_solo' });
    else if (typeof a.personId === 'string' && a.personId.trim()) {
      next = store.apply({ type: 'manual_pick', personId: a.personId.trim() }, { ownerLikePresent: true });
    } else return prev;
    return noteAudience(prev, next);
  });

  const peopleChanged = () => broadcastToWindows('people:updated', {});

  ipcMain.handle('people:list', () => {
    const kin = require('./services/kinGraph.cjs');
    const doc = getPeopleStore().load();
    const safe = (fn) => {
      try {
        return fn();
      } catch {
        return null;
      }
    };
    return {
      ...doc,
      people: doc.people.map((p) => ({
        ...p,
        suggested: safe(() => kin.suggestAddress(doc, p.id)),
        relationToOwner: safe(() => kin.relationOf(doc, p.id, 'owner')),
        derived: safe(() => kin.derivedRelations(doc, p.id)) || []
      }))
    };
  });

  ipcMain.handle('people:save-person', (_event, partial = {}) => {
    if (!partial || typeof partial !== 'object') return { ok: false, reason: 'bad_input' };
    const store = getPeopleStore();
    const hadPeople = store.load().people.length > 0;
    const person = store.upsertPerson(partial);
    // The first person in "Người thân": label the old memories once (spec 24.2).
    if (!hadPeople) maybeRunPrivacyClassification();
    peopleChanged();
    return { ok: true, person };
  });

  ipcMain.handle('people:delete-person', (_event, id) => {
    if (typeof id !== 'string' || !id) return { ok: false, reason: 'bad_input' };
    getPeopleStore().deletePerson(id);
    peopleChanged();
    return { ok: true };
  });

  ipcMain.handle('people:set-owner', (_event, patch = {}) => {
    const doc = getPeopleStore().setOwner(patch && typeof patch === 'object' ? patch : {});
    peopleChanged();
    return { ok: true, owner: doc.owner };
  });

  ipcMain.handle('people:add-relation', (_event, input = {}) => {
    const res = getPeopleStore().addRelation(input && typeof input === 'object' ? input : {});
    if (res.ok) peopleChanged();
    return res;
  });

  // 2.3l family tree: a person and their edges in one write; preview writes nothing.
  ipcMain.handle('people:add-relative', (_event, input = {}) => {
    const store = getPeopleStore();
    const hadPeople = store.load().people.length > 0;
    const res = store.addRelative(input && typeof input === 'object' ? input : null);
    if (!res.ok) return res;
    if (!hadPeople) maybeRunPrivacyClassification();
    peopleChanged();
    return res;
  });

  ipcMain.handle('people:preview-relative', (_event, input = {}) => {
    try {
      return getPeopleStore().previewRelative(input && typeof input === 'object' ? input : null);
    } catch {
      return { ok: false, reason: 'bad_input' };
    }
  });

  ipcMain.handle('people:remove-relation', (_event, id) => {
    if (typeof id !== 'string' || !id) return { ok: false, reason: 'bad_input' };
    getPeopleStore().removeRelation(id);
    peopleChanged();
    return { ok: true };
  });

  ipcMain.handle('people:confirm-relation', (_event, id) => {
    const res = getPeopleStore().confirmRelation(typeof id === 'string' ? id : '');
    if (res.ok) peopleChanged();
    return res;
  });
  ipcMain.handle('live:disconnect', async () => liveService.disconnect());
  ipcMain.handle('live:status', () => liveService.getStatus());
  ipcMain.handle('live:test', async (_event, cfgOverride = {}) => {
    const cfg = { ...loadEffectiveConfig(), ...(cfgOverride || {}) };
    return liveService.testConfig(cfg);
  });
  ipcMain.handle('live:send-text', (_event, text) => liveService.sendText(text));
  ipcMain.handle('live:send-video', (_event, base64Jpeg) => liveService.sendVideoFrame(base64Jpeg));
  ipcMain.on('live:send-audio', (_event, base64Pcm16k) => {
    liveService.sendAudio(base64Pcm16k);
  });
  ipcMain.on('live:audio-stream-end', () => {
    liveService.sendAudioStreamEnd();
  });
}

// Đổi tên dự án thành Yuiism (18/12/2026): giữ thư mục dữ liệu Electron cũ (lưu cài đặt của
// trình duyệt nội bộ, quyền mic...), để đổi tên trong package.json không làm mất gì.
app.setPath('userData', path.join(app.getPath('appData'), 'lym-companion'));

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

    session.defaultSession.setDisplayMediaRequestHandler(
      async (_request, callback) => {
        let answered = false;
        const safeCallback = (arg) => {
          if (answered) return;
          answered = true;
          try {
            callback(arg);
          } catch {
            // Request may have already closed or timed out
          }
        };
        try {
          const sources = await desktopCapturer.getSources({ types: ['screen'] });
          if (!sources.length) {
            safeCallback({});
            return;
          }
          safeCallback({ video: sources[0], audio: 'loopback' });
        } catch {
          safeCallback({});
        }
      },
      { useSystemPicker: false }
    );

    telemetry.recordEvent('app', 'Yuiism started', 'info');
    let bootCfg = loadConfig();
    if (!bootCfg.operaBridgeToken) {
      bootCfg.operaBridgeToken = generateBridgeToken();
      bootCfg = saveConfigFile(bootCfg);
    }
    registerMicGlobalHotkey(bootCfg.micGlobalHotkey);
    operaBridgeService.startBridge({
      port: bootCfg.operaBridgePort,
      token: bootCfg.operaBridgeToken,
      options: getBridgeRuntimeOptions(bootCfg),
      onStatusChange: (status) => {
        broadcastToWindows('opera-bridge:status', status);
      }
    });
    registerIpcHandlers();
    createWindow();
    startAudienceIdleTimer();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('before-quit', () => {
  disconnectAnyLive({ silent: true });
  operaBridgeService.stopBridge();
  // 2.3f: memory jobs still waiting for her voice start now (review finding 5).
  turnJobs.flushAll();
  // Keep today's request counts and cooldowns for the next launch.
  require('./services/modelRouter.cjs').defaultRouter.flush();
});

app.on('will-quit', () => {
  clearInterval(audienceIdleTimer);
  audienceIdleTimer = null;
  turnTraces.flush();
  try {
    globalShortcut.unregisterAll();
  } catch {
    // ignore
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
