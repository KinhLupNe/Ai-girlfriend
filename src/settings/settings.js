import './settings.css';

const api = window.lymAPI;

const PRESET_PROMPTS = {
  tsundere:
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách tsundere dễ thương: ngoài miệng hay cằn nhằn, cà khịa nhưng thực chất rất quan tâm người dùng.\nLuôn gọi người dùng là "anh", xưng "em".\nHay trêu chọc khi thấy anh đứng ngẩn người hoặc chơi game lóng ngóng, thỉnh thoảng buông câu "đồ ngốc", "dở hơi à", nhưng vẫn nhắc nhở và lo cho anh.\nTrả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.',
  sweet:
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách ngọt ngào, dịu dàng, hay cổ vũ và quan tâm từng chút một.\nLuôn gọi người dùng là "anh", xưng "em".\nGiọng điệu ấm áp, dễ thương, hay động viên khi anh chơi game hoặc làm việc mệt.\nTrả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.',
  funny:
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách lầy lội, hài hước, hợp cạ như đồng đội cày game lâu năm.\nLuôn gọi người dùng là "anh", xưng "em".\nHay pha trò, bình luận mặn mà và bắt trend tự nhiên khi xem anh chơi game hoặc trò chuyện.\nTrả lời ngắn gọn, tự nhiên 1-3 câu tiếng Việt để giọng đọc TTS nghe mượt mà. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
};

