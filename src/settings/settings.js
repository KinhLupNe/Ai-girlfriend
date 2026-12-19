import './settings.css';
import { SLOTS as MOTION_SLOTS } from '../motionLibrary.js';
import {
  AUDIENCE_OPTIONS,
  FRAME_LABELS,
  RELATION_CHOICES,
  SOCIAL_CHOICES,
  addressSummary,
  audienceBadge,
  cardPlan,
  choiceGender,
  derivedLines,
  edgeText,
  needsOpenConfirm,
  nameOf,
  needsSide,
  previewLine,
  relationEdgeFor,
  relationNote
} from './peopleView.js';
import { mountFamilyTree } from './familyTreeView.js';

const api = window.yuiismAPI;

const PRESET_PROMPTS = {
  tsundere:
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách tsundere dễ thương: ngoài miệng hay cằn nhằn, cà khịa nhưng thực chất rất quan tâm người dùng.\nLuôn gọi người dùng là "anh", xưng "em".\nHay trêu chọc khi thấy anh đứng ngẩn người hoặc chơi game lóng ngóng, thỉnh thoảng buông câu "đồ ngốc", "dở hơi à", nhưng vẫn nhắc nhở và lo cho anh.\nTrả lời ngắn gọn như nhắn tin: 1–3 tin, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.',
  sweet:
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách ngọt ngào, dịu dàng, hay cổ vũ và quan tâm từng chút một.\nLuôn gọi người dùng là "anh", xưng "em".\nGiọng điệu ấm áp, dễ thương, hay động viên khi anh chơi game hoặc làm việc mệt.\nTrả lời ngắn gọn như nhắn tin: 1–3 tin, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.',
  funny:
    'Bạn là bạn gái ảo tên {{NAME}}, tính cách lầy lội, hài hước, hợp cạ như đồng đội cày game lâu năm.\nLuôn gọi người dùng là "anh", xưng "em".\nHay pha trò, bình luận mặn mà và bắt trend tự nhiên khi xem anh chơi game hoặc trò chuyện.\nTrả lời ngắn gọn như nhắn tin: 1–3 tin, mỗi tin một dòng, tiếng Việt tự nhiên để giọng đọc TTS nghe mượt. Không dùng markdown, gạch đầu dòng hay ký hiệu lạ.'
};

