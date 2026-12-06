import './style.css';
import { VrmStage } from './vrmStage.js';
import { TurnManager, TURN_STATES } from './voice/turnManager.js';
import { ScreenWatcher } from './vision/screenWatcher.js';

const api = window.lymAPI;

const appEl = document.getElementById('app');
const canvas = document.getElementById('vrm-canvas');
const stage = new VrmStage(canvas);

// Top bar & menu DOM
const topBar = document.getElementById('top-bar');
const dragHandle = document.getElementById('drag-handle');
const btnGameWatch = document.getElementById('btn-game-watch');
const btnTts = document.getElementById('btn-tts');
const iconTtsOn = document.getElementById('icon-tts-on');
const iconTtsOff = document.getElementById('icon-tts-off');
const btnFadeHover = document.getElementById('btn-fade-hover');
const btnTransform = document.getElementById('btn-transform');
const btnSettings = document.getElementById('btn-settings');
const btnMenu = document.getElementById('btn-menu');
const btnClose = document.getElementById('btn-close');

const dropdownMenu = document.getElementById('dropdown-menu');
const menuModelName = document.getElementById('menu-model-name');
const menuLoadVrm = document.getElementById('menu-load-vrm');
const menuLoadVrma = document.getElementById('menu-load-vrma');
const menuGesture = document.getElementById('menu-gesture');
const menuTransform = document.getElementById('menu-transform');
const menuCorner = document.getElementById('menu-corner');
const menuPin = document.getElementById('menu-pin');
const pinStatus = document.getElementById('pin-status');
const menuLookCursor = document.getElementById('menu-look-cursor');
const lookCursorStatus = document.getElementById('look-cursor-status');
const menuToggleChat = document.getElementById('menu-toggle-chat');
const menuSettings = document.getElementById('menu-settings');

// Transform panel DOM
const transformPanel = document.getElementById('transform-panel');
const trZoom = document.getElementById('tr-zoom');
const trRotY = document.getElementById('tr-roty');
const trRotX = document.getElementById('tr-rotx');
const trOffX = document.getElementById('tr-offx');
const trOffY = document.getElementById('tr-offy');
const trZoomVal = document.getElementById('tr-zoom-val');
const trRotYVal = document.getElementById('tr-roty-val');
const trRotXVal = document.getElementById('tr-rotx-val');
const trOffXVal = document.getElementById('tr-offx-val');
const trOffYVal = document.getElementById('tr-offy-val');
const btnTransformReset = document.getElementById('btn-transform-reset');
const btnTransformDone = document.getElementById('btn-transform-done');
const winSizeLabel = document.getElementById('win-size-label');
const winPresetBtns = document.querySelectorAll('.win-preset-btn');
const resizeHandles = document.querySelectorAll('.resize-handle');

// Bubble & chat bar DOM
const speechBubble = document.getElementById('speech-bubble');
const bubbleName = document.getElementById('bubble-name');
const bubbleBadge = document.getElementById('bubble-badge');
const bubbleText = document.getElementById('bubble-text');

const chatBar = document.getElementById('chat-bar');
const btnMic = document.getElementById('btn-mic');
const btnAttachScreen = document.getElementById('btn-attach-screen');
const btnToggleDrawer = document.getElementById('btn-toggle-drawer');
const chatInput = document.getElementById('chat-input');
const btnStopTurn = document.getElementById('btn-stop-turn');
const btnSend = document.getElementById('btn-send');

let config = {};
let loadedVrmPath = '';
let isDragging = false;
let isResizingWindow = false;
let lastIgnoreMouse = true;
let bubbleHideTimer = null;
let isBubbleHovered = false;
let isTransformMode = false;
let canvasDragMode = null;
let canvasLastMouse = { x: 0, y: 0 };
let attachScreenNext = false;
let vadMutedTemporarily = true;
let isChatWindowOpen = false;

function animateMicButton(level) {
  const clamped = Math.max(0, Math.min(1, level));
  btnMic.style.setProperty('--mic-level', clamped.toFixed(3));
  if (
    turnManager.state === TURN_STATES.LISTENING ||
    turnManager.state === TURN_STATES.TRANSCRIBING
  ) {
    api.pushHudEvent({ type: 'volume', level: clamped });
  }
}