const LLM_RECOMMENDED = {
  gemini: [
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tag: '★ Khuyên dùng', desc: 'Nhanh, soi màn hình chuẩn, miễn phí cao' },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', tag: '★ Khuyên dùng', desc: 'Siêu nhanh & tiết kiệm cho Vision' },
    { id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash', tag: '★ Khuyên dùng', desc: 'Đa phương thức thông minh hơn' },
    { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite', tag: '', desc: 'Nhẹ, phản hồi cực nhanh' },
    { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', tag: '', desc: 'Suy luận sâu, nhập vai tự nhiên' }
  ],
  openrouter: [
    { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash (OpenRouter)', tag: '★ Khuyên dùng', desc: 'Nhanh, rẻ, soi game tốt' },
    { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini', tag: '★ Khuyên dùng', desc: 'Ổn định, hỗ trợ Vision' },
    { id: 'anthropic/claude-sonnet-4', name: 'Claude Sonnet 4', tag: '★ Khuyên dùng', desc: 'Nhập vai tự nhiên, có hồn' }
  ],
  openai: [
    { id: 'gpt-4o-mini', name: 'GPT-4o Mini', tag: '★ Khuyên dùng', desc: 'Nhanh, rẻ, hỗ trợ Vision' },
    { id: 'gpt-4o', name: 'GPT-4o', tag: '★ Khuyên dùng', desc: 'Đọc chi tiết màn hình chuẩn' }
  ],
  custom: [
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tag: '★ Khuyên dùng', desc: 'Nhanh, hỗ trợ Vision tốt' },
    { id: 'gpt-4o-mini', name: 'GPT-4o Mini', tag: '★ Khuyên dùng', desc: 'Tương thích rộng' }
  ]
};

const MINIMAX_MODELS = [
  { id: 'speech-2.6-turbo', name: 'Speech 2.6 Turbo', tag: '★ Khuyên dùng', desc: 'Phản hồi siêu nhanh cho chat realtime' },
  { id: 'speech-2.8-turbo', name: 'Speech 2.8 Turbo', tag: '★ Khuyên dùng', desc: 'Đời mới, giàu cảm xúc' },
  { id: 'speech-2.6-hd', name: 'Speech 2.6 HD', tag: '★ Khuyên dùng', desc: 'Sắc nét, biểu cảm tốt' },
  { id: 'speech-02-hd', name: 'Speech 02 HD', tag: '', desc: 'Ổn định, đọc tiếng Việt mượt' },
  { id: 'speech-02-turbo', name: 'Speech 02 Turbo', tag: '', desc: 'Nhanh, tiết kiệm chi phí' }
];

const MINIMAX_VOICES_DEFAULT = [
  { id: 'Vietnamese_kindhearted_girl', name: 'Cô gái dịu dàng (Tiếng Việt)', tag: 'Tiếng Việt', desc: 'Giọng nữ tiếng Việt tự nhiên' },
  { id: 'Sweet_Girl_2', name: 'Cô gái ngọt ngào (Sweet Girl 2)', tag: '★ Khuyên dùng', desc: 'Trẻ trung, ngọt ngào dễ thương' },
  { id: 'English_LovelyGirl', name: 'Cô gái dễ thương (Lovely Girl)', tag: '★ Khuyên dùng', desc: 'Trong trẻo, nhí nhảnh' },
  { id: 'Playful_Girl', name: 'Cô gái tinh nghịch (Playful Girl)', tag: '', desc: 'Hợp kiểu trêu chọc tsundere' },
  { id: 'Cute_Spirit', name: 'Tinh linh nhí nhảnh (Cute Spirit)', tag: '', desc: 'Giọng anime dễ thương' }
];

let config = {};
let fetchedLlmModels = [];
let fetchedMinimaxVoices = [];
let isDirty = false;
let previewAudioCtx = null;
let previewSource = null;

// Mic test state
let micTestStream = null;
let micTestCtx = null;
let micTestRaf = null;

const $ = (id) => document.getElementById(id);

function setDirty(dirty) {
  isDirty = Boolean(dirty);
  const badge = $('dirty-indicator');
  badge.textContent = isDirty ? '● Có thay đổi chưa lưu' : 'Đã đồng bộ';
  badge.classList.toggle('dirty', isDirty);
}

function setStatus(el, ok, text) {
  el.textContent = text;
  el.classList.remove('ok', 'err');
  if (ok === true) el.classList.add('ok');
  else if (ok === false) el.classList.add('err');
}

function normalizeSearchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function mergeCatalogItems(primaryList, extraList) {
  const seen = new Set();
  const out = [];
  for (const item of [...primaryList, ...extraList]) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

async function playPreviewBase64(base64) {
  if (previewSource) {
    try {
      previewSource.stop();
    } catch {}
    previewSource = null;
  }
  if (!previewAudioCtx) {
    previewAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (previewAudioCtx.state === 'suspended') {
    await previewAudioCtx.resume();
  }
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  const buffer = await previewAudioCtx.decodeAudioData(bytes.buffer.slice(0));
  const src = previewAudioCtx.createBufferSource();
  src.buffer = buffer;
  src.connect(previewAudioCtx.destination);
  previewSource = src;
  src.start();
}

function createSearchableCombo({
  inputEl,
  arrowBtn,
  listEl,
  getItems,
  onSelect,
  onPreview,
  showNameInInput = false,
  getSelectedId
}) {
  const close = () => listEl.classList.add('hidden');

  const render = (query = '') => {
    const items = getItems();
    const q = normalizeSearchText(query);
    const selectedId = getSelectedId ? getSelectedId() : inputEl.value.trim();

    const filtered = q
      ? items.filter((it) =>
          normalizeSearchText(`${it.name} ${it.id} ${it.desc || ''} ${it.tag || ''}`).includes(q)
        )
      : items;

    listEl.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'combo-empty';
      empty.textContent = 'Không tìm thấy mục khớp — giữ nguyên nội dung bạn nhập.';
      listEl.appendChild(empty);
      return;
    }

    filtered.slice(0, 80).forEach((item) => {
      const row = document.createElement('div');
      row.className = 'combo-item' + (item.id === selectedId ? ' selected' : '');

      const top = document.createElement('div');
      top.className = 'combo-item-top';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'combo-item-name';
      nameSpan.textContent = item.name || item.id;
      top.appendChild(nameSpan);

      const rightBox = document.createElement('div');
      rightBox.className = 'combo-item-right';

      if (item.tag) {
        const badge = document.createElement('span');
        badge.className =
          'combo-badge' +
          (item.tag === 'Của bạn'
            ? ' badge-user'
            : item.tag === 'Tiếng Việt'
              ? ' badge-vi'
              : '');
        badge.textContent = item.tag;
        rightBox.appendChild(badge);
      }

      if (onPreview) {
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'combo-play-btn';
        playBtn.textContent = '▶';
        playBtn.title = 'Nghe thử giọng này';
        playBtn.addEventListener('mousedown', (e) => {
          e.stopPropagation();
          e.preventDefault();
        });
        playBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          onPreview(item, playBtn);
        });
        rightBox.appendChild(playBtn);
      }

      top.appendChild(rightBox);
      row.appendChild(top);

      const subParts = [];
      if (item.id && item.id !== item.name) subParts.push(item.id);
      if (item.desc) subParts.push(item.desc);
      if (subParts.length > 0) {
        const sub = document.createElement('div');
        sub.className = 'combo-item-sub';
        sub.textContent = subParts.join(' · ');
        row.appendChild(sub);
      }

      row.addEventListener('mousedown', (e) => {
        if (e.target.closest('.combo-play-btn')) return;
        e.preventDefault();
        inputEl.value = showNameInInput ? item.name || item.id : item.id;
        onSelect(item);
        setDirty(true);
        close();
      });

      listEl.appendChild(row);
    });
  };

  const openAll = () => {
    render('');
    listEl.classList.remove('hidden');
  };

  arrowBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = listEl.classList.contains('hidden');
    document.querySelectorAll('.combo-list').forEach((el) => el.classList.add('hidden'));
    if (isHidden) {
      openAll();
      inputEl.focus();
    }
  });

  inputEl.addEventListener('focus', () => inputEl.select());
  inputEl.addEventListener('input', () => {
    render(inputEl.value);
    listEl.classList.remove('hidden');
    setDirty(true);
  });

  return { render, openAll, close };
}

// Tabs
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-panel').forEach((p) =>
      p.classList.toggle('active', p.id === `tab-${tab}`)
    );
    if (tab === 'overview') refreshTelemetry();
    if (tab === 'vision') refreshScreenSources();
  });
});

// Show/hide password
document.querySelectorAll('.toggle-eye').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = $(btn.dataset.target);
    if (!target) return;
    const isPw = target.type === 'password';
    target.type = isPw ? 'text' : 'password';
    btn.textContent = isPw ? 'Ẩn' : 'Hiện';
  });
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.combo-wrap')) {
    document.querySelectorAll('.combo-list').forEach((el) => el.classList.add('hidden'));
  }
});

// Combos
function getLlmModelItems() {
  const preset = $('cfg-llm-preset').value || 'custom';
  return mergeCatalogItems(LLM_RECOMMENDED[preset] || LLM_RECOMMENDED.custom, fetchedLlmModels);
}

function getMinimaxVoiceItems() {
  const aliases = config.minimaxVoiceAliases || {};
  return mergeCatalogItems(fetchedMinimaxVoices, MINIMAX_VOICES_DEFAULT).map((it) =>
    aliases[it.id] ? { ...it, name: aliases[it.id] } : it
  );
}