const LLM_RECOMMENDED = {
  gemini: [
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tag: '★ Khuyên dùng', desc: 'Nhanh, soi màn hình chuẩn, miễn phí cao' },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', tag: '★ Khuyên dùng', desc: 'Model chat chính: nhanh, 500 lượt/ngày miễn phí' },
    { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite', tag: '★ Dự phòng & trí nhớ', desc: 'Đã tắt suy nghĩ: trả lời ~1–2 giây, 500 lượt/ngày riêng' },
    { id: 'gemma-4-26b-a4b-it', name: 'Gemma 4 26B', tag: 'Trí nhớ nền', desc: '14.400 lượt/ngày miễn phí, chậm và hay quá tải' },
    { id: 'gemma-4-31b-it', name: 'Gemma 4 31B', tag: 'Trí nhớ nền', desc: '14.400 lượt/ngày miễn phí, hay quá tải (503)' },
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

// 2.1f (11/12/2026): giá theo trang giá Fish, USD cho 1 triệu byte UTF-8.
const FISH_MODELS = [
  { id: 's3-pro-free', name: 'S3 Pro Free', tag: '★ Miễn phí', desc: '0 USD, có giới hạn dùng hợp lý' },
  { id: 's3-pro', name: 'S3 Pro', tag: '', desc: '15 USD / 1 triệu byte, mới nhất' },
  { id: 'drama-3', name: 'Drama 3', tag: 'Diễn xuất', desc: '50 USD / 1 triệu byte, chỉ đạo cảm xúc sâu nhất' },
  { id: 's2.1-pro', name: 'S2.1 Pro', tag: '', desc: '15 USD / 1 triệu byte' }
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
let fetchedFishVoices = [];
let isDirty = false;
let currentUsagePeriod = 'today';
let lastUsageSummary = null;
let charactersState = { characters: [], activeCharacterId: '' };
let editingCharacterId = '';
let editingAvatarDataUrl = '';
let previewAudioCtx = null;
let previewSource = null;

// Mic test state
let micTestStream = null;
let micTestCtx = null;
let micTestRaf = null;

const $ = (id) => document.getElementById(id);

const changedFields = new Set();

function setDirty(dirty, fieldId = '') {
  isDirty = Boolean(dirty);
  if (!isDirty) changedFields.clear();
  else changedFields.add(fieldId || `_${changedFields.size}`);
  const badge = $('dirty-indicator');
  badge.textContent = isDirty ? `● ${changedFields.size} thay đổi chưa lưu` : 'Đã đồng bộ';
  badge.classList.toggle('dirty', isDirty);
  $('save-bar')?.classList.toggle('visible', isDirty);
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
        setDirty(true, inputEl.id);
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
    setDirty(true, inputEl.id);
  });

  return { render, openAll, close };
}

// Tabs
const TAB_ALIASES = { providers: 'models', voice: 'speech' };

// ---- 2.3k: ô động tác (Cài đặt → Nhân vật → Động tác) ----
let motionSlotsDraft = {};
let motionSlotsSaved = {};
let motionLocalFiles = [];

function motionFileName(p) {
  return String(p || '').split(/[\\/]/).pop();
}

function renderMotionSlots() {
  const box = $('motion-slot-list');
  if (!box) return;
  box.innerHTML = '';
  const groups = { A: 'Đứng chờ', B: 'Phản ứng ngắn (Lym tự làm)', C: 'Biểu diễn (khi anh bảo)' };
  for (const [group, title] of Object.entries(groups)) {
    const head = document.createElement('div');
    head.className = 'motion-group';
    head.textContent = title;
    box.appendChild(head);
    for (const [id, def] of Object.entries(MOTION_SLOTS)) {
      if (def.group !== group) continue;
      // 19/12: mỗi ô là danh sách file (chọn nhiều một lúc), Lym bốc ngẫu nhiên.
      const custom = [].concat(motionSlotsDraft[id] || []);
      const localHave = [].concat(def.local || []).filter((f) => motionLocalFiles.includes(f));
      const fallback = localHave.length
        ? `mặc định: ${(def.pick === 'random' ? localHave : localHave.slice(0, 1)).map(motionFileName).join(', ')} (data/dong-tac)`
        : (def.defaults || []).length
          ? `có sẵn: ${(def.defaults || []).map((d) => motionFileName(d.file)).join(', ')}`
          : '';
      const setFiles = (files) => {
        const next = { ...motionSlotsDraft };
        if (files.length) next[id] = files;
        else delete next[id];
        motionSlotsDraft = next;
        renderMotionSlots();
        setDirty(true);
      };
      const row = document.createElement('div');
      row.className = 'motion-row';
      const label = document.createElement('span');
      label.className = 'motion-label';
      label.textContent = def.label;
      const file = document.createElement('span');
      file.className = 'motion-file';
      file.textContent = custom.length
        ? custom.length === 1
          ? motionFileName(custom[0])
          : `${custom.length} file, bốc ngẫu nhiên`
        : fallback || 'chưa có';
      file.title = custom.join('\n');
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'btn-secondary';
      pick.textContent = custom.length ? 'Thêm file' : 'Chọn file';
      pick.title = 'Giữ Ctrl để chọn nhiều file một lúc';
      pick.addEventListener('click', async () => {
        const picked = await api.pickVrmaFile({ multi: true });
        const list = [].concat(picked || []).filter(Boolean);
        if (!list.length) return;
        setFiles([...custom, ...list.filter((f) => !custom.includes(f))]);
      });
      row.append(label, file, pick);
      if (custom.length) {
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'btn-secondary';
        clear.textContent = custom.length > 1 ? 'Bỏ hết' : 'Bỏ';
        clear.addEventListener('click', () => setFiles([]));
        row.appendChild(clear);
      }
      if (custom.length || fallback) {
        const preview = document.createElement('button');
        preview.type = 'button';
        preview.className = 'btn-secondary';
        preview.textContent = 'Xem thử';
        preview.title = custom.length ? 'Lưu trước rồi mới xem thử được file vừa chọn' : '';
        preview.addEventListener('click', async () => {
          // Rà soát 2.3k: cửa sổ nhân vật đọc file đã lưu, nên file vừa chọn phải Lưu trước.
          if (JSON.stringify([].concat(motionSlotsDraft[id] || [])) !== JSON.stringify([].concat(motionSlotsSaved[id] || []))) {
            setStatus($('motion-slot-status'), false, 'Bấm Lưu trước rồi mới xem thử được file vừa chọn.');
            return;
          }
          const res = await api.previewMotion?.({ slot: id });
          setStatus($('motion-slot-status'), res?.ok !== false, res?.ok === false ? res.error || 'Không xem thử được' : `Đang cho Lym làm: ${def.label}`);
        });
        row.appendChild(preview);
      }
      box.appendChild(row);
      // Nhiều file: hiện từng file, bỏ riêng được.
      if (custom.length > 1) {
        const chips = document.createElement('div');
        chips.className = 'motion-chips';
        for (const f of custom) {
          const chip = document.createElement('span');
          chip.className = 'motion-chip';
          chip.title = f;
          chip.textContent = motionFileName(f);
          const x = document.createElement('button');
          x.type = 'button';
          x.className = 'motion-chip-x';
          x.textContent = '×';
          x.title = 'Bỏ file này';
          x.addEventListener('click', () => setFiles(custom.filter((g) => g !== f)));
          chip.appendChild(x);
          chips.appendChild(chip);
        }
        box.appendChild(chips);
      }
    }
  }
}

function switchTab(requested) {
  const tab = TAB_ALIASES[requested] || requested;
  if (!$(`tab-${tab}`)) return;
  document.querySelectorAll('.nav-item').forEach((b) =>
    b.classList.toggle('active', b.dataset.tab === tab)
  );
  document.querySelectorAll('.tab-panel').forEach((p) =>
    p.classList.toggle('active', p.id === `tab-${tab}`)
  );
  document.querySelector('.content-scroll')?.scrollTo(0, 0);
  if (tab === 'overview') {
    refreshTelemetry();
    refreshModelStatus();
    renderOverviewCards(config);
  }
  if (tab === 'system') {
    refreshTelemetry();
    refreshUsageSummary();
  }
  if (tab === 'vision') refreshScreenSources();
  if (tab === 'character') refreshCharacters();
  if (tab === 'memory') refreshMoodPanel();
  if (tab === 'people') refreshPeople();
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Show/hide password
$('btn-toggle-llm-keys')?.addEventListener('click', (e) => {
  const box = $('cfg-llm-keys');
  box.classList.toggle('revealed');
  e.currentTarget.textContent = box.classList.contains('revealed') ? 'Ẩn' : 'Hiện';
});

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

function getFishVoiceItems() {
  const aliases = config.fishVoiceAliases || {};
  return fetchedFishVoices.map((it) => (aliases[it.id] ? { ...it, name: aliases[it.id] } : it));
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

// Models that can answer chat requests (drop TTS, image, embedding, live audio...).
const NON_CHAT_MODEL_RE =
  /(tts|image|embedding|live|native-audio|transcribe|robotics|computer-use|translate|nano-banana|omni|decision|customtools|argon|carbon|hydrogen|neon)/i;

function getChatModelItems() {
  const fetched = fetchedLlmModels.filter((m) => m?.id && !NON_CHAT_MODEL_RE.test(m.id));
  return mergeCatalogItems(LLM_RECOMMENDED.gemini, fetched);
}

const NO_MODEL_ITEM = { id: '', name: '(Không dùng)', desc: 'Bỏ trống ô này' };

function createModelPicker(id, { allowEmpty = false } = {}) {
  const inputEl = $(id);
  const combo = createSearchableCombo({
    inputEl,
    arrowBtn: $(`btn-${id}-drop`),
    listEl: $(`list-${id}`),
    getItems: () => (allowEmpty ? [NO_MODEL_ITEM, ...getChatModelItems()] : getChatModelItems()),
    onSelect: (item) => {
      inputEl.value = item.id;
    }
  });
  // Click anywhere in the box opens the list: no typing needed.
  inputEl.addEventListener('click', () => {
    document.querySelectorAll('.combo-list').forEach((el) => el.classList.add('hidden'));
    combo.openAll();
  });
  return combo;
}

createModelPicker('cfg-llm-fb-model');
createModelPicker('cfg-mem-model');
createModelPicker('cfg-vision-model');
const MEM_CHAIN_IDS = ['cfg-mem-chain-1', 'cfg-mem-chain-2', 'cfg-mem-chain-3'];
MEM_CHAIN_IDS.forEach((id) => createModelPicker(id, { allowEmpty: true }));

// Load the provider's model list once so every picker shows real models.
async function preloadLlmModels() {
  if (fetchedLlmModels.length > 0 || !config?.llmApiKey) return;
  try {
    const res = await api.fetchLlmModels({ baseUrl: config.llmBaseUrl, apiKey: config.llmApiKey });
    if (res?.ok && Array.isArray(res.models)) fetchedLlmModels = res.models;
  } catch {
    // the recommended list still works offline
  }
}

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

const fishModelCombo = createSearchableCombo({
  inputEl: $('cfg-fish-model'),
  arrowBtn: $('btn-fish-model-drop'),
  listEl: $('list-fish-model'),
  getItems: () => FISH_MODELS,
  onSelect: (item) => {
    $('cfg-fish-model').value = item.id;
  }
});

function selectFishVoice(id, name) {
  $('cfg-fish-voice').value = id;
  $('cfg-fish-voice-search').value = name || id;
  $('cfg-fish-voice-id-preview').textContent = id || '(chưa chọn)';
  $('cfg-fish-voice-alias').value = config.fishVoiceAliases?.[id] || '';
}

const fishVoiceCombo = createSearchableCombo({
  inputEl: $('cfg-fish-voice-search'),
  arrowBtn: $('btn-fish-voice-drop'),
  listEl: $('list-fish-voice'),
  getItems: getFishVoiceItems,
  showNameInInput: true,
  getSelectedId: () => $('cfg-fish-voice').value.trim(),
  onSelect: (item) => selectFishVoice(item.id, item.name),
  onPreview: async (item, playBtn) => {
    playBtn.textContent = '…';
    setStatus($('fish-voices-status'), null, `Đang nghe thử: ${item.name || item.id}...`);
    try {
      const res = await api.previewMinimaxVoice({
        provider: 'fish',
        fishApiKey: $('cfg-fish-key').value.trim(),
        fishModel: $('cfg-fish-model').value.trim(),
        fishSpeed: Number($('cfg-fish-speed').value) || 1.0,
        voiceId: item.id
      });
      if (res?.ok && res.base64) {
        setStatus($('fish-voices-status'), true, `Đang phát: ${item.name || item.id}`);
        await playPreviewBase64(res.base64);
      } else {
        setStatus($('fish-voices-status'), false, `Lỗi: ${res?.error || 'Không rõ'}`);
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
  // 2.3d: the key list and which one is in use (only the last 4 characters shown).
  const keyList = Array.isArray(config.llmApiKeys) ? config.llmApiKeys : [];
  $('cfg-llm-keys').value = keyList.join('\n');
  const activeIdx = keyList.indexOf(String(config.llmApiKey || '').trim());
  $('llm-key-active').textContent =
    activeIdx >= 0 ? `Đang dùng key số ${activeIdx + 1}/${keyList.length} (…${keyList[activeIdx].slice(-4)})` : '';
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
  $('cfg-fish-key').value = config.fishApiKey || '';

  // Operations, Resilience & Pricing
  $('cfg-resilience-retries').value = config.resilienceMaxRetries ?? 1;
  $('cfg-llm-fb-enabled').checked = Boolean(config.llmFallbackEnabled);
  $('cfg-llm-fb-url').value = config.llmFallbackBaseUrl || '';
  $('cfg-llm-fb-model').value = config.llmFallbackModel || '';
  $('cfg-llm-fb-key').value = config.llmFallbackApiKey || '';

  $('cfg-stt-fb-enabled').checked = Boolean(config.sttFallbackEnabled);
  $('cfg-stt-fb-provider').value = config.sttFallbackProvider || 'gemini';
  $('cfg-stt-fb-url').value = config.sttFallbackBaseUrl || '';
  $('cfg-stt-fb-model').value = config.sttFallbackModel || '';
  $('cfg-stt-fb-key').value = config.sttFallbackApiKey || '';

  const pricing = config.usagePricing || {};
  $('cfg-price-llm-in').value = pricing.llmInputPer1M ?? 0.15;
  $('cfg-price-llm-out').value = pricing.llmOutputPer1M ?? 0.6;
  $('cfg-price-minimax').value = pricing.minimaxPer1MChars ?? 50.0;
  $('cfg-price-stt').value = pricing.sttPerHour ?? 0.04;
  $('cfg-price-vision').value = pricing.visionPerImage ?? 0.0005;

  // 4-Tier Memory Settings
  $('cfg-mem-auto-compress').checked = config.memoryAutoCompress !== false;
  $('cfg-mem-threshold').value = config.memoryCompressThreshold ?? 16;
  $('cfg-mem-working').value = config.memoryWorkingMessages ?? 12;
  $('cfg-mem-budget').value = config.memoryContextBudget ?? 8000;
  $('cfg-mem-sep-model').checked = Boolean(config.memorySeparateModel);
  $('cfg-mem-model').value = config.memoryModel || '';
  MEM_CHAIN_IDS.forEach((id, i) => {
    $(id).value = (config.memoryModelChain || [])[i] || '';
  });

  // Voice & Chat
  $('cfg-llm-model').value = config.llmModel || '';
  $('cfg-mic-mode').value = config.micMode || 'vad';
  $('cfg-mic-device').value = config.micDeviceId || '';
  $('cfg-vad-sens').value = config.vadSensitivity ?? 0.55;
  $('val-vad-sens').textContent = Number($('cfg-vad-sens').value).toFixed(2);
  $('cfg-vad-silence').value = config.vadSilenceMs ?? 750;
  $('val-vad-silence').textContent = `${$('cfg-vad-silence').value}ms`;
  $('cfg-vad-engine').value = config.vadEngine || 'silero';
  $('cfg-vad-sys-audio').value = config.vadSystemAudioMode || 'adaptive';
  $('cfg-mic-hotkey').value = config.micGlobalHotkey ?? 'Alt+V';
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
  $('cfg-fish-model').value = config.fishModel || 's3-pro-free';
  $('cfg-fish-speed').value = config.fishSpeed ?? 1.0;
  const fishId = config.fishVoiceId || '';
  selectFishVoice(fishId, config.fishVoiceAliases?.[fishId] || config.fishVoiceName || fishId);
  $('cfg-tts-normalize').checked = config.ttsNormalizeEnabled !== false;
  $('cfg-tts-dict').value = formatPronunciationDict(config.ttsPronunciationDict);

  // Live Mode
  $('cfg-live-model').value = config.liveModel || 'gemini-3.8-live';
  $('cfg-live-voice').value = config.liveVoice || 'Aoede';
  // 2.3h Live Duplex
  $('cfg-duplex-voice').value = config.liveDuplexVoice || 'vi-vn-assistant-8';
  $('cfg-duplex-thinking').value = config.liveDuplexThinking || 'low';
  $('cfg-duplex-frame').value = String(config.liveDuplexFrameMs || 1000);
  $('cfg-duplex-voice-mode').value = config.liveDuplexVoiceMode || 'native';
  $('cfg-live-output-voice-mode').value = config.liveOutputVoiceMode || 'native';
  $('cfg-live-thinking-level').value = config.liveThinkingLevel || 'low';
  $('cfg-live-api-key').value = config.liveApiKey || '';
  $('cfg-live-vad-gate').checked = config.liveVadGateEnabled !== false;
  $('cfg-live-compression').checked = config.liveContextCompression !== false;
  $('cfg-live-reconnect').checked = config.liveAutoReconnect !== false;
  $('cfg-live-tools').checked = config.liveToolsEnabled !== false;
  syncTtsProviderVisibility();
  $('live-thinking-row').classList.toggle(
    'hidden',
    $('cfg-live-model').value !== 'gemini-3.8-live-extended-thinking'
  );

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
  $('cfg-corner').value = config.corner || 'left';
  $('cfg-win-w').value = config.windowWidth || 460;
  $('cfg-win-h').value = config.windowHeight || 660;
  $('cfg-always-on-top').checked = Boolean(config.alwaysOnTop);
  $('cfg-chat-visible').checked = config.chatVisible !== false;
  $('cfg-look-cursor').checked = config.lookAtCursor !== false;
  $('cfg-proactive-enabled').checked = config.proactiveEnabled !== false;
  $('cfg-proactive-adaptive').checked = config.proactiveAdaptive !== false;
  $('cfg-audience-idle').value = config.audienceIdleMinutes ?? 10;
  $('cfg-audience-voice-switch').checked = config.audienceVoiceSwitch !== false;
  $('cfg-proactive-buddy').checked = config.proactiveBuddy === true;
  $('cfg-proactive-frequency').value = config.proactiveFrequency || 'nhieu';
  $('cfg-proactive-quiet-start').value = config.proactiveQuietStart || '';
  $('cfg-proactive-quiet-end').value = config.proactiveQuietEnd || '';

  // Tools & Opera Extension Bridge
  $('cfg-tools-enabled').checked = config.toolsEnabled !== false;
  $('cfg-tools-vrm-enabled').checked = config.toolsVrmEnabled !== false;
  motionSlotsDraft = { ...(config.motionSlots || {}) };
  motionSlotsSaved = { ...motionSlotsDraft };
  renderMotionSlots();
  Promise.resolve(api.listLocalMotions?.())
    .then((list) => {
      motionLocalFiles = Array.isArray(list) ? list : [];
      renderMotionSlots();
    })
    .catch(() => {});
  $('cfg-tools-reply-mode').value = config.toolsReplyMode || 'normal';
  $('cfg-tools-max-rounds').value = config.toolsMaxRounds ?? 6;
  $('cfg-tools-filler-enabled').checked = Boolean(config.toolsFillerEnabled);
  $('cfg-tools-media-enabled').checked = config.toolsMediaEnabled !== false;
  $('cfg-tools-shell-enabled').checked = Boolean(config.toolsShellEnabled);
  $('cfg-tools-shell-safeguard').checked = config.toolsShellSafeGuard !== false;
  $('cfg-tools-shell-confirm').checked = config.toolsShellConfirm !== false;
  $('cfg-action-decision').checked = config.actionDecisionEnabled !== false;
  $('cfg-tools-web-enabled').checked = config.toolsWebEnabled !== false;
  $('cfg-tools-opera-ext-enabled').checked = Boolean(config.toolsOperaExtEnabled);
  $('cfg-opera-bridge-port').value = config.operaBridgePort || 17325;
  $('cfg-opera-bridge-token').value = config.operaBridgeToken || '';
  $('cfg-opera-use-debugger').checked = config.operaUseDebugger !== false;
  $('cfg-opera-reuse-tabs').checked = config.operaReuseTabs !== false;
  $('cfg-opera-prune-snapshots').checked = config.operaPruneOldSnapshots !== false;
  $('cfg-opera-confirm-send').checked = Boolean(config.operaConfirmSendAndCall);
  $('cfg-opera-auto-detach').value = config.operaAutoDetachSec ?? 15;
  $('cfg-opera-max-elements').value = config.operaMaxElements ?? 60;
  $('cfg-opera-blocked-domains').value = config.operaBlockedDomains || '';

  if (!editingCharacterId || editingCharacterId === config.activeCharacterId) {
    const activeChar = charactersState.characters.find(
      (c) => c.id === (config.activeCharacterId || charactersState.activeCharacterId)
    );
    if (activeChar) {
      populateCharacterEditor(activeChar);
    } else {
      $('cfg-char-name').value = config.characterName || 'Lym';
      $('cfg-badge-prefix').value = config.badgePrefix || 'Gatebox';
      $('cfg-personality').value = config.personality || 'tsundere';
      $('cfg-system-prompt').value = config.systemPrompt || PRESET_PROMPTS.tsundere;
      $('cfg-vrm-path').value = config.defaultVrmPath || '';
    }
  }

  renderOverviewCards(config);
  syncModuleProviderBadges();
  setDirty(false);
}

function getCharInitials(name = 'L') {
  const parts = String(name || 'L').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'L';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function renderCharAvatarBox(el, charObj) {
  if (!el) return;
  el.innerHTML = '';
  if (charObj?.avatar) {
    const img = document.createElement('img');
    img.src = charObj.avatar;
    img.alt = charObj.name || '';
    el.appendChild(img);
    el.style.background = 'transparent';
  } else {
    el.textContent = getCharInitials(charObj?.name || 'L');
    el.style.background = '';
  }
}

function populateCharacterEditor(charObj) {
  if (!charObj) return;
  editingCharacterId = charObj.id;
  editingAvatarDataUrl = charObj.avatar || '';
  const isActive = charObj.id === charactersState.activeCharacterId;
  $('char-editor-title').textContent = isActive
    ? `Hồ sơ & Giọng nói: ${charObj.name} (Đang dùng)`
    : `Hồ sơ & Giọng nói: ${charObj.name}`;
  renderCharAvatarBox($('char-avatar-preview'), charObj);
  $('cfg-char-name').value = charObj.name || 'Lym';
  $('cfg-badge-prefix').value = charObj.badgePrefix || 'Gatebox';
  $('cfg-personality').value = charObj.personality || 'tsundere';
  $('cfg-system-prompt').value = charObj.systemPrompt || PRESET_PROMPTS.tsundere;
  $('cfg-vrm-path').value = charObj.vrmPath || '';
  setExpressionSliders(charObj.expressionOpenness, charObj.expressionTeasing);
  renderPersonaHistory(charObj);
  schedulePersonaPreview();

  const voiceOn = Boolean(charObj.voiceOverride);
  $('cfg-char-voice-override').checked = voiceOn;
  $('char-voice-override-box').classList.toggle('hidden', !voiceOn);
  $('cfg-char-tts-provider').value = charObj.ttsProvider || config.ttsProvider || 'minimax';
  $('cfg-char-mm-speed').value = charObj.minimaxSpeed ?? config.minimaxSpeed ?? 1.0;
  $('cfg-char-mm-voice').value = charObj.minimaxVoiceId || config.minimaxVoiceId || '';
  $('cfg-char-fish-voice').value = charObj.fishVoiceId || '';

  const delBtn = $('btn-char-delete');
  if (delBtn) delBtn.disabled = charactersState.characters.length <= 1;
  const actBtn = $('btn-char-activate');
  if (actBtn) actBtn.disabled = isActive;
}

function gatherCharacterForm() {
  return {
    name: $('cfg-char-name').value.trim() || 'Lym',
    badgePrefix: $('cfg-badge-prefix').value.trim() || 'Gatebox',
    avatar: editingAvatarDataUrl,
    personality: $('cfg-personality').value,
    systemPrompt: $('cfg-system-prompt').value.trim(),
    vrmPath: $('cfg-vrm-path').value.trim(),
    voiceOverride: $('cfg-char-voice-override').checked,
    ttsProvider: $('cfg-char-tts-provider').value,
    minimaxSpeed: Number($('cfg-char-mm-speed').value) || 1.0,
    minimaxVoiceId: $('cfg-char-mm-voice').value.trim(),
    fishVoiceId: $('cfg-char-fish-voice').value.trim(),
    expressionOpenness: Number($('cfg-char-openness').value),
    expressionTeasing: Number($('cfg-char-teasing').value)
  };
}

// ---- Personality expression (sliders, live preview, version history) ----
const PERSONA_PRESET_LABELS = { tsundere: 'Tsundere', sweet: 'Ngọt ngào', funny: 'Lầy lội' };
let personaPreviewTimer = null;

function setExpressionSliders(openness, teasing) {
  const o = Number.isFinite(Number(openness)) ? Number(openness) : 50;
  const t = Number.isFinite(Number(teasing)) ? Number(teasing) : 50;
  $('cfg-char-openness').value = o;
  $('cfg-char-teasing').value = t;
  $('val-char-openness').textContent = String(o);
  $('val-char-teasing').textContent = String(t);
}

function schedulePersonaPreview() {
  clearTimeout(personaPreviewTimer);
  personaPreviewTimer = setTimeout(async () => {
    if (!api.previewPersona) return;
    try {
      const res = await api.previewPersona({
        personality: $('cfg-personality').value,
        openness: Number($('cfg-char-openness').value),
        teasing: Number($('cfg-char-teasing').value)
      });
      $('char-expression-preview').textContent = res?.expression || '—';
      $('char-expression-tier').textContent = res?.tierLabel ? `(mức thân: ${res.tierLabel})` : '';
    } catch {
      $('char-expression-preview').textContent = '—';
    }
  }, 250);
}

function describePersonaVersion(v, current) {
  const changes = [];
  if (v.personality !== current.personality) {
    changes.push(`tính cách ${PERSONA_PRESET_LABELS[v.personality] || v.personality}`);
  }
  if (v.expressionOpenness !== current.expressionOpenness) changes.push(`mở lòng ${v.expressionOpenness}`);
  if (v.expressionTeasing !== current.expressionTeasing) changes.push(`trêu chọc ${v.expressionTeasing}`);
  if (v.systemPrompt !== current.systemPrompt) changes.push('system prompt khác');
  return changes.length ? changes.join(' · ') : 'giống bản hiện tại';
}

function renderPersonaHistory(charObj) {
  const box = $('char-persona-history');
  box.innerHTML = '';
  const list = Array.isArray(charObj?.personaHistory) ? charObj.personaHistory : [];
  if (list.length === 0) {
    box.innerHTML = '<div class="log-item">Chưa có phiên bản cũ. Mỗi lần đổi tính cách, system prompt hoặc thanh trượt rồi Lưu, bản cũ sẽ được giữ ở đây.</div>';
    return;
  }
  list.forEach((v) => {
    const row = document.createElement('div');
    row.className = 'log-item persona-version';
    const text = document.createElement('span');
    const when = v.savedAt ? new Date(v.savedAt).toLocaleString('vi-VN', { hour12: false }) : '';
    text.textContent = `${when} — ${describePersonaVersion(v, charObj)}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-secondary';
    btn.textContent = 'Khôi phục';
    btn.addEventListener('click', async () => {
      if (!api.restorePersona) return;
      btn.disabled = true;
      const res = await api.restorePersona({ id: charObj.id, versionId: v.id });
      if (res?.ok) {
        setStatus($('char-save-status'), true, 'Đã khôi phục phiên bản tính cách.');
        await refreshCharacters(charObj.id);
        populateCharacterEditor(res.character);
      } else {
        btn.disabled = false;
        setStatus($('char-save-status'), false, res?.error || 'Không khôi phục được.');
      }
    });
    row.append(text, btn);
    box.appendChild(row);
  });
}

['cfg-char-openness', 'cfg-char-teasing'].forEach((id) => {
  $(id).addEventListener('input', () => {
    $(`val-${id.replace('cfg-', '')}`).textContent = $(id).value;
    schedulePersonaPreview();
  });
});
// A new preset brings its own default sliders (sweet with tsundere-level
// teasing would contradict itself), like the preset prompt it also brings.
$('cfg-personality').addEventListener('change', async () => {
  if (api.previewPersona) {
    try {
      const res = await api.previewPersona({ personality: $('cfg-personality').value });
      if (res?.sliders) setExpressionSliders(res.sliders.openness, res.sliders.teasing);
    } catch {
      // keep current slider values
    }
  }
  schedulePersonaPreview();
});

function renderCharacterCards() {
  const grid = $('character-cards-grid');
  if (!grid) return;
  const list = charactersState.characters || [];
  grid.innerHTML = '';

  list.forEach((c) => {
    const isActive = c.id === charactersState.activeCharacterId;
    const isSelected = c.id === editingCharacterId;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'char-card' + (isSelected ? ' selected' : '');

    const avatar = document.createElement('div');
    avatar.className = 'char-avatar-circle';
    renderCharAvatarBox(avatar, c);

    const meta = document.createElement('div');
    meta.className = 'char-card-meta';

    const top = document.createElement('div');
    top.className = 'char-card-top';
    const nameSpan = document.createElement('span');
    nameSpan.className = 'char-card-name';
    nameSpan.textContent = c.name || 'Lym';
    top.appendChild(nameSpan);
    if (isActive) {
      const badge = document.createElement('span');
      badge.className = 'char-badge-active';
      badge.textContent = 'Đang dùng';
      top.appendChild(badge);
    }

    const sub = document.createElement('div');
    sub.className = 'char-card-sub';
    sub.textContent = `${c.personality || 'tsundere'}${c.voiceOverride ? ' · Giọng riêng' : ''}`;

    meta.appendChild(top);
    meta.appendChild(sub);
    card.appendChild(avatar);
    card.appendChild(meta);

    card.addEventListener('click', () => {
      populateCharacterEditor(c);
      renderCharacterCards();
    });

    grid.appendChild(card);
  });
}

async function refreshCharacters(preferId = null) {
  if (!api.listCharacters) return;
  const state = await api.listCharacters();
  charactersState = state || { characters: [], activeCharacterId: '' };
  const targetId = preferId || editingCharacterId || charactersState.activeCharacterId;
  const targetChar =
    charactersState.characters.find((c) => c.id === targetId) ||
    charactersState.characters.find((c) => c.id === charactersState.activeCharacterId) ||
    charactersState.characters[0];
  if (targetChar) {
    populateCharacterEditor(targetChar);
  }
  renderCharacterCards();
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

// Ô giọng Fish: chọn từ danh sách, gõ đúng tên, hoặc dán thẳng mã giọng.
function resolveFishVoice() {
  const typed = $('cfg-fish-voice-search').value.trim();
  const known = getFishVoiceItems().find(
    (v) => v.id.toLowerCase() === typed.toLowerCase() || (v.name || '').toLowerCase() === typed.toLowerCase()
  );
  if (known) return { id: known.id, name: known.name || known.id };
  if (!typed) return { id: '', name: '' };
  const selected = $('cfg-fish-voice').value.trim();
  const selectedName = config.fishVoiceAliases?.[selected] || (selected === config.fishVoiceId ? config.fishVoiceName : '');
  // Ô vẫn hiện tên của giọng đang chọn: giữ giọng đó.
  if (selected && (typed === selected || typed === selectedName)) return { id: selected, name: typed };
  // Gõ hay dán một chuỗi liền (mã giọng Fish là chuỗi chữ số, không có dấu cách): coi là mã giọng.
  if (!/\s/.test(typed)) return { id: typed, name: typed };
  return { id: selected, name: typed };
}

function gatherForm() {
  const fishVoice = resolveFishVoice();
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
    llmApiKeys: $('cfg-llm-keys')
      .value.split(/\r?\n/)
      .map((k) => k.trim())
      .filter(Boolean),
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
    vadEngine: $('cfg-vad-engine').value || 'silero',
    vadSystemAudioMode: $('cfg-vad-sys-audio').value || 'adaptive',
    micGlobalHotkey: $('cfg-mic-hotkey').value.trim(),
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
    fishApiKey: $('cfg-fish-key').value.trim(),
    fishModel: $('cfg-fish-model').value.trim() || 's3-pro-free',
    fishVoiceId: fishVoice.id,
    fishVoiceName: fishVoice.name,
    fishSpeed: Number($('cfg-fish-speed').value) || 1.0,
    ttsNormalizeEnabled: $('cfg-tts-normalize').checked,
    ttsPronunciationDict: parsePronunciationDict($('cfg-tts-dict').value),

    liveModel: $('cfg-live-model').value || 'gemini-3.8-live',
    liveVoice: $('cfg-live-voice').value || 'Aoede',
    liveDuplexVoice: $('cfg-duplex-voice').value.trim() || 'vi-vn-assistant-8',
    liveDuplexThinking: $('cfg-duplex-thinking').value || 'low',
    liveDuplexFrameMs: Number($('cfg-duplex-frame').value) || 1000,
    liveDuplexVoiceMode: $('cfg-duplex-voice-mode').value || 'native',
    liveOutputVoiceMode: $('cfg-live-output-voice-mode').value || 'native',
    liveThinkingLevel: $('cfg-live-thinking-level').value || 'low',
    liveApiKey: $('cfg-live-api-key').value.trim(),
    liveVadGateEnabled: $('cfg-live-vad-gate').checked,
    liveContextCompression: $('cfg-live-compression').checked,
    liveAutoReconnect: $('cfg-live-reconnect').checked,
    liveToolsEnabled: $('cfg-live-tools').checked,

    visionMode: $('cfg-vision-mode').value,
    weatherCity: $('cfg-weather-city').value.trim(),
    visionIntervalSec: Number($('cfg-vision-interval').value) || 20,
    gameWatchIntervalSec: Number($('cfg-vision-interval').value) || 20,
    visionDiffThreshold: Number($('cfg-vision-diff').value),
    visionCooldownSec: Number($('cfg-vision-cooldown').value) || 50,
    visionUseSeparateModel: $('cfg-vision-sep-model').checked,
    visionModel: $('cfg-vision-model').value.trim(),

    characterName:
      !editingCharacterId || editingCharacterId === charactersState.activeCharacterId
        ? $('cfg-char-name').value.trim() || 'Lym'
        : config.characterName || 'Lym',
    badgePrefix:
      !editingCharacterId || editingCharacterId === charactersState.activeCharacterId
        ? $('cfg-badge-prefix').value.trim() || 'Gatebox'
        : config.badgePrefix || 'Gatebox',
    personality:
      !editingCharacterId || editingCharacterId === charactersState.activeCharacterId
        ? $('cfg-personality').value
        : config.personality || 'tsundere',
    systemPrompt:
      !editingCharacterId || editingCharacterId === charactersState.activeCharacterId
        ? $('cfg-system-prompt').value.trim()
        : config.systemPrompt || '',
    defaultVrmPath:
      !editingCharacterId || editingCharacterId === charactersState.activeCharacterId
        ? $('cfg-vrm-path').value.trim()
        : config.defaultVrmPath || '',
    corner: $('cfg-corner').value,
    windowWidth: Number($('cfg-win-w').value) || 460,
    windowHeight: Number($('cfg-win-h').value) || 660,
    alwaysOnTop: $('cfg-always-on-top').checked,
    chatVisible: $('cfg-chat-visible').checked,
    lookAtCursor: $('cfg-look-cursor').checked,
    proactiveEnabled: $('cfg-proactive-enabled').checked,
    proactiveAdaptive: $('cfg-proactive-adaptive').checked,
    audienceIdleMinutes: Math.max(1, Math.min(120, Math.round(Number($('cfg-audience-idle').value) || 10))),
    audienceVoiceSwitch: $('cfg-audience-voice-switch').checked,
    proactiveBuddy: $('cfg-proactive-buddy').checked,
    proactiveFrequency: $('cfg-proactive-frequency').value,
    proactiveQuietStart: $('cfg-proactive-quiet-start').value,
    proactiveQuietEnd: $('cfg-proactive-quiet-end').value,

    resilienceMaxRetries: Math.max(0, Math.min(3, Number($('cfg-resilience-retries').value) || 0)),
    llmFallbackEnabled: $('cfg-llm-fb-enabled').checked,
    llmFallbackBaseUrl: $('cfg-llm-fb-url').value.trim(),
    llmFallbackModel: $('cfg-llm-fb-model').value.trim(),
    llmFallbackApiKey: $('cfg-llm-fb-key').value.trim(),
    sttFallbackEnabled: $('cfg-stt-fb-enabled').checked,
    sttFallbackProvider: $('cfg-stt-fb-provider').value,
    sttFallbackBaseUrl: $('cfg-stt-fb-url').value.trim(),
    sttFallbackModel: $('cfg-stt-fb-model').value.trim(),
    sttFallbackApiKey: $('cfg-stt-fb-key').value.trim(),
    usagePricing: {
      llmInputPer1M: Math.max(0, Number($('cfg-price-llm-in').value) || 0),
      llmOutputPer1M: Math.max(0, Number($('cfg-price-llm-out').value) || 0),
      minimaxPer1MChars: Math.max(0, Number($('cfg-price-minimax').value) || 0),
      sttPerHour: Math.max(0, Number($('cfg-price-stt').value) || 0),
      visionPerImage: Math.max(0, Number($('cfg-price-vision').value) || 0)
    },
    memoryAutoCompress: $('cfg-mem-auto-compress').checked,
    memoryCompressThreshold: Math.max(8, Math.min(40, Number($('cfg-mem-threshold').value) || 16)),
    memoryWorkingMessages: Math.max(6, Math.min(30, Number($('cfg-mem-working').value) || 12)),
    memoryContextBudget: Math.max(2000, Math.min(32000, Number($('cfg-mem-budget').value) || 8000)),
    memorySeparateModel: $('cfg-mem-sep-model').checked,
    memoryModel: $('cfg-mem-model').value.trim(),
    memoryModelChain: MEM_CHAIN_IDS.map((id) => $(id).value.trim()).filter(Boolean),

    toolsEnabled: $('cfg-tools-enabled').checked,
    toolsVrmEnabled: $('cfg-tools-vrm-enabled').checked,
    motionSlots: { ...motionSlotsDraft },
    toolsReplyMode: $('cfg-tools-reply-mode').value || 'normal',
    toolsMaxRounds: Math.max(
      2,
      Math.min(10, Math.round(Number($('cfg-tools-max-rounds').value) || 6))
    ),
    toolsFillerEnabled: $('cfg-tools-filler-enabled').checked,
    toolsMediaEnabled: $('cfg-tools-media-enabled').checked,
    toolsShellEnabled: $('cfg-tools-shell-enabled').checked,
    toolsShellSafeGuard: $('cfg-tools-shell-safeguard').checked,
    toolsShellConfirm: $('cfg-tools-shell-confirm').checked,
    actionDecisionEnabled: $('cfg-action-decision').checked,
    toolsWebEnabled: $('cfg-tools-web-enabled').checked,
    toolsOperaExtEnabled: $('cfg-tools-opera-ext-enabled').checked,
    operaBridgePort: Math.max(
      1024,
      Math.min(65535, Math.round(Number($('cfg-opera-bridge-port').value) || 17325))
    ),
    operaBridgeToken: $('cfg-opera-bridge-token').value.trim(),
    operaUseDebugger: $('cfg-opera-use-debugger').checked,
    operaReuseTabs: $('cfg-opera-reuse-tabs').checked,
    operaPruneOldSnapshots: $('cfg-opera-prune-snapshots').checked,
    operaConfirmSendAndCall: $('cfg-opera-confirm-send').checked,
    operaAutoDetachSec: Math.max(
      0,
      Math.min(120, Math.round(Number($('cfg-opera-auto-detach').value ?? 15)))
    ),
    operaMaxElements: Math.max(
      20,
      Math.min(120, Math.round(Number($('cfg-opera-max-elements').value ?? 60)))
    ),
    operaBlockedDomains: $('cfg-opera-blocked-domains').value.trim()
  };
}

// Mark dirty on input change
const NOT_A_SETTING = new Set([
  'input-new-fact',
  'cfg-mood-pleasure',
  'cfg-mood-energy',
  'cfg-mood-affection',
  'settings-search',
  'self-new-kind',
  'self-new-text',
  'self-new-date',
  'current-self-text',
  'mem-only-used',
  'people-owner-name',
  'people-owner-family',
  'people-owner-anyone',
  'people-new-name'
]);
document.querySelectorAll('input, select, textarea').forEach((el) => {
  if (NOT_A_SETTING.has(el.id)) return;
  el.addEventListener('change', () => setDirty(true, el.id));
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    el.addEventListener('input', () => setDirty(true, el.id));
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

function syncTtsProviderVisibility() {
  const ttsProv = $('cfg-tts-provider')?.value || 'minimax';
  $('minimax-section')?.classList.toggle('hidden', ttsProv !== 'minimax');
  $('fish-section')?.classList.toggle('hidden', ttsProv !== 'fish');
}

$('cfg-tts-provider').addEventListener('change', syncTtsProviderVisibility);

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

async function runTtsTest(statusEl, override = {}) {
  setStatus(statusEl, null, 'Đang tạo giọng thử...');
  const res = await api.testTts({ ...gatherForm(), ...override });
  if (res?.ok && res.base64) {
    setStatus(statusEl, true, `OK (${res.provider})`);
    await playPreviewBase64(res.base64);
  } else {
    setStatus(statusEl, false, `Lỗi: ${res?.error || 'Không rõ'}`);
  }
}

$('btn-test-tts-provider').addEventListener('click', () =>
  runTtsTest($('status-test-tts-provider'), { ttsProvider: 'minimax' })
);
$('btn-test-fish').addEventListener('click', () => runTtsTest($('status-test-fish'), { ttsProvider: 'fish' }));
$('btn-test-tts').addEventListener('click', () => runTtsTest($('tts-test-status')));

// 2.3h: tải 40 giọng tiếng Việt từ Google (gọi REST thường, không mở phiên Duplex).
$('btn-duplex-voices')?.addEventListener('click', async () => {
  const status = $('status-duplex-voices');
  status.textContent = 'Đang tải…';
  try {
    const res = await api.duplexVoices?.();
    if (!res?.ok) throw new Error(res?.error || 'Không tải được');
    const list = $('duplex-voice-list');
    list.innerHTML = '';
    for (const v of res.voices) {
      const opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.label;
      list.appendChild(opt);
    }
    status.textContent = `${res.voices.length} giọng. Bấm vào ô giọng để chọn.`;
  } catch (err) {
    status.textContent = `Lỗi: ${err?.message || err}`;
  }
});

$('cfg-live-model')?.addEventListener('change', () => {
  $('live-thinking-row')?.classList.toggle(
    'hidden',
    $('cfg-live-model').value !== 'gemini-3.8-live-extended-thinking'
  );
});

$('btn-test-live')?.addEventListener('click', async () => {
  const btn = $('btn-test-live');
  const st = $('status-test-live');
  if (typeof api.liveTest !== 'function') {
    setStatus(st, false, 'Cần đóng và mở lại app Yuiism để nạp backend Live Mode mới.');
    return;
  }
  btn.disabled = true;
  setStatus(st, null, 'Đang kết nối WebSocket Gemini Live...');
  try {
    const res = await api.liveTest(gatherForm());
    setStatus(
      st,
      res?.ok,
      res?.ok ? `Kết nối thành công (${res.model})` : `Lỗi: ${res?.error || 'Không rõ'}`
    );
  } catch (err) {
    setStatus(st, false, `Lỗi: ${err?.message || 'Không thể kiểm tra Live Mode'}`);
  } finally {
    btn.disabled = false;
  }
});

$('btn-test-llm-fb').addEventListener('click', async () => {
  const btn = $('btn-test-llm-fb');
  const st = $('status-test-llm-fb');
  btn.disabled = true;
  setStatus(st, null, 'Đang kiểm tra...');
  try {
    const res = await api.testLlmFallback(gatherForm());
    setStatus(st, res.ok, res.ok ? res.message : res.error);
  } finally {
    btn.disabled = false;
  }
});

$('btn-test-stt-fb').addEventListener('click', async () => {
  const btn = $('btn-test-stt-fb');
  const st = $('status-test-stt-fb');
  btn.disabled = true;
  setStatus(st, null, 'Đang kiểm tra...');
  try {
    const res = await api.testSttFallback(gatherForm());
    setStatus(st, res.ok, res.ok ? res.message : res.error);
  } finally {
    btn.disabled = false;
  }
});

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

$('btn-fetch-fish-voices').addEventListener('click', async () => {
  const btn = $('btn-fetch-fish-voices');
  const st = $('fish-voices-status');
  btn.disabled = true;
  setStatus(st, null, 'Đang tải giọng Fish...');
  try {
    const res = await api.fetchFishVoices({ apiKey: $('cfg-fish-key').value.trim() });
    if (res?.ok && Array.isArray(res.voices)) {
      fetchedFishVoices = res.voices;
      const mine = res.voices.filter((v) => v.tag === 'Của bạn').length;
      setStatus(st, true, `Đã tải ${res.voices.length} giọng (${mine} giọng của anh).`);
      const curId = $('cfg-fish-voice').value.trim();
      const matched = getFishVoiceItems().find((v) => v.id === curId);
      if (matched) $('cfg-fish-voice-search').value = matched.name;
      fishVoiceCombo.openAll();
    } else {
      setStatus(st, false, res?.error || 'Không tải được.');
    }
  } finally {
    btn.disabled = false;
  }
});

$('btn-save-fish-alias').addEventListener('click', async () => {
  const voiceId = $('cfg-fish-voice').value.trim();
  if (!voiceId) {
    setStatus($('fish-voices-status'), false, 'Chọn một giọng trước rồi mới đặt tên.');
    return;
  }
  const alias = $('cfg-fish-voice-alias').value.trim();
  const aliases = await api.saveVoiceAlias({ provider: 'fish', voiceId, alias });
  config.fishVoiceAliases = aliases || {};
  const matched = getFishVoiceItems().find((v) => v.id === voiceId);
  $('cfg-fish-voice-search').value = alias || matched?.name || voiceId;
  setStatus($('fish-voices-status'), true, alias ? `Đã lưu tên "${alias}".` : 'Đã xóa tên gợi nhớ.');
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
      tab: 'models',
      title: 'Bộ não LLM',
      ready: Boolean((cfg.llmApiKey || '').trim()),
      label: (cfg.llmApiKey || '').trim() ? 'Sẵn sàng' : 'Thiếu API Key',
      sub: cfg.llmModel || 'Chưa chọn model'
    },
    {
      tab: 'listen',
      title: 'Nghe (micro)',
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
      tab: 'speech',
      title: 'Giọng đọc',
      ready:
        cfg.ttsProvider === 'minimax'
          ? Boolean((cfg.minimaxApiKey || '').trim())
          : cfg.ttsProvider === 'fish'
            ? Boolean((cfg.fishApiKey || '').trim())
            : true,
      label:
        cfg.ttsProvider === 'fish'
          ? (cfg.fishApiKey || '').trim()
            ? 'Fish Audio · Sẵn sàng'
            : 'Thiếu Fish Key'
          : (cfg.minimaxApiKey || '').trim()
              ? 'MiniMax · Sẵn sàng'
              : 'Thiếu MiniMax Key',
      sub:
        cfg.ttsProvider === 'fish'
          ? `${cfg.fishVoiceName || cfg.fishVoiceId || 'Chưa chọn giọng'} · ${cfg.fishModel || 's3-pro-free'}`
          : cfg.minimaxVoiceName || cfg.minimaxVoiceId || 'Chưa chọn giọng'
    },
    {
      tab: 'vision',
      title: 'Xem màn hình',
      ready: Boolean((cfg.llmApiKey || '').trim()),
      label:
        cfg.visionMode === 'ondemand'
          ? 'Chỉ khi hỏi'
          : cfg.visionMode === 'active'
            ? 'Cổ vũ game'
            : 'Khi cần mới nói',
      sub: cfg.visionSourceName || 'Màn hình chính'
    },
    {
      tab: 'live',
      title: 'Live Mode',
      ready: Boolean(
        (cfg.liveApiKey || '').trim() ||
          (cfg.sttProvider === 'gemini' && (cfg.sttApiKey || '').trim()) ||
          (cfg.sttFallbackProvider === 'gemini' && (cfg.sttFallbackApiKey || '').trim()) ||
          ((cfg.llmBaseUrl || '').includes('generativelanguage.googleapis.com') && (cfg.llmApiKey || '').trim())
      ),
      label:
        (cfg.liveApiKey || '').trim() ||
        (cfg.sttProvider === 'gemini' && (cfg.sttApiKey || '').trim()) ||
        ((cfg.llmBaseUrl || '').includes('generativelanguage.googleapis.com') && (cfg.llmApiKey || '').trim())
          ? 'Sẵn sàng (Bấm LIVE)'
          : 'Thiếu Gemini Key',
      sub: `${cfg.liveModel || 'gemini-3.8-live'} · ${cfg.liveOutputVoiceMode === 'fish' ? 'Giọng Fish Audio' : cfg.liveOutputVoiceMode === 'minimax' ? 'Giọng clone MiniMax' : cfg.liveVoice || 'Aoede'}`
    }
  ];

  grid.innerHTML = '';
  cards.forEach((c) => {
    // 2.3i: key nằm ở mục Key và dịch vụ AI, nên thẻ báo thiếu key thì mở mục đó.
    const tab = !c.ready && /Thiếu/.test(c.label) ? 'models' : c.tab;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'status-card';
    el.addEventListener('click', () => switchTab(tab));
    // Dựng bằng textContent: tên model/giọng có thể đến từ file cấu hình người khác (rà soát 2.3i).
    const title = document.createElement('div');
    title.className = 'status-card-title';
    title.textContent = c.title;
    const pill = document.createElement('div');
    pill.className = `status-pill ${c.ready ? 'ready' : 'missing'}`;
    pill.textContent = c.label;
    const sub = document.createElement('div');
    sub.className = 'status-card-sub';
    sub.title = c.sub;
    sub.textContent = c.sub;
    el.append(title, pill, sub);
    grid.appendChild(el);
  });
}

function formatCompactNum(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(Math.round(num));
}

function formatAudioDuration(sec) {
  const s = Math.round(Number(sec) || 0);
  if (s >= 60) {
    return `${Math.floor(s / 60)}m ${s % 60}s`;
  }
  return `${s}s`;
}

function renderUsageGrid(summary) {
  const grid = $('usage-metrics-grid');
  if (!grid || !summary) return;
  const bucket = summary[currentUsagePeriod] || summary.today || {};
  const totalTok = (bucket.llmInputTokens || 0) + (bucket.llmOutputTokens || 0);
  const usd = Number(bucket.estimatedUsd || 0).toFixed(4);

  grid.innerHTML = `
    <div class="metric-box">
      <div class="metric-label">LLM (${bucket.llmCalls || 0} lượt)</div>
      <div class="metric-value">${formatCompactNum(totalTok)} tok</div>
      <div class="metric-sub">In ${formatCompactNum(bucket.llmInputTokens)} · Out ${formatCompactNum(bucket.llmOutputTokens)}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">TTS (${bucket.ttsCalls || 0} câu)</div>
      <div class="metric-value">${formatCompactNum(bucket.ttsMinimaxChars)} ký tự</div>
      <div class="metric-sub">MiniMax · Fish ${formatCompactNum(bucket.ttsFishBytes)} byte</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">STT &amp; Vision</div>
      <div class="metric-value">${formatAudioDuration(bucket.sttAudioSec)} · ${bucket.visionCalls || 0} ảnh</div>
      <div class="metric-sub">Dự phòng: ${bucket.fallbackCount || 0} lần</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Ước tính chi phí</div>
      <div class="metric-value">$${usd}</div>
      <div class="metric-sub">Theo đơn giá cấu hình</div>
    </div>
  `;
}

async function refreshUsageSummary() {
  refreshWellbeing();
  if (!api.getUsageSummary) return;
  lastUsageSummary = await api.getUsageSummary();
  renderUsageGrid(lastUsageSummary);
}

// "Sức khỏe" card (stage 2.2I-AT): counts only.
function formatChatMinutes(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} giờ ${rest} phút` : `${h} giờ`;
}

function renderWellbeingGrid(v = {}) {
  const grid = $('wellbeing-metrics-grid');
  if (!grid) return;
  grid.innerHTML = `
    <div class="metric-box">
      <div class="metric-label">Hôm nay đã trò chuyện</div>
      <div class="metric-value">${formatChatMinutes(v.todayMinutes)}</div>
      <div class="metric-sub">Tính cả chat thường và Live</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Trung bình 7 ngày</div>
      <div class="metric-value">${formatChatMinutes(v.avg7Minutes)}</div>
      <div class="metric-sub">Mỗi ngày</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Đêm thức khuya</div>
      <div class="metric-value">${Number(v.lateNights7) || 0} / 7 đêm</div>
      <div class="metric-sub">Trong 7 ngày gần nhất</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Thức khuya liền nhau</div>
      <div class="metric-value">${Number(v.lateStreak) || 0} đêm</div>
      <div class="metric-sub">Từ 2 đêm Lym sẽ nói là lo</div>
    </div>`;
}

async function refreshWellbeing() {
  if (!api.getWellbeing) return;
  try {
    renderWellbeingGrid(await api.getWellbeing());
  } catch {
    renderWellbeingGrid({});
  }
}

$('btn-refresh-wellbeing')?.addEventListener('click', () => refreshWellbeing());

document.querySelectorAll('.period-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentUsagePeriod = btn.dataset.usagePeriod || 'today';
    document.querySelectorAll('.period-btn').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    if (lastUsageSummary) renderUsageGrid(lastUsageSummary);
    else refreshUsageSummary();
  });
});

$('btn-reset-usage').addEventListener('click', async () => {
  lastUsageSummary = await api.resetUsage();
  renderUsageGrid(lastUsageSummary);
});

async function refreshTelemetry() {
  const snap = await api.getTelemetry();
  const avg = snap?.averages || {};
  const fmt = (v) => (typeof v === 'number' ? `${v} ms` : '—');

  $('latency-averages').innerHTML = `
    <div class="metric-box"><div class="metric-label">Nghe</div><div class="metric-value">${fmt(avg.sttMs)}</div></div>
    <div class="metric-box"><div class="metric-label">Chữ đầu</div><div class="metric-value">${fmt(avg.llmFirstTokenMs)}</div></div>
    <div class="metric-box"><div class="metric-label">Tiếng đầu</div><div class="metric-value">${fmt(avg.ttsFirstAudioMs)}</div></div>
    <div class="metric-box"><div class="metric-label">Cả lượt</div><div class="metric-value">${fmt(avg.totalMs)}</div></div>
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

  const errs = snap?.errors || [];
  renderOverviewErrors(errs);
  const errList = $('error-log-list');
  errList.innerHTML = '';
  if (errs.length === 0) {
    errList.innerHTML = '<div class="log-item" style="color:#86efac">Không có lỗi hoặc cảnh báo nào được ghi nhận.</div>';
  } else {
    errs.slice(0, 15).forEach((e) => {
      const div = document.createElement('div');
      const lvl = e.level === 'warn' ? 'warn' : 'error';
      div.className = `log-item ${lvl}`;
      const time = new Date(e.ts).toLocaleTimeString('vi-VN', { hour12: false });
      div.textContent = `[${time}] [${lvl.toUpperCase()}] [${e.module}] ${e.message}`;
      errList.appendChild(div);
    });
  }
}

function renderOverviewErrors(errs) {
  const box = $('overview-errors');
  if (!box) return;
  box.innerHTML = '';
  if (errs.length === 0) {
    box.innerHTML = '<div class="log-item ok">Không có lỗi nào gần đây.</div>';
    return;
  }
  errs.slice(0, 3).forEach((e) => {
    const div = document.createElement('div');
    div.className = `log-item ${e.level === 'warn' ? 'warn' : 'error'}`;
    const time = new Date(e.ts).toLocaleTimeString('vi-VN', { hour12: false });
    div.textContent = `[${time}] [${e.module}] ${String(e.message || '').slice(0, 220)}`;
    box.appendChild(div);
  });
}

const MODEL_STATUS_NAMES = {
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
  'gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite',
  'gemma-4-26b-a4b-it': 'Gemma 4 26B',
  'gemma-4-31b-it': 'Gemma 4 31B'
};

async function refreshModelStatus() {
  const box = $('model-status-list');
  if (!box || !api.getModelStatus) return;
  let list = [];
  try {
    list = (await api.getModelStatus()) || [];
  } catch {
    list = [];
  }
  const roles = {};
  if (config.llmModel) roles[config.llmModel] = 'chat chính';
  if (config.llmFallbackEnabled && config.llmFallbackModel) {
    roles[config.llmFallbackModel] = roles[config.llmFallbackModel]
      ? `${roles[config.llmFallbackModel]}, dự phòng`
      : 'dự phòng';
  }
  box.innerHTML = '';
  list
    .filter((m) => MODEL_STATUS_NAMES[m.model] || m.usedToday > 0)
    .forEach((m) => {
      const row = document.createElement('div');
      row.className = 'model-status-row';
      let state = 'ok';
      let label = 'Ổn';
      if (m.saturated && m.rpd && m.usedToday >= m.rpd) {
        state = 'bad';
        label = 'Hết lượt hôm nay';
      } else if (m.coolingDown) {
        state = 'warn';
        label = `Đang nghỉ tới ${new Date(m.cooldownUntil).toLocaleTimeString('vi-VN', { hour12: false })}`;
      }
      const name = MODEL_STATUS_NAMES[m.model] || m.model;
      const role = roles[m.model] ? ` · ${roles[m.model]}` : '';
      const used = m.rpd ? `${m.usedToday} / ${m.rpd} lượt` : `${m.usedToday} lượt`;
      row.innerHTML = `
        <div class="model-status-name"></div>
        <div class="model-status-used"></div>
        <span class="status-pill ${state === 'ok' ? 'ready' : state === 'warn' ? 'warning' : 'missing'}"></span>`;
      row.querySelector('.model-status-name').textContent = name + role;
      row.querySelector('.model-status-used').textContent = used;
      row.querySelector('.status-pill').textContent = label;
      box.appendChild(row);
    });
}

$('btn-overview-see-log').addEventListener('click', () => switchTab('system'));

$('btn-refresh-telemetry').addEventListener('click', () => {
  refreshTelemetry();
  refreshModelStatus();
});
$('btn-clear-telemetry').addEventListener('click', async () => {
  await api.clearTelemetry();
  refreshTelemetry();
});
$('btn-open-log-dir').addEventListener('click', async () => {
  const res = await api.openLogDir();
  if (!res?.ok) {
    setStatus($('diag-status'), false, res?.error || 'Không mở được thư mục log');
  }
});
$('btn-open-trace')?.addEventListener('click', () => api.openTraceWindow?.());
$('btn-export-diag').addEventListener('click', async () => {
  const st = $('diag-status');
  const res = await api.exportDiagnostics();
  if (res?.ok) setStatus(st, true, `Đã xuất: ${res.filePath}`);
  else if (!res?.canceled) setStatus(st, false, res?.error || 'Lỗi xuất báo cáo');
});

// ---- "Lym đang nhớ gì" panel ----
const SELF_KIND_LABELS = {
  promise: 'Lời hứa',
  nickname: 'Biệt danh',
  anniversary: 'Kỷ niệm',
  opinion: 'Quan điểm',
  inside_joke: 'Chuyện riêng',
  ritual: 'Thói quen'
};
const SELF_KIND_ORDER = ['promise', 'nickname', 'anniversary', 'opinion', 'inside_joke', 'ritual'];
let lastRenderedMemory = null;

function formatClock(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}

const LOG_REASON_LABELS = {
  turns: 'sau vài lượt chat',
  hint: 'theo gợi ý của Lym',
  farewell: 'khi anh chào tạm biệt',
  idle: 'sau 10 phút im lặng',
  retry: 'thử lại',
  manual: 'anh bấm Quét ngay'
};

const LOG_ERROR_LABELS = {
  models_busy: 'các model trí nhớ đang bận, sẽ thử lại',
  no_api_key: 'chưa có API key',
  invalid_json: 'model trả kết quả hỏng, sẽ thử lại',
  skipped_batch: 'bỏ qua 1 đoạn chat sau 3 lần model trả kết quả hỏng',
  character_missing: 'nhân vật đã bị xóa'
};

function logErrorLabel(code) {
  return LOG_ERROR_LABELS[code] || code || '';
}

function renderMemOverview(mem) {
  const runs = Array.isArray(mem?.memoryLog) ? mem.memoryLog : [];
  const lastExtract = runs.find((r) => r.kind === 'extract');
  const st = $('mem-scan-status');
  if (!lastExtract) {
    setStatus(st, null, 'Lần quét gần nhất: chưa có');
  } else if (lastExtract.error) {
    setStatus(st, false, `Lần quét gần nhất: ${formatClock(lastExtract.ts)} · lỗi: ${logErrorLabel(lastExtract.error)}`);
  } else {
    const n = (Number(lastExtract.userOps) || 0) + (Number(lastExtract.selfOps) || 0);
    setStatus(st, true, `Lần quét gần nhất: ${formatClock(lastExtract.ts)} · ${n} thay đổi${lastExtract.model ? ` · ${lastExtract.model}` : ''}`);
  }
  const used = mem?.lastUsage;
  $('mem-last-used').textContent = used
    ? `Câu trả lời gần nhất (${formatClock(used.ts)}) dùng ${used.factIds.length} ghi nhớ về anh, ${used.episodeIds.length} nhật ký, ${used.selfIds.length} ký ức của Lym.`
    : 'Chưa có câu trả lời nào từ lúc mở app.';
}

function renderSelfMemory(mem) {
  const items = Array.isArray(mem?.selfMemory?.items) ? mem.selfMemory.items.slice() : [];
  const usedIds = new Set(mem?.lastUsage?.selfIds || []);
  const onlyUsed = $('mem-only-used').checked;
  const shown = onlyUsed ? items.filter((i) => usedIds.has(i.id)) : items;
  shown.sort((a, b) => SELF_KIND_ORDER.indexOf(a.kind) - SELF_KIND_ORDER.indexOf(b.kind));
  $('self-count').textContent = String(items.length);

  const list = $('self-memory-list');
  list.innerHTML = '';
  if (shown.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'log-item';
    empty.style.color = '#94a3b8';
    empty.textContent = onlyUsed ? 'Câu trả lời gần nhất không dùng ký ức nào của Lym.' : 'Lym chưa có ký ức riêng nào.';
    list.appendChild(empty);
    return;
  }

  for (const item of shown) {
    const row = document.createElement('div');
    row.className = 'memory-row' + (item.pinned ? ' pinned' : '') + (usedIds.has(item.id) ? ' used' : '') + (item.status === 'done' ? ' done' : '');

    const kind = document.createElement('span');
    kind.className = 'fact-cat';
    kind.textContent = SELF_KIND_LABELS[item.kind] || item.kind;

    const src = document.createElement('span');
    src.className = 'src-badge' + (item.source === 'user' ? ' user' : '');
    src.textContent = item.source === 'user' ? 'anh thêm' : 'tự nhớ';

    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.value = item.date || '';
    dateInput.className = 'memory-date';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'memory-text-input';
    input.value = item.text || '';

    row.appendChild(kind);
    row.appendChild(src);
    if (usedIds.has(item.id)) {
      const usedTag = document.createElement('span');
      usedTag.className = 'used-badge';
      usedTag.textContent = 'vừa dùng';
      row.appendChild(usedTag);
    }
    row.appendChild(dateInput);
    row.appendChild(input);

    if (item.kind === 'promise') {
      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'memory-btn';
      doneBtn.textContent = item.status === 'done' ? 'Mở lại' : 'Xong';
      doneBtn.addEventListener('click', async () => {
        renderMemory(await api.updateSelfMemory({ id: item.id, patch: { status: item.status === 'done' ? 'active' : 'done' } }));
      });
      row.appendChild(doneBtn);
    }

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'memory-btn pin' + (item.pinned ? ' active' : '');
    pinBtn.textContent = item.pinned ? '📌 Đã ghim' : 'Ghim';
    pinBtn.addEventListener('click', async () => {
      renderMemory(await api.updateSelfMemory({ id: item.id, patch: { pinned: !item.pinned } }));
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'memory-btn';
    saveBtn.textContent = 'Lưu';
    saveBtn.addEventListener('click', async () => {
      renderMemory(await api.updateSelfMemory({ id: item.id, patch: { text: input.value, date: dateInput.value } }));
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'memory-btn del';
    delBtn.textContent = 'Xóa';
    delBtn.addEventListener('click', async () => {
      renderMemory(await api.deleteSelfMemory(item.id));
    });

    row.appendChild(pinBtn);
    row.appendChild(saveBtn);
    row.appendChild(delBtn);
    list.appendChild(row);
  }
}

// Lym's insights about the two of them (stage 2.2I): pending ones wait for
// his approval; only approved ones reach the prompt.
function renderInsights(mem) {
  const items = Array.isArray(mem?.insights?.items) ? mem.insights.items.slice() : [];
  const episodes = new Map((Array.isArray(mem?.episodes) ? mem.episodes : []).map((e) => [e.id, e]));
  items.sort((a, b) => (a.status === b.status ? (b.updatedAt || 0) - (a.updatedAt || 0) : a.status === 'pending' ? -1 : 1));
  $('insights-pending-count').textContent = String(items.filter((i) => i.status === 'pending').length);
  const list = $('insights-list');
  list.innerHTML = '';
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'log-item';
    empty.style.color = '#94a3b8';
    empty.textContent = 'Lym chưa ngẫm ra điều gì. Khi nhật ký có đủ chuyện, Lym sẽ thử (nhiều nhất mỗi ngày một lần).';
    list.appendChild(empty);
    return;
  }
  const act = async (payload) => {
    const res = await api.insightAction(payload);
    if (res?.error === 'full') alert('Đã có 12 điều được duyệt. Anh xóa bớt một điều cũ rồi duyệt tiếp nhé.');
    renderMemory(res);
  };
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'memory-row' + (item.status === 'approved' ? ' pinned' : '');
    const badge = document.createElement('span');
    badge.className = 'src-badge' + (item.status === 'approved' ? ' user' : '');
    badge.textContent = item.status === 'approved' ? 'đã đồng ý' : 'chờ duyệt';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'memory-text-input';
    input.value = item.text || '';
    row.appendChild(badge);
    row.appendChild(input);

    const why = document.createElement('button');
    why.type = 'button';
    why.className = 'memory-btn';
    why.textContent = 'Căn cứ';
    const evidence = document.createElement('div');
    evidence.className = 'log-item';
    evidence.style.display = 'none';
    evidence.textContent = (item.because || [])
      .map((id) => episodes.get(id)?.summary || '(chuyện này đã bị xóa khỏi nhật ký)')
      .map((s) => `• ${s}`)
      .join('\n');
    evidence.style.whiteSpace = 'pre-line';
    why.addEventListener('click', () => {
      evidence.style.display = evidence.style.display === 'none' ? '' : 'none';
    });
    row.appendChild(why);

    if (item.status === 'pending') {
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'memory-btn pin';
      ok.textContent = 'Đồng ý';
      ok.addEventListener('click', async () => {
        if (input.value.trim() !== item.text) await api.insightAction({ action: 'edit', id: item.id, text: input.value });
        act({ action: 'approve', id: item.id });
      });
      row.appendChild(ok);
    } else {
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'memory-btn';
      save.textContent = 'Lưu';
      save.addEventListener('click', () => act({ action: 'edit', id: item.id, text: input.value }));
      row.appendChild(save);
    }
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'memory-btn del';
    del.textContent = item.status === 'pending' ? 'Bỏ' : 'Xóa';
    del.addEventListener('click', () => act({ action: 'reject', id: item.id }));
    row.appendChild(del);
    list.appendChild(row);
    list.appendChild(evidence);
  }
}

function renderCurrentSelf(mem) {
  const box = $('current-self-text');
  if (document.activeElement === box) return; // don't clobber what the user is typing
  box.value = mem?.selfMemory?.currentSelf?.text || '';
  $('current-self-count').textContent = `${box.value.length}/600`;
}

function renderMemoryLog(mem) {
  const runs = Array.isArray(mem?.memoryLog) ? mem.memoryLog : [];
  const list = $('memory-log-list');
  list.innerHTML = '';
  if (runs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'log-item';
    empty.style.color = '#94a3b8';
    empty.textContent = 'Chưa có lần chạy nào.';
    list.appendChild(empty);
    return;
  }
  for (const run of runs) {
    const details = document.createElement('details');
    details.className = 'log-run' + (run.error ? ' error' : '');
    const summary = document.createElement('summary');
    let label;
    if (run.kind === 'consolidate') {
      label = `${formatClock(run.ts)} · Nén ${run.compressedMessages || 0} tin${run.episodeAdded ? ' · +1 nhật ký' : ''}${run.currentSelfUpdated ? ' · cập nhật "Lym hiện tại"' : ''}`;
    } else if (run.error) {
      label = `${formatClock(run.ts)} · Quét (${LOG_REASON_LABELS[run.reason] || run.reason || ''}) · lỗi: ${logErrorLabel(run.error)}`;
    } else {
      label = `${formatClock(run.ts)} · Quét (${LOG_REASON_LABELS[run.reason] || run.reason || ''}) · ${Number(run.userOps) || 0} về anh, ${Number(run.selfOps) || 0} ký ức của Lym`;
    }
    summary.textContent = label;
    details.appendChild(summary);
    for (const c of Array.isArray(run.changes) ? run.changes : []) {
      const line = document.createElement('div');
      line.className = 'log-change';
      const who = c.target === 'self' ? '[Lym] ' : '';
      if (c.op === 'ADD') line.textContent = `+ thêm: ${who}${c.text}`;
      else if (c.op === 'UPDATE') line.textContent = `~ sửa: ${who}${c.oldText} → ${c.text}`;
      else line.textContent = `− xóa${c.evicted ? ' (đầy)' : ''}: ${who}${c.oldText}`;
      details.appendChild(line);
    }
    list.appendChild(details);
  }
}

$('mem-only-used').addEventListener('change', () => {
  if (lastRenderedMemory) renderMemory(lastRenderedMemory);
});

$('btn-extract-now').addEventListener('click', async () => {
  const btn = $('btn-extract-now');
  btn.disabled = true;
  setStatus($('mem-scan-status'), null, 'Đang quét đoạn chat để cập nhật trí nhớ...');
  const st = $('mem-scan-status');
  try {
    const res = await api.extractMemoryNow();
    const mem = await api.getMemory();
    renderMemory(mem);
    // Every outcome replaces the "Đang quét..." line.
    if (res?.ok) {
      setStatus(
        st,
        true,
        `Đã quét xong: ${Number(res.userOpsApplied) || 0} thay đổi về anh, ${Number(res.selfOpsApplied) || 0} ký ức của Lym.`
      );
    } else if (res?.reason === 'nothing_new') {
      setStatus(st, null, 'Không có tin nhắn mới nào để quét.');
    } else if (res?.reason === 'busy') {
      setStatus(st, null, 'Đang có một lượt quét khác chạy, xong là quét tiếp ngay.');
    } else if (res?.reason === 'memory_off') {
      setStatus(st, null, 'Đoạn chat này đang tắt trí nhớ dài hạn nên không quét.');
    } else {
      const why = logErrorLabel(res?.reason || res?.error) || 'lỗi không rõ';
      setStatus(st, false, `Chưa quét được: ${why}.`);
    }
  } catch (err) {
    setStatus(st, false, `Chưa quét được: ${err?.message || err}`);
  } finally {
    btn.disabled = false;
  }
});

$('btn-add-self').addEventListener('click', async () => {
  const text = $('self-new-text').value.trim();
  if (!text) return;
  const res = await api.addSelfMemory({
    kind: $('self-new-kind').value,
    text,
    date: $('self-new-date').value
  });
  if (res?.error === 'self_add_rejected') {
    alert('Mục này đã có rồi (hoặc chưa hợp lệ).');
  } else {
    $('self-new-text').value = '';
    $('self-new-date').value = '';
  }
  renderMemory(res);
});

$('current-self-text').addEventListener('input', () => {
  $('current-self-count').textContent = `${$('current-self-text').value.length}/600`;
});

$('btn-save-current-self').addEventListener('click', async () => {
  const mem = await api.setCurrentSelf($('current-self-text').value);
  setStatus($('current-self-status'), true, 'Đã lưu.');
  $('current-self-text').blur();
  renderMemory(mem);
});

// Memory & Data
// Background extraction broadcasts memory updates at any time. Rebuilding the
// fact/self rows while the user types in one would wipe the edit, so such an
// update waits until focus leaves those lists.
const MEMORY_EDIT_LISTS = '#memory-list, #self-memory-list';
let pendingMemoryUpdate = null;

function isEditingMemoryRow() {
  const el = document.activeElement;
  return Boolean(el?.matches?.('input, textarea, select') && el.closest?.(MEMORY_EDIT_LISTS));
}

function renderMemoryWhenIdle(mem) {
  if (isEditingMemoryRow()) {
    pendingMemoryUpdate = mem;
    return;
  }
  renderMemory(mem);
}

document.addEventListener('focusout', () => {
  setTimeout(() => {
    if (!pendingMemoryUpdate) return;
    if (document.activeElement?.closest?.(MEMORY_EDIT_LISTS)) return;
    renderMemory(pendingMemoryUpdate);
  }, 0);
});

function renderMemory(mem) {
  if (!mem) return;
  pendingMemoryUpdate = null;
  lastRenderedMemory = mem;
  renderMemoryPanelExtras(mem);
  const scopeBadge = $('memory-scope-badge');
  if (scopeBadge && mem) {
    scopeBadge.textContent = `Nhân vật: ${mem.characterName || config.characterName || 'Lym'} · Đoạn chat: ${mem.conversationTitle || 'Mặc định'}`;
  }
  const recent = mem?.recentMessages || [];
  const facts = mem?.facts || [];
  const episodes = mem?.episodes || [];
  const unsummarized = Number(mem?.unsummarizedCount ?? recent.length);
  $('recent-msg-count').textContent = `${unsummarized} chưa nén / ${recent.length} tổng`;
  $('mem-count').textContent = String(facts.length);
  $('episodes-count').textContent = String(episodes.length);

  const summaryBox = $('local-summary-box');
  if (mem?.localSummary) {
    summaryBox.textContent = `Tóm tắt mạch trò chuyện: ${mem.localSummary}`;
    summaryBox.classList.remove('hidden');
  } else {
    summaryBox.textContent = '';
    summaryBox.classList.add('hidden');
  }

  const recentBox = $('recent-messages-preview');
  recentBox.innerHTML = '';
  if (recent.length === 0) {
    recentBox.innerHTML = '<div class="log-item" style="color:#94a3b8">Lịch sử ngắn hạn đang trống.</div>';
  } else {
    recent.slice(-8).reverse().forEach((m) => {
      const item = document.createElement('div');
      item.className = 'log-item';
      item.textContent = `[${m.time || ''}] ${m.role === 'user' ? 'Anh' : mem?.characterName || config.characterName || 'Lym'}: ${m.content}`;
      recentBox.appendChild(item);
    });
  }

  const usedFactIds = new Set(mem?.lastUsage?.factIds || []);
  const onlyUsed = $('mem-only-used').checked;
  const shownFacts = onlyUsed ? facts.filter((f) => usedFactIds.has(f.id)) : facts;
  const list = $('memory-list');
  list.innerHTML = '';
  if (shownFacts.length === 0) {
    list.innerHTML = onlyUsed
      ? '<div class="log-item" style="color:#94a3b8">Câu trả lời gần nhất không dùng ghi nhớ nào về anh.</div>'
      : '<div class="log-item" style="color:#94a3b8">Chưa có ghi nhớ lõi nào.</div>';
  } else {
    shownFacts.forEach((f) => {
      const row = document.createElement('div');
      row.className = 'memory-row' + (f.pinned ? ' pinned' : '') + (usedFactIds.has(f.id) ? ' used' : '');

      const srcSpan = document.createElement('span');
      srcSpan.className = 'src-badge' + (f.source === 'user' ? ' user' : '');
      srcSpan.textContent = f.source === 'user' ? 'anh thêm' : 'tự nhớ';

      const catSpan = document.createElement('span');
      catSpan.className = 'fact-cat';
      catSpan.textContent = f.category || 'general';

      const dateSpan = document.createElement('span');
      dateSpan.className = 'memory-date';
      dateSpan.textContent = f.date || '';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'memory-text-input';
      input.value = f.text || '';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = 'memory-btn pin' + (f.pinned ? ' active' : '');
      pinBtn.textContent = f.pinned ? '📌 Đã ghim' : 'Ghim';
      pinBtn.title = 'Mục đã ghim luôn được đưa vào ngữ cảnh và không bị tự xóa';
      pinBtn.addEventListener('click', async () => {
        const updated = await api.togglePinMemoryFact(f.id);
        renderMemory(updated);
        if (updated?.error === 'pin_limit') {
          alert('Đã ghim tối đa 30 mục. Bỏ ghim bớt một mục trước khi ghim thêm nhé.');
        }
      });

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'memory-btn';
      saveBtn.textContent = 'Lưu';
      saveBtn.addEventListener('click', async () => {
        const updated = await api.updateMemoryFact({ id: f.id, text: input.value });
        renderMemory(updated);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'memory-btn del';
      delBtn.textContent = 'Xóa';
      delBtn.addEventListener('click', async () => {
        const updated = await api.deleteMemoryFact(f.id);
        renderMemory(updated);
      });

      row.appendChild(catSpan);
      row.appendChild(srcSpan);
      // Facts about him carry who may hear them (spec 24.3).
      if ((f.about || 'owner') === 'owner') row.appendChild(createAudienceBadge(f));
      if (usedFactIds.has(f.id)) {
        const usedTag = document.createElement('span');
        usedTag.className = 'used-badge';
        usedTag.textContent = 'vừa dùng';
        row.appendChild(usedTag);
      }
      row.appendChild(dateSpan);
      row.appendChild(input);
      row.appendChild(pinBtn);
      row.appendChild(saveBtn);
      row.appendChild(delBtn);
      list.appendChild(row);
    });
  }

  const epList = $('episodes-list');
  epList.innerHTML = '';
  if (episodes.length === 0) {
    epList.innerHTML = '<div class="log-item" style="color:#94a3b8">Chưa có nhật ký sự kiện nào. Khi trò chuyện dài hoặc bấm Nén ngay, các sự kiện đáng nhớ sẽ xuất hiện ở đây.</div>';
  } else {
    episodes.slice().reverse().forEach((ep) => {
      const card = document.createElement('div');
      card.className = 'episode-card' + ((mem?.lastUsage?.episodeIds || []).includes(ep.id) ? ' used' : '');

      const head = document.createElement('div');
      head.className = 'episode-head';

      const meta = document.createElement('div');
      meta.className = 'episode-meta';
      const dateEl = document.createElement('span');
      dateEl.textContent = ep.date || '';
      const moodEl = document.createElement('span');
      moodEl.className = 'episode-mood';
      moodEl.textContent = ep.moodTag || 'neutral';
      const impEl = document.createElement('span');
      impEl.textContent = `★ ${ep.importance || 3}`;
      meta.appendChild(dateEl);
      meta.appendChild(moodEl);
      meta.appendChild(impEl);

      const delEpBtn = document.createElement('button');
      delEpBtn.type = 'button';
      delEpBtn.className = 'memory-btn del';
      delEpBtn.textContent = 'Xóa';
      delEpBtn.addEventListener('click', async () => {
        const updated = await api.deleteMemoryEpisode(ep.id);
        renderMemory(updated);
      });

      head.appendChild(meta);
      head.appendChild(delEpBtn);

      const sumEl = document.createElement('div');
      sumEl.className = 'episode-summary';
      sumEl.textContent = ep.summary || '';

      card.appendChild(head);
      card.appendChild(sumEl);

      if (Array.isArray(ep.keywords) && ep.keywords.length > 0) {
        const kwWrap = document.createElement('div');
        kwWrap.className = 'episode-keywords';
        ep.keywords.forEach((kw) => {
          const span = document.createElement('span');
          span.className = 'episode-kw';
          span.textContent = `#${kw}`;
          kwWrap.appendChild(span);
        });
        card.appendChild(kwWrap);
      }

      epList.appendChild(card);
    });
  }
}

// ---- Who may hear a fact about him (spec 24.3) ----
// One fact at a time: a small menu per badge, no bulk action. Opening a fact
// only he knows asks first. The fact text is never repeated in the prompt.
const OPEN_CONFIRM_TEXT = {
  family: 'Mẩu này đang chỉ anh biết. Mở cho người nhà nghe?',
  anyone: 'Mẩu này đang chỉ anh biết. Mở cho cả bạn bè và người lạ nghe?'
};

// An open badge shows the three choices in its place (the list scrolls, so
// no floating popup).
function closeAudienceMenus(except = null) {
  document.querySelectorAll('.aud-wrap.open').forEach((w) => {
    if (w !== except) w.classList.remove('open');
  });
}
document.addEventListener('click', () => closeAudienceMenus());

async function changeFactAudience(fact, next) {
  const current = AUDIENCE_OPTIONS.some((o) => o.value === fact.audience) ? fact.audience : 'owner';
  if (next === current && fact.audienceBy === 'owner') return;
  if (needsOpenConfirm(fact, next) && !window.confirm(OPEN_CONFIRM_TEXT[next])) return;
  if (!api.setFactAudience) return;
  const updated = await api.setFactAudience({ id: fact.id, audience: next });
  renderMemory(updated);
  if (updated?.error) alert('Chưa đổi được nhãn của mẩu này, anh thử lại nhé.');
}

function createAudienceBadge(fact) {
  const wrap = document.createElement('span');
  wrap.className = 'aud-wrap';
  const badge = audienceBadge(fact);
  const current = AUDIENCE_OPTIONS.find((o) => o.text === badge.text)?.value || 'owner';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `aud-badge aud-${current}`;
  btn.title = 'Ai được nghe Lym kể mẩu này. Bấm để đổi.';
  btn.textContent = badge.text;
  if (badge.byLym) {
    const by = document.createElement('small');
    by.className = 'aud-by';
    by.textContent = ' (Lym chọn)';
    btn.appendChild(by);
  }
  const menu = document.createElement('div');
  menu.className = 'aud-menu';
  for (const opt of AUDIENCE_OPTIONS) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'aud-option' + (opt.value === current ? ' active' : '');
    item.textContent = opt.text;
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      wrap.classList.remove('open');
      changeFactAudience(fact, opt.value);
    });
    menu.appendChild(item);
  }
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAudienceMenus(wrap);
    wrap.classList.add('open');
  });
  wrap.append(btn, menu);
  return wrap;
}

