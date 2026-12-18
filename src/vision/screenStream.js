// Luồng màn hình cho Live Duplex (sửa lag 18/12/2026). Trước đây tiến trình chính
// chụp bằng desktopCapturer mỗi giây: đo trên máy anh mỗi lần ~0,5 s và chặn cả app
// ~0,47 s. Giờ giao diện mở một luồng video màn hình (Chromium tự giải mã bằng GPU),
// cắt khung bằng canvas.
//
// 18/12 (anh thấy Lym tự bình luận màn hình liên tục khi chơi game): không "xem phim"
// liên tục nữa mà "liếc" như người ngồi cạnh:
//  - anh vừa mở miệng nói: gửi ngay khung mới nhất (glance), tối đa 1 lần mỗi 3 giây;
//  - tự liếc: chỉ khi màn hình đổi lớn (từ 30%, sang cảnh khác) và cách lần trước ít
//    nhất 75 giây. Trong game màn hình đổi nhỏ liên tục, không còn kích Lym nói.

const SMALL_W = 64;
const SMALL_H = 36;
const MAX_EDGE = 1280;
const JPEG_QUALITY = 0.8;
export const AMBIENT_MIN_DIFF = 30;
export const AMBIENT_GAP_MS = 75000;
export const GLANCE_GAP_MS = 3000;

// % điểm ảnh đổi độ sáng rõ (> noise) giữa hai ảnh RGBA cùng cỡ.
export function grayDiffPercent(prev, cur, noise = 24) {
  if (!prev || !cur || prev.length !== cur.length || !cur.length) return 100;
  let changed = 0;
  const pixels = cur.length / 4;
  for (let i = 0; i < cur.length; i += 4) {
    const a = 0.299 * prev[i] + 0.587 * prev[i + 1] + 0.114 * prev[i + 2];
    const b = 0.299 * cur[i] + 0.587 * cur[i + 1] + 0.114 * cur[i + 2];
    if (Math.abs(a - b) > noise) changed += 1;
  }
  return Math.round((changed / pixels) * 10000) / 100;
}

// Tự liếc (không ai hỏi): khung đầu luôn gửi; sau đó chỉ khi đổi lớn và đủ lâu.
export function shouldSendFrame({ diff = 100, lastSentAt = null, now = 0, minDiff = AMBIENT_MIN_DIFF, minGapMs = AMBIENT_GAP_MS } = {}) {
  if (lastSentAt == null) return true;
  return diff >= minDiff && now - lastSentAt >= minGapMs;
}

// Liếc khi anh nói: gửi khung mới nhất ngay, giới hạn 1 lần mỗi 3 giây.
export function shouldGlance({ lastGlanceAt = null, now = 0, gapMs = GLANCE_GAP_MS } = {}) {
  return lastGlanceAt == null || now - lastGlanceAt >= gapMs;
}

export function fitWithin(width, height, maxEdge = MAX_EDGE) {
  const longest = Math.max(width, height);
  if (!longest) return { width: 0, height: 0 };
  const k = Math.min(1, maxEdge / longest);
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

async function openScreenStream(sourceId) {
  if (sourceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: sourceId,
            maxWidth: 1920,
            maxHeight: 1920,
            maxFrameRate: 2
          }
        }
      });
    } catch {
      // thử đường getDisplayMedia bên dưới
    }
  }
  return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 2 }, audio: false });
}

export class ScreenStreamer {
  constructor({ onFrame, onError } = {}) {
    this.onFrame = onFrame || (() => {});
    this.onError = onError || (() => {});
    this.stream = null;
    this.video = null;
    this.timer = null;
    this.small = null;
    this.full = null;
    this.lastSmall = null;
    this.lastSentAt = null;
    this.lastGlanceAt = null;
    this.forceNext = false;
    this.busy = false;
  }

  get active() {
    return Boolean(this.stream);
  }

  // Anh vừa nói: gửi ngay khung mới nhất (để Lym trả lời đúng cái anh đang nhìn).
  glance() {
    const now = Date.now();
    if (!this.stream || !shouldGlance({ lastGlanceAt: this.lastGlanceAt, now })) return false;
    this.lastGlanceAt = now;
    this.forceNext = true;
    this._tick();
    return true;
  }

  async start({ sourceId = '', frameMs = 1000 } = {}) {
    this.stop();
    try {
      this.stream = await openScreenStream(sourceId);
    } catch (err) {
      this.stream = null;
      this.onError(err?.message || 'Không mở được luồng màn hình');
      return false;
    }
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = this.stream;
    try {
      await video.play();
    } catch {
      // vẫn đọc khung được khi đã có dữ liệu
    }
    this.video = video;
    this.small = document.createElement('canvas');
    this.small.width = SMALL_W;
    this.small.height = SMALL_H;
    this.full = document.createElement('canvas');
    this.lastSmall = null;
    this.lastSentAt = null;
    this.timer = setInterval(() => this._tick(), Math.max(1000, Number(frameMs) || 1000));
    // Khung đầu ngay khi có hình.
    setTimeout(() => this._tick(), 300);
    return true;
  }

  _tick() {
    const v = this.video;
    if (this.busy || !v || !this.stream || v.readyState < 2 || !v.videoWidth) return;
    this.busy = true;
    try {
      const sctx = this.small.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(v, 0, 0, SMALL_W, SMALL_H);
      const cur = sctx.getImageData(0, 0, SMALL_W, SMALL_H).data;
      const now = Date.now();
      const diff = grayDiffPercent(this.lastSmall, cur);
      const forced = this.forceNext;
      this.forceNext = false;
      if (!forced && !shouldSendFrame({ diff, lastSentAt: this.lastSentAt, now })) {
        this.busy = false;
        return;
      }
      const { width, height } = fitWithin(v.videoWidth, v.videoHeight);
      if (this.full.width !== width) this.full.width = width;
      if (this.full.height !== height) this.full.height = height;
      this.full.getContext('2d').drawImage(v, 0, 0, width, height);
      this.lastSmall = Uint8ClampedArray.from(cur);
      this.lastSentAt = now;
      // Mã hoá JPEG bất đồng bộ (toBlob) để giao diện không khựng (mic chạy cùng luồng).
      this.full.toBlob(
        (blob) => {
          if (!blob || !this.stream) {
            this.busy = false;
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            this.busy = false;
            const b64 = String(reader.result || '').replace(/^data:image\/jpeg;base64,/, '');
            if (b64 && this.stream) this.onFrame(b64, { diff });
          };
          reader.readAsDataURL(blob);
        },
        'image/jpeg',
        JPEG_QUALITY
      );
      return;
    } catch (err) {
      this.onError(err?.message || 'Lỗi cắt khung màn hình');
    }
    this.busy = false;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.stream) {
      for (const t of this.stream.getTracks()) {
        try {
          t.stop();
        } catch {
          // ignore
        }
      }
    }
    this.stream = null;
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.lastSmall = null;
    this.lastSentAt = null;
    this.lastGlanceAt = null;
    this.forceNext = false;
    this.busy = false;
  }
}
