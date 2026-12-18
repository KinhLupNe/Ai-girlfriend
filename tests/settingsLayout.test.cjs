// 2.3i: cây Cài đặt mới. Mỗi mục trên thanh bên có đúng một trang, ô dời đi vẫn còn và nằm đúng chỗ.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'settings.html'), 'utf-8');

function panelOf(id) {
  const at = html.indexOf(`id="${id}"`);
  assert.ok(at >= 0, `thiếu ô ${id}`);
  const before = html.slice(0, at);
  const m = [...before.matchAll(/<section class="tab-panel[^"]*" id="tab-([a-z]+)"/g)].pop();
  return m && m[1];
}

test('mỗi mục thanh bên có đúng một trang và ngược lại', () => {
  const navTabs = [...html.matchAll(/class="nav-item[^"]*" data-tab="([a-z]+)"/g)].map((m) => m[1]);
  const panels = [...html.matchAll(/<section class="tab-panel[^"]*" id="tab-([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...navTabs].sort(), [...panels].sort());
  assert.equal(new Set(navTabs).size, navTabs.length);
});

test('thanh bên chia 5 nhóm theo thứ tự đã duyệt', () => {
  const groups = [...html.matchAll(/<div class="nav-group">([^<]+)<\/div>/g)].map((m) => m[1]);
  assert.deepEqual(groups, ['Kết nối', 'Lym', 'Trò chuyện', 'Khả năng', 'Hệ thống']);
});

test('key và dịch vụ nằm chung một chỗ', () => {
  for (const id of ['cfg-llm-key', 'cfg-llm-fb-key', 'cfg-live-api-key', 'cfg-stt-key', 'cfg-stt-fb-key', 'cfg-fish-key', 'cfg-mm-key']) {
    assert.equal(panelOf(id), 'models', id);
  }
});

test('chủ động bắt chuyện và cửa sổ có mục riêng', () => {
  assert.equal(panelOf('cfg-proactive-enabled'), 'proactive');
  assert.equal(panelOf('cfg-corner'), 'window');
  assert.equal(panelOf('cfg-win-w'), 'window');
});

test('không còn emoji ở thanh bên', () => {
  const nav = html.slice(html.indexOf('<nav class="nav-list">'), html.indexOf('</nav>'));
  assert.equal(/\p{Extended_Pictographic}/u.test(nav), false);
});

test('rà soát: thẻ Tổng quan dựng bằng textContent, không chèn chữ từ cấu hình vào innerHTML', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'src', 'settings', 'settings.js'), 'utf-8');
  const fn = js.slice(js.indexOf('function renderOverviewCards'), js.indexOf('\n}', js.indexOf('function renderOverviewCards')));
  assert.equal(/el\.innerHTML\s*=/.test(fn), false);
  assert.match(fn, /textContent = c\.sub/);
});