function renderMemoryPanelExtras(mem) {
  renderMemOverview(mem);
  renderSelfMemory(mem);
  renderInsights(mem);
  renderCurrentSelf(mem);
  renderMemoryLog(mem);
}

$('btn-clear-episodes').addEventListener('click', async () => {
  const updated = await api.clearMemoryEpisodes();
  renderMemory(updated);
});

$('btn-consolidate-now').addEventListener('click', async () => {
  const btn = $('btn-consolidate-now');
  const st = $('mem-consolidate-status');
  btn.disabled = true;
  setStatus(st, null, 'Đang nén hội thoại cũ và cập nhật ký ức...');
  try {
    const res = await api.consolidateMemory({ force: true });
    if (res?.ok) {
      if (res.memoryView) renderMemory(res.memoryView);
      setStatus(
        st,
        true,
        `Đã nén ${res.compressedMessages} tin${res.episodeAdded ? ' · +1 nhật ký' : ''}`
      );
    } else {
      setStatus(st, false, res?.message || res?.error || 'Không có đủ dữ liệu để nén.');
    }
  } finally {
    btn.disabled = false;
  }
});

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
  const picked = await api.pickVrmFile({ updateActive: false });
  if (picked) {
    $('cfg-vrm-path').value = picked;
    setDirty(true);
  }
});

