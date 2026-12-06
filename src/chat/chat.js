import './chat.css';

const api = window.lymAPI;

const chatTitle = document.getElementById('chat-title');
const chatStatePill = document.getElementById('chat-state-pill');
const btnPinChat = document.getElementById('btn-pin-chat');
const btnCloseChat = document.getElementById('btn-close-chat');
const chatMessagesEl = document.getElementById('chat-messages');
const liveThinkingBar = document.getElementById('live-thinking-bar');
const liveThinkingText = document.getElementById('live-thinking-text');
const btnAttachScreen = document.getElementById('btn-attach-screen');
const chatInput = document.getElementById('chat-input');
const btnStop = document.getElementById('btn-stop');
const btnSend = document.getElementById('btn-send');

let config = {};
let isPinned = true;
let attachScreenNext = false;
let activeAssistantRow = null;
let activeTurnId = null;
let currentState = 'IDLE';

const STATE_LABELS = {
  IDLE: 'Sẵn sàng',
  LISTENING: 'Đang nghe...',
  TRANSCRIBING: 'Đang nhận giọng...',
  THINKING: 'Đang nghĩ...',
  SPEAKING: 'Đang nói...'
};

function formatTimeShort() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function scrollToBottom() {
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function createMessageRow({ role, content, time, emotion }) {
  const row = document.createElement('div');
  row.className = `msg-row ${role === 'user' ? 'user' : 'assistant'}`;

  const meta = document.createElement('div');
  meta.className = 'msg-meta';

  const sender = document.createElement('span');
  sender.className = 'msg-sender';
  sender.textContent = role === 'user' ? 'Anh' : config.characterName || 'Lym';
  meta.appendChild(sender);

  if (emotion && role !== 'user') {
    const emo = document.createElement('span');
    emo.className = 'msg-emotion';
    emo.textContent = emotion;
    meta.appendChild(emo);
  }

  const timeSpan = document.createElement('span');
  timeSpan.textContent = time || formatTimeShort();
  meta.appendChild(timeSpan);

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.textContent = content || '';

  row.appendChild(meta);
  row.appendChild(bubble);
  return { row, bubble, meta };
}

function renderHistory(messages = []) {
  chatMessagesEl.innerHTML = '';
  activeAssistantRow = null;
  activeTurnId = null;

  if (messages.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = `Chưa có tin nhắn nào. Hãy nhắn hoặc nói chuyện với ${config.characterName || 'Lym'} nhé!`;
    chatMessagesEl.appendChild(empty);
    return;
  }

  messages.slice(-40).forEach((m) => {
    const { row } = createMessageRow({
      role: m.role,
      content: m.content,
      time: m.time || ''
    });
    chatMessagesEl.appendChild(row);
  });
  scrollToBottom();
}

function appendUserMessage(text, { source, attachScreen } = {}) {
  const empty = chatMessagesEl.querySelector('.empty-state');
  if (empty) empty.remove();

  const suffix = attachScreen ? ' [màn hình]' : source === 'voice' ? ' 🎙️' : '';
  const { row } = createMessageRow({
    role: 'user',
    content: `${text}${suffix}`,
    time: formatTimeShort()
  });
  chatMessagesEl.appendChild(row);
  scrollToBottom();
}

function upsertAssistantStream(text, { turnId, emotion } = {}) {
  const empty = chatMessagesEl.querySelector('.empty-state');
  if (empty) empty.remove();

  if (!activeAssistantRow || activeTurnId !== turnId) {
    const created = createMessageRow({
      role: 'assistant',
      content: text,
      time: formatTimeShort(),
      emotion
    });
    activeAssistantRow = created;
    activeTurnId = turnId ?? 'proactive';
    chatMessagesEl.appendChild(created.row);
  } else {
    activeAssistantRow.bubble.textContent = text;
    if (emotion) {
      let emoEl = activeAssistantRow.meta.querySelector('.msg-emotion');
      if (!emoEl) {
        emoEl = document.createElement('span');
        emoEl.className = 'msg-emotion';
        activeAssistantRow.meta.insertBefore(
          emoEl,
          activeAssistantRow.meta.lastElementChild
        );
      }
      emoEl.textContent = emotion;
    }
  }
  scrollToBottom();
}

function updateStateUi(state, customHint) {
  currentState = state || 'IDLE';
  chatStatePill.textContent = STATE_LABELS[currentState] || 'Sẵn sàng';
  const busy = currentState === 'THINKING' || currentState === 'SPEAKING';
  btnStop.classList.toggle('hidden', !busy);

  const showThinking =
    currentState === 'LISTENING' ||
    currentState === 'TRANSCRIBING' ||
    currentState === 'THINKING';

  liveThinkingBar.classList.toggle('hidden', !showThinking);
  if (showThinking) {
    const name = config.characterName || 'Lym';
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

chatInput.addEventListener('input', autoResizeInput);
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

btnPinChat.addEventListener('click', async () => {
  isPinned = await api.setChatWindowPin(!isPinned);
  btnPinChat.classList.toggle('active', isPinned);
});

btnCloseChat.addEventListener('click', () => {
  api.closeChatWindow();
});

function applyConfig(nextCfg) {
  config = nextCfg || {};
  const name = config.characterName || 'Lym';
  chatTitle.textContent = `Trò chuyện với ${name}`;
  document.title = `Trò chuyện với ${name}`;
  chatInput.placeholder = `Nhắn gì đó với ${name}... (Enter để gửi, Shift+Enter xuống dòng)`;
  isPinned = Boolean(config.alwaysOnTop);
  btnPinChat.classList.toggle('active', isPinned);
}

api.onConfigUpdated((nextCfg) => applyConfig(nextCfg));
api.onMemoryUpdated((mem) => {
  if (currentState === 'IDLE' && !activeAssistantRow) {
    renderHistory(mem?.recentMessages || []);
  }
});

api.onChatLiveEvent((ev = {}) => {
  if (ev.type === 'state') {
    updateStateUi(ev.state, ev.hint);
  } else if (ev.type === 'user') {
    appendUserMessage(ev.text, ev.meta);
  } else if (ev.type === 'stream') {
    liveThinkingBar.classList.add('hidden');
    upsertAssistantStream(ev.text, ev.meta);
  } else if (ev.type === 'final') {
    liveThinkingBar.classList.add('hidden');
    upsertAssistantStream(ev.text, ev.meta);
    activeAssistantRow = null;
    activeTurnId = null;
  }
});

async function init() {
  const [cfg, mem] = await Promise.all([api.getConfig(), api.getMemory()]);
  applyConfig(cfg);
  renderHistory(mem?.recentMessages || []);
  chatInput.focus();
}

init();