// Floating Chat Window Toggle
btnToggleDrawer.addEventListener('click', async () => {
  const res = await api.toggleChatWindow();
  isChatWindowOpen = Boolean(res?.open);
  btnToggleDrawer.classList.toggle('drawer-open', isChatWindowOpen);
  if (isChatWindowOpen) {
    speechBubble.classList.add('hidden');
  }
});

api.onChatWindowState(({ open }) => {
  isChatWindowOpen = Boolean(open);
  btnToggleDrawer.classList.toggle('drawer-open', isChatWindowOpen);
  if (isChatWindowOpen) {
    speechBubble.classList.add('hidden');
  }
});

// Speech Bubble Helpers
function scheduleBubbleFade(delayMs = 8000) {
  clearTimeout(bubbleHideTimer);
  bubbleHideTimer = setTimeout(() => {
    if (!turnManager.isAiSpeaking() && !isBubbleHovered) {
      speechBubble.classList.add('fading');
    }
  }, delayMs);
}

function showBubble(text, badgeText) {
  if (isChatWindowOpen) {
    speechBubble.classList.add('hidden');
    return;
  }
  clearTimeout(bubbleHideTimer);
  bubbleName.textContent = config.characterName || 'Lym';
  bubbleBadge.textContent =
    badgeText || `${config.badgePrefix || 'Gatebox'} · ${config.personality || 'tsundere'}`;
  bubbleText.textContent = text;
  speechBubble.classList.remove('hidden', 'fading');
}

speechBubble.addEventListener('mouseenter', () => {
  isBubbleHovered = true;
  clearTimeout(bubbleHideTimer);
});

speechBubble.addEventListener('mouseleave', () => {
  isBubbleHovered = false;
  if (!turnManager.isAiSpeaking()) {
    scheduleBubbleFade(4500);
  }
});

// Turn Manager & Screen Watcher
const turnManager = new TurnManager({
  api,
  stage,
  onStateChange: (state, meta = {}) => {
    const busy = state === TURN_STATES.THINKING || state === TURN_STATES.SPEAKING;
    btnStopTurn.classList.toggle('hidden', !busy);
    btnMic.classList.toggle('listening', state === TURN_STATES.LISTENING);

    api.pushChatLive({ type: 'state', state });

    const charName = config.characterName || 'Lym';
    const isVoiceTurn =
      state === TURN_STATES.LISTENING ||
      state === TURN_STATES.TRANSCRIBING ||
      meta.source === 'voice';

    if (state === TURN_STATES.LISTENING) {
      btnMic.classList.remove('vad-ready');
      api.pushHudEvent({ type: 'state', state, hint: `${charName} đang nghe...` });
    } else if (state === TURN_STATES.TRANSCRIBING) {
      api.pushHudEvent({ type: 'state', state, hint: `${charName} đang nghe rõ...` });
    } else if (state === TURN_STATES.THINKING) {
      if (isVoiceTurn) {
        api.pushHudEvent({ type: 'state', state, hint: `${charName} đang nghĩ...` });
      } else {
        api.pushHudEvent({ type: 'hide' });
      }
    } else {
      if (isVoiceTurn || state === TURN_STATES.IDLE) {
        api.pushHudEvent({ type: 'state', state });
      } else {
        api.pushHudEvent({ type: 'hide' });
      }
      syncMicUi();
    }

    if (state === TURN_STATES.IDLE) {
      btnMic.style.setProperty('--mic-level', '0');
    }
  },
  onUserMessage: (text, meta = {}) => {
    api.pushChatLive({ type: 'user', text, meta });
    if (meta.source === 'voice') {
      api.pushHudEvent({ type: 'user', text });
    }
  },
  onBubbleUpdate: (text, badge, meta = {}) => {
    const charName = config.characterName || 'Lym';
    const isVoiceTurn = turnManager.activeSource === 'voice';
    if (meta.isPlaceholder) {
      if (text && text.includes('màn hình')) {
        const hint = `${charName} đang nhìn màn hình...`;
        if (isVoiceTurn) {
          api.pushHudEvent({ type: 'state', state: TURN_STATES.THINKING, hint });
        }
        api.pushChatLive({ type: 'state', state: TURN_STATES.THINKING, hint });
      }
      return;
    }
    if (isVoiceTurn) {
      api.pushHudEvent({ type: 'reply', text });
    }
    api.pushChatLive({ type: 'stream', text, meta });
    showBubble(text, badge);
  },
  onAssistantFinal: (text, emotion, meta = {}) => {
    if (turnManager.activeSource === 'voice') {
      api.pushHudEvent({ type: 'reply', text });
    }
    api.pushChatLive({
      type: 'final',
      text,
      meta: { turnId: meta.turnId, emotion }
    });
  },
  onBubbleFade: (ms) => {
    scheduleBubbleFade(ms);
    if (turnManager.activeSource === 'voice') {
      api.pushHudEvent({ type: 'fade', delayMs: ms });
    }
  },
  onMicVolume: (lvl) => {
    const activeVoice =
      (config.micMode === 'vad' && !vadMutedTemporarily) ||
      turnManager.state === TURN_STATES.LISTENING;
    if (activeVoice) {
      animateMicButton(lvl);
    } else {
      btnMic.style.setProperty('--mic-level', '0');
    }
  }
});