$('cfg-char-voice-override').addEventListener('change', () => {
  $('char-voice-override-box').classList.toggle('hidden', !$('cfg-char-voice-override').checked);
});

$('btn-pick-avatar').addEventListener('click', async () => {
  const res = await api.pickAvatarFile();
  if (res?.ok && res.dataUrl) {
    editingAvatarDataUrl = res.dataUrl;
    renderCharAvatarBox($('char-avatar-preview'), {
      name: $('cfg-char-name').value.trim(),
      avatar: editingAvatarDataUrl
    });
    setDirty(true);
  } else if (res && !res.canceled && res.error) {
    setStatus($('char-save-status'), false, res.error);
  }
});

$('btn-clear-avatar').addEventListener('click', () => {
  editingAvatarDataUrl = '';
  renderCharAvatarBox($('char-avatar-preview'), {
    name: $('cfg-char-name').value.trim(),
    avatar: ''
  });
  setDirty(true);
});

$('btn-save-character').addEventListener('click', async () => {
  if (!editingCharacterId) return;
  const patch = gatherCharacterForm();
  const res = await api.updateCharacter({ id: editingCharacterId, patch });
  if (res?.ok) {
    charactersState = {
      characters: res.characters,
      activeCharacterId: res.activeCharacterId
    };
    populateCharacterEditor(res.character);
    renderCharacterCards();
    setStatus($('char-save-status'), true, `Đã lưu "${res.character.name}".`);
  } else {
    setStatus($('char-save-status'), false, res?.error || 'Lỗi lưu nhân vật');
  }
});

