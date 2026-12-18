// Giữ cửa sổ nhân vật (và HUD) luôn nổi trên cùng, kể cả khi đang chơi game (anh
// muốn 18/12/2026). Game được bấm vào có thể giành vị trí trên cùng; trước đây app
// chỉ ghim một lần lúc mở nên bị che. Người gác cứ mỗi nhịp đặt lại mức cao nhất
// và đưa cửa sổ lên trên, KHÔNG lấy tiêu điểm (không cướp chuột/phím của game).
// Giới hạn: game chạy toàn màn hình độc quyền thì Windows không cho cửa sổ nào nổi lên.
const TOPMOST_LEVEL = 'screen-saver';

function createTopmostGuard({ getWindows = () => [], enabled = () => true, intervalMs = 1500 } = {}) {
  let timer = null;

  function tick() {
    if (!enabled()) return;
    for (const w of getWindows() || []) {
      try {
        if (!w || w.isDestroyed() || !w.isVisible()) continue;
        if (!w.isAlwaysOnTop()) w.setAlwaysOnTop(true, TOPMOST_LEVEL);
        w.moveTop();
      } catch {
        // một cửa sổ lỗi không làm hỏng các cửa sổ khác
      }
    }
  }

  return {
    tick,
    start() {
      if (timer) return;
      timer = setInterval(tick, intervalMs);
      timer.unref?.();
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
    get running() {
      return Boolean(timer);
    }
  };
}

module.exports = { createTopmostGuard, TOPMOST_LEVEL };