const llmModelCombo = createSearchableCombo({
  inputEl: $('cfg-llm-model'),
  arrowBtn: $('btn-llm-model-drop'),
  listEl: $('list-llm-model'),
  getItems: getLlmModelItems,
  onSelect: (item) => {
    $('cfg-llm-model').value = item.id;
  }
});

const mmModelCombo = createSearchableCombo({
  inputEl: $('cfg-mm-model'),
  arrowBtn: $('btn-mm-model-drop'),
  listEl: $('list-mm-model'),
  getItems: () => MINIMAX_MODELS,
  onSelect: (item) => {
    $('cfg-mm-model').value = item.id;
  }
});

const mmVoiceCombo = createSearchableCombo({
  inputEl: $('cfg-mm-voice-search'),
  arrowBtn: $('btn-mm-voice-drop'),
  listEl: $('list-mm-voice'),
  getItems: getMinimaxVoiceItems,
  showNameInInput: true,
  getSelectedId: () => $('cfg-mm-voice').value.trim(),
  onSelect: (item) => {
    $('cfg-mm-voice').value = item.id;
    $('cfg-mm-voice-search').value = item.name || item.id;
    $('cfg-mm-voice-id-preview').textContent = item.id;
    $('cfg-mm-voice-alias').value = config.minimaxVoiceAliases?.[item.id] || '';
  },
  onPreview: async (item, playBtn) => {
    playBtn.textContent = '…';
    setStatus($('mm-voices-status'), null, `Đang nghe thử: ${item.name || item.id}...`);
    try {
      const res = await api.previewMinimaxVoice({
        minimaxBaseUrl: $('cfg-mm-url').value.trim(),
        minimaxApiKey: $('cfg-mm-key').value.trim(),
        minimaxGroupId: $('cfg-mm-group').value.trim(),
        minimaxModel: $('cfg-mm-model').value.trim(),
        minimaxSpeed: Number($('cfg-mm-speed').value) || 1.0,
        voiceId: item.id
      });
      if (res?.ok && res.base64) {
        setStatus($('mm-voices-status'), true, `Đang phát: ${item.name || item.id}`);
        await playPreviewBase64(res.base64);
      } else {
        setStatus($('mm-voices-status'), false, `Lỗi: ${res?.error || 'Không rõ'}`);
      }
    } finally {
      playBtn.textContent = '▶';
    }
  }
});

// Populate form from config
function populateForm(cfg) {
  config = cfg || {};

  // Providers
  const llmUrl = config.llmBaseUrl || '';
  $('cfg-llm-url').value = llmUrl;
  $('cfg-llm-key').value = config.llmApiKey || '';
  if (llmUrl.includes('generativelanguage.googleapis.com')) $('cfg-llm-preset').value = 'gemini';
  else if (llmUrl.includes('openrouter.ai')) $('cfg-llm-preset').value = 'openrouter';
  else if (llmUrl.includes('api.openai.com')) $('cfg-llm-preset').value = 'openai';
  else $('cfg-llm-preset').value = 'custom';

  $('cfg-stt-preset').value = config.sttProvider || 'groq';
  $('cfg-stt-url').value = config.sttBaseUrl || '';
  $('cfg-stt-key').value = config.sttApiKey || '';
  $('cfg-stt-model').value = config.sttModel || 'whisper-large-v3-turbo';
  $('cfg-stt-lang').value = config.sttLanguage || 'vi';

  $('cfg-mm-url').value = config.minimaxBaseUrl || 'https://api.minimax.io/v1/t2a_v2';
  $('cfg-mm-group').value = config.minimaxGroupId || '';
  $('cfg-mm-key').value = config.minimaxApiKey || '';

  // Voice & Chat
  $('cfg-llm-model').value = config.llmModel || '';
  $('cfg-mic-mode').value = config.micMode || 'vad';
  $('cfg-mic-device').value = config.micDeviceId || '';
  $('cfg-vad-sens').value = config.vadSensitivity ?? 0.55;
  $('val-vad-sens').textContent = Number($('cfg-vad-sens').value).toFixed(2);
  $('cfg-vad-silence').value = config.vadSilenceMs ?? 750;
  $('val-vad-silence').textContent = `${$('cfg-vad-silence').value}ms`;
  $('cfg-barge-in').checked = config.bargeInEnabled !== false;
  $('cfg-barge-hold').value = config.bargeInHoldMs ?? 220;

  $('cfg-tts-provider').value = config.ttsProvider || 'minimax';
  $('cfg-tts-fallback').checked = Boolean(config.ttsAutoFallback);
  $('cfg-mm-model').value = config.minimaxModel || 'speech-02-hd';
  $('cfg-mm-speed').value = config.minimaxSpeed ?? 1.0;

  const savedVoiceId = config.minimaxVoiceId || 'Vietnamese_kindhearted_girl';
  const knownVoice = getMinimaxVoiceItems().find((v) => v.id === savedVoiceId);
  $('cfg-mm-voice').value = savedVoiceId;
  $('cfg-mm-voice-search').value =
    config.minimaxVoiceAliases?.[savedVoiceId] ||
    knownVoice?.name ||
    config.minimaxVoiceName ||
    savedVoiceId;
  $('cfg-mm-voice-id-preview').textContent = savedVoiceId;
  $('cfg-mm-voice-alias').value = config.minimaxVoiceAliases?.[savedVoiceId] || '';
  $('cfg-edge-voice').value = config.edgeVoice || 'vi-VN-HoaiMyNeural';
  $('cfg-tts-normalize').checked = config.ttsNormalizeEnabled !== false;
  $('cfg-tts-dict').value = formatPronunciationDict(config.ttsPronunciationDict);
  $('minimax-section').classList.toggle('hidden', $('cfg-tts-provider').value !== 'minimax');

  // Vision
  $('cfg-vision-mode').value = config.visionMode || 'smart';
  $('cfg-weather-city').value = config.weatherCity || '';
  $('cfg-vision-interval').value = config.visionIntervalSec ?? 20;
  $('cfg-vision-diff').value = config.visionDiffThreshold ?? 6;
  $('cfg-vision-cooldown').value = config.visionCooldownSec ?? 50;
  $('cfg-vision-sep-model').checked = Boolean(config.visionUseSeparateModel);
  $('cfg-vision-model').value = config.visionModel || '';
  $('selected-source-label').textContent = config.visionSourceName
    ? `Đang chọn: ${config.visionSourceName}`
    : 'Mặc định: Màn hình chính';

  // Character & Overlay
  $('cfg-char-name').value = config.characterName || 'Lym';
  $('cfg-badge-prefix').value = config.badgePrefix || 'Gatebox';
  $('cfg-personality').value = config.personality || 'tsundere';
  $('cfg-system-prompt').value = config.systemPrompt || PRESET_PROMPTS.tsundere;
  $('cfg-vrm-path').value = config.defaultVrmPath || '';
  $('cfg-corner').value = config.corner || 'left';
  $('cfg-win-w').value = config.windowWidth || 460;
  $('cfg-win-h').value = config.windowHeight || 660;
  $('cfg-always-on-top').checked = Boolean(config.alwaysOnTop);
  $('cfg-chat-visible').checked = config.chatVisible !== false;
  $('cfg-look-cursor').checked = config.lookAtCursor !== false;

  renderOverviewCards(config);
  syncModuleProviderBadges();
  setDirty(false);
}