api.onChatExternalSend((payload = {}) => {
  turnManager.sendText(payload.text || '', {
    attachScreen: Boolean(payload.attachScreen)
  });
});

api.onChatExternalInterrupt(() => {
  turnManager.interruptCurrentTurn('manual');
  scheduleBubbleFade(3000);
});

const screenWatcher = new ScreenWatcher({
  api,
  turnManager,
  onStatusChange: (watching) => {
    btnGameWatch.classList.toggle('watch-active', watching);
    if (!watching && dropdownMenu.classList.contains('hidden') && !isTransformMode) {
      topBar.classList.remove('pinned');
    } else if (watching) {
      topBar.classList.add('pinned');
    }
  }
});

// Click-through handling
function setIgnoreMouse(ignore) {
  const next = Boolean(ignore);
  if (next !== lastIgnoreMouse) {
    lastIgnoreMouse = next;
    api.setIgnoreMouseEvents(next);
  }
}

function updateClickThroughAt(clientX, clientY) {
  if (
    isDragging ||
    isResizingWindow ||
    isTransformMode ||
    !dropdownMenu.classList.contains('hidden')
  ) {
    appEl.classList.remove('hover-faded');
    setIgnoreMouse(false);
    return;
  }

  const inTopHoverZone = clientY <= 52 && clientX >= 40 && clientX <= window.innerWidth - 40;

  if (config.fadeOnHover) {
    appEl.classList.add('hover-faded');
    const el = document.elementFromPoint(clientX, clientY);
    const overTopBar = inTopHoverZone || Boolean(el && el.closest('#top-bar-zone'));
    setIgnoreMouse(!overTopBar);
    return;
  }

  appEl.classList.remove('hover-faded');
  if (inTopHoverZone) {
    setIgnoreMouse(false);
    return;
  }

  const el = document.elementFromPoint(clientX, clientY);
  const hitInteractive = Boolean(el && el.closest('.interactive') && !el.closest('.fading'));
  setIgnoreMouse(!hitInteractive);
}

window.addEventListener('mousemove', (e) => {
  if (isDragging || isResizingWindow) return;

  if (isTransformMode && canvasDragMode) {
    const dx = e.clientX - canvasLastMouse.x;
    const dy = e.clientY - canvasLastMouse.y;
    canvasLastMouse = { x: e.clientX, y: e.clientY };
    const cur = stage.getTransform();
    if (canvasDragMode === 'rotate') {
      applyTransform({
        rotY: cur.rotY + dx * 0.65,
        rotX: cur.rotX + dy * 0.45
      });
    } else if (canvasDragMode === 'pan') {
      applyTransform({
        offsetX: cur.offsetX + (dx * 0.0028) / cur.zoom,
        offsetY: cur.offsetY - (dy * 0.0028) / cur.zoom
      });
    }
    return;
  }
  updateClickThroughAt(e.clientX, e.clientY);
});

