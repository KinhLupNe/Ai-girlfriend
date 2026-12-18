const { desktopCapturer } = require('electron');

const prevBitmaps = new Map();

async function listSources() {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 320, height: 180 },
    fetchWindowIcons: false
  });

  return sources
    .filter((s) => !s.thumbnail.isEmpty())
    .map((s) => ({
      id: s.id,
      name: s.name || (s.id.startsWith('screen:') ? 'Màn hình' : 'Cửa sổ'),
      kind: s.id.startsWith('screen:') ? 'screen' : 'window',
      thumbnailDataUrl: s.thumbnail.toDataURL()
    }));
}

function computeGrayscaleDiffPercent(prevBuf, currBuf) {
  if (!prevBuf || !currBuf || prevBuf.length !== currBuf.length || currBuf.length === 0) {
    return 100;
  }
  let changedPixels = 0;
  let pixels = 0;
  for (let i = 0; i + 3 < currBuf.length; i += 4) {
    const lumPrev = (prevBuf[i] + prevBuf[i + 1] + prevBuf[i + 2]) / 3;
    const lumCurr = (currBuf[i] + currBuf[i + 1] + currBuf[i + 2]) / 3;
    if (Math.abs(lumCurr - lumPrev) > 14) {
      changedPixels += 1;
    }
    pixels += 1;
  }
  if (pixels === 0) return 100;
  return (changedPixels / pixels) * 100;
}

async function pickTargetSource(preferredSourceId, thumbnailSize = { width: 1024, height: 576 }, types = null) {
  const sources = await desktopCapturer.getSources({
    types: types || (preferredSourceId && preferredSourceId.startsWith('window:')
      ? ['window', 'screen']
      : ['screen', 'window']),
    thumbnailSize
  });

  if (!sources || sources.length === 0) {
    throw new Error('Không tìm thấy màn hình hoặc cửa sổ nào để chụp.');
  }

  let chosen = null;
  let fellBack = false;
  if (preferredSourceId) {
    chosen = sources.find((s) => s.id === preferredSourceId) || null;
  }
  if (!chosen) {
    fellBack = Boolean(preferredSourceId);
    chosen = sources.find((s) => s.id.startsWith('screen:')) || sources[0];
  }
  return { source: chosen, fellBack };
}

async function captureSourceWithDiff(preferredSourceId) {
  const { source, fellBack } = await pickTargetSource(preferredSourceId);
  const tiny = source.thumbnail.resize({ width: 64, height: 36 });
  const currBitmap = tiny.toBitmap();
  const prevBitmap = prevBitmaps.get(source.id);
  const diffPercent = computeGrayscaleDiffPercent(prevBitmap, currBitmap);
  prevBitmaps.set(source.id, Buffer.from(currBitmap));

  const jpegBuffer = source.thumbnail.toJPEG(72);
  return {
    base64: jpegBuffer.toString('base64'),
    diffPercent: Number(diffPercent.toFixed(2)),
    sourceId: source.id,
    sourceName: source.name,
    fellBack
  };
}

async function captureOnce(preferredSourceId) {
  const { source, fellBack } = await pickTargetSource(preferredSourceId);
  const jpegBuffer = source.thumbnail.toJPEG(75);
  return {
    base64: jpegBuffer.toString('base64'),
    sourceId: source.id,
    sourceName: source.name,
    fellBack
  };
}

// 2.3h Live Duplex: khung cho luồng hình liên tục. Google khuyên cạnh dài tối đa
// 1280 px, JPEG chất lượng 0,8 khi chia sẻ màn hình. Trả base64 JPEG.
async function captureForStream(preferredSourceId) {
  // Mỗi giây một lần: chỉ dựng ảnh cho đúng loại nguồn đã chọn, không cho mọi cửa sổ (rà soát 2.3h).
  const kind = preferredSourceId && preferredSourceId.startsWith('window:') ? ['window'] : ['screen'];
  const { source } = await pickTargetSource(preferredSourceId, { width: 1280, height: 1280 }, kind);
  let img = source.thumbnail;
  const { width, height } = img.getSize();
  const longest = Math.max(width, height);
  if (longest > 1280) {
    const k = 1280 / longest;
    img = img.resize({ width: Math.round(width * k), height: Math.round(height * k) });
  }
  return img.toJPEG(80).toString('base64');
}

// Id màn hình chính, không dựng ảnh thu nhỏ (nhanh): cho luồng video Duplex.
async function defaultScreenId() {
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
  return sources[0]?.id || '';
}

function resetDiffCache() {
  prevBitmaps.clear();
}

module.exports = {
  listSources,
  captureSourceWithDiff,
  captureOnce,
  captureForStream,
  defaultScreenId,
  resetDiffCache
};
