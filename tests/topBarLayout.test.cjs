// 2.3i: thanh nổi 7 nút (LIVE và DUPLEX giữ riêng), các nút còn lại vào menu chia nhóm.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf-8');
const mainJs = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf-8');

function between(startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  assert.ok(a >= 0, startMarker);
  return html.slice(a, html.indexOf(endMarker, a));
}

const topBar = between('id="top-bar"', 'id="btn-expand-bars"');
const menu = between('id="dropdown-menu"', '</div>\n      </div>'.replace(/\n/g, html.includes('\r\n') ? '\r\n' : '\n'));

test('thanh trên có đúng 7 nút theo thứ tự đã duyệt', () => {
  const ids = [...topBar.matchAll(/<button id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, [
    'drag-handle',
    'btn-live-mode',
    'btn-duplex-mode',
    'btn-tts',
    'btn-menu',
    'btn-collapse-bars',
    'btn-close'
  ]);
});

test('menu chia nhóm Nhân vật và Cửa sổ, có xem game và mờ khi rê chuột', () => {
  const groups = [...menu.matchAll(/<div class="menu-group">([^<]+)<\/div>/g)].map((m) => m[1]);
  assert.deepEqual(groups, ['Nhân vật', 'Cửa sổ']);
  for (const id of ['menu-load-vrm', 'menu-transform', 'menu-corner', 'menu-pin', 'menu-look-cursor', 'btn-fade-hover', 'btn-game-watch', 'menu-toggle-chat', 'menu-settings']) {
    assert.ok(menu.includes(`id="${id}"`), id);
  }
});

test('không còn emoji trong thanh trên và menu', () => {
  assert.equal(/\p{Extended_Pictographic}/u.test(topBar + menu), false);
});

test('nút bị bỏ khỏi thanh trên không làm main.js lỗi', () => {
  assert.equal(html.includes('id="btn-transform"'), false);
  assert.equal(html.includes('id="btn-settings"'), false);
  assert.equal(/btnTransform\.|btnSettings\./.test(mainJs), false);
});

test('công tắc trong menu có trạng thái bật/tắt cho CSS', () => {
  assert.match(mainJs, /menuPin\.classList\.toggle\('on'/);
  assert.match(mainJs, /menuLookCursor\.classList\.toggle\('on'/);
});

test('rà soát: menu cuộn được khi cửa sổ thấp', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'style.css'), 'utf-8');
  assert.match(css, /#dropdown-menu \{\s*max-height: calc\(100vh - 60px\);\s*overflow-y: auto;/);
});
