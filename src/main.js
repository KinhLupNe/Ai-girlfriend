import './style.css';
import { VrmStage } from './vrmStage.js';
import { createMotionDirector } from './motionDirector.js';
import { TurnManager, TURN_STATES } from './voice/turnManager.js';
import { LiveAudioClient } from './voice/liveAudioClient.js';
import { AudioQueue } from './voice/audioQueue.js';
import { SentenceChunker } from './voice/sentenceChunker.js';
import { isLiveHybridVoice as isHybridMode, liveVoiceNotice } from './voice/liveVoiceMode.js';
import { ScreenWatcher } from './vision/screenWatcher.js';
import { IdleLoop } from './proactive/idleLoop.js';
import { TinRevealer } from './chat/tinPacing.js';
import { showsOnHud } from './hud/hudPolicy.js';
import { createLiveScreenGate, decideTypedScreen } from './vision/screenAttachPolicy.js';
import { shouldDropForBargeIn, duplexNotice, DUPLEX_TYPED_BLOCKED, voiceModeFor } from './voice/duplexUi.js';
import { isMicOff } from './voice/micState.js';
import { ScreenStreamer } from './vision/screenStream.js';

const api = window.yuiismAPI;

const appEl = document.getElementById('app');
const canvas = document.getElementById('vrm-canvas');
const stage = new VrmStage(canvas);

// Top bar & menu DOM
const topBar = document.getElementById('top-bar');
const dragHandle = document.getElementById('drag-handle');
const btnLiveMode = document.getElementById('btn-live-mode');
// 2.3h: nút DUPLEX riêng (Live Duplex, song công).
const btnDuplexMode = document.getElementById('btn-duplex-mode');
const btnGameWatch = document.getElementById('btn-game-watch');
const btnTts = document.getElementById('btn-tts');
const iconTtsOn = document.getElementById('icon-tts-on');
const iconTtsOff = document.getElementById('icon-tts-off');
const btnFadeHover = document.getElementById('btn-fade-hover');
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
// Thu gọn thanh công cụ (anh muốn 18/12/2026): chỉ còn ô mở lại và nút mic.
const btnCollapseBars = document.getElementById('btn-collapse-bars');
const btnExpandBars = document.getElementById('btn-expand-bars');
const btnAttachScreen = document.getElementById('btn-attach-screen');
const btnToggleDrawer = document.getElementById('btn-toggle-drawer');
const chatInput = document.getElementById('chat-input');
// 2.3k: hẹn tắt dáng lắng nghe (Live, và lúc anh gõ chat).
let liveListenTimer = null;
let typingListenTimer = null;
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
// Con mắt (2.3g, 18/12/2026): bật thì Lym tự quyết câu nào nói về thứ trên màn
// hình mới xem (Decision 1), cả chế độ thường lẫn Live, tới khi anh bấm tắt.
let eyeOn = false;
const screenDecisionOn = () => config?.screenDecisionEnabled !== false;
const liveScreenGate = createLiveScreenGate({ selfDecide: screenDecisionOn });
// Ảnh chụp sẵn lúc anh bắt đầu nói (Live, mắt bật): gửi nếu Decision nói có.
let livePrefetch = null;
let vadMutedTemporarily = true;
let isChatWindowOpen = false;
let isLiveModeActive = false;
let isLiveConnecting = false;
// 2.3h: phiên đang bật là Live thường hay Live Duplex. isLiveModeActive đúng cho cả hai.
let liveKind = 'live';
const duplexDropped = new Set();
// Đoạn lời của anh đã liếc màn hình rồi (mỗi đoạn một lần).
const duplexGlanced = new Set();
// Duplex đọc bằng Fish/MiniMax: anh chen thật thì xoá hàng câu; chữ Lym tới cộng dồn nên
// nhớ chỗ đã tới để không đọc lại từ đầu.
let liveTextFloor = '';
// Sửa lag 18/12: luồng màn hình Duplex cắt khung ở đây (không chặn tiến trình chính),
// chỉ gửi khi màn hình đổi.
const duplexScreen = new ScreenStreamer({
  onFrame: (b64) => api.duplexFrame?.(b64),
  onError: (msg) => api.recordError?.({ module: 'vision', message: `Duplex màn hình: ${msg}` })
});

// Con mắt + Duplex: mở/tắt luồng video màn hình theo lời tiến trình chính (có khách thì không).
async function syncDuplexScreen() {
  const want = isLiveModeActive && liveKind === 'duplex' && eyeOn;
  if (!want) {
    duplexScreen.stop();
    await api.duplexScreen?.(false);
    return;
  }
  const res = await api.duplexScreen?.(true);
  if (!res?.allowed || !isLiveModeActive || liveKind !== 'duplex' || !eyeOn) {
    duplexScreen.stop();
    return;
  }
  const ok = await duplexScreen.start({ sourceId: res.sourceId || '', frameMs: res.frameMs || 1000 });
  if (!ok) {
    showBubble('Em không mở được luồng màn hình, anh thử chọn lại màn hình trong Cài đặt nhé.', 'Live Duplex');
    scheduleBubbleFade(5000);
  }
}
// Rà soát 2.3h: mỗi lần bật/tắt đổi số; lần bật cũ thấy số lệch thì tự dọn và thôi.
let liveSeq = 0;
let liveMicMuted = false;
let liveVadSpeaking = false;
let liveTurnSeq = 0;
let activeLiveTurnId = '';
let liveChunker = null;
let lastLiveTranscriptText = '';