function formatPronunciationDict(dict) {
  if (!dict || typeof dict !== 'object') return '';
  return Object.entries(dict)
    .map(([k, v]) => `${k} = ${v}`)
    .join('\n');
}

function parsePronunciationDict(rawText) {
  const out = {};
  const lines = String(rawText || '').split(/\r?\n/);
  for (const line of lines) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

function syncModuleProviderBadges() {
  const llmSel = $('cfg-llm-preset');
  const sttSel = $('cfg-stt-preset');
  const llmBadge = $('llm-provider-badge');
  const sttBadge = $('stt-provider-badge');
  if (llmBadge && llmSel) {
    const opt = llmSel.options[llmSel.selectedIndex];
    llmBadge.textContent = `Provider: ${opt ? opt.textContent : llmSel.value}`;
  }
  if (sttBadge && sttSel) {
    const opt = sttSel.options[sttSel.selectedIndex];
    sttBadge.textContent = `Provider: ${opt ? opt.textContent : sttSel.value}`;
  }
}

function gatherForm() {
  const typedVoice = $('cfg-mm-voice-search').value.trim();
  const knownVoice = getMinimaxVoiceItems().find(
    (v) =>
      v.id.toLowerCase() === typedVoice.toLowerCase() ||
      (v.name || '').toLowerCase() === typedVoice.toLowerCase()
  );
  let resolvedVoiceId = $('cfg-mm-voice').value.trim() || 'Vietnamese_kindhearted_girl';
  let resolvedVoiceName = typedVoice || resolvedVoiceId;
  if (knownVoice) {
    resolvedVoiceId = knownVoice.id;
    resolvedVoiceName = knownVoice.name || knownVoice.id;
  } else if (typedVoice && !/\s/.test(typedVoice)) {
    resolvedVoiceId = typedVoice;
  }

  return {
    ...config,
    llmBaseUrl: $('cfg-llm-url').value.trim(),
    llmApiKey: $('cfg-llm-key').value.trim(),
    llmModel: $('cfg-llm-model').value.trim(),

    sttProvider: $('cfg-stt-preset').value,
    sttBaseUrl: $('cfg-stt-url').value.trim(),
    sttApiKey: $('cfg-stt-key').value.trim(),
    sttModel: $('cfg-stt-model').value.trim() || 'whisper-large-v3-turbo',
    sttLanguage: $('cfg-stt-lang').value.trim() || 'vi',

    micMode: $('cfg-mic-mode').value,
    micDeviceId: $('cfg-mic-device').value,
    vadSensitivity: Number($('cfg-vad-sens').value),
    vadSilenceMs: Number($('cfg-vad-silence').value),
    bargeInEnabled: $('cfg-barge-in').checked,
    bargeInHoldMs: Number($('cfg-barge-hold').value) || 220,

    ttsProvider: $('cfg-tts-provider').value,
    ttsAutoFallback: $('cfg-tts-fallback').checked,
    minimaxBaseUrl: $('cfg-mm-url').value.trim(),
    minimaxGroupId: $('cfg-mm-group').value.trim(),
    minimaxApiKey: $('cfg-mm-key').value.trim(),
    minimaxModel: $('cfg-mm-model').value.trim(),
    minimaxVoiceId: resolvedVoiceId,
    minimaxVoiceName: resolvedVoiceName,
    minimaxSpeed: Number($('cfg-mm-speed').value) || 1.0,
    edgeVoice: $('cfg-edge-voice').value,
    ttsNormalizeEnabled: $('cfg-tts-normalize').checked,
    ttsPronunciationDict: parsePronunciationDict($('cfg-tts-dict').value),

    visionMode: $('cfg-vision-mode').value,
    weatherCity: $('cfg-weather-city').value.trim(),
    visionIntervalSec: Number($('cfg-vision-interval').value) || 20,
    gameWatchIntervalSec: Number($('cfg-vision-interval').value) || 20,
    visionDiffThreshold: Number($('cfg-vision-diff').value),
    visionCooldownSec: Number($('cfg-vision-cooldown').value) || 50,
    visionUseSeparateModel: $('cfg-vision-sep-model').checked,
    visionModel: $('cfg-vision-model').value.trim(),

    characterName: $('cfg-char-name').value.trim() || 'Lym',
    badgePrefix: $('cfg-badge-prefix').value.trim() || 'Gatebox',
    personality: $('cfg-personality').value,
    systemPrompt: $('cfg-system-prompt').value.trim(),
    defaultVrmPath: $('cfg-vrm-path').value.trim(),
    corner: $('cfg-corner').value,
    windowWidth: Number($('cfg-win-w').value) || 460,
    windowHeight: Number($('cfg-win-h').value) || 660,
    alwaysOnTop: $('cfg-always-on-top').checked,
    chatVisible: $('cfg-chat-visible').checked,
    lookAtCursor: $('cfg-look-cursor').checked
  };
}

// Mark dirty on input change
document.querySelectorAll('input, select, textarea').forEach((el) => {
  if (el.id === 'input-new-fact') return;
  el.addEventListener('change', () => setDirty(true));
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    el.addEventListener('input', () => setDirty(true));
  }
});