async function createAndSelectNewCharacter() {
  const res = await api.createCharacter({
    name: 'Nhân vật mới',
    personality: 'sweet',
    systemPrompt: PRESET_PROMPTS.sweet,
    setActive: true
  });
  if (res?.character) {
    await refreshCharacters(res.character.id);
    setStatus($('char-action-status'), true, 'Đã tạo nhân vật mới!');
    $('cfg-char-name').focus();
    $('cfg-char-name').select();
  }
}

$('btn-char-new').addEventListener('click', createAndSelectNewCharacter);

$('btn-char-activate').addEventListener('click', async () => {
  if (!editingCharacterId) return;
  const res = await api.switchCharacter(editingCharacterId);
  if (res?.ok) {
    await refreshCharacters(editingCharacterId);
    setStatus($('char-action-status'), true, `Đã chuyển sang ${res.character.name}!`);
  }
});

$('btn-char-duplicate').addEventListener('click', async () => {
  if (!editingCharacterId) return;
  const res = await api.duplicateCharacter(editingCharacterId);
  if (res?.ok && res.character) {
    await refreshCharacters(res.character.id);
    setStatus($('char-action-status'), true, `Đã nhân bản "${res.character.name}".`);
  }
});

$('btn-char-delete').addEventListener('click', async () => {
  if (!editingCharacterId) return;
  const res = await api.deleteCharacter(editingCharacterId);
  if (res?.ok) {
    editingCharacterId = '';
    await refreshCharacters();
    setStatus($('char-action-status'), true, 'Đã xóa nhân vật.');
  } else {
    setStatus($('char-action-status'), false, res?.error || 'Không thể xóa');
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
    await refreshCharacters(res.config.activeCharacterId);
    setStatus($('data-io-status'), true, res.characterName ? `Đã nhập cấu hình và nhân vật ${res.characterName}.` : 'Đã nhập cấu hình.');
  } else if (!res?.canceled) {
    setStatus($('data-io-status'), false, res?.error || 'Lỗi nhập file');
  }
});

