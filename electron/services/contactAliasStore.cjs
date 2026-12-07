// Danh bạ biệt danh: nhớ "anh gọi là gì" -> "tên hiển thị thật trong Zalo/Facebook".
// VD: zalo: "dì hồi" -> "Hồi Thái", "mẹ" -> "Má yêu dấu của con".
// Chỉ được ghi khi adapter đã mở đúng khung chat và đọc lại tiêu đề khớp tên đó.
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./configStore.cjs');

const ALIAS_PATH = path.join(DATA_DIR, 'contact_aliases.json');
const SITES = ['zalo', 'facebook'];
const MAX_ALIASES_PER_SITE = 300;

function foldKey(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function emptyStore() {
  return { version: 1, zalo: {}, facebook: {} };
}

function readStore() {
  try {
    if (!fs.existsSync(ALIAS_PATH)) return emptyStore();
    const raw = JSON.parse(fs.readFileSync(ALIAS_PATH, 'utf-8'));
    const store = emptyStore();
    for (const site of SITES) {
      if (raw && raw[site] && typeof raw[site] === 'object') store[site] = raw[site];
    }
    return store;
  } catch {
    return emptyStore();
  }
}

function writeStore(store) {
  fs.mkdirSync(path.dirname(ALIAS_PATH), { recursive: true });
  const tmp = `${ALIAS_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmp, ALIAS_PATH);
}

function normalizeSite(site) {
  const s = String(site || '').trim().toLowerCase();
  return SITES.includes(s) ? s : '';
}

function getAlias(site, spokenName) {
  const s = normalizeSite(site);
  const key = foldKey(spokenName);
  if (!s || !key) return '';
  const entry = readStore()[s][key];
  return entry && typeof entry.name === 'string' ? entry.name : '';
}

function setAlias(site, spokenName, displayName) {
  const s = normalizeSite(site);
  const key = foldKey(spokenName);
  const name = String(displayName || '').trim();
  // Anh đã nói đúng tên hiển thị thì không cần nhớ.
  if (!s || !key || !name || key === foldKey(name)) return false;
  const store = readStore();
  const prev = store[s][key];
  if (prev && prev.name === name) return false;
  store[s][key] = { spoken: String(spokenName).trim(), name, updatedAt: Date.now() };
  const keys = Object.keys(store[s]);
  if (keys.length > MAX_ALIASES_PER_SITE) {
    keys
      .sort((a, b) => (store[s][a].updatedAt || 0) - (store[s][b].updatedAt || 0))
      .slice(0, keys.length - MAX_ALIASES_PER_SITE)
      .forEach((k) => delete store[s][k]);
  }
  writeStore(store);
  return true;
}

function removeAlias(site, spokenName) {
  const s = normalizeSite(site);
  const key = foldKey(spokenName);
  if (!s || !key) return false;
  const store = readStore();
  if (!store[s][key]) return false;
  delete store[s][key];
  writeStore(store);
  return true;
}

function listAliases() {
  return readStore();
}

module.exports = {
  ALIAS_PATH,
  foldKey,
  getAlias,
  setAlias,
  removeAlias,
  listAliases
};
