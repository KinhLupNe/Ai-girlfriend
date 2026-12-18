import './chat.css';
import { TinRevealer, splitTins } from './tinPacing.js';
import { isHiddenHistoryRow } from './historyFilter.js';
import { toolNoteText } from './toolNotes.js';
import { audienceLabelText } from './audienceLabel.js';

const api = window.yuiismAPI;

// Views
const viewChat = document.getElementById('view-chat');
const viewConversations = document.getElementById('view-conversations');

// Active Chat Header & Controls
const btnOpenConvList = document.getElementById('btn-open-conv-list');
const chatHeaderAvatar = document.getElementById('chat-header-avatar');
const chatHeaderCharName = document.getElementById('chat-header-char-name');
const chatHeaderConvTitle = document.getElementById('chat-header-conv-title');
const chatStatePill = document.getElementById('chat-state-pill');
const btnToggleTts = document.getElementById('btn-toggle-tts');
const btnPinChat = document.getElementById('btn-pin-chat');
const btnCloseChat = document.getElementById('btn-close-chat');

// Chat Messages & Composer
const chatMessagesEl = document.getElementById('chat-messages');
const liveThinkingBar = document.getElementById('live-thinking-bar');
const liveThinkingText = document.getElementById('live-thinking-text');
const chatInput = document.getElementById('chat-input');
const btnContextGauge = document.getElementById('btn-context-gauge');
const contextGaugeFill = document.getElementById('context-gauge-fill');
const contextGaugePct = document.getElementById('context-gauge-pct');
const btnToggleMemShare = document.getElementById('btn-toggle-mem-share');
const btnAttachScreen = document.getElementById('btn-attach-screen');
const btnChatMic = document.getElementById('btn-chat-mic');
const btnStop = document.getElementById('btn-stop');
const btnSend = document.getElementById('btn-send');

// Conversation List View
const btnBackToChat = document.getElementById('btn-back-to-chat');
const convListCharTitle = document.getElementById('conv-list-char-title');
const btnNewChat = document.getElementById('btn-new-chat');
const inputSearchChats = document.getElementById('input-search-chats');
const conversationsListEl = document.getElementById('conversations-list');

// Right Character Rail
const charRailList = document.getElementById('char-rail-list');
const btnAddCharacter = document.getElementById('btn-add-character');

let config = {};
let charactersState = { characters: [], activeCharacterId: '' };
let conversationsState = { characterId: '', activeConversationId: '', conversations: [] };
let memoryView = {
  characterId: '',
  conversationId: '',
  conversationTitle: 'Cuộc trò chuyện mới',
  shareLongTermMemory: true,
  recentMessages: [],
  estimatedContextTokens: 0,
  maxContextTokens: 8000
};

let isPinned = true;
let attachScreenNext = false;
// Lym's reply being shown: 1–3 messages revealed one after another (bổ sung 3).
let activeReply = null;
// The reply shown in full a moment ago: a cut for it can still arrive (2.3f).
let lastReply = null;
let currentState = 'IDLE';
let pendingDeleteConvId = null;
let pendingDeleteTimer = null;
let searchQuery = '';
let currentMood = null;

const STATE_LABELS = {
  IDLE: 'Sẵn sàng',
  LISTENING: 'Đang nghe...',
  TRANSCRIBING: 'Nhận giọng...',
  THINKING: 'Đang nghĩ...',
  SPEAKING: 'Đang nói...'
};

const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 8; // 50.265

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #0284c7, #6366f1)',
  'linear-gradient(135deg, #ec4899, #8b5cf6)',
  'linear-gradient(135deg, #10b981, #0ea5e9)',
  'linear-gradient(135deg, #f59e0b, #ef4444)',
  'linear-gradient(135deg, #6366f1, #ec4899)'
];