function animateMicButton(level) {
  const clamped = Math.max(0, Math.min(1, level));
  btnMic.style.setProperty('--mic-level', clamped.toFixed(3));
  if (
    (isLiveModeActive && !liveMicMuted) ||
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
    syncMicUi();
  }
});

api.onChatWindowState(({ open }) => {
  isChatWindowOpen = Boolean(open);
  btnToggleDrawer.classList.toggle('drawer-open', isChatWindowOpen);
  if (isChatWindowOpen) {
    speechBubble.classList.add('hidden');
    syncMicUi();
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

// Her reply in the bubble: 1–3 messages, one per line, revealed one after
// another like the chat window (bổ sung 3).
let bubbleReveal = null;
function showReplyBubble(text, badgeText, turnId, voicePaced = false) {
  if (!bubbleReveal || bubbleReveal.turnId !== turnId) {
    bubbleReveal?.revealer.dispose();
    const entry = { turnId, badge: badgeText };
    entry.revealer = new TinRevealer({ onRender: (tins) => showBubble(tins.join('\n'), entry.badge) });
    // Voice on: each message shows as she starts saying it.
    entry.revealer.setVoicePaced(voicePaced);
    bubbleReveal = entry;
  }
  bubbleReveal.badge = badgeText;
  bubbleReveal.revealer.update(text);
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
// 2.3k: Lym tự dùng động tác .vrma (đứng chờ đổi dáng, phản ứng ngắn, biểu diễn khi anh bảo).
const motionDirector = createMotionDirector({
  api,
  stage,
  getConfig: () => config,
  isBusy: () => isLiveModeActive || turnManager.state !== TURN_STATES.IDLE
});

const turnManager = new TurnManager({
  api,
  stage,
  onStateChange: (state, meta = {}) => {
    // 2.3k (anh chốt 18/12): anh đang nói thì Lym dừng động tác, nhìn anh, nghiêng đầu lắng nghe.
    const heard = state === TURN_STATES.LISTENING || state === TURN_STATES.TRANSCRIBING;
    if (heard) motionDirector.onUserSpeaking();
    stage.setListening(heard);
    const busy = state === TURN_STATES.THINKING || state === TURN_STATES.SPEAKING;
    btnStopTurn.classList.toggle('hidden', !busy);
    btnMic.classList.toggle('listening', state === TURN_STATES.LISTENING);

    api.pushChatLive({ type: 'state', state });

    const charName = config.characterName || 'Lym';
    const isVoiceTurn =
      state === TURN_STATES.LISTENING ||
      state === TURN_STATES.TRANSCRIBING ||
      showsOnHud(meta.source);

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
    motionDirector.noteActivity();
    api.pushChatLive({ type: 'user', text, meta });
    if (showsOnHud(meta.source)) {
      api.pushHudEvent({ type: 'user', text });
    }
  },
  onBubbleUpdate: (text, badge, meta = {}) => {
    const charName = config.characterName || 'Lym';
    const isVoiceTurn = showsOnHud(turnManager.activeSource);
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
    // Voice on: the chat window and the bubble wait for the voice to reach each message.
    const voicePaced = config.ttsEnabled !== false;
    api.pushChatLive({ type: 'stream', text, meta: { ...meta, voicePaced } });
    showReplyBubble(text, badge, meta.turnId ?? 'proactive', voicePaced);
  },
  onAssistantFinal: (text, emotion, meta = {}) => {
    if (!meta.isProactive) {
      motionDirector
        .onTurn({
          emotion,
          situationIds: meta.situationIds,
          perform: meta.perform,
          userText: meta.userText,
          isGreeting: meta.isGreeting,
          isFarewell: meta.isFarewell
        })
        .catch(() => {});
    }
    if (showsOnHud(turnManager.activeSource)) {
      api.pushHudEvent({ type: 'reply', text });
    }
    api.pushChatLive({
      type: 'final',
      text,
      meta: { turnId: meta.turnId, emotion }
    });
  },
  onTinStart: (turnId, index) => {
    api.pushChatLive({ type: 'tins', turnId, shown: index + 1 });
    if (bubbleReveal && bubbleReveal.turnId === turnId) bubbleReveal.revealer.allow(index + 1);
  },
  // 2.3f: he spoke over her: the chat and the bubble keep only what she said.
  onReplyCut: (turnId, keep) => {
    api.pushChatLive({ type: 'cut', turnId, keep });
    if (bubbleReveal && bubbleReveal.turnId === turnId) {
      bubbleReveal.revealer.cut(keep);
      if (keep === 0) speechBubble.classList.add('hidden');
    }
  },
  onBubbleFade: (ms) => {
    scheduleBubbleFade(ms);
    if (showsOnHud(turnManager.activeSource)) {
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

function isLiveHybridVoice() {
  // Live theo "Giọng phát ra khi bật Live Mode", Duplex theo "Giọng phát ra khi bật Duplex".
  return isHybridMode(voiceModeFor(liveKind, config));
}

const liveTtsQueue = new AudioQueue({
  api,
  stage,
  onSpeakingChange: (speaking) => {
    if (!isLiveModeActive) return;
    btnStopTurn.classList.toggle('hidden', !speaking);
    api.pushChatLive({
      type: 'state',
      state: speaking ? TURN_STATES.SPEAKING : TURN_STATES.LISTENING
    });
  }
});

function resetLiveTtsTurn() {
  liveChunker = null;
  lastLiveTranscriptText = '';
  activeLiveTurnId = '';
}

function stopLiveOutputPlayback() {
  liveAudioClient.interruptPlayback();
  liveTtsQueue.stopAndClear();
  resetLiveTtsTurn();
}

const liveAudioClient = new LiveAudioClient({
  api,
  stage,
  onSpeakingChange: (speaking) => {
    if (!isLiveModeActive || isLiveHybridVoice()) return;
    btnStopTurn.classList.toggle('hidden', !speaking);
    api.pushChatLive({
      type: 'state',
      state: speaking ? TURN_STATES.SPEAKING : TURN_STATES.LISTENING
    });
  },
  onMicVolume: (lvl) => {
    if (isLiveModeActive && !liveMicMuted) {
      animateMicButton(lvl);
    }
  },
  onVadStateChange: (speaking) => {
    liveVadSpeaking = Boolean(speaking);
    if (isLiveModeActive) {
      syncMicUi();
      // 2.3h: Duplex có luồng màn hình riêng; 2.3g: Live mắt bật thì chụp sẵn chờ Decision.
      if (liveKind === 'live' && speaking && liveScreenGate.onSpeechStart({ eyeOn })) sendLiveScreenFrame();
      else if (liveKind === 'live' && speaking && liveScreenGate.wantsPrefetch({ eyeOn })) prefetchLiveScreen();
    }
  },
  onError: (msg) => {
    showBubble(`Lỗi Live Micro: ${msg}`, 'Live');
    scheduleBubbleFade(5000);
  }
});

function syncLiveButtonUi() {
  if (btnDuplexMode) {
    const on = liveKind === 'duplex';
    btnDuplexMode.classList.toggle('live-active', on && isLiveModeActive);
    btnDuplexMode.classList.toggle('live-connecting', on && isLiveConnecting);
    btnDuplexMode.title = on && isLiveConnecting
      ? 'Đang kết nối Live Duplex...'
      : on && isLiveModeActive
        ? 'Đang bật Live Duplex — bấm để tắt'
        : 'Bật Live Duplex: em vừa nghe, vừa xem, vừa nói (gói miễn phí 5 phiên/ngày)';
  }
  if (!btnLiveMode) return;
  const liveOn = liveKind === 'live';
  btnLiveMode.classList.toggle('live-active', liveOn && isLiveModeActive);
  btnLiveMode.classList.toggle('live-connecting', liveOn && isLiveConnecting);
  btnLiveMode.title = liveOn && isLiveConnecting
    ? 'Đang kết nối Gemini 3.8 Live...'
    : liveOn && isLiveModeActive
      ? 'Đang bật Gemini 3.8 Live — bấm để quay về Standard Mode'
      : 'Bật chế độ Live Mode (Gemini 3.8 Live thời gian thực)';
}

// 2.3g: chụp sẵn khi anh bắt đầu nói, để lúc Decision nói có thì gửi ngay.
async function prefetchLiveScreen() {
  if (!isLiveModeActive || !api.captureScreenOnce) return;
  const seq = liveScreenGate.seq();
  try {
    const shot = await api.captureScreenOnce(config.visionSourceId || '');
    if (shot?.ok && shot.base64) livePrefetch = { seq, at: Date.now(), shot };
  } catch {
    livePrefetch = null;
  }
}

function takePrefetch() {
  const p = livePrefetch;
  livePrefetch = null;
  if (p && p.seq === liveScreenGate.seq() && Date.now() - p.at < 8000) return p.shot;
  return null;
}

// Chụp một ảnh màn hình gửi vào phiên Live (Lym thấy nó cùng câu anh đang nói).
async function sendLiveScreenFrame() {
  if (!isLiveModeActive || !api.captureScreenOnce || !api.liveSendVideo) return false;
  try {
    const shot = takePrefetch() || (await api.captureScreenOnce(config.visionSourceId || ''));
    if (shot?.ok && shot.base64 && isLiveModeActive) {
      await api.liveSendVideo(shot.base64);
      return true;
    }
  } catch (err) {
    api.recordError?.({ module: 'vision', message: err?.message || 'Live screen frame failed' });
  }
  return false;
}

// 2.3g (rà soát): câu gõ trong Live phải chờ Decision, nên xếp hàng để đi đúng thứ tự.
let liveTypedQueue = Promise.resolve();

function sendToLiveSession(text, attachScreen = false) {
  // 2.3h: Duplex không nhận chữ gõ (Google không nhận chữ giữa phiên song công).
  if (liveKind === 'duplex') {
    showBubble(DUPLEX_TYPED_BLOCKED, 'Live Duplex');
    scheduleBubbleFade(5000);
    return Promise.resolve();
  }
  const job = liveTypedQueue.then(() => sendToLiveSessionNow(text, attachScreen));
  liveTypedQueue = job.catch(() => {});
  return job;
}

async function sendToLiveSessionNow(text, attachScreen = false) {
  const promptText = String(text || '').trim() || 'Nhìn màn hình giúp anh xem sao.';
  // 2.3g: mắt bật thì hỏi Decision (tối đa 1,2 giây) trước khi gửi câu.
  const withScreen = await decideTypedScreen({
    eyeOn,
    text: promptText,
    attachScreen,
    decisionEnabled: screenDecisionOn(),
    decide: (t) => api.decideScreen?.(t)
  });
  // Live tắt trong lúc chờ: gửi câu này qua chế độ thường, không để mất.
  if (!isLiveModeActive) {
    await turnManager.sendText(promptText, { attachScreen: withScreen, inputSource: 'typed' });
    return;
  }
  api.pushChatLive({ type: 'user', text: promptText, meta: { attachScreen: withScreen } });
  // Chữ ghi lại của câu gõ này không quyết lại (không tốn thêm lượt Decision).
  liveScreenGate.noteDecided();
  if (withScreen) {
    liveScreenGate.noteSent();
    await sendLiveScreenFrame();
  }
  const res = await api.liveSendText(promptText);
  if (!res?.ok && res?.error) {
    showBubble(`Lỗi Live Mode: ${res.error}`, 'Live');
    scheduleBubbleFade(5000);
  }
}

async function enterLiveMode(kind = 'live') {
  if (isLiveConnecting) return;
  // Chỉ một phiên một lúc: đang bật cái kia thì tắt trước.
  if (isLiveModeActive) {
    if (liveKind === kind) return;
    await exitLiveMode('');
  }
  const duplex = kind === 'duplex';
  if (typeof (duplex ? api.duplexConnect : api.liveConnect) !== 'function') {
    showBubble('Cần đóng và mở lại app Yuiism để nạp backend Live Mode mới.', 'Live');
    scheduleBubbleFade(6000);
    return;
  }
  liveKind = duplex ? 'duplex' : 'live';
  isLiveConnecting = true;
  const my = ++liveSeq;
  const stale = () => my !== liveSeq;
  const dropSession = () => (duplex ? api.duplexDisconnect?.() : api.liveDisconnect())?.catch?.(() => {});
  syncLiveButtonUi();

  turnManager.interruptCurrentTurn('live_switch');
  await turnManager.applyConfig({ ...config, micMode: 'off' });
  if (stale()) return;

  let res;
  try {
    res = await (duplex ? api.duplexConnect() : api.liveConnect());
  } catch (err) {
    res = { ok: false, error: err?.message || 'Không kết nối được Gemini 3.8 Live.' };
  }
  // Anh bấm tắt trong lúc đang nối: dọn phiên vừa mở (nếu có) rồi thôi.
  if (stale() || res?.cancelled) {
    if (res?.ok) dropSession();
    return;
  }
  if (!res?.ok) {
    isLiveConnecting = false;
    isLiveModeActive = false;
    syncLiveButtonUi();
    liveKind = 'live';
    await applyRuntimeConfig(config, false);
    showBubble(res?.error || 'Không kết nối được Gemini 3.8 Live.', 'Live');
    scheduleBubbleFade(7000);
    return;
  }

  liveMicMuted = false;
  liveVadSpeaking = false;
  resetLiveTtsTurn();
  liveTtsQueue.setTtsEnabled(config.ttsEnabled !== false);
  liveTtsQueue.setProviderOverride(isLiveHybridVoice() ? voiceModeFor(liveKind, config) : '');
  // Duplex: mic gửi mọi khung qua kênh riêng (không cổng VAD), hàng chờ phát nông.
  liveAudioClient.setPlaybackMode(duplex ? 'duplex' : 'live');
  duplexDropped.clear();
  duplexGlanced.clear();
  await liveAudioClient.startMic(
    config.micDeviceId || '',
    duplex
      ? { vadGateEnabled: false, sendAudio: (b64) => api.duplexSendAudio(b64) }
      : {
          vadGateEnabled: config.liveVadGateEnabled !== false,
          vadSensitivity: config.vadSensitivity ?? 0.55,
          vadSilenceMs: config.vadSilenceMs ?? 750
        }
  );
  if (stale()) {
    liveAudioClient.destroy();
    dropSession();
    return;
  }
  // Duplex dễ đứt (hết lượt): lỗi tới trong lúc mở mic thì giao diện chưa nghe thấy.
  if (duplex) {
    const st = await api.duplexStatus?.().catch?.(() => null);
    if (stale()) return;
    if (st && st.status !== 'connected') {
      isLiveModeActive = true;
      await exitLiveMode('Live Duplex vừa mất kết nối, anh bấm lại thử nhé.');
      return;
    }
  }
  isLiveConnecting = false;
  isLiveModeActive = true;
  syncLiveButtonUi();
  syncMicUi();
  if (duplex) {
    syncDuplexScreen();
    showBubble(duplexNotice(eyeOn), 'Live Duplex');
  } else {
    showBubble(liveVoiceNotice(config.liveOutputVoiceMode), 'Live Mode');
  }
  scheduleBubbleFade(4500);
}

async function exitLiveMode(notice = 'Đã quay lại chế độ Standard bình thường.') {
  liveSeq += 1;
  const my = liveSeq;
  isLiveModeActive = false;
  isLiveConnecting = false;
  liveMicMuted = false;
  liveVadSpeaking = false;
  stopLiveOutputPlayback();
  liveAudioClient.destroy();
  liveAudioClient.setPlaybackMode('live');
  duplexScreen.stop();
  const wasDuplex = liveKind === 'duplex';
  try {
    // liveKind giữ nguyên trong lúc ngắt để lượt cuối (turn_complete) vẫn lên khung chat.
    await (wasDuplex ? api.duplexDisconnect?.() : api.liveDisconnect());
  } catch {
    // đã ngắt hoặc chưa nối
  }
  if (my === liveSeq) liveKind = 'live';
  btnStopTurn.classList.add('hidden');
  syncLiveButtonUi();
  await applyRuntimeConfig(config, false);
  if (notice) {
    showBubble(notice, 'Standard');
    scheduleBubbleFade(3500);
  }
}

btnLiveMode?.addEventListener('click', () => {
  if ((isLiveModeActive || isLiveConnecting) && liveKind === 'live') {
    exitLiveMode();
  } else {
    enterLiveMode('live');
  }
});

btnDuplexMode?.addEventListener('click', () => {
  if ((isLiveModeActive || isLiveConnecting) && liveKind === 'duplex') {
    exitLiveMode();
  } else {
    enterLiveMode('duplex');
  }
});

// Sự kiện của Live và Duplex đi cùng một đường; chỉ nhận của phiên đang bật.
api.onLiveEvent?.((evt = {}) => {
  if (liveKind === 'live') handleLiveEvent(evt);
});
api.onDuplexEvent?.((evt = {}) => {
  if (liveKind === 'duplex') handleLiveEvent(evt);
});

function handleLiveEvent(evt = {}) {
  if (!evt || typeof evt !== 'object') return;
  // 2.3h: anh chen thật (từ 3 từ) lúc Lym đang phát: bỏ phần tiếng còn chờ.
  if (evt.type === 'duplex_user_words') {
    // Anh vừa mở miệng: liếc màn hình ngay để Lym trả lời đúng cái anh đang nhìn.
    if (eyeOn && duplexScreen.active && !duplexGlanced.has(evt.id)) {
      duplexGlanced.add(evt.id);
      duplexScreen.glance();
    }
    const playing = liveAudioClient.isSpeaking || liveTtsQueue.isPlaying;
    if (shouldDropForBargeIn({ playing, words: evt.words, id: evt.id, dropped: duplexDropped })) {
      liveAudioClient.dropPending();
      if (isLiveHybridVoice()) {
        // Fish/MiniMax: Google không báo "bị cắt", nên app tự dừng câu đang đọc và xoá hàng.
        liveTextFloor = lastLiveTranscriptText;
        liveTtsQueue.stopAndClear();
        liveChunker = null;
        activeLiveTurnId = '';
      }
    }
    return;
  }
  if (evt.type === 'audio' && evt.base64) {
    if (isLiveModeActive && config.ttsEnabled !== false && !isLiveHybridVoice()) {
      liveAudioClient.enqueuePcm24k(evt.base64);
    }
    return;
  }
  if (evt.type === 'interrupted') {
    stopLiveOutputPlayback();
    liveScreenGate.onTurnEnd();
    return;
  }
  if (evt.type === 'user_turn') {
    liveScreenGate.onTurnEnd();
    return;
  }
  if (evt.type === 'input_transcript' && evt.text) {
    // Live: anh đang nói thì Lym dừng động tác và lắng nghe.
    motionDirector.onUserSpeaking();
    stage.setListening(true);
    clearTimeout(liveListenTimer);
    liveListenTimer = setTimeout(() => stage.setListening(false), 1500);
    api.pushHudEvent({ type: 'user', text: evt.text });
    // Mắt bật, hoặc anh bảo "nhìn màn hình", "em nhìn đây"…: gửi ảnh cho câu này.
    // 2.3h: Duplex có luồng màn hình riêng, chỉ Live gửi ảnh theo câu.
    if (isLiveModeActive && liveKind === 'live' && liveScreenGate.onTranscript(evt.text, { eyeOn })) sendLiveScreenFrame();
    else if (isLiveModeActive && liveKind === 'live' && liveScreenGate.shouldAsk(evt.text, { eyeOn }) && api.decideScreen) {
      // 2.3g: mắt bật, đủ 4 từ: hỏi Decision (nói không thì hỏi lại một lần khi câu dài thêm).
      const seq = liveScreenGate.seq();
      api
        .decideScreen(evt.text)
        .then((r) => {
          if (isLiveModeActive && liveScreenGate.onDecision(r, seq)) sendLiveScreenFrame();
        })
        .catch(() => liveScreenGate.onDecision(null, seq));
    }
    return;
  }
  if (evt.type === 'output_transcript' && evt.text) {
    const badge = `${config.badgePrefix || 'Gatebox'} · ${liveKind === 'duplex' ? 'Duplex' : 'Live'}`;
    api.pushHudEvent({ type: 'reply', text: evt.text });
    api.pushChatLive({
      type: 'stream',
      text: evt.text,
      meta: { emotion: 'neutral', turnId: 'live' }
    });
    showBubble(evt.text, badge);

    if (isLiveModeActive && isLiveHybridVoice() && config.ttsEnabled !== false) {
      if (!liveChunker) {
        activeLiveTurnId = `live-${++liveTurnSeq}`;
        // Sau khi anh chen (Duplex): chỉ đọc phần chữ mới, không đọc lại từ đầu lượt.
        lastLiveTranscriptText =
          liveTextFloor && String(evt.text || '').startsWith(liveTextFloor) ? liveTextFloor : '';
        liveTtsQueue.startTurn(activeLiveTurnId);
        const turnRef = activeLiveTurnId;
        liveChunker = new SentenceChunker({
          onSentence: (sentence) => {
            liveTtsQueue.enqueue(turnRef, sentence, config.personality || 'neutral');
          }
        });
      }
      const nextText = String(evt.text || '');
      let delta = '';
      if (nextText.startsWith(lastLiveTranscriptText)) {
        delta = nextText.slice(lastLiveTranscriptText.length);
      } else if (nextText.length > lastLiveTranscriptText.length) {
        let k = 0;
        const limit = Math.min(nextText.length, lastLiveTranscriptText.length);
        while (k < limit && nextText[k] === lastLiveTranscriptText[k]) k += 1;
        delta = nextText.slice(k);
      }
      lastLiveTranscriptText = nextText;
      if (delta) {
        liveChunker.push(delta);
      }
    }
    return;
  }
  if (evt.type === 'tool') {
    if (evt.phase === 'start') {
      showBubble(`${evt.label || evt.toolName}...`, 'Live · tool');
    }
    return;
  }
  if (evt.type === 'turn_complete') {
    liveTextFloor = '';
    if (liveChunker) {
      const doneTurnId = activeLiveTurnId;
      liveChunker.finish();
      liveTtsQueue.markStreamDone(doneTurnId);
      resetLiveTtsTurn();
    }
    if (evt.userText) {
      api.pushChatLive({ type: 'user', text: evt.userText, meta: { source: 'live' } });
    }
    if (evt.assistantText) {
      api.pushChatLive({
        type: 'final',
        text: evt.assistantText,
        meta: { turnId: 'live', emotion: 'neutral' }
      });
    }
    scheduleBubbleFade(6000);
    return;
  }
  if (evt.type === 'status') {
    if (evt.status === 'reconnecting') {
      isLiveConnecting = true;
      syncLiveButtonUi();
      showBubble('Đang nối lại phiên Gemini Live...', 'Live');
    } else if (evt.status === 'connected' && isLiveModeActive) {
      // Chỉ khi nối lại; lần nối đầu do enterLiveMode tự xử lý.
      isLiveConnecting = false;
      syncLiveButtonUi();
    } else if (evt.status === 'error' && isLiveModeActive && liveKind === 'duplex') {
      // Phiên Duplex lỗi thì đã đóng: tắt hẳn, báo lời dễ hiểu (vd. hết 5 phiên/ngày).
      exitLiveMode(evt.error || 'Live Duplex mất kết nối.');
    } else if (evt.status === 'error' && isLiveModeActive) {
      showBubble(`Lỗi Live Mode: ${evt.error || 'Mất kết nối'}`, 'Live');
      scheduleBubbleFade(6000);
    } else if (evt.status === 'disconnected' && isLiveModeActive) {
      exitLiveMode(evt.reason ? `Live đã ngắt (${evt.reason}), quay về Standard.` : '');
    }
  }
}

api.onChatExternalSend(async (payload = {}) => {
  // 2.2L: Live saw him hand Lym to someone; main ended Live and sends the line back here.
  if (payload.fromLive && (isLiveModeActive || isLiveConnecting)) {
    await exitLiveMode('');
  }
  if (isLiveModeActive) {
    sendToLiveSession(payload.text || '', Boolean(payload.attachScreen));
    return;
  }
  // The chat window is a keyboard; only main's Live hand-over is a spoken line.
  turnManager.sendText(payload.text || '', {
    attachScreen: Boolean(payload.attachScreen),
    inputSource: payload.inputSource === 'voice' ? 'voice' : 'typed'
  });
});

api.onChatExternalInterrupt(() => {
  if (isLiveModeActive) {
    stopLiveOutputPlayback();
    scheduleBubbleFade(3000);
    return;
  }
  turnManager.interruptCurrentTurn('manual');
  scheduleBubbleFade(3000);
});

const screenWatcher = new ScreenWatcher({
  api,
  turnManager,
  onStatusChange: (watching) => {
    btnGameWatch.classList.toggle('watch-active', watching);
    // 2.3i: nút Xem game nằm trong menu, nên nút menu sáng lên để anh biết đang xem.
    btnMenu.classList.toggle('watch-active', watching);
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
  if (!text) return;
  chatInput.value = '';
  if (isLiveModeActive) {
    await sendToLiveSession(text);
    return;
  }
  await turnManager.sendText(text, { inputSource: 'typed' });
}

btnSend.addEventListener('click', sendUserMessage);
// 2.3k: anh đang gõ chat thì Lym cũng dừng động tác và lắng nghe (tắt sau 2,5 giây không gõ).
chatInput.addEventListener('input', () => {
  if (!chatInput.value.trim()) return;
  motionDirector.onUserSpeaking();
  stage.setListening(true);
  clearTimeout(typingListenTimer);
  typingListenTimer = setTimeout(() => stage.setListening(false), 2500);
});

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendUserMessage();
  }
});

btnStopTurn.addEventListener('click', () => {
  if (isLiveModeActive) {
    stopLiveOutputPlayback();
    scheduleBubbleFade(3000);
    return;
  }
  turnManager.interruptCurrentTurn('manual');
  scheduleBubbleFade(3000);
});

function syncEyeUi() {
  btnAttachScreen.classList.toggle('screen-attached', eyeOn);
  btnAttachScreen.title = eyeOn
    ? 'Đang bật: anh nói về thứ trên màn hình là em tự nhìn, tâm sự thì em không nhìn. Bấm để tắt'
    : 'Bật để em tự nhìn khi anh nói về thứ trên màn hình (tắt thì anh bảo "nhìn màn hình" em mới xem)';
}

btnAttachScreen.addEventListener('click', () => {
  eyeOn = !eyeOn;
  turnManager.setAlwaysAttachScreen(eyeOn);
  syncEyeUi();
  // 2.3h: đang Duplex thì con mắt bật/tắt luồng hình liên tục.
  if (isLiveModeActive && liveKind === 'duplex') syncDuplexScreen();
  showBubble(
    eyeOn
      ? 'Bật mắt rồi nha. Anh nói về cái gì trên màn hình là em nhìn cùng anh.'
      : 'Tắt xem màn hình rồi. Cần thì anh bảo "em nhìn màn hình" nhé.',
    `${config.badgePrefix || 'Gatebox'} · màn hình`
  );
  scheduleBubbleFade(3000);
});
syncEyeUi();

// Game / Screen Watch Toggle
btnGameWatch.addEventListener('click', () => {
  toggleMenu(false);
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
    // 2.3f: the turn ends here and keeps every message (nothing is cut).
    turnManager.config = { ...turnManager.config, ttsEnabled: false };
    turnManager.stopVoice();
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
      turnManager.sendText(transcript, { inputSource: 'voice' });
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
  // Mic tắt: gạch chéo đỏ trên nút mic.
  btnMic.classList.toggle(
    'mic-off',
    isMicOff({
      live: isLiveModeActive,
      liveMuted: liveMicMuted,
      micMode: config.micMode,
      vadMuted: vadMutedTemporarily,
      sttProvider: config.sttProvider
    })
  );
  if (isLiveModeActive) {
    const liveActive = !liveMicMuted;
    const gateOpen = liveKind === 'duplex' || config.liveVadGateEnabled === false || liveVadSpeaking;
    btnMic.classList.toggle('vad-ready', liveActive);
    btnMic.classList.toggle('listening', liveActive && gateOpen);
    btnMic.title = liveMicMuted
      ? 'Mic Live đang tắt — bấm để bật lại'
      : liveKind === 'duplex'
        ? 'Live Duplex đang nghe liên tục — bấm để tắt tiếng mic'
        : config.liveVadGateEnabled !== false
        ? 'Live Mode (Silero VAD bảo vệ) — chỉ gửi khi anh nói'
        : 'Gemini 3.8 Live đang nghe trực tiếp — bấm để tắt tiếng mic';
    api.pushChatLive({
      type: 'mic',
      active: liveActive,
      micMode: 'live',
      muted: liveMicMuted
    });
    return;
  }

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

  api.pushChatLive({
    type: 'mic',
    active: isVadActive || webListening,
    micMode: config.micMode || 'vad',
    muted: vadMutedTemporarily
  });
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

async function toggleMicFromUi() {
  if (isLiveModeActive) {
    liveMicMuted = !liveMicMuted;
    liveAudioClient.setMuted(liveMicMuted);
    // Duplex: mic tắt thì tiến trình chính gửi tiếng câm ngay (phiên không đứng).
    if (liveKind === 'duplex') api.duplexMic?.(!liveMicMuted);
    syncMicUi();
    return;
  }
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
    syncMicUi();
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
}

btnMic.addEventListener('click', toggleMicFromUi);
api.onChatExternalToggleMic?.(() => {
  toggleMicFromUi();
});
api.onGlobalMicHotkey?.(async () => {
  await toggleMicFromUi();
  if (config.micMode === 'vad') {
    api.pushHudEvent({
      type: 'toast',
      text: vadMutedTemporarily ? '🔇 Đã tắt micro' : '🎤 Đã bật micro'
    });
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
    applyBarsCollapsed(config.barsCollapsed === true);
    if (saveOnExit) {
      config.modelTransform = stage.getTransform();
      await api.saveConfig(config);
    }
    setIgnoreMouse(true);
  }
}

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

// Đặt lại là lưu ngay (trước đây phải bấm thêm Xong, thoát cách khác thì mất).
async function resetModelTransform() {
  const t = stage.resetTransform();
  syncTransformSliders(t);
  config.modelTransform = t;
  await api.saveConfig(config);
}

btnTransformReset.addEventListener('click', () => {
  resetModelTransform().catch(() => {});
});

// Cài đặt → Cửa sổ và hiển thị → "Đặt lại vị trí nhân vật".
api.onModelResetTransform?.(() => {
  resetModelTransform().catch(() => {});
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
  menuPin.classList.toggle('on', Boolean(config.alwaysOnTop));
});

menuLookCursor.addEventListener('click', async () => {
  config.lookAtCursor = config.lookAtCursor === false;
  stage.setLookAtEnabled(config.lookAtCursor);
  lookCursorStatus.textContent = config.lookAtCursor ? 'Bật' : 'Tắt';
  menuLookCursor.classList.toggle('on', config.lookAtCursor);
  await api.saveConfig(config);
});

function applyBarsCollapsed(on) {
  appEl.classList.toggle('bars-collapsed', Boolean(on));
  btnExpandBars?.classList.toggle('hidden', !on);
  // Thu gọn thì nút mic luôn hiện, kể cả khi khung chat đang ẩn.
  chatBar.classList.toggle('hidden', !on && config.chatVisible === false);
}

btnCollapseBars?.addEventListener('click', async () => {
  toggleMenu(false);
  config.barsCollapsed = true;
  applyBarsCollapsed(true);
  await api.saveConfig(config);
});

btnExpandBars?.addEventListener('click', async () => {
  config.barsCollapsed = false;
  applyBarsCollapsed(false);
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
    menuModelName.title = `Model: ${baseName || 'VRM'}`;
  } catch (err) {
    showBubble(`Không nạp được file VRM: ${err.message}`, 'lỗi');
    scheduleBubbleFade(8000);
  }
}

async function applyRuntimeConfig(nextCfg, isInitial = false) {
  const prevCharId = config?.activeCharacterId;
  config = nextCfg || {};
  if (!isInitial && config.activeCharacterId && prevCharId && config.activeCharacterId !== prevCharId) {
    clearTimeout(bubbleHideTimer);
    speechBubble.classList.add('hidden');
  }
  syncTtsUi();
  syncFadeOnHoverUi();
  pinStatus.textContent = config.alwaysOnTop ? 'Bật' : 'Tắt';
  menuPin.classList.toggle('on', Boolean(config.alwaysOnTop));
  const lookEnabled = config.lookAtCursor !== false;
  stage.setLookAtEnabled(lookEnabled);
  lookCursorStatus.textContent = lookEnabled ? 'Bật' : 'Tắt';
  menuLookCursor.classList.toggle('on', lookEnabled);
  menuModelName.textContent = config.characterName || 'Lym';
  if (!isTransformMode) {
    chatBar.classList.toggle('hidden', config.chatVisible === false);
    applyBarsCollapsed(config.barsCollapsed === true);
  }
  bubbleName.textContent = config.characterName || 'Lym';
  chatInput.placeholder = `Nói gì đó với ${config.characterName || 'Lym'} đi... (Enter để gửi)`;

  if (config.defaultVrmPath && config.defaultVrmPath !== loadedVrmPath) {
    await loadModelFromPath(config.defaultVrmPath, false);
  }

  const effectiveMicCfg = {
    ...config,
    micMode:
      isLiveModeActive || isLiveConnecting || config.sttProvider === 'webspeech'
        ? 'off'
        : vadMutedTemporarily && config.micMode === 'vad'
          ? 'off'
          : config.micMode
  };
  await turnManager.applyConfig(effectiveMicCfg);
  liveTtsQueue.setTtsEnabled(config.ttsEnabled !== false);
  liveTtsQueue.setProviderOverride(isLiveHybridVoice() ? voiceModeFor(liveKind, config) : '');
  screenWatcher.configure(config);
  syncMicUi();
  syncLiveButtonUi();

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

api.onMoodUpdated?.((mood) => {
  stage.setMoodBaseline(mood);
});

api.onVrmToolAction?.((action = {}) => {
  if (action.emotion) {
    stage.setEmotion(action.emotion, Number(action.holdSeconds) || 3.5);
  }
  if (action.gesture && action.gesture !== 'none') {
    stage.playGesture(action.gesture, Number(action.holdSeconds) || 2.5);
  }
  // 2.3k: Live gọi vrm_action có dong_tac.
  if (action.motion) motionDirector.onLiveMotion(action.motion).catch(() => {});
});

// 2.3k: Cài đặt bấm "Xem thử" một ô động tác.
api.onMotionPlay?.(({ slot } = {}) => {
  motionDirector.preview(String(slot || '')).catch(() => {});
});

// Boot
async function init() {
  const [initialCfg, initialMood] = await Promise.all([
    api.getConfig(),
    api.getMood ? api.getMood() : Promise.resolve(null)
  ]);
  if (initialMood) {
    stage.setMoodBaseline(initialMood);
  }
  // 2.3j: hoạt họa đứng chờ; không nạp được thì nhân vật dùng tư thế dự phòng.
  api
    .readAnimAsset?.('idle_loop.vrma')
    .then((bytes) => stage.setIdleAnimationFromBuffer(bytes))
    .catch((err) => api.recordError?.({ module: 'vrm', message: `Không nạp được hoạt họa đứng chờ: ${err.message}` }));
  await applyRuntimeConfig(initialCfg, true);
  // 2.2L: no greeting of her own while someone else listens (main also keeps her silent).
  const audience = await api.audienceGet?.().catch(() => null);
  if (!audience || audience.mode === 'solo') {
    await turnManager.sendText('', { isGreeting: true });
  }
  // Lym may start a conversation on her own later (stage 2.2I); main decides.
  const idleLoop = new IdleLoop({
    api,
    turnManager,
    isLiveOn: () => isLiveModeActive,
    isWatchOn: () => screenWatcher.active
  });
  idleLoop.start();
  // 2.3k (anh chốt 18/12): lúc không trò chuyện, đứng yên 5–10 giây rồi làm một động tác
  // rảnh ngẫu nhiên (đi lại tạo dáng, nghịch điện thoại, uống nước…).
  setInterval(() => motionDirector.tickIdle(), 1000);
  // Main says when to ask next (he invited a chat, set a time, asked for company).
  api.onProactiveReschedule?.((data = {}) => idleLoop.reschedule(Number(data.delayMs) || 0, data.mode));
}

init();