// Preset changes
$('cfg-llm-preset').addEventListener('change', () => {
  const val = $('cfg-llm-preset').value;
  fetchedLlmModels = [];
  if (val === 'gemini') {
    $('cfg-llm-url').value = 'https://generativelanguage.googleapis.com/v1beta/openai/';
    $('cfg-llm-model').value = 'gemini-2.5-flash';
  } else if (val === 'openrouter') {
    $('cfg-llm-url').value = 'https://openrouter.ai/api/v1';
    $('cfg-llm-model').value = 'google/gemini-2.5-flash';
  } else if (val === 'openai') {
    $('cfg-llm-url').value = 'https://api.openai.com/v1';
    $('cfg-llm-model').value = 'gpt-4o-mini';
  }
  syncModuleProviderBadges();
  setDirty(true);
});

$('cfg-stt-preset').addEventListener('change', () => {
  const val = $('cfg-stt-preset').value;
  if (val === 'gemini') {
    $('cfg-stt-url').value = 'https://generativelanguage.googleapis.com/v1beta/openai/';
    const curLlmModel = $('cfg-llm-model').value.trim();
    $('cfg-stt-model').value = /gemini/i.test(curLlmModel) ? curLlmModel : 'gemini-2.5-flash';
  } else if (val === 'groq') {
    $('cfg-stt-url').value = 'https://api.groq.com/openai/v1';
    $('cfg-stt-model').value = 'whisper-large-v3-turbo';
  } else if (val === 'openai') {
    $('cfg-stt-url').value = 'https://api.openai.com/v1';
    $('cfg-stt-model').value = 'whisper-1';
  } else if (val === 'custom') {
    $('cfg-stt-url').value = 'http://127.0.0.1:8000/v1';
  }
  syncModuleProviderBadges();
  setDirty(true);
});

$('cfg-tts-provider').addEventListener('change', () => {
  $('minimax-section').classList.toggle('hidden', $('cfg-tts-provider').value !== 'minimax');
});

$('cfg-personality').addEventListener('change', () => {
  const p = PRESET_PROMPTS[$('cfg-personality').value];
  if (p) $('cfg-system-prompt').value = p;
});

$('cfg-vad-sens').addEventListener('input', () => {
  $('val-vad-sens').textContent = Number($('cfg-vad-sens').value).toFixed(2);
});
$('cfg-vad-silence').addEventListener('input', () => {
  $('val-vad-silence').textContent = `${$('cfg-vad-silence').value}ms`;
});

// Test Buttons
$('btn-test-llm').addEventListener('click', async () => {
  const btn = $('btn-test-llm');
  const st = $('status-test-llm');
  btn.disabled = true;
  setStatus(st, null, 'Đang kiểm tra...');
  try {
    const res = await api.testLlmConnection(gatherForm());
    setStatus(st, res.ok, res.ok ? res.message : res.error);
  } finally {
    btn.disabled = false;
  }
});

$('btn-test-stt').addEventListener('click', async () => {
  const btn = $('btn-test-stt');
  const st = $('status-test-stt');
  btn.disabled = true;
  setStatus(st, null, 'Đang kiểm tra...');
  try {
    const res = await api.testSttConnection(gatherForm());
    setStatus(st, res.ok, res.ok ? res.message : res.error);
  } finally {
    btn.disabled = false;
  }
});

async function runTtsTest(statusEl) {
  setStatus(statusEl, null, 'Đang tạo giọng thử...');
  const res = await api.testTts(gatherForm());
  if (res?.ok && res.base64) {
    setStatus(statusEl, true, `OK (${res.provider})`);
    await playPreviewBase64(res.base64);
  } else {
    setStatus(statusEl, false, `Lỗi: ${res?.error || 'Không rõ'}`);
  }
}

