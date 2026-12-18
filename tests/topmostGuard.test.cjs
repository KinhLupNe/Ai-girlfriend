// Anh muốn 18/12/2026: vào game (Minecraft…) nhân vật vẫn luôn nổi trên cùng. Game
// được bấm vào có thể giành vị trí trên cùng; app trước chỉ ghim một lần lúc mở.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTopmostGuard, TOPMOST_LEVEL } = require('../electron/services/topmostGuard.cjs');

function fakeWin({ onTop = true, visible = true, destroyed = false } = {}) {
  const w = {
    calls: [],
    onTop,
    isDestroyed: () => destroyed,
    isVisible: () => visible,
    isAlwaysOnTop: () => w.onTop,
    setAlwaysOnTop: (flag, level) => {
      w.onTop = flag;
      w.calls.push(['setAlwaysOnTop', flag, level]);
    },
    moveTop: () => w.calls.push(['moveTop']),
    focus: () => w.calls.push(['focus'])
  };
  return w;
}

test('mỗi nhịp: đặt lại mức screen-saver và đưa lên trên cùng, không lấy tiêu điểm', () => {
  const w = fakeWin({ onTop: false });
  const g = createTopmostGuard({ getWindows: () => [w], enabled: () => true });
  g.tick();
  assert.deepEqual(w.calls, [['setAlwaysOnTop', true, 'screen-saver'], ['moveTop']]);
  assert.equal(TOPMOST_LEVEL, 'screen-saver');
  assert.ok(!w.calls.some((c) => c[0] === 'focus'));
});

test('đang ghim đúng thì chỉ đưa lên trên cùng; cửa sổ ẩn hay đã đóng thì bỏ qua', () => {
  const ok = fakeWin({ onTop: true });
  const hidden = fakeWin({ onTop: false, visible: false });
  const gone = fakeWin({ destroyed: true });
  const g = createTopmostGuard({ getWindows: () => [ok, hidden, gone, null], enabled: () => true });
  g.tick();
  assert.deepEqual(ok.calls, [['moveTop']]);
  assert.deepEqual(hidden.calls, []);
  assert.deepEqual(gone.calls, []);
});

test('tắt "Ghim nổi trên cùng" thì không làm gì', () => {
  const w = fakeWin({ onTop: false });
  const g = createTopmostGuard({ getWindows: () => [w], enabled: () => false });
  g.tick();
  assert.deepEqual(w.calls, []);
});

test('chạy theo nhịp, dừng được; một cửa sổ lỗi không làm hỏng các cửa sổ khác', async () => {
  const bad = fakeWin();
  bad.moveTop = () => {
    throw new Error('x');
  };
  const w = fakeWin({ onTop: false });
  const g = createTopmostGuard({ getWindows: () => [bad, w], enabled: () => true, intervalMs: 30 });
  g.start();
  await new Promise((r) => setTimeout(r, 100));
  g.stop();
  const n = w.calls.filter((c) => c[0] === 'moveTop').length;
  assert.ok(n >= 2, `chỉ ${n} lần`);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(w.calls.filter((c) => c[0] === 'moveTop').length, n, 'đã dừng');
});

test('main.cjs bật người gác cho cửa sổ nhân vật và HUD, theo "Ghim nổi trên cùng"', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'electron', 'main.cjs'), 'utf-8');
  assert.match(src, /createTopmostGuard\(\{\s*getWindows: \(\) => \[mainWindow, hudWindow\]/);
  assert.match(src, /topmostGuard\.start\(\)/);
  assert.match(src, /mainWindow\.on\('blur'/);
  assert.equal((src.match(/topmostEnabled = Boolean\(saved\.alwaysOnTop\)/g) || []).length, 2);
});
