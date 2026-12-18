import './hud.css';
import { audienceLabelText } from '../chat/audienceLabel.js';

const api = window.yuiismAPI;

const hudCard = document.getElementById('hud-card');
const hudUserBox = document.getElementById('hud-user-box');
const hudUserText = document.getElementById('hud-user-text');
const hudStatusRow = document.getElementById('hud-status-row');
const hudWave = document.getElementById('hud-wave');
const hudWaveBars = Array.from(hudWave.querySelectorAll('.wave-bar'));
const hudThinkingDots = document.getElementById('hud-thinking-dots');
const hudCharTag = document.getElementById('hud-char-tag');
const hudMainText = document.getElementById('hud-main-text');

let charName = 'Lym';
let fadeTimer = null;
let hideTimer = null;
let userQuoteTimer = null;
let listeningDelayTimer = null;
let currentMode = 'IDLE';
let userQuoteActive = false;
// While the support line is up (2.2I-AT), voice-turn events must not hide it.
let supportUntil = 0;
let replyStarted = false;

function clearTimers() {
  clearTimeout(fadeTimer);
  clearTimeout(hideTimer);
}

function showCard() {
  clearTimers();
  hudCard.classList.remove('hidden', 'fading');
}

function hideNow(delayBeforeFade = 0) {
  clearTimers();
  fadeTimer = setTimeout(() => {
    hudCard.classList.add('fading');
    hideTimer = setTimeout(() => {
      hudCard.classList.add('hidden');
      hudUserBox.classList.add('hidden');
      hudStatusRow.classList.remove('hidden');
      hudUserText.textContent = '';
    }, 260);
  }, delayBeforeFade);
}

function animateWave(level) {
  if (currentMode !== 'LISTENING' && currentMode !== 'TRANSCRIBING') return;
  const clamped = Math.max(0, Math.min(1, level));
  const weights = [0.42, 0.7, 0.92, 1.0, 0.88, 0.66, 0.4];
  const now = performance.now() / 90;
  hudWaveBars.forEach((bar, idx) => {
    const jitter = 0.82 + 0.18 * Math.sin(now + idx * 1.15);
    const px = Math.round(5 + clamped * 15 * weights[idx] * jitter);
    bar.style.height = `${Math.max(4, Math.min(20, px))}px`;
  });
}

function showStatus(kind, text) {
  showCard();
  hudUserBox.classList.add('hidden');
  hudStatusRow.classList.remove('hidden');
  hudCharTag.classList.add('hidden');
  hudWave.classList.toggle('hidden', kind !== 'wave');
  hudThinkingDots.classList.toggle('hidden', kind !== 'dots');
  hudMainText.textContent = text;
}

function setStatusState(state, hint) {
  currentMode = state || 'IDLE';
  clearTimeout(listeningDelayTimer);
  listeningDelayTimer = null;

  if (state === 'LISTENING') {
    clearTimeout(userQuoteTimer);
    userQuoteActive = false;
    replyStarted = false;
    const msg = hint || `${charName} đang nghe...`;
    listeningDelayTimer = setTimeout(() => {
      listeningDelayTimer = null;
      if (currentMode === 'LISTENING') {
        showStatus('wave', msg);
      }
    }, 350);
    return;
  }

  if (state === 'TRANSCRIBING') {
    clearTimeout(userQuoteTimer);
    userQuoteActive = false;
    replyStarted = false;
    showStatus('wave', hint || `${charName} đang nghe rõ...`);
    return;
  }

  if (state === 'THINKING') {
    replyStarted = false;
    if (!userQuoteActive) {
      showStatus('dots', hint || `${charName} đang nghĩ...`);
    }
    return;
  }

  if (state === 'SPEAKING' || state === 'IDLE') {
    if (!userQuoteActive) {
      hideNow(state === 'IDLE' ? 150 : 0);
    }
  }
}

function showUserQuoteBriefly(text) {
  const clean = String(text || '').trim();
  if (!clean) return;

  clearTimeout(userQuoteTimer);
  userQuoteActive = true;
  showCard();
  hudStatusRow.classList.add('hidden');
  hudUserBox.classList.remove('hidden');
  hudUserText.textContent = clean;

  userQuoteTimer = setTimeout(() => {
    userQuoteActive = false;
    if (currentMode === 'THINKING' && !replyStarted) {
      showStatus('dots', `${charName} đang nghĩ...`);
    } else {
      hideNow(0);
    }
  }, 1200);
}

api.onConfigUpdated((cfg = {}) => {
  charName = cfg.characterName || 'Lym';
});

api.onHudEvent((ev = {}) => {
  if (Date.now() < supportUntil && ev.type !== 'support' && ev.type !== 'volume') return;
  if (ev.type === 'volume') {
    animateWave(Number(ev.level) || 0);
  } else if (ev.type === 'state') {
    setStatusState(ev.state, ev.hint);
  } else if (ev.type === 'user') {
    showUserQuoteBriefly(ev.text);
  } else if (ev.type === 'reply') {
    replyStarted = true;
    if (!userQuoteActive) {
      hideNow(0);
    }
  } else if (ev.type === 'toast') {
    clearTimeout(listeningDelayTimer);
    clearTimeout(userQuoteTimer);
    userQuoteActive = false;
    showStatus('wave', String(ev.text || ''));
    hideNow(Number(ev.ms) > 0 ? Math.min(Number(ev.ms), 15000) : 1500);
  } else if (ev.type === 'support') {
    clearTimeout(listeningDelayTimer);
    clearTimeout(userQuoteTimer);
    userQuoteActive = false;
    supportUntil = Date.now() + 20000;
    // A guest's crisis (2.2L) sends a neutral line instead of the one for him.
    showStatus('wave', String(ev.text || '') || '📞 Nếu anh đang không an toàn: gọi 115 hoặc người thân.');
    hideNow(20000);
  } else if (ev.type === 'fade' || ev.type === 'hide') {
    if (!userQuoteActive) {
      hideNow(0);
    }
  }
});

api.getConfig().then((cfg = {}) => {
  charName = cfg.characterName || 'Lym';
});

// Audience label (2.2L): text only, no buttons. Flashes when he is alone again.
const hudAudience = document.getElementById('hud-audience');
let hudAudienceState = { mode: 'solo', personId: null, present: ['owner'] };
let hudPeople = { people: [] };
let hudAudienceFlash = null;

function renderHudAudience() {
  const text = audienceLabelText(hudAudienceState, hudPeople);
  clearTimeout(hudAudienceFlash);
  hudAudience.classList.remove('flash');
  hudAudience.textContent = text || '';
  hudAudience.classList.toggle('hidden', text === null);
}

function applyHudAudience(next) {
  if (!next || typeof next !== 'object') return;
  const wasRestricted = hudAudienceState.mode !== 'solo';
  hudAudienceState = next;
  renderHudAudience();
  if (wasRestricted && next.mode === 'solo') {
    hudAudience.textContent = 'đã về chế độ riêng';
    hudAudience.classList.add('flash');
    hudAudience.classList.remove('hidden');
    hudAudienceFlash = setTimeout(renderHudAudience, 3000);
  }
}

api.onAudienceChanged?.(applyHudAudience);
api.onPeopleUpdated?.(() => {
  api.listPeople?.().then((d) => { hudPeople = d || hudPeople; renderHudAudience(); }).catch(() => {});
});
Promise.all([api.listPeople?.(), api.audienceGet?.()])
  .then(([d, s]) => {
    hudPeople = d || hudPeople;
    hudAudienceState = s || hudAudienceState;
    renderHudAudience();
  })
  .catch(() => {});