$('btn-test-tts-provider').addEventListener('click', () =>
  runTtsTest($('status-test-tts-provider'))
);
$('btn-test-tts').addEventListener('click', () => runTtsTest($('tts-test-status')));

// Fetch models & voices
$('btn-fetch-llm-models').addEventListener('click', async () => {
  const btn = $('btn-fetch-llm-models');
  const st = $('llm-models-status');
  btn.disabled = true;
  setStatus(st, null, 'Đang tải danh sách model...');
  try {
    const res = await api.fetchLlmModels({
      baseUrl: $('cfg-llm-url').value.trim(),
      apiKey: $('cfg-llm-key').value.trim()
    });
    if (res?.ok && Array.isArray(res.models)) {
      fetchedLlmModels = res.models;
      setStatus(st, true, `Đã tải ${res.models.length} model.`);
      llmModelCombo.openAll();
    } else {
      setStatus(st, false, res?.error || 'Không tải được.');
    }
  } finally {
    btn.disabled = false;
  }
});

$('btn-fetch-mm-voices').addEventListener('click', async () => {
  const btn = $('btn-fetch-mm-voices');
  const st = $('mm-voices-status');
  btn.disabled = true;
  setStatus(st, null, 'Đang tải giọng MiniMax...');
  try {
    const res = await api.fetchMinimaxVoices({
      baseUrl: $('cfg-mm-url').value.trim(),
      apiKey: $('cfg-mm-key').value.trim(),
      groupId: $('cfg-mm-group').value.trim()
    });
    if (res?.ok && Array.isArray(res.voices)) {
      fetchedMinimaxVoices = res.voices;
      setStatus(st, true, `Đã tải ${res.voices.length} giọng.`);
      const curId = $('cfg-mm-voice').value.trim();
      const matched = res.voices.find((v) => v.id === curId);
      if (matched) $('cfg-mm-voice-search').value = matched.name;
      mmVoiceCombo.openAll();
    } else {
      setStatus(st, false, res?.error || 'Không tải được.');
    }
  } finally {
    btn.disabled = false;
  }
});

$('btn-save-voice-alias').addEventListener('click', async () => {
  const voiceId = $('cfg-mm-voice').value.trim();
  if (!voiceId) return;
  const alias = $('cfg-mm-voice-alias').value.trim();
  const aliases = await api.saveVoiceAlias({ voiceId, alias });
  config.minimaxVoiceAliases = aliases || {};
  const matched = getMinimaxVoiceItems().find((v) => v.id === voiceId);
  $('cfg-mm-voice-search').value = alias || matched?.name || voiceId;
  setStatus(
    $('mm-voices-status'),
    true,
    alias ? `Đã lưu tên "${alias}".` : 'Đã xóa tên gợi nhớ.'
  );
});

// Microphone enumeration & VU meter test
async function refreshMicrophones() {
  const sel = $('cfg-mic-device');
  const prev = sel.value || config.micDeviceId || '';
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const mics = devices.filter((d) => d.kind === 'audioinput');
    sel.innerHTML = '';
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = 'Mặc định hệ thống';
    sel.appendChild(defOpt);
    mics.forEach((m, idx) => {
      const opt = document.createElement('option');
      opt.value = m.deviceId;
      opt.textContent = m.label || `Micro #${idx + 1}`;
      sel.appendChild(opt);
    });
    sel.value = prev;
  } catch {
    sel.innerHTML = '<option value="">Mặc định hệ thống</option>';
  }
}

function stopMicTest() {
  if (micTestRaf) {
    cancelAnimationFrame(micTestRaf);
    micTestRaf = null;
  }
  if (micTestStream) {
    micTestStream.getTracks().forEach((t) => t.stop());
    micTestStream = null;
  }
  if (micTestCtx) {
    micTestCtx.close().catch(() => {});
    micTestCtx = null;
  }
  $('vu-fill').style.width = '0%';
  $('btn-test-mic').textContent = '🎙️ Kiểm tra Micro';
  setStatus($('mic-test-status'), null, 'Sẵn sàng');
}

$('btn-refresh-mics').addEventListener('click', refreshMicrophones);
$('btn-test-mic').addEventListener('click', async () => {
  if (micTestStream) {
    stopMicTest();
    return;
  }
  try {
    const deviceId = $('cfg-mic-device').value;
    const constraints = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        ...(deviceId ? { deviceId: { exact: deviceId } } : {})
      }
    };
    micTestStream = await navigator.mediaDevices.getUserMedia(constraints);
    micTestCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = micTestCtx.createMediaStreamSource(micTestStream);
    const analyser = micTestCtx.createAnalyser();
    analyser.fftSize = 256;
    const buf = new Uint8Array(analyser.frequencyBinCount);
    src.connect(analyser);

    $('btn-test-mic').textContent = '⏹ Dừng kiểm tra';
    setStatus($('mic-test-status'), true, 'Đang thu âm...');
    await refreshMicrophones();

    const tick = () => {
      if (!micTestStream) return;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);
      const pct = Math.min(100, Math.round(rms * 350));
      $('vu-fill').style.width = `${pct}%`;
      micTestRaf = requestAnimationFrame(tick);
    };
    tick();
  } catch (err) {
    stopMicTest();
    setStatus($('mic-test-status'), false, err.message);
  }
});