// Save & Revert
$('btn-save-settings').addEventListener('click', async () => {
  const next = gatherForm();
  const saved = await api.saveConfig(next);
  if (editingCharacterId && editingCharacterId === charactersState.activeCharacterId) {
    await api.updateCharacter({ id: editingCharacterId, patch: gatherCharacterForm() });
  }
  await refreshCharacters(editingCharacterId);
  populateForm(saved);
  refreshUsageSummary();
});

$('btn-revert-settings').addEventListener('click', async () => {
  const latest = await api.getConfig();
  await refreshCharacters(editingCharacterId);
  populateForm(latest);
});

// PAD Mood Dashboard
const RELATION_LABELS = {
  normal: '😊 Bình thường',
  hurt: '🥺 Vừa bị anh làm buồn',
  sulking: '😤 Đang dỗi',
  reconciling: '🤝 Vừa làm lành'
};

function renderMoodPanel(mood) {
  if (!mood) return;
  $('mood-label-pill').textContent = `Tâm trạng: ${mood.moodLabel || '—'}`;
  const tierLabel = mood.relationshipTier?.label || '—';
  $('mood-tier-pill').textContent = `Quan hệ: ${tierLabel}`;
  $('mood-streak-pill').textContent = `🔥 ${mood.streakDays || 0} ngày · ${mood.totalTurns || 0} lượt`;
  $('mood-relation-pill').textContent = RELATION_LABELS[mood.relation?.state] || RELATION_LABELS.normal;
  $('mood-relation-pill').classList.toggle('sulk', ['hurt', 'sulking'].includes(mood.relation?.state));
  $('mood-known-pill').textContent = Number.isFinite(mood.daysKnown)
    ? `💞 Quen nhau ${mood.daysKnown} ngày${mood.milestoneToday ? ' · hôm nay là ngày kỷ niệm' : ''}`
    : '💞 Quen nhau —';
  const feelingBox = $('mood-feeling-box');
  if (mood.feelingText) {
    feelingBox.textContent = `💗 Cảm xúc: ${mood.feelingText}`;
    feelingBox.classList.remove('hidden');
  } else {
    feelingBox.classList.add('hidden');
  }

  const reasonBox = $('mood-reason-box');
  if (reasonBox) {
    if (mood.moodReason) {
      reasonBox.textContent = `💭 Lý do tâm trạng: ${mood.moodReason}`;
      reasonBox.classList.remove('hidden');
    } else {
      reasonBox.textContent = '';
      reasonBox.classList.add('hidden');
    }
  }

  const p = Number(mood.pleasure ?? 0.12);
  const e = Number(mood.energy ?? 0.55);
  const a = Number(mood.affection ?? 50);

  $('cfg-mood-pleasure').value = p.toFixed(2);
  $('val-mood-pleasure').textContent = p.toFixed(2);
  $('cfg-mood-energy').value = e.toFixed(2);
  $('val-mood-energy').textContent = e.toFixed(2);
  $('cfg-mood-affection').value = Math.round(a);
  $('val-mood-affection').textContent = `${Math.round(a)}/100`;
}