function avatarGradientFor(str = '') {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function getInitials(name = 'Lym') {
  const parts = String(name || 'L').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'L';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizeSearch(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatTimeShort(ts = Date.now()) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatDateDivider(msg) {
  const ts = Number(msg?.ts);
  if (!Number.isFinite(ts) || ts <= 0) {
    return `${msg?.date ? `${msg.date} ` : ''}${msg?.time || ''}`.trim() || formatTimeShort();
  }
  const d = new Date(ts);
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now.getTime() - 86400000);
  const yestStr = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const dStr = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const hm = formatTimeShort(ts);
  if (dStr === todayStr) return hm;
  if (dStr === yestStr) return `Hôm qua ${hm}`;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${hm}`;
}

function formatConvTime(ts) {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return '';
  const d = new Date(num);
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now.getTime() - 86400000);
  const yestStr = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const dStr = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (dStr === todayStr) return formatTimeShort(num);
  if (dStr === yestStr) return 'Hôm qua';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function renderAvatarEl(el, charObj) {
  if (!el) return;
  el.innerHTML = '';
  if (charObj?.avatar) {
    const img = document.createElement('img');
    img.src = charObj.avatar;
    img.alt = charObj.name || '';
    el.appendChild(img);
    el.style.background = 'transparent';
  } else {
    el.textContent = getInitials(charObj?.name || config.characterName || 'Lym');
    el.style.background = avatarGradientFor(charObj?.id || charObj?.name || 'Lym');
  }
}

function getActiveCharObj() {
  return (
    charactersState.characters.find((c) => c.id === charactersState.activeCharacterId) || {
      id: config.activeCharacterId || 'char_default',
      name: config.characterName || 'Lym',
      avatar: config.activeCharacterAvatar || ''
    }
  );
}

function el2(tag, cls, text) {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
}

function scrollToBottom() {
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function createMessageRow({ role, content, time, emotion }) {
  const row = document.createElement('div');
  row.className = `msg-row ${role === 'user' ? 'user' : 'assistant'}`;

  if (emotion && role !== 'user') {
    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    const emo = document.createElement('span');
    emo.className = 'msg-emotion';
    emo.textContent = emotion;
    meta.appendChild(emo);
    if (time) {
      const t = document.createElement('span');
      t.textContent = time;
      meta.appendChild(t);
    }
    row.appendChild(meta);
  }

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.textContent = content || '';
  row.appendChild(bubble);

  return { row, bubble };
}

function renderHistory(messages = []) {
  chatMessagesEl.innerHTML = '';
  if (activeReply) activeReply.revealer.dispose();
  activeReply = null;

  const charName = getActiveCharObj().name || 'Lym';

  if (messages.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = `Bắt đầu cuộc trò chuyện mới với ${charName} nhé!`;
    chatMessagesEl.appendChild(empty);
    return;
  }

  const visible = messages.filter((m) => !isHiddenHistoryRow(m)).slice(-60);
  let lastTs = 0;
  let lastDate = '';

  visible.forEach((m, idx) => {
    const curTs = Number(m.ts) || 0;
    const curDate = m.date || '';
    const needDivider =
      idx === 0 ||
      (curDate && lastDate && curDate !== lastDate) ||
      (curTs > 0 && lastTs > 0 && curTs - lastTs >= 20 * 60 * 1000);

    if (needDivider) {
      const div = document.createElement('div');
      div.className = 'time-divider';
      div.textContent = formatDateDivider(m);
      chatMessagesEl.appendChild(div);
    }
    lastTs = curTs || lastTs;
    lastDate = curDate || lastDate;

    // Tools she really used for this reply: one small line above it.
    const note = m.role === 'assistant' ? toolNoteText(m.tools) : '';
    if (note) chatMessagesEl.appendChild(el2('div', 'tool-note', note));
    // A reply of hers is 1–3 messages, one per line: one bubble each.
    const parts = m.role === 'user' ? [m.content] : splitTins(m.content);
    (parts.length ? parts : [m.content]).forEach((content, i) => {
      const { row } = createMessageRow({
        role: m.role,
        content,
        time: i === 0 ? m.time || '' : ''
      });
      chatMessagesEl.appendChild(row);
    });
  });

  scrollToBottom();
}

// 2.3g: câu cuối của anh, để gắn "[màn hình]" khi main quyết xem màn hình sau đó.
let lastUserMessage = null;

function appendUserMessage(text, { source, attachScreen, turnId } = {}) {
  const empty = chatMessagesEl.querySelector('.empty-state');
  if (empty) empty.remove();

  const suffix = attachScreen ? ' [màn hình]' : source === 'voice' ? ' 🎙️' : '';
  const { row } = createMessageRow({
    role: 'user',
    content: `${text}${suffix}`,
    time: formatTimeShort()
  });
  chatMessagesEl.appendChild(row);
  lastUserMessage = { text, turnId, bubble: row.querySelector('.msg-bubble'), marked: Boolean(attachScreen) };
  scrollToBottom();
}

function markLastUserScreen(turnId) {
  if (!lastUserMessage || lastUserMessage.marked || !lastUserMessage.bubble) return;
  // Chỉ gắn cho đúng câu của lượt đó (rà soát 2.3g).
  if (turnId == null || lastUserMessage.turnId !== turnId) return;
  lastUserMessage.marked = true;
  lastUserMessage.bubble.textContent = `${lastUserMessage.text} [màn hình]`;
}

// Show the previous reply in full and stop its timer.
function finishActiveReply() {
  if (!activeReply) return;
  const reply = activeReply;
  activeReply = null;
  lastReply = reply;
  reply.revealer.flush();
  reply.revealer.dispose();
}

function renderReplyTins(reply, tins, { typing }) {
  while (reply.rows.length < tins.length) {
    const first = reply.rows.length === 0;
    const created = createMessageRow({
      role: 'assistant',
      content: '',
      time: first ? reply.time : '',
      emotion: first ? reply.emotion : undefined
    });
    if (reply.typingRow) chatMessagesEl.insertBefore(created.row, reply.typingRow);
    else chatMessagesEl.appendChild(created.row);
    reply.rows.push(created);
  }
  // Cut short (2.3f): messages she never said leave the screen.
  while (reply.rows.length > tins.length) {
    reply.rows.pop().row.remove();
  }
  tins.forEach((t, i) => {
    reply.rows[i].bubble.textContent = t;
  });
  if (typing && !reply.typingRow) {
    const { row, bubble } = createMessageRow({ role: 'assistant', content: 'đang gõ…' });
    bubble.classList.add('msg-typing');
    reply.typingRow = row;
    chatMessagesEl.appendChild(row);
  } else if (!typing && reply.typingRow) {
    reply.typingRow.remove();
    reply.typingRow = null;
  }
  // Turn over and every message out: the next memory update may redraw.
  if (reply.final && !typing && activeReply === reply) {
    reply.revealer.dispose();
    activeReply = null;
    lastReply = reply;
  }
  scrollToBottom();
}

function upsertAssistantStream(text, { turnId, emotion, voicePaced = false } = {}, { final = false } = {}) {
  const empty = chatMessagesEl.querySelector('.empty-state');
  if (empty) empty.remove();

  const id = turnId ?? 'proactive';
  if (!activeReply || activeReply.turnId !== id) {
    finishActiveReply();
    const reply = { turnId: id, emotion, time: formatTimeShort(), rows: [], typingRow: null, final: false };
    reply.revealer = new TinRevealer({ onRender: (tins, meta) => renderReplyTins(reply, tins, meta) });
    // Voice on: each message shows when she starts saying it.
    reply.revealer.setVoicePaced(voicePaced);
    activeReply = reply;
  }
  if (final) activeReply.final = true;
  activeReply.revealer.update(text);
}

function updateContextGauge(mem) {
  const used = Number(mem?.estimatedContextTokens) || 0;
  const max = Number(mem?.maxContextTokens) || 8000;
  const unsummarized = Number(mem?.unsummarizedCount) || 0;
  const ratio = Math.max(0, Math.min(1, used / max));
  const pct = Math.round(ratio * 100);
  const offset = GAUGE_CIRCUMFERENCE * (1 - ratio);

  contextGaugeFill.style.strokeDashoffset = offset.toFixed(2);
  contextGaugeFill.style.stroke = pct >= 85 ? '#ef4444' : pct >= 60 ? '#f59e0b' : '#38bdf8';
  contextGaugePct.textContent = `${pct}%`;
  btnContextGauge.title = `Ngữ cảnh hiện tại: ~${used} / ${max} tokens (${pct}%) · ${unsummarized} tin chưa nén — Bấm để nén ngay`;

  const shareOn = mem?.shareLongTermMemory !== false;
  btnToggleMemShare.classList.toggle('active', shareOn);
  btnToggleMemShare.title = shareOn
    ? 'Đang dùng trí nhớ dài hạn chung của nhân vật (bấm để tắt riêng đoạn chat này)'
    : 'Đang tắt trí nhớ dài hạn cho đoạn chat này (bấm để bật)';
}

function renderCharacterHeaderAndRail() {
  const active = getActiveCharObj();
  renderAvatarEl(chatHeaderAvatar, active);
  chatHeaderCharName.textContent = active.name || 'Lym';
  convListCharTitle.textContent = active.name || 'Lym';
  document.title = `Trò chuyện với ${active.name || 'Lym'}`;
  chatInput.placeholder = `Nói gì đó với ${active.name || 'Lym'}...`;

  const convTitle = memoryView.conversationTitle || 'Cuộc trò chuyện mới';
  chatHeaderConvTitle.textContent = convTitle;

  if (currentMood?.moodLabel) {
    const tier = currentMood.relationshipTier?.label || '';
    const reason = currentMood.moodReason ? ` — "${currentMood.moodReason}"` : '';
    btnOpenConvList.title = `Tâm trạng: ${currentMood.moodLabel}${tier ? ` · ${tier}` : ''}${reason} (bấm để xem các cuộc hội thoại)`;
  } else {
    btnOpenConvList.title = 'Xem tất cả cuộc hội thoại';
  }

  charRailList.innerHTML = '';
  charactersState.characters.forEach((charObj) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'char-rail-btn' + (charObj.id === charactersState.activeCharacterId ? ' active' : '');
    btn.title = `${charObj.name} (${charObj.personality || 'tsundere'})`;

    if (charObj.avatar) {
      const img = document.createElement('img');
      img.src = charObj.avatar;
      img.alt = charObj.name;
      btn.appendChild(img);
    } else {
      const span = document.createElement('span');
      span.className = 'char-rail-initials';
      span.textContent = getInitials(charObj.name);
      span.style.background = avatarGradientFor(charObj.id || charObj.name);
      btn.appendChild(span);
    }

    btn.addEventListener('click', async () => {
      if (charObj.id === charactersState.activeCharacterId) return;
      await api.switchCharacter(charObj.id);
    });

    charRailList.appendChild(btn);
  });
}

function renderConversationList() {
  const list = conversationsState.conversations || [];
  const q = normalizeSearch(searchQuery);
  const filtered = q
    ? list.filter((c) => normalizeSearch(`${c.title} ${c.lastSnippet || ''}`).includes(q))
    : list;

  conversationsListEl.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = q
      ? 'Không tìm thấy cuộc hội thoại nào khớp.'
      : 'Chưa có cuộc hội thoại nào.';
    conversationsListEl.appendChild(empty);
    return;
  }

  filtered.forEach((conv) => {
    const isActive = conv.id === conversationsState.activeConversationId;
    const item = document.createElement('div');
    item.className = 'conv-item' + (isActive ? ' active' : '');

    const top = document.createElement('div');
    top.className = 'conv-item-top';

    const titleEl = document.createElement('div');
    titleEl.className = 'conv-title';
    titleEl.textContent = conv.title || 'Cuộc trò chuyện mới';

    const timeEl = document.createElement('span');
    timeEl.className = 'conv-time';
    timeEl.textContent = formatConvTime(conv.updatedAt);

    top.appendChild(titleEl);
    top.appendChild(timeEl);

    const bottom = document.createElement('div');
    bottom.className = 'conv-item-bottom';

    const snippetEl = document.createElement('div');
    snippetEl.className = 'conv-snippet';
    snippetEl.textContent = conv.lastSnippet || 'Chưa có tin nhắn';

    const actions = document.createElement('div');
    actions.className = 'conv-actions';

    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.className = 'conv-act-btn';
    renameBtn.textContent = '✎';
    renameBtn.title = 'Đổi tên đoạn chat';
    renameBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'conv-rename-input';
      input.value = conv.title || '';
      top.replaceChild(input, titleEl);
      input.focus();
      input.select();

      let done = false;
      const commit = async (save) => {
        if (done) return;
        done = true;
        const nextTitle = input.value.trim();
        if (save && nextTitle && nextTitle !== conv.title) {
          await api.renameConversation({
            characterId: conversationsState.characterId,
            conversationId: conv.id,
            title: nextTitle
          });
        } else {
          renderConversationList();
        }
      };

      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') commit(true);
        else if (ke.key === 'Escape') commit(false);
      });
      input.addEventListener('blur', () => commit(true));
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className =
      'conv-act-btn' + (pendingDeleteConvId === conv.id ? ' danger-confirm' : '');
    delBtn.textContent = pendingDeleteConvId === conv.id ? 'Xóa?' : '✕';
    delBtn.title =
      pendingDeleteConvId === conv.id ? 'Bấm lần nữa để xác nhận xóa' : 'Xóa đoạn chat';
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (pendingDeleteConvId !== conv.id) {
        pendingDeleteConvId = conv.id;
        clearTimeout(pendingDeleteTimer);
        pendingDeleteTimer = setTimeout(() => {
          pendingDeleteConvId = null;
          renderConversationList();
        }, 3000);
        renderConversationList();
        return;
      }
      clearTimeout(pendingDeleteTimer);
      pendingDeleteConvId = null;
      await api.deleteConversation({
        characterId: conversationsState.characterId,
        conversationId: conv.id
      });
    });

    actions.appendChild(renameBtn);
    actions.appendChild(delBtn);

    bottom.appendChild(snippetEl);
    bottom.appendChild(actions);

    item.appendChild(top);
    item.appendChild(bottom);

    item.addEventListener('click', async (e) => {
      if (e.target.closest('.conv-actions') || e.target.closest('.conv-rename-input')) return;
      await api.selectConversation({
        characterId: conversationsState.characterId,
        conversationId: conv.id
      });
      showView('chat');
    });

    conversationsListEl.appendChild(item);
  });
}

function showView(mode) {
  const showConvs = mode === 'conversations';
  viewChat.classList.toggle('hidden', showConvs);
  viewConversations.classList.toggle('hidden', !showConvs);
  if (showConvs) {
    renderConversationList();
    inputSearchChats.focus();
  } else {
    chatInput.focus();
  }
}

function updateStateUi(state, customHint) {
  currentState = state || 'IDLE';
  chatStatePill.textContent = STATE_LABELS[currentState] || 'Sẵn sàng';
  chatStatePill.classList.toggle('hidden', currentState === 'IDLE');

  const busy = currentState === 'THINKING' || currentState === 'SPEAKING';
  btnStop.classList.toggle('hidden', !busy);

  const showThinking =
    currentState === 'LISTENING' ||
    currentState === 'TRANSCRIBING' ||
    currentState === 'THINKING';

  liveThinkingBar.classList.toggle('hidden', !showThinking);
  if (showThinking) {
    const name = getActiveCharObj().name || 'Lym';
    if (customHint) {
      liveThinkingText.textContent = customHint;
    } else if (currentState === 'LISTENING') {
      liveThinkingText.textContent = `${name} đang nghe...`;
    } else if (currentState === 'TRANSCRIBING') {
      liveThinkingText.textContent = `${name} đang nhận giọng...`;
    } else {
      liveThinkingText.textContent = `${name} đang nghĩ...`;
    }
  }
}

function autoResizeInput() {
  chatInput.style.height = 'auto';
  chatInput.style.height = `${Math.min(110, chatInput.scrollHeight)}px`;
}

function sendMessage() {
  const text = chatInput.value.trim();
  if (!text && !attachScreenNext) return;
  const shouldAttach = attachScreenNext;
  chatInput.value = '';
  autoResizeInput();
  attachScreenNext = false;
  btnAttachScreen.classList.remove('active');
  api.sendFromChatWindow({
    text: text || 'Nhìn màn hình giúp anh xem sao.',
    attachScreen: shouldAttach
  });
}

function applyConfig(nextCfg) {
  config = nextCfg || {};
  isPinned = Boolean(config.alwaysOnTop);
  btnPinChat.classList.toggle('active', isPinned);
  const ttsOn = config.ttsEnabled !== false;
  btnToggleTts.classList.toggle('active', ttsOn);
  btnToggleTts.textContent = ttsOn ? '🔊' : '🔇';
  renderCharacterHeaderAndRail();
}

// Events & Controls
chatInput.addEventListener('input', autoResizeInput);
// Tell main he is typing (throttled), so Lym does not start talking over him.
let lastTypingNotice = 0;
chatInput.addEventListener('input', () => {
  const now = Date.now();
  if (now - lastTypingNotice < 5000) return;
  lastTypingNotice = now;
  window.yuiismAPI?.notifyTyping?.();
});
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

btnSend.addEventListener('click', sendMessage);
btnStop.addEventListener('click', () => api.interruptFromChatWindow());

btnAttachScreen.addEventListener('click', () => {
  attachScreenNext = !attachScreenNext;
  btnAttachScreen.classList.toggle('active', attachScreenNext);
  chatInput.focus();
});

btnChatMic.addEventListener('click', () => {
  api.toggleMicFromChatWindow();
});

let compressBannerTimer = null;
btnContextGauge.addEventListener('click', async () => {
  if (btnContextGauge.disabled) return;
  btnContextGauge.disabled = true;
  clearTimeout(compressBannerTimer);
  liveThinkingBar.classList.remove('hidden');
  liveThinkingText.textContent = 'Đang nén ngữ cảnh & cập nhật ký ức...';
  try {
    const res = await api.consolidateMemory({ force: true });
    if (res?.ok) {
      liveThinkingText.textContent = `Đã nén ${res.compressedMessages} tin thành ký ức!`;
    } else {
      liveThinkingText.textContent = res?.message || res?.error || 'Không có gì mới để nén.';
    }
  } finally {
    btnContextGauge.disabled = false;
    compressBannerTimer = setTimeout(() => {
      if (currentState === 'IDLE') {
        liveThinkingBar.classList.add('hidden');
      }
    }, 2500);
  }
});

btnToggleMemShare.addEventListener('click', async () => {
  const next = memoryView.shareLongTermMemory === false;
  await api.updateConversationMeta({
    characterId: memoryView.characterId,
    conversationId: memoryView.conversationId,
    shareLongTermMemory: next
  });
});

btnToggleTts.addEventListener('click', async () => {
  const next = config.ttsEnabled === false;
  config.ttsEnabled = next;
  await api.saveConfig({ ...config, _skipCharSync: true });
});

btnPinChat.addEventListener('click', async () => {
  isPinned = await api.setChatWindowPin(!isPinned);
  btnPinChat.classList.toggle('active', isPinned);
});

btnCloseChat.addEventListener('click', () => api.closeChatWindow());
document.getElementById('btn-open-trace')?.addEventListener('click', () => api.openTraceWindow?.());

btnOpenConvList.addEventListener('click', () => showView('conversations'));
btnBackToChat.addEventListener('click', () => showView('chat'));

btnNewChat.addEventListener('click', async () => {
  await api.createConversation({
    characterId: charactersState.activeCharacterId
  });
  showView('chat');
});

inputSearchChats.addEventListener('input', () => {
  searchQuery = inputSearchChats.value;
  renderConversationList();
});

btnAddCharacter.addEventListener('click', () => {
  api.openSettings({ tab: 'character', createNew: true });
});

// Subscriptions
api.onConfigUpdated((nextCfg) => applyConfig(nextCfg));

api.onMoodUpdated?.((mood) => {
  currentMood = mood || null;
  renderCharacterHeaderAndRail();
});

api.onCharactersUpdated((nextChars) => {
  if (nextChars?.characters) {
    charactersState = nextChars;
    renderCharacterHeaderAndRail();
  }
});

api.onConversationsUpdated((nextConvs) => {
  if (nextConvs?.conversations) {
    conversationsState = nextConvs;
    renderConversationList();
  }
});

api.onMemoryUpdated((mem) => {
  if (!mem) return;
  const switchedContext =
    mem.characterId !== memoryView.characterId ||
    mem.conversationId !== memoryView.conversationId;
  memoryView = mem;
  renderCharacterHeaderAndRail();
  updateContextGauge(mem);
  if (switchedContext || (currentState === 'IDLE' && !activeReply)) {
    renderHistory(mem.recentMessages || []);
  }
});

api.onChatLiveEvent((ev = {}) => {
  if (ev.type === 'state') {
    updateStateUi(ev.state, ev.hint);
    // Turn over (voice done or cut): show whatever is left.
    if (ev.state === 'IDLE' && activeReply?.final) finishActiveReply();
  } else if (ev.type === 'tins') {
    if (activeReply && activeReply.turnId === (ev.turnId ?? 'proactive')) activeReply.revealer.allow(ev.shown);
  } else if (ev.type === 'cut') {
    // 2.3f: he spoke over her: only the messages she said stay.
    const id = ev.turnId ?? 'proactive';
    const target = activeReply?.turnId === id ? activeReply : lastReply?.turnId === id ? lastReply : null;
    if (target) {
      target.revealer.cut(ev.keep);
      target.revealer.dispose();
    }
  } else if (ev.type === 'mic') {
    btnChatMic.classList.toggle('mic-active', Boolean(ev.active));
  } else if (ev.type === 'user') {
    appendUserMessage(ev.text, ev.meta);
  } else if (ev.type === 'screen_attached') {
    markLastUserScreen(ev.turnId);
  } else if (ev.type === 'tool') {
    // Finished a real tool: keep a line in the chat (redrawn from history later).
    if (ev.phase === 'end' && ev.ok !== false) {
      const note = toolNoteText([ev.toolName]);
      if (note) {
        chatMessagesEl.appendChild(el2('div', 'tool-note', note));
        scrollToBottom();
      }
    }
    if (ev.phase === 'start') {
      liveThinkingBar.classList.remove('hidden');
      liveThinkingText.textContent = `🔧 ${ev.label || ev.toolName || 'tool'}...`;
    }
  } else if (ev.type === 'stream') {
    liveThinkingBar.classList.add('hidden');
    upsertAssistantStream(ev.text, ev.meta);
  } else if (ev.type === 'support_card') {
    appendSupportCard(ev.card);
  } else if (ev.type === 'final') {
    liveThinkingBar.classList.add('hidden');
    upsertAssistantStream(ev.text, ev.meta, { final: true });
  }
});

// Fixed support card (stage 2.2I-AT): shown when he says something that
// signals self-harm. Text comes from the main process, never from the model.
function appendSupportCard(card = {}) {
  const box = document.createElement('div');
  box.className = 'support-card';
  box.setAttribute('role', 'alert');
  const title = document.createElement('div');
  title.className = 'support-card-title';
  title.textContent = `💙 ${card.title || 'Anh không một mình'}`;
  box.appendChild(title);
  const body = document.createElement('div');
  body.className = 'support-card-body';
  for (const line of Array.isArray(card.lines) ? card.lines : []) {
    const p = document.createElement('p');
    p.textContent = line;
    body.appendChild(p);
  }
  box.appendChild(body);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'support-card-btn';
  btn.textContent = 'Đã hiểu';
  btn.addEventListener('click', () => {
    const collapsed = box.classList.toggle('collapsed');
    btn.textContent = collapsed ? 'Xem lại' : 'Đã hiểu';
  });
  box.appendChild(btn);
  chatMessagesEl.appendChild(box);
  scrollToBottom();
}

// ---- Audience badge (2.2L): who Lym is talking to ----
const audienceLabelEl = document.getElementById('chat-audience-label');
const audiencePickerBtn = document.getElementById('btn-audience-picker');
const audiencePickerEl = document.getElementById('audience-picker');
const audiencePickerList = document.getElementById('audience-picker-list');
const audienceSoloBtn = document.getElementById('btn-audience-solo');
let audienceState = { mode: 'solo', personId: null, present: ['owner'] };
let peopleDoc = { people: [] };
let audienceFlashTimer = null;

function renderAudience() {
  const text = audienceLabelText(audienceState, peopleDoc);
  const solo = text === null;
  audiencePickerBtn.classList.toggle('hidden', !solo);
  if (!solo) {
    clearTimeout(audienceFlashTimer);
    audienceLabelEl.textContent = text;
    audienceLabelEl.classList.remove('hidden', 'flash');
  } else if (!audienceLabelEl.classList.contains('flash')) {
    audienceLabelEl.classList.add('hidden');
  }
}

function flashBackToSolo() {
  clearTimeout(audienceFlashTimer);
  audienceLabelEl.textContent = 'đã về chế độ riêng';
  audienceLabelEl.classList.remove('hidden');
  audienceLabelEl.classList.add('flash');
  audienceFlashTimer = setTimeout(() => {
    audienceLabelEl.classList.remove('flash');
    renderAudience();
  }, 3000);
}

function applyAudience(next) {
  if (!next || typeof next !== 'object') return;
  const wasRestricted = audienceState.mode !== 'solo';
  audienceState = next;
  closeAudiencePicker();
  renderAudience();
  if (wasRestricted && next.mode === 'solo') flashBackToSolo();
}

function closeAudiencePicker() {
  audiencePickerEl.classList.add('hidden');
}

async function openAudiencePicker() {
  if (!audiencePickerEl.classList.contains('hidden')) return closeAudiencePicker();
  try {
    peopleDoc = (await api.listPeople?.()) || peopleDoc;
  } catch {
    // keep the last known list
  }
  audiencePickerList.textContent = '';
  const people = Array.isArray(peopleDoc.people) ? peopleDoc.people : [];
  if (!people.length) {
    const empty = document.createElement('div');
    empty.className = 'audience-picker-title';
    empty.textContent = 'Chưa có người thân nào trong danh sách.';
    audiencePickerList.appendChild(empty);
  }
  for (const p of people) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p.displayName || 'Người thân';
    b.addEventListener('click', async () => {
      try {
        applyAudience(await api.audienceSet({ personId: p.id }));
      } catch {
        closeAudiencePicker();
      }
    });
    audiencePickerList.appendChild(b);
  }
  audienceSoloBtn.classList.toggle('hidden', audienceState.mode === 'solo');
  audiencePickerEl.classList.remove('hidden');
}

audienceLabelEl.addEventListener('click', openAudiencePicker);
audiencePickerBtn.addEventListener('click', openAudiencePicker);
audienceSoloBtn.addEventListener('click', async () => {
  try {
    applyAudience(await api.audienceSet({ solo: true }));
  } catch {
    closeAudiencePicker();
  }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('#audience-picker, #chat-audience-label, #btn-audience-picker')) return;
  closeAudiencePicker();
});
api.onAudienceChanged?.((next) => applyAudience(next));
api.onPeopleUpdated?.(async () => {
  try {
    peopleDoc = (await api.listPeople()) || peopleDoc;
    renderAudience();
  } catch {
    // ignore
  }
});
async function initAudience() {
  try {
    peopleDoc = (await api.listPeople?.()) || peopleDoc;
    audienceState = (await api.audienceGet?.()) || audienceState;
  } catch {
    // stay in solo look
  }
  renderAudience();
}

async function init() {
  const [cfg, chars, convs, mem, mood] = await Promise.all([
    api.getConfig(),
    api.listCharacters(),
    api.listConversations(),
    api.getMemory(),
    api.getMood ? api.getMood() : Promise.resolve(null)
  ]);
  charactersState = chars || { characters: [], activeCharacterId: '' };
  conversationsState = convs || { characterId: '', activeConversationId: '', conversations: [] };
  memoryView = mem || memoryView;
  currentMood = mood || null;
  applyConfig(cfg);
  updateContextGauge(memoryView);
  renderHistory(memoryView.recentMessages || []);
  chatInput.focus();
  initAudience();
}

init();