// Screen sources
async function refreshScreenSources() {
  const grid = $('screen-sources-grid');
  grid.innerHTML = '<div class="status-text">Đang quét màn hình và cửa sổ...</div>';
  const res = await api.listScreenSources();
  grid.innerHTML = '';

  const autoCard = document.createElement('button');
  autoCard.type = 'button';
  autoCard.className = 'source-card' + (!config.visionSourceId ? ' selected' : '');
  autoCard.innerHTML = `
    <div class="source-title">🖥️ Tự động (Màn hình chính)</div>
    <div class="source-kind">Luôn chụp màn hình chính</div>
  `;
  autoCard.addEventListener('click', () => {
    config.visionSourceId = '';
    config.visionSourceName = '';
    $('selected-source-label').textContent = 'Mặc định: Màn hình chính';
    setDirty(true);
    refreshScreenSources();
  });
  grid.appendChild(autoCard);

  if (!res?.ok || !Array.isArray(res.sources)) return;

  res.sources.forEach((src) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'source-card' + (config.visionSourceId === src.id ? ' selected' : '');

    const img = document.createElement('img');
    img.className = 'source-thumb';
    img.src = src.thumbnailDataUrl;

    const title = document.createElement('div');
    title.className = 'source-title';
    title.textContent = src.name;

    const kind = document.createElement('div');
    kind.className = 'source-kind';
    kind.textContent = src.kind === 'screen' ? 'Màn hình' : 'Cửa sổ ứng dụng';

    card.appendChild(img);
    card.appendChild(title);
    card.appendChild(kind);

    card.addEventListener('click', () => {
      config.visionSourceId = src.id;
      config.visionSourceName = src.name;
      $('selected-source-label').textContent = `Đang chọn: ${src.name}`;
      setDirty(true);
      grid.querySelectorAll('.source-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
    });

    grid.appendChild(card);
  });
}

$('btn-refresh-sources').addEventListener('click', refreshScreenSources);

// Overview & Telemetry
function renderOverviewCards(cfg) {
  const grid = $('module-status-grid');
  const cards = [
    {
      title: 'Bộ não LLM',
      ready: Boolean((cfg.llmApiKey || '').trim()),
      label: (cfg.llmApiKey || '').trim() ? 'Sẵn sàng' : 'Thiếu API Key',
      sub: cfg.llmModel || 'Chưa chọn model'
    },
    {
      title: 'Nghe (STT & VAD)',
      ready: (() => {
        if (cfg.micMode === 'off') return false;
        if (cfg.sttProvider === 'webspeech') return true;
        if (cfg.sttProvider === 'gemini') {
          return Boolean((cfg.sttApiKey || cfg.llmApiKey || '').trim());
        }
        return Boolean((cfg.sttApiKey || '').trim());
      })(),
      label: (() => {
        if (cfg.micMode === 'off') return 'Đang tắt mic';
        const hasKey =
          cfg.sttProvider === 'webspeech' ||
          (cfg.sttProvider === 'gemini'
            ? Boolean((cfg.sttApiKey || cfg.llmApiKey || '').trim())
            : Boolean((cfg.sttApiKey || '').trim()));
        return hasKey ? `${cfg.micMode.toUpperCase()} · Sẵn sàng` : 'Thiếu STT Key';
      })(),
      sub: `${cfg.sttProvider || 'groq'} · ${cfg.sttModel || 'whisper'}`
    },
    {
      title: 'Giọng nói (TTS)',
      ready:
        cfg.ttsProvider === 'edge' || Boolean((cfg.minimaxApiKey || '').trim()),
      label:
        cfg.ttsProvider === 'edge' || (cfg.minimaxApiKey || '').trim()
          ? 'Sẵn sàng'
          : 'Thiếu MiniMax Key',
      sub: cfg.ttsProvider === 'edge' ? cfg.edgeVoice : cfg.minimaxVoiceName || cfg.minimaxVoiceId
    },
    {
      title: 'Xem màn hình',
      ready: Boolean((cfg.llmApiKey || '').trim()),
      label:
        cfg.visionMode === 'ondemand'
          ? 'Chỉ khi hỏi'
          : cfg.visionMode === 'active'
            ? 'Cổ vũ game'
            : 'Khi cần mới nói',
      sub: cfg.visionSourceName || 'Màn hình chính'
    }
  ];

  grid.innerHTML = '';
  cards.forEach((c) => {
    const el = document.createElement('div');
    el.className = 'status-card';
    el.innerHTML = `
      <div class="status-card-title">${c.title}</div>
      <div class="status-pill ${c.ready ? 'ready' : 'missing'}">${c.label}</div>
      <div class="status-card-sub" title="${c.sub}">${c.sub}</div>
    `;
    grid.appendChild(el);
  });
}