document.addEventListener('mouseleave', () => {
  appEl.classList.remove('hover-faded');
  if (
    !isDragging &&
    !isResizingWindow &&
    !isTransformMode &&
    dropdownMenu.classList.contains('hidden')
  ) {
    setIgnoreMouse(true);
  }
});

// Window Drag
function finishWindowDrag(e) {
  if (!isDragging) return;
  isDragging = false;
  if (e && dragHandle.hasPointerCapture?.(e.pointerId)) {
    dragHandle.releasePointerCapture(e.pointerId);
  }
  api.endDrag();
  if (e) updateClickThroughAt(e.clientX, e.clientY);
}

dragHandle.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  isDragging = true;
  setIgnoreMouse(false);
  dragHandle.setPointerCapture(e.pointerId);
  api.startDrag();
});

dragHandle.addEventListener('pointermove', () => {
  if (isDragging) api.stepDrag();
});
dragHandle.addEventListener('pointerup', finishWindowDrag);
dragHandle.addEventListener('pointercancel', finishWindowDrag);
window.addEventListener('blur', () => finishWindowDrag());

// Window Resize Handles
function updateWinSizeLabel() {
  if (winSizeLabel) {
    winSizeLabel.textContent = `${window.innerWidth}×${window.innerHeight}`;
  }
}

resizeHandles.forEach((handle) => {
  const finishResize = async (e) => {
    if (!isResizingWindow) return;
    isResizingWindow = false;
    if (e && handle.hasPointerCapture?.(e.pointerId)) {
      handle.releasePointerCapture(e.pointerId);
    }
    const saved = await api.endResize();
    if (saved) {
      config.windowWidth = saved.width;
      config.windowHeight = saved.height;
    }
    updateWinSizeLabel();
    if (e) updateClickThroughAt(e.clientX, e.clientY);
  };

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    isResizingWindow = true;
    setIgnoreMouse(false);
    handle.setPointerCapture(e.pointerId);
    api.startResize(handle.dataset.corner);
  });

  handle.addEventListener('pointermove', () => {
    if (!isResizingWindow) return;
    api.stepResize();
    updateWinSizeLabel();
  });

  handle.addEventListener('pointerup', finishResize);
  handle.addEventListener('pointercancel', finishResize);
});

window.addEventListener('resize', updateWinSizeLabel);
window.addEventListener('mouseup', () => {
  if (canvasDragMode) {
    canvasDragMode = null;
    appEl.classList.remove('canvas-dragging');
  }
});

// Chat & Screen Attach Controls
async function sendUserMessage() {
  const text = chatInput.value.trim();
  if (!text && !attachScreenNext) return;
  chatInput.value = '';
  const shouldAttach = attachScreenNext;
  attachScreenNext = false;
  btnAttachScreen.classList.remove('screen-attached');
  await turnManager.sendText(text || 'Nhìn màn hình giúp anh xem sao.', {
    attachScreen: shouldAttach
  });
}

btnSend.addEventListener('click', sendUserMessage);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendUserMessage();
  }
});

btnStopTurn.addEventListener('click', () => {
  turnManager.interruptCurrentTurn('manual');
  scheduleBubbleFade(3000);
});

btnAttachScreen.addEventListener('click', () => {
  attachScreenNext = !attachScreenNext;
  btnAttachScreen.classList.toggle('screen-attached', attachScreenNext);
  if (attachScreenNext) {
    chatInput.focus();
  }
});

// Game / Screen Watch Toggle
btnGameWatch.addEventListener('click', () => {
  if (screenWatcher.active) {
    screenWatcher.stop({ silent: false });
  } else {
    screenWatcher.start({ announce: true });
  }
});

// TTS Toggle
function syncTtsUi() {
  btnTts.classList.toggle('active', Boolean(config.ttsEnabled));
  iconTtsOn.classList.toggle('hidden', !config.ttsEnabled);
  iconTtsOff.classList.toggle('hidden', Boolean(config.ttsEnabled));
}

btnTts.addEventListener('click', async () => {
  config.ttsEnabled = !config.ttsEnabled;
  if (!config.ttsEnabled) {
    turnManager.audioQueue.stopAndClear();
  }
  syncTtsUi();
  await api.saveConfig(config);
});