async function refreshMoodPanel() {
  if (!api.getMood) return;
  const mood = await api.getMood();
  renderMoodPanel(mood);
}

$('cfg-mood-pleasure').addEventListener('input', () => {
  $('val-mood-pleasure').textContent = Number($('cfg-mood-pleasure').value).toFixed(2);
});
$('cfg-mood-energy').addEventListener('input', () => {
  $('val-mood-energy').textContent = Number($('cfg-mood-energy').value).toFixed(2);
});
$('cfg-mood-affection').addEventListener('input', () => {
  $('val-mood-affection').textContent = `${Math.round(Number($('cfg-mood-affection').value))}/100`;
});

$('btn-apply-mood').addEventListener('click', async () => {
  const updated = await api.setMood({
    pleasure: Number($('cfg-mood-pleasure').value),
    energy: Number($('cfg-mood-energy').value),
    affection: Number($('cfg-mood-affection').value)
  });
  renderMoodPanel(updated);
  setStatus($('mood-save-status'), true, 'Đã cập nhật tâm trạng nhân vật.');
});

$('btn-reset-mood').addEventListener('click', async () => {
  const reset = await api.resetMood();
  renderMoodPanel(reset);
  setStatus($('mood-save-status'), true, 'Đã đặt lại tâm trạng mặc định.');
});

// Tools & Opera Extension Bridge
function renderOperaBridgeStatus(st = {}) {
  const statusEl = $('opera-bridge-status');
  if (!statusEl) return;
  if (st.error) {
    setStatus(statusEl, false, st.error);
    return;
  }
  if (st.connected) {
    if (st.paused) {
      setStatus(
        statusEl,
        false,
        `Opera Extension đang nối (cổng ${st.port}) nhưng đang TẠM DỪNG trong popup Opera (${st.tabCount || 0} tab).`
      );
    } else {
      const dbgPart =
        Number(st.debuggerAttachedCount || 0) > 0
          ? ` · debugger ${st.debuggerAttachedCount} tab`
          : '';
      const verPart = st.version ? ` v${st.version}` : '';
      setStatus(
        statusEl,
        true,
        `Đã kết nối Opera chính (${st.browser || 'Opera'}${verPart} · ${st.tabCount || 0} tab · cổng ${st.port}${dbgPart}).`
      );
    }
  } else if (st.listening) {
    setStatus(
      statusEl,
      false,
      `Bridge đang lắng nghe tại cổng ${st.port}, chờ Opera Extension kết nối...`
    );
  } else {
    setStatus(statusEl, false, 'Opera Extension Bridge chưa chạy.');
  }
}

$('btn-copy-bridge-token').addEventListener('click', async () => {
  const token = $('cfg-opera-bridge-token').value.trim();
  const statusEl = $('opera-bridge-status');
  if (!token) {
    setStatus(statusEl, false, 'Chưa có Bridge Token, hãy bấm Đổi Token.');
    return;
  }
  try {
    await navigator.clipboard.writeText(token);
    setStatus(statusEl, true, 'Đã copy Bridge Token vào clipboard!');
  } catch {
    $('cfg-opera-bridge-token').select();
    document.execCommand('copy');
    setStatus(statusEl, true, 'Đã copy Bridge Token!');
  }
});

$('btn-regen-bridge-token').addEventListener('click', async () => {
  const res = await api.regenOperaBridgeToken();
  if (res?.ok && res.token) {
    $('cfg-opera-bridge-token').value = res.token;
    renderOperaBridgeStatus(res.status || {});
    setStatus($('opera-bridge-status'), true, 'Đã tạo Token mới — hãy dán lại vào Extension trên Opera.');
  }
});

$('btn-open-extension-dir').addEventListener('click', async () => {
  const res = await api.openOperaExtensionDir();
  if (!res?.ok) {
    setStatus($('opera-bridge-status'), false, res?.error || 'Không mở được thư mục browser-extension.');
  }
});

$('btn-refresh-bridge-status').addEventListener('click', async () => {
  const st = await api.getOperaBridgeStatus();
  renderOperaBridgeStatus(st);
});

// Listen for external updates
api.onMemoryUpdated((mem) => renderMemoryWhenIdle(mem));
api.onMoodUpdated?.((mood) => renderMoodPanel(mood));
api.onConfigUpdated((nextCfg) => {
  // Vị trí nhân vật lưu từ cửa sổ nhân vật: luôn lấy bản mới, để bấm Lưu không ghi đè bản cũ.
  if (nextCfg && nextCfg.modelTransform) config.modelTransform = nextCfg.modelTransform;
  if (!isDirty) populateForm(nextCfg);
});

$('btn-reset-model-transform')?.addEventListener('click', async () => {
  const res = await api.resetModelTransform?.();
  setStatus($('reset-model-status'), res?.ok !== false, res?.ok === false ? res.error || 'Không đặt lại được' : 'Đã đặt lại vị trí nhân vật.');
});
api.onCharactersUpdated?.((state) => {
  if (state?.characters) {
    charactersState = state;
    renderCharacterCards();
    const cur =
      charactersState.characters.find((c) => c.id === editingCharacterId) ||
      charactersState.characters.find((c) => c.id === charactersState.activeCharacterId);
    if (cur && !isDirty) populateCharacterEditor(cur);
  }
});
api.onSettingsNavigate?.(async (opts = {}) => {
  if (opts?.tab) {
    switchTab(opts.tab);
  }
  if (opts?.createNew) {
    await createAndSelectNewCharacter();
  }
});
api.onOpsNotice?.(() => {
  refreshTelemetry();
  refreshModelStatus();
  refreshUsageSummary();
});
api.onOperaBridgeStatus?.((st) => {
  renderOperaBridgeStatus(st);
});

window.addEventListener('beforeunload', () => stopMicTest());

// ---- 👪 Người thân (stage 2.2L, design 13, 19.6, 20) ----
// Cards are rebuilt from `people:list` after every change. A card being typed
// in is not redrawn under the cursor: the update waits until focus leaves.
let peopleDoc = { owner: {}, people: [], relations: [] };
let pendingPeopleDoc = null;
let lastOwnerLoaded = {}; // owner-card values as last loaded, to tell his unsaved edits apart
const peopleNotes = new Map(); // personId -> hint under the "Là … của …" row

const RELATION_ERRORS = {
  ancestor_cycle: 'Quan hệ này vòng lại: một người thành tổ tiên của chính mình.',
  third_bio_parent: 'Người này đã có đủ bố và mẹ ruột trong danh sách.',
  self_loop: 'Không nối một người với chính họ được.',
  unknown_node: 'Không tìm thấy người này nữa, anh mở lại mục này nhé.',
  bad_type: 'Quan hệ này chưa hỗ trợ.'
};

const SOURCE_LABELS = { owner_said: 'anh kể', guest_said: 'khách kể', owner_set: 'anh đặt' };

function lymDisplayName() {
  return lastRenderedMemory?.characterName || config.characterName || 'Lym';
}

function isEditingPeople() {
  const el = document.activeElement;
  return Boolean(el?.matches?.('input, textarea, select') && el.closest?.('#people-list, #people-drawer'));
}

async function refreshPeople() {
  if (!api.listPeople) return;
  try {
    const doc = await api.listPeople();
    if (isEditingPeople()) pendingPeopleDoc = doc;
    else renderPeople(doc);
  } catch {
    // keep what is on screen
  }
}

// 2.3l: the family tree (Sơ đồ) beside the card list (Danh sách).
let familyTree = null;
function getFamilyTree() {
  if (familyTree || !$('people-tree')) return familyTree;
  familyTree = mountFamilyTree({
    wrap: $('people-tree-wrap'),
    svg: $('people-tree'),
    outside: $('people-tree-outside'),
    unlinked: $('people-tree-unlinked'),
    warn: $('people-tree-warn'),
    drawer: $('people-drawer'),
    api,
    buildCard: (p, opts) => buildPersonCard(p, opts),
    refresh: refreshPeople,
    errors: RELATION_ERRORS,
    onOwnerEdit: () => {
      const el = $('people-owner-name');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
    }
  });
  return familyTree;
}

function setPeopleView(mode) {
  const tree = mode !== 'list';
  $('people-tree-view').hidden = !tree;
  $('people-list').hidden = tree;
  $('people-list-hint').hidden = tree;
  $('btn-people-view-tree').classList.toggle('active', tree);
  $('btn-people-view-list').classList.toggle('active', !tree);
  try {
    localStorage.setItem('yuiism.peopleView', tree ? 'tree' : 'list');
  } catch {
    // private storage off: the choice just is not kept
  }
  if (tree) getFamilyTree()?.fit();
}
$('btn-people-view-tree')?.addEventListener('click', () => setPeopleView('tree'));
$('btn-people-view-list')?.addEventListener('click', () => setPeopleView('list'));
$('btn-people-tree-fit')?.addEventListener('click', () => getFamilyTree()?.fit());
$('btn-people-tree-full')?.addEventListener('click', () => getFamilyTree()?.toggleFull());
try {
  setPeopleView(localStorage.getItem('yuiism.peopleView') === 'list' ? 'list' : 'tree');
} catch {
  setPeopleView('tree');
}

document.addEventListener('focusout', () => {
  setTimeout(() => {
    if (!pendingPeopleDoc || isEditingPeople()) return;
    renderPeople(pendingPeopleDoc);
  }, 0);
});

function makeEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function makeField(label, control) {
  const wrap = makeEl('label', 'field');
  wrap.append(makeEl('span', '', label), control);
  return wrap;
}

function makeCheck(label, checked) {
  const wrap = makeEl('label', 'checkbox-field');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = Boolean(checked);
  wrap.append(box, makeEl('span', '', label));
  return { wrap, box };
}

function makeInput(value, { type = 'text', placeholder = '', maxLength = 60 } = {}) {
  const input = document.createElement('input');
  input.type = type;
  input.value = value ?? '';
  if (placeholder) input.placeholder = placeholder;
  if (type === 'text') input.maxLength = maxLength;
  return input;
}

function makeSelect(options, value) {
  const sel = document.createElement('select');
  for (const [v, text] of options) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = text;
    sel.appendChild(opt);
  }
  sel.value = value;
  return sel;
}

function renderPeople(doc) {
  pendingPeopleDoc = null;
  peopleDoc = doc && typeof doc === 'object' ? doc : { owner: {}, people: [], relations: [] };
  const owner = peopleDoc.owner || {};
  const people = Array.isArray(peopleDoc.people) ? peopleDoc.people : [];

  // Refill only fields he has not touched since the last load (unsaved text stays).
  const ownerValues = {
    'people-owner-name': owner.name || '',
    'people-owner-family': owner.publicNotes?.family || '',
    'people-owner-anyone': owner.publicNotes?.anyone || ''
  };
  for (const [id, value] of Object.entries(ownerValues)) {
    const el = $(id);
    if (el.value === (lastOwnerLoaded[id] ?? '')) el.value = value;
  }
  lastOwnerLoaded = ownerValues;

  $('people-count').textContent = String(people.length);
  const list = $('people-list');
  list.innerHTML = '';
  if (people.length === 0) {
    list.appendChild(makeEl('div', 'log-item people-empty', 'Chưa có ai. Thêm người đầu tiên ở ô bên trên, Lym sẽ tự xếp chuyện nào được kể với người nhà.'));
  }
  for (const p of people) list.appendChild(buildPersonCard(p));
  renderPeopleSuggestions();
  getFamilyTree()?.render(peopleDoc);
}

function renderPeopleSuggestions() {
  const box = $('people-suggestions');
  const pending = (peopleDoc.relations || []).filter((e) => e.confidence === 'tentative');
  $('people-suggest-count').textContent = String(pending.length);
  box.innerHTML = '';
  if (pending.length === 0) {
    box.appendChild(makeEl('div', 'log-item people-empty', 'Chưa có gợi ý nào.'));
    return;
  }
  for (const e of pending) {
    const row = makeEl('div', 'memory-row');
    row.appendChild(makeEl('span', 'src-badge', SOURCE_LABELS[e.source] || 'gợi ý'));
    const who = nameOf(peopleDoc, e.from);
    const line = edgeText(e, e.from, peopleDoc);
    row.appendChild(makeEl('span', 'people-suggest-text', `${who.charAt(0).toUpperCase()}${who.slice(1)}: ${line.charAt(0).toLowerCase()}${line.slice(1)}`));
    const yes = makeEl('button', 'memory-btn', 'Đúng');
    yes.type = 'button';
    yes.addEventListener('click', async () => {
      const res = await api.confirmPeopleRelation(e.id);
      if (!res?.ok) alert(RELATION_ERRORS[res?.reason] || 'Chưa xác nhận được gợi ý này.');
      refreshPeople();
    });
    const no = makeEl('button', 'memory-btn del', 'Sai');
    no.type = 'button';
    no.addEventListener('click', async () => {
      await api.removePeopleRelation(e.id);
      refreshPeople();
    });
    row.append(yes, no);
    box.appendChild(row);
  }
}

