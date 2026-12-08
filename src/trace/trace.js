// "Luồng xử lý" window (2.3c): each turn as blocks lit up step by step. Data
// comes from main (electron/services/turnTrace.cjs); with "Ẩn nội dung" on, main
// sends the trace without its content, so nothing private reaches this page.
import './trace.css';
import {
  LEGEND,
  stagesFor,
  stageLabel,
  stageLine,
  timelineText,
  traceToText,
  historyRow,
  detailText,
  fmtClock,
  fmtMs,
  totalMs,
  reasonText,
  worstState
} from './traceView.js';

const api = window.lymAPI;
const HIDE_KEY = 'lym.trace.hideContent';

const flowEl = document.getElementById('flow');
const detailEl = document.getElementById('detail');
const historyEl = document.getElementById('history');
const statusEl = document.getElementById('proactive-status');
const headEl = document.getElementById('turn-head');
document.getElementById('legend').textContent = LEGEND;
const chkHide = document.getElementById('chk-hide');
const btnCopy = document.getElementById('btn-copy');

let hideContent = localStorage.getItem(HIDE_KEY) !== '0';
let list = [];
let selectedId = null;
let follow = true;
let current = null;
let selectedStage = null;
let status = null;

chkHide.checked = hideContent;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function renderFlow() {
  flowEl.innerHTML = '';
  if (!current) {
    headEl.textContent = '';
    flowEl.appendChild(el('div', 'empty', 'Chưa có lượt nào. Gõ một câu cho Lym rồi xem ở đây.'));
    return;
  }
  const now = Date.now();
  headEl.textContent = `${current.title || current.kind} · ${fmtClock(current.startedAt)} · cả lượt ${fmtMs(totalMs(current))}`;
  const shown = stagesFor(current.kind);
  for (const lane of ['main', 'side']) {
    const stages = shown.filter((s) => s.lane === lane);
    if (!stages.length) continue;
    const row = el('div', 'lane');
    row.appendChild(el('span', 'lane-tag', lane === 'main' ? 'chính' : '└─ song song'));
    stages.forEach((s, i) => {
      if (i > 0) row.appendChild(el('span', 'arrow', '──▶'));
      const st = current.stages?.[s.id];
      const line = stageLine(st, now, s.id);
      const box = el('div', `box ${line.color}${selectedStage === s.id ? ' selected' : ''}`);
      const name = el('div', 'name');
      name.appendChild(el('span', 'dot', line.icon));
      name.appendChild(document.createTextNode(` ${s.label}`));
      box.appendChild(name);
      box.appendChild(el('div', 'info', line.text));
      box.title = 'Bấm để xem khối này nhận vào gì, trả ra gì';
      box.addEventListener('click', () => {
        selectedStage = s.id;
        render();
      });
      row.appendChild(box);
    });
    flowEl.appendChild(row);
  }
}

function renderDetail() {
  detailEl.innerHTML = '';
  if (!current || !selectedStage) {
    detailEl.appendChild(el('div', 'muted', 'Bấm vào một khối để xem nó nhận vào gì, trả ra gì.'));
    return;
  }
  const label = stageLabel(selectedStage, current.kind);
  const st = current.stages?.[selectedStage];
  const line = stageLine(st, Date.now(), selectedStage);
  detailEl.appendChild(el('div', 'head', `▸ ${label}: ${line.icon} ${line.text}${st?.model ? ` [${st.model}]` : ''}`));
  // What happened, step by step (model attempts): always shown, no content of his.
  const tl = timelineText(st, current.startedAt);
  if (tl) {
    detailEl.appendChild(el('div', 'sub', '── diễn biến (tính từ lúc anh gửi tin) ──'));
    detailEl.appendChild(el('pre', 'timeline', tl));
  }
  if (hideContent) {
    detailEl.appendChild(el('div', 'muted', 'Nội dung đang ẩn. Bỏ chọn "Ẩn nội dung" ở trên để xem (đừng chụp gửi đi khi đang hiện).'));
    return;
  }
  const text = detailText(st?.detail);
  detailEl.appendChild(el('pre', '', text || '(khối này không có nội dung để xem)'));
}

function render() {
  renderFlow();
  renderDetail();
}

function renderHistory() {
  historyEl.innerHTML = '';
  if (!list.length) {
    historyEl.appendChild(el('div', 'empty', '(trống)'));
    return;
  }
  for (const t of list) {
    const row = el('div', `row ${worstState(t)}${t.id === selectedId ? ' selected' : ''}`, historyRow(t));
    row.addEventListener('click', () => {
      if (selectedId !== t.id) selectedStage = null;
      selectedId = t.id;
      follow = t.id === list[0]?.id;
      renderHistory();
      refreshCurrent();
    });
    historyEl.appendChild(row);
  }
}

function renderStatus() {
  if (!status) {
    statusEl.textContent = 'chủ động: chưa kiểm lần nào';
    return;
  }
  const parts = [`chủ động: ${fmtClock(status.at)} ${status.ok ? 'được nhắn' : `bị chặn (${reasonText(status.reason)})`}`];
  if (status.mode) parts.push(`kiểu ${status.mode}`);
  if (status.followUpIndex) parts.push(`lần ${status.followUpIndex}/3`);
  if (!status.ok && Number(status.nextDelayMs) > 0) parts.push(`lần kiểm tới: ${Math.round(status.nextDelayMs / 1000)}s nữa`);
  statusEl.textContent = parts.join(' · ');
}

async function refreshList() {
  list = (await api.getTraces()) || [];
  if (follow || !selectedId || !list.some((t) => t.id === selectedId)) {
    const newest = list[0]?.id || null;
    if (newest !== selectedId) selectedStage = null;
    selectedId = newest;
  }
  renderHistory();
}

async function refreshCurrent() {
  current = selectedId ? await api.getTrace(selectedId, { hideContent }) : null;
  render();
}

async function refreshStatus() {
  status = await api.getProactiveStatus();
  renderStatus();
}

chkHide.addEventListener('change', () => {
  hideContent = chkHide.checked;
  localStorage.setItem(HIDE_KEY, hideContent ? '1' : '0');
  refreshCurrent();
});

btnCopy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(traceToText(current, { hideContent }));
    btnCopy.textContent = 'Đã chép ✓';
  } catch {
    btnCopy.textContent = 'Không chép được';
  }
  setTimeout(() => (btnCopy.textContent = 'Sao chép'), 1500);
});

let pending = null;
api.onTraceUpdated?.(({ id } = {}) => {
  if (id == null) {
    refreshStatus();
    return;
  }
  // Several steps change within a few ms: refresh once.
  if (pending) return;
  pending = setTimeout(async () => {
    pending = null;
    await refreshList();
    await refreshCurrent();
  }, 80);
});

// Counters of the steps still waiting tick here, without asking main.
setInterval(() => {
  if (current && Object.values(current.stages || {}).some((s) => s?.state === 'running')) renderFlow();
  if (list.some((t) => Object.values(t.stages || {}).some((s) => s?.state === 'running'))) renderHistory();
}, 500);

(async () => {
  await refreshList();
  await refreshCurrent();
  await refreshStatus();
})();