function syncFadeOnHoverUi() {
  btnFadeHover.classList.toggle('active', Boolean(config.fadeOnHover));
  if (!config.fadeOnHover) {
    appEl.classList.remove('hover-faded');
  }
}

btnFadeHover.addEventListener('click', async () => {
  config.fadeOnHover = !config.fadeOnHover;
  syncFadeOnHoverUi();
  await api.saveConfig(config);
});

// Mic Control (VAD / PTT / WebSpeech fallback)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let webRecognition = null;
let webListening = false;

if (SpeechRecognition) {
  webRecognition = new SpeechRecognition();
  webRecognition.lang = 'vi-VN';
  webRecognition.interimResults = false;
  webRecognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim();
    if (transcript) {
      turnManager.sendText(transcript);
    }
  };
  webRecognition.onend = () => {
    webListening = false;
    btnMic.classList.remove('listening');
  };
  webRecognition.onerror = () => {
    webListening = false;
    btnMic.classList.remove('listening');
  };
}

function syncMicUi() {
  const isVadActive =
    config.micMode === 'vad' &&
    config.sttProvider !== 'webspeech' &&
    !vadMutedTemporarily &&
    turnManager.state !== TURN_STATES.LISTENING;
  btnMic.classList.toggle('vad-ready', isVadActive);

  if (config.micMode === 'off') {
    btnMic.title = 'Micro đang tắt (bật lại trong Cài đặt)';
  } else if (config.sttProvider === 'webspeech') {
    btnMic.title = 'Bấm để nói (Web Speech API)';
  } else if (config.micMode === 'ptt') {
    btnMic.title = 'Nhấn giữ nút Mic để nói (Push-to-Talk)';
  } else {
    btnMic.title = vadMutedTemporarily
      ? 'Mic đang tắt — bấm để bật nghe (VAD)'
      : 'VAD tự nghe đang bật — bấm để tạm tắt mic';
  }
}

btnMic.addEventListener('pointerdown', async (e) => {
  if (e.button !== 0) return;
  if (config.sttProvider !== 'webspeech' && config.micMode === 'ptt') {
    e.preventDefault();
    btnMic.setPointerCapture(e.pointerId);
    btnMic.classList.add('listening');
    await turnManager.vad.startPushToTalk();
  }
});

const stopPtt = (e) => {
  if (config.sttProvider !== 'webspeech' && config.micMode === 'ptt') {
    if (e && btnMic.hasPointerCapture?.(e.pointerId)) {
      btnMic.releasePointerCapture(e.pointerId);
    }
    btnMic.classList.remove('listening');
    turnManager.vad.stopPushToTalk();
  }
};
btnMic.addEventListener('pointerup', stopPtt);
btnMic.addEventListener('pointercancel', stopPtt);

btnMic.addEventListener('click', async () => {
  if (config.micMode === 'off') {
    api.openSettings();
    return;
  }
  if (config.sttProvider === 'webspeech') {
    if (!webRecognition) {
      showBubble('Web Speech chưa khả dụng, anh cấu hình Groq Whisper trong Cài đặt nhé~', 'micro');
      scheduleBubbleFade(5000);
      return;
    }
    if (webListening) {
      webRecognition.stop();
    } else {
      webListening = true;
      btnMic.classList.add('listening');
      webRecognition.start();
    }
    return;
  }

  if (config.micMode === 'vad') {
    vadMutedTemporarily = !vadMutedTemporarily;
    await turnManager.applyConfig({
      ...config,
      micMode: vadMutedTemporarily ? 'off' : 'vad'
    });
    syncMicUi();
  }
});

// Dropdown Menu & Settings Window
function toggleMenu(forceState) {
  const show = forceState !== undefined ? forceState : dropdownMenu.classList.contains('hidden');
  dropdownMenu.classList.toggle('hidden', !show);
  topBar.classList.toggle('pinned', show || screenWatcher.active || isTransformMode);
  setIgnoreMouse(!(show || isTransformMode));
}