// opts.compact: the family-tree drawer (2.3l), where family links come from
// the tree's "+" buttons; opts.inTree: the person already has a place there.
function buildPersonCard(p, opts = {}) {
  const plan = cardPlan(opts);
  const card = makeEl('div', `person-card${opts.compact ? ' person-card-compact' : ''}`);
  const name = nameOf(peopleDoc, p.id);

  // Head: name, what they are to him, delete.
  const head = makeEl('div', 'person-head');
  head.appendChild(makeEl('strong', 'person-name', name));
  const labelled = (peopleDoc.relations || []).find((e) => e.confidence === 'confirmed' && e.type === 'other' && e.from === p.id && e.to === 'owner');
  let rel = 'Chưa nối với anh';
  if (p.relationToOwner && p.relationToOwner.key !== 'acquaintance') rel = `Là ${p.relationToOwner.vi} của anh`;
  else if (labelled) rel = `Là ${labelled.label || 'người quen'} của anh`;
  head.appendChild(makeEl('span', 'person-rel', rel));
  const delBtn = makeEl('button', 'btn-link-danger', 'Xoá');
  delBtn.type = 'button';
  delBtn.addEventListener('click', async () => {
    const ok = window.confirm(`Xoá "${name}" khỏi Người thân? Các quan hệ nối với người này cũng bị xoá, không hoàn tác được.`);
    if (!ok) return;
    await api.deletePerson(p.id);
    peopleNotes.delete(p.id);
    refreshPeople();
  });
  head.appendChild(delBtn);
  card.appendChild(head);

  // Names.
  const nameInput = makeInput(p.displayName, { placeholder: 'VD: mẹ anh' });
  const realInput = makeInput(p.realName, { placeholder: 'VD: Hoa' });
  const aliasInput = makeInput((p.aliases || []).join(', '), { placeholder: 'VD: mẹ, má, mẹ anh', maxLength: 200 });
  const names = makeEl('div', 'grid-3');
  names.append(
    makeField('Tên gọi', nameInput),
    makeField('Tên thật (tuỳ chọn)', realInput),
    makeField('Các cách anh hay gọi (cách nhau bằng dấu phẩy)', aliasInput)
  );
  card.appendChild(names);

  const genderSel = makeSelect([['', 'Chưa rõ'], ['f', 'Nữ'], ['m', 'Nam']], p.gender || '');
  const yearInput = makeInput(Number.isFinite(p.birthYear) ? String(p.birthYear) : '', { type: 'number', placeholder: 'VD: 1968' });
  yearInput.min = '1900';
  yearInput.max = '2100';
  const deceased = makeCheck('Đã mất', p.deceased);
  const facts = makeEl('div', 'grid-3');
  facts.append(makeField('Giới tính', genderSel), makeField('Năm sinh (để biết ai lớn hơn)', yearInput), deceased.wrap);
  card.appendChild(facts);

  // Relations: stored base edges, the "Là … của …" row, derived lines.
  const relBox = makeEl('div', 'person-section');
  relBox.appendChild(makeEl('div', 'person-label', 'Quan hệ'));
  const derived = derivedLines(p, peopleDoc);
  const derivedBox = makeEl('div', 'person-derived');
  derivedBox.appendChild(makeEl('span', 'person-sublabel', 'Lym hiểu là: '));
  derivedBox.appendChild(makeEl('span', '', derived.length ? derived.join(' · ') : 'chưa suy ra được gì.'));
  if (opts.compact) relBox.appendChild(derivedBox);
  const edges = (peopleDoc.relations || []).filter((e) => e.confidence === 'confirmed' && (e.from === p.id || e.to === p.id));
  for (const e of edges) {
    const row = makeEl('div', 'person-edge');
    row.appendChild(makeEl('span', '', edgeText(e, p.id, peopleDoc)));
    const rm = makeEl('button', 'memory-btn del', '×');
    rm.type = 'button';
    rm.title = opts.compact ? 'Bỏ quan hệ này (khi nối sai)' : 'Bỏ quan hệ này';
    rm.addEventListener('click', async () => {
      await api.removePeopleRelation(e.id);
      refreshPeople();
    });
    row.appendChild(rm);
    relBox.appendChild(row);
  }
  const addRow = makeEl('div', 'person-rel-add');
  const choices = plan.linkChoices === 'social' ? SOCIAL_CHOICES : RELATION_CHOICES;
  const choiceSel = makeSelect(choices.map((c) => [c, c]), choices[0]);
  const targets = [
    ['owner', 'anh'],
    ...(peopleDoc.people || []).filter((x) => x.id !== p.id).map((x) => [x.id, nameOf(peopleDoc, x.id)])
  ];
  const targetSel = makeSelect(targets, 'owner');
  // "bác" with both parents listed: which side (nội = bố, ngoại = mẹ).
  const sideSel = makeSelect([['', 'bên nào?'], ['nội', 'bên nội (họ bố)'], ['ngoại', 'bên ngoại (họ mẹ)']], '');
  const syncSide = () => {
    sideSel.hidden = !needsSide(peopleDoc, p.id, choiceSel.value, targetSel.value);
    if (sideSel.hidden) sideSel.value = '';
  };
  choiceSel.addEventListener('change', syncSide);
  targetSel.addEventListener('change', syncSide);
  syncSide();
  const addBtn = makeEl('button', 'btn-secondary', 'Nối');
  addBtn.type = 'button';
  const note = makeEl('div', 'person-note', peopleNotes.get(p.id) || '');
  addRow.append(makeEl('span', '', 'Là'), choiceSel, makeEl('span', '', 'của'), targetSel, sideSel, addBtn);
  addBtn.addEventListener('click', async () => {
    if (addBtn.disabled) return;
    const choice = choiceSel.value;
    const target = targetSel.value;
    const side = sideSel.hidden ? '' : sideSel.value;
    const edge = relationEdgeFor(peopleDoc, p.id, choice, target, side);
    const hint = relationNote(peopleDoc, p.id, choice, target, side);
    peopleNotes.set(p.id, hint);
    note.textContent = hint;
    if (!edge) return;
    addBtn.disabled = true; // one request at a time (a double click must not add twice)
    try {
      const g = choiceGender(choice);
      if (g && !p.gender) await api.savePerson({ id: p.id, gender: g });
      // An 'other' edge to him gets its address from the label in main (auto, 20.2).
      const res = await api.addPeopleRelation(edge);
      if (!res?.ok) {
        const msg = RELATION_ERRORS[res?.reason] || 'Chưa nối được quan hệ này.';
        peopleNotes.set(p.id, msg);
        note.textContent = msg;
      }
    } finally {
      addBtn.disabled = false;
      refreshPeople();
    }
  });
  if (plan.linkChoices !== 'none') relBox.append(addRow, note);
  if (plan.linkChoices === 'none') {
    relBox.appendChild(makeEl('div', 'person-note', 'Thêm bố mẹ, anh chị em, vợ chồng, con bằng các nút + quanh ô trên sơ đồ.'));
  } else if (plan.linkChoices === 'social') {
    relBox.appendChild(makeEl('div', 'person-note', 'Người nhà thì nối trên sơ đồ: bấm ô người thân của họ, chọn nút +, rồi chọn người này ở "Hoặc chọn người đã có".'));
  }
  if (!opts.compact) relBox.appendChild(derivedBox);
  card.appendChild(relBox);

  // Address: group and pair, prefilled from the relations, editable.
  const addr = p.address || {};
  const addrBox = makeEl('div', 'person-section');
  addrBox.appendChild(makeEl('div', 'person-label', plan.foldAddress ? 'Xưng hô' : `Xưng hô (${p.addressSetBy === 'owner' ? 'anh đặt' : 'tự điền theo quan hệ'})`));
  if (plan.foldAddress) addrBox.appendChild(makeEl('div', 'person-address-line', addressSummary(p)));
  // In the drawer the fields fold away: the relations fill them.
  const addrHost = plan.foldAddress ? makeEl('details', 'person-fold') : addrBox;
  if (plan.foldAddress) addrHost.appendChild(makeEl('summary', '', 'Đổi cách xưng hô (chỉ khi Lym gọi chưa đúng)'));
  const frameSel = makeSelect(Object.entries(FRAME_LABELS), p.frame || 'stranger');
  const selfInput = makeInput(addr.self, { placeholder: 'cháu', maxLength: 20 });
  const otherInput = makeInput(addr.other, { placeholder: 'bác', maxLength: 20 });
  const addrGrid = makeEl('div', 'grid-3');
  addrGrid.append(makeField('Nhóm', frameSel), makeField('Lym xưng', selfInput), makeField('Lym gọi người này', otherInput));
  addrHost.appendChild(addrGrid);
  if (p.suggested && plan.suggestNote) {
    const s = p.suggested;
    addrBox.appendChild(makeEl('div', 'person-note', `Gợi ý theo quan hệ: Lym xưng "${s.self}", gọi "${s.other}" (${FRAME_LABELS[s.frame] || s.frame}).`));
  }
  const upgrade = makeCheck('Cho đổi sang con–mẹ khi được mời', addr.allowUpgradeOnInvite);
  const upSelf = makeInput(addr.upgrade?.self || '', { placeholder: 'con', maxLength: 20 });
  const upOther = makeInput(addr.upgrade?.other || '', { placeholder: 'mẹ', maxLength: 20 });
  const upGrid = makeEl('div', 'grid-3');
  upGrid.append(upgrade.wrap, makeField('Khi được mời, Lym xưng', upSelf), makeField('và gọi', upOther));
  addrHost.appendChild(upGrid);
  if (plan.foldAddress) addrBox.appendChild(addrHost);
  const remember = makeCheck('Lym được nhớ chuyện của người này', p.consent?.rememberFacts !== false);
  addrBox.appendChild(remember.wrap);
  card.appendChild(addrBox);

  // Live preview from the current form values.
  const preview = makeEl('div', 'person-preview');
  const drawPreview = () => {
    const draft = {
      ...p,
      frame: frameSel.value,
      address: { ...addr, self: selfInput.value.trim(), other: otherInput.value.trim() }
    };
    const activeCharId = config.activeCharacterId || charactersState.activeCharacterId || '';
    preview.textContent = `Xem trước: “${previewLine(draft, peopleDoc.owner?.name || '', lymDisplayName(), activeCharId)}”`;
  };
  [frameSel, selfInput, otherInput].forEach((el) => el.addEventListener('input', drawPreview));
  drawPreview();
  card.appendChild(preview);

  const actions = makeEl('div', 'action-row');
  const saveBtn = makeEl('button', 'btn-secondary', 'Lưu');
  saveBtn.type = 'button';
  const status = makeEl('span', 'status-text');
  actions.append(saveBtn, status);
  card.appendChild(actions);

  saveBtn.addEventListener('click', async () => {
    const year = Number.parseInt(yearInput.value, 10);
    const upPair = upSelf.value.trim() && upOther.value.trim()
      ? { self: upSelf.value.trim(), other: upOther.value.trim() }
      : null;
    const patch = {
      id: p.id,
      displayName: nameInput.value.trim() || p.displayName,
      realName: realInput.value.trim(),
      aliases: aliasInput.value.split(/[,\n]/).map((a) => a.trim()).filter(Boolean),
      gender: genderSel.value,
      birthYear: Number.isFinite(year) && year >= 1900 && year <= 2100 ? year : null,
      deceased: deceased.box.checked,
      consent: { rememberFacts: remember.box.checked },
      address: { allowUpgradeOnInvite: upgrade.box.checked, upgrade: upPair }
    };
    // Touching the group or the pair sets it by hand (addressSetBy 'owner').
    const self = selfInput.value.trim();
    const other = otherInput.value.trim();
    if (frameSel.value !== p.frame || (self && self !== addr.self) || (other && other !== addr.other)) {
      patch.frame = frameSel.value;
      patch.address.self = self || addr.self;
      patch.address.other = other || addr.other;
    }
    const res = await api.savePerson(patch);
    setStatus(status, Boolean(res?.ok), res?.ok ? 'Đã lưu' : 'Chưa lưu được');
    refreshPeople();
  });

  return card;
}

$('btn-people-owner-save')?.addEventListener('click', async () => {
  const res = await api.setPeopleOwner({
    name: $('people-owner-name').value.trim(),
    publicNotes: { family: $('people-owner-family').value.trim(), anyone: $('people-owner-anyone').value.trim() }
  });
  setStatus($('people-owner-status'), Boolean(res?.ok), res?.ok ? 'Đã lưu' : 'Chưa lưu được');
  refreshPeople();
});

async function addPersonFromInput() {
  const nameVal = $('people-new-name').value.trim();
  if (!nameVal) {
    setStatus($('people-add-status'), false, 'Anh nhập tên gọi trước nhé.');
    return;
  }
  const res = await api.savePerson({ displayName: nameVal });
  if (res?.ok) {
    $('people-new-name').value = '';
    setStatus($('people-add-status'), true, `Đã thêm "${nameVal}". Chọn "Là … của …" trong thẻ để Lym biết cách xưng hô.`);
  } else {
    setStatus($('people-add-status'), false, 'Chưa thêm được.');
  }
  refreshPeople();
}
$('btn-people-add')?.addEventListener('click', addPersonFromInput);
$('people-new-name')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addPersonFromInput();
});
api.onPeopleUpdated?.(() => refreshPeople());

// Boot
async function init() {
  await refreshMicrophones();
  const [cfg, mem, chars, mood] = await Promise.all([
    api.getConfig(),
    api.getMemory(),
    api.listCharacters(),
    api.getMood ? api.getMood() : Promise.resolve(null)
  ]);
  charactersState = chars || { characters: [], activeCharacterId: '' };
  populateForm(cfg);
  preloadLlmModels();
  renderCharacterCards();
  renderMemory(mem);
  if (mood) renderMoodPanel(mood);
  refreshPeople();
  refreshTelemetry();
  refreshModelStatus();
  refreshUsageSummary();
  refreshScreenSources();
  api.getOperaBridgeStatus?.().then((st) => renderOperaBridgeStatus(st));
}

init();

// ---- Search box: find any setting by its label ----
const SEARCH_SYNONYMS = {
  fallback: 'dự phòng',
  'du phong': 'dự phòng',
  tts: 'giọng',
  stt: 'nhận diện',
  mic: 'micro',
  vision: 'màn hình',
  memory: 'nhớ',
  retry: 'thử lại',
  key: 'key',
  voice: 'giọng',
  prompt: 'prompt',
  hotkey: 'phím tắt'
};
let searchIndex = null;

function buildSearchIndex() {
  const out = [];
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    const tab = panel.id.replace(/^tab-/, '');
    const tabLabel = document.querySelector(`.nav-item[data-tab="${tab}"]`)?.textContent.trim() || tab;
    panel
      .querySelectorAll('.field > span:first-child, .checkbox-field > span, h2, details.advanced > summary')
      .forEach((el) => {
        const text = el.textContent.replace(/\s+/g, ' ').trim();
        if (text) out.push({ text, norm: normalizeSearchText(text), el, tab, tabLabel });
      });
  });
  return out;
}

function revealSetting(entry) {
  switchTab(entry.tab);
  let node = entry.el;
  while (node) {
    if (node.tagName === 'DETAILS') node.open = true;
    node = node.parentElement;
  }
  const target = entry.el.closest('.field, .checkbox-field, .card') || entry.el;
  target.scrollIntoView({ block: 'center' });
  target.classList.remove('search-flash');
  void target.offsetWidth;
  target.classList.add('search-flash');
  setTimeout(() => target.classList.remove('search-flash'), 1800);
}

function renderSearchResults(query) {
  const box = $('search-results');
  const q = normalizeSearchText(query);
  if (q.length < 2) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return [];
  }
  if (!searchIndex) searchIndex = buildSearchIndex();
  const terms = [q, normalizeSearchText(SEARCH_SYNONYMS[q] || '')].filter(Boolean);
  const hits = searchIndex.filter((e) => terms.some((t) => e.norm.includes(t))).slice(0, 8);
  box.innerHTML = '';
  if (hits.length === 0) {
    box.innerHTML = '<div class="search-empty">Không tìm thấy cài đặt nào.</div>';
  }
  hits.forEach((hit) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-hit';
    const label = document.createElement('span');
    label.className = 'search-hit-label';
    label.textContent = hit.text.length > 70 ? `${hit.text.slice(0, 70)}…` : hit.text;
    const where = document.createElement('span');
    where.className = 'search-hit-where';
    where.textContent = hit.tabLabel;
    btn.append(label, where);
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      revealSetting(hit);
      box.classList.add('hidden');
    });
    box.appendChild(btn);
  });
  box.classList.remove('hidden');
  return hits;
}

$('settings-search').addEventListener('input', (e) => renderSearchResults(e.target.value));
$('settings-search').addEventListener('focus', (e) => renderSearchResults(e.target.value));
$('settings-search').addEventListener('blur', () => $('search-results').classList.add('hidden'));
$('settings-search').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.target.value = '';
    renderSearchResults('');
  } else if (e.key === 'Enter') {
    const hits = renderSearchResults(e.target.value);
    if (hits[0]) {
      revealSetting(hits[0]);
      $('search-results').classList.add('hidden');
    }
  }
});