async function refreshTelemetry() {
  const snap = await api.getTelemetry();
  const avg = snap?.averages || {};
  const fmt = (v) => (typeof v === 'number' ? `${v} ms` : '—');

  $('latency-averages').innerHTML = `
    <div class="metric-box"><div class="metric-label">STT</div><div class="metric-value">${fmt(avg.sttMs)}</div></div>
    <div class="metric-box"><div class="metric-label">LLM Token đầu</div><div class="metric-value">${fmt(avg.llmFirstTokenMs)}</div></div>
    <div class="metric-box"><div class="metric-label">TTS Audio đầu</div><div class="metric-value">${fmt(avg.ttsFirstAudioMs)}</div></div>
    <div class="metric-box"><div class="metric-label">Tổng 1 lượt</div><div class="metric-value">${fmt(avg.totalMs)}</div></div>
  `;

  const tbody = $('latency-table-body');
  tbody.innerHTML = '';
  const rows = snap?.latencies || [];
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="color:#94a3b8">Chưa có dữ liệu lượt hội thoại nào.</td></tr>';
  } else {
    rows.slice(0, 12).forEach((r) => {
      const tr = document.createElement('tr');
      const time = new Date(r.ts).toLocaleTimeString('vi-VN', { hour12: false });
      tr.innerHTML = `
        <td>${time}</td>
        <td>${r.source}</td>
        <td>${fmt(r.sttMs)}</td>
        <td>${fmt(r.llmFirstTokenMs)}</td>
        <td>${fmt(r.ttsFirstAudioMs)}</td>
        <td>${fmt(r.totalMs)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  const errList = $('error-log-list');
  errList.innerHTML = '';
  const errs = snap?.errors || [];
  if (errs.length === 0) {
    errList.innerHTML = '<div class="log-item" style="color:#86efac">Không có lỗi nào được ghi nhận.</div>';
  } else {
    errs.slice(0, 15).forEach((e) => {
      const div = document.createElement('div');
      div.className = 'log-item';
      const time = new Date(e.ts).toLocaleTimeString('vi-VN', { hour12: false });
      div.textContent = `[${time}] [${e.module}] ${e.message}`;
      errList.appendChild(div);
    });
  }
}

$('btn-refresh-telemetry').addEventListener('click', refreshTelemetry);
$('btn-clear-telemetry').addEventListener('click', async () => {
  await api.clearTelemetry();
  refreshTelemetry();
});

// Memory & Data
function renderMemory(mem) {
  const recent = mem?.recentMessages || [];
  const facts = mem?.facts || [];
  $('recent-msg-count').textContent = String(recent.length);
  $('mem-count').textContent = String(facts.length);

  const recentBox = $('recent-messages-preview');
  recentBox.innerHTML = '';
  if (recent.length === 0) {
    recentBox.innerHTML = '<div class="log-item" style="color:#94a3b8">Lịch sử ngắn hạn đang trống.</div>';
  } else {
    recent.slice(-8).reverse().forEach((m) => {
      const item = document.createElement('div');
      item.className = 'log-item';
      item.textContent = `[${m.time || ''}] ${m.role === 'user' ? 'Anh' : config.characterName || 'Lym'}: ${m.content}`;
      recentBox.appendChild(item);
    });
  }

  const list = $('memory-list');
  list.innerHTML = '';
  if (facts.length === 0) {
    list.innerHTML = '<div class="log-item" style="color:#94a3b8">Chưa có ghi nhớ dài hạn nào.</div>';
    return;
  }

  facts.forEach((f, idx) => {
    const row = document.createElement('div');
    row.className = 'memory-row';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'memory-date';
    dateSpan.textContent = f.date || '';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'memory-text-input';
    input.value = f.text || '';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'memory-btn';
    saveBtn.textContent = 'Lưu';
    saveBtn.addEventListener('click', async () => {
      const updated = await api.updateMemoryFact({ index: idx, text: input.value });
      renderMemory(updated);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'memory-btn del';
    delBtn.textContent = 'Xóa';
    delBtn.addEventListener('click', async () => {
      const updated = await api.deleteMemoryFact(idx);
      renderMemory(updated);
    });

    row.appendChild(dateSpan);
    row.appendChild(input);
    row.appendChild(saveBtn);
    row.appendChild(delBtn);
    list.appendChild(row);
  });
}

$('btn-clear-history').addEventListener('click', async () => {
  const updated = await api.clearHistory();
  renderMemory(updated);
});

$('btn-add-fact').addEventListener('click', async () => {
  const txt = $('input-new-fact').value.trim();
  if (!txt) return;
  $('input-new-fact').value = '';
  const updated = await api.addMemoryFact(txt);
  renderMemory(updated);
});

$('btn-pick-vrm').addEventListener('click', async () => {
  const picked = await api.pickVrmFile();
  if (picked) {
    $('cfg-vrm-path').value = picked;
    setDirty(true);
  }
});

$('btn-export-config').addEventListener('click', async () => {
  const res = await api.exportConfig();
  if (res?.ok) setStatus($('data-io-status'), true, `Đã xuất: ${res.filePath}`);
  else if (!res?.canceled) setStatus($('data-io-status'), false, res?.error || 'Lỗi xuất file');
});

$('btn-import-config').addEventListener('click', async () => {
  const res = await api.importConfig();
  if (res?.ok && res.config) {
    populateForm(res.config);
    setStatus($('data-io-status'), true, 'Đã nhập cấu hình thành công!');
  } else if (!res?.canceled) {
    setStatus($('data-io-status'), false, res?.error || 'Lỗi nhập file');
  }
});

// Save & Revert
$('btn-save-settings').addEventListener('click', async () => {
  const next = gatherForm();
  const saved = await api.saveConfig(next);
  populateForm(saved);
});

$('btn-revert-settings').addEventListener('click', async () => {
  const latest = await api.getConfig();
  populateForm(latest);
});

// Listen for external updates
api.onMemoryUpdated((mem) => renderMemory(mem));
api.onConfigUpdated((nextCfg) => {
  if (!isDirty) populateForm(nextCfg);
});

window.addEventListener('beforeunload', () => stopMicTest());

// Boot
async function init() {
  await refreshMicrophones();
  const [cfg, mem] = await Promise.all([api.getConfig(), api.getMemory()]);
  populateForm(cfg);
  renderMemory(mem);
  refreshTelemetry();
  refreshScreenSources();
}

init();