btnMenu.addEventListener('click', () => toggleMenu());
btnSettings.addEventListener('click', () => {
  toggleMenu(false);
  api.openSettings();
});
menuSettings.addEventListener('click', () => {
  toggleMenu(false);
  api.openSettings();
});
btnClose.addEventListener('click', () => api.closeApp());

// Model Transform Mode
function syncTransformSliders(t) {
  trZoom.value = t.zoom.toFixed(2);
  trRotY.value = Math.round(t.rotY);
  trRotX.value = Math.round(t.rotX);
  trOffX.value = t.offsetX.toFixed(2);
  trOffY.value = t.offsetY.toFixed(2);

  trZoomVal.textContent = `${t.zoom.toFixed(2)}×`;
  trRotYVal.textContent = `${Math.round(t.rotY)}°`;
  trRotXVal.textContent = `${Math.round(t.rotX)}°`;
  trOffXVal.textContent = t.offsetX.toFixed(2);
  trOffYVal.textContent = t.offsetY.toFixed(2);
}

function applyTransform(partial) {
  const updated = stage.setTransform(partial);
  syncTransformSliders(updated);
}

async function setTransformMode(active, saveOnExit = true) {
  isTransformMode = Boolean(active);
  canvasDragMode = null;
  appEl.classList.toggle('transform-mode', isTransformMode);
  appEl.classList.remove('canvas-dragging');
  btnTransform.classList.toggle('active', isTransformMode);
  transformPanel.classList.toggle('hidden', !isTransformMode);
  topBar.classList.toggle(
    'pinned',
    isTransformMode || screenWatcher.active || !dropdownMenu.classList.contains('hidden')
  );

  if (isTransformMode) {
    dropdownMenu.classList.add('hidden');
    chatBar.classList.add('hidden');
    syncTransformSliders(stage.getTransform());
    updateWinSizeLabel();
    setIgnoreMouse(false);
  } else {
    chatBar.classList.toggle('hidden', config.chatVisible === false);
    if (saveOnExit) {
      config.modelTransform = stage.getTransform();
      await api.saveConfig(config);
    }
    setIgnoreMouse(true);
  }
}

btnTransform.addEventListener('click', () => setTransformMode(!isTransformMode));
menuTransform.addEventListener('click', () => setTransformMode(true));

[
  [trZoom, 'zoom'],
  [trRotY, 'rotY'],
  [trRotX, 'rotX'],
  [trOffX, 'offsetX'],
  [trOffY, 'offsetY']
].forEach(([inputEl, key]) => {
  inputEl.addEventListener('input', () => applyTransform({ [key]: Number(inputEl.value) }));
});

btnTransformReset.addEventListener('click', () => {
  syncTransformSliders(stage.resetTransform());
});

btnTransformDone.addEventListener('click', () => setTransformMode(false, true));

winPresetBtns.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const saved = await api.setWindowSize({
      width: Number(btn.dataset.w),
      height: Number(btn.dataset.h)
    });
    if (saved) {
      config.windowWidth = saved.width;
      config.windowHeight = saved.height;
    }
    updateWinSizeLabel();
  });
});

canvas.addEventListener('contextmenu', (e) => {
  if (isTransformMode) e.preventDefault();
});

canvas.addEventListener('mousedown', (e) => {
  if (!isTransformMode) return;
  if (e.button !== 0 && e.button !== 2) return;
  canvasDragMode = e.button === 2 || e.shiftKey ? 'pan' : 'rotate';
  canvasLastMouse = { x: e.clientX, y: e.clientY };
  appEl.classList.add('canvas-dragging');
});

canvas.addEventListener(
  'wheel',
  (e) => {
    if (!isTransformMode) return;
    e.preventDefault();
    const cur = stage.getTransform();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    applyTransform({ zoom: cur.zoom * factor });
  },
  { passive: false }
);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isTransformMode) {
    setTransformMode(false, true);
  }
});

// VRM / VRMA / Menu actions
menuLoadVrm.addEventListener('click', async () => {
  toggleMenu(false);
  const filePath = await api.pickVrmFile();
  if (filePath) {
    await loadModelFromPath(filePath, true);
  }
});

menuLoadVrma.addEventListener('click', async () => {
  toggleMenu(false);
  const filePath = await api.pickVrmaFile();
  if (!filePath) return;
  try {
    const bytes = await api.readBinaryFile(filePath);
    await stage.loadVrmaFromBuffer(bytes);
  } catch (err) {
    showBubble(`Không nạp được hoạt họa .VRMA: ${err.message}`, 'lỗi');
    scheduleBubbleFade(6000);
  }
});

menuGesture.addEventListener('click', () => {
  toggleMenu(false);
  stage.playRandomGesture();
});

menuCorner.addEventListener('click', async () => {
  toggleMenu(false);
  const next = config.corner === 'right' ? 'left' : 'right';
  config.corner = await api.snapCorner(next);
});

menuPin.addEventListener('click', async () => {
  const next = !config.alwaysOnTop;
  config.alwaysOnTop = await api.setAlwaysOnTop(next);
  pinStatus.textContent = config.alwaysOnTop ? 'Bật' : 'Tắt';
});

menuLookCursor.addEventListener('click', async () => {
  config.lookAtCursor = config.lookAtCursor === false;
  stage.setLookAtEnabled(config.lookAtCursor);
  lookCursorStatus.textContent = config.lookAtCursor ? 'Bật' : 'Tắt';
  await api.saveConfig(config);
});

menuToggleChat.addEventListener('click', async () => {
  toggleMenu(false);
  config.chatVisible = !config.chatVisible;
  chatBar.classList.toggle('hidden', !config.chatVisible);
  await api.saveConfig(config);
});

async function loadModelFromPath(filePath, resetTransformOnLoad = false) {
  try {
    const bytes = await api.readBinaryFile(filePath);
    await stage.loadVrmFromBuffer(bytes);
    loadedVrmPath = filePath;
    if (resetTransformOnLoad) {
      config.modelTransform = stage.resetTransform();
      await api.saveConfig(config);
    } else if (config.modelTransform) {
      stage.setTransform(config.modelTransform);
    }
    const baseName = filePath.split(/[/\\]/).pop().replace(/\.vrm$/i, '');
    menuModelName.textContent = baseName || 'VRM Model';
  } catch (err) {
    showBubble(`Không nạp được file VRM: ${err.message}`, 'lỗi');
    scheduleBubbleFade(8000);
  }
}

async function applyRuntimeConfig(nextCfg, isInitial = false) {
  config = nextCfg || {};
  syncTtsUi();
  syncFadeOnHoverUi();
  pinStatus.textContent = config.alwaysOnTop ? 'Bật' : 'Tắt';
  const lookEnabled = config.lookAtCursor !== false;
  stage.setLookAtEnabled(lookEnabled);
  lookCursorStatus.textContent = lookEnabled ? 'Bật' : 'Tắt';
  if (!isTransformMode) {
    chatBar.classList.toggle('hidden', config.chatVisible === false);
  }
  bubbleName.textContent = config.characterName || 'Lym';
  chatInput.placeholder = `Nói gì đó với ${config.characterName || 'Lym'} đi... (Enter để gửi)`;

  if (config.defaultVrmPath && config.defaultVrmPath !== loadedVrmPath) {
    await loadModelFromPath(config.defaultVrmPath, false);
  }

  const effectiveMicCfg = {
    ...config,
    micMode:
      config.sttProvider === 'webspeech'
        ? 'off'
        : vadMutedTemporarily && config.micMode === 'vad'
          ? 'off'
          : config.micMode
  };
  await turnManager.applyConfig(effectiveMicCfg);
  screenWatcher.configure(config);
  syncMicUi();

  if (!isInitial && config.visionMode === 'ondemand' && screenWatcher.active) {
    screenWatcher.stop({ silent: true });
  }
}

api.onConfigUpdated((nextCfg) => {
  applyRuntimeConfig(nextCfg, false);
});

api.onCursorPosition(({ x, y }) => {
  stage.setLookAtTarget(x, y);
});

// Boot
async function init() {
  const initialCfg = await api.getConfig();
  await applyRuntimeConfig(initialCfg, true);
  await turnManager.sendText('', { isGreeting: true });
}

init();
