(function registerYouTubeAdapter(globalObj) {
  globalObj.LymAdapters = globalObj.LymAdapters || {};

  const YT_HOME = 'https://www.youtube.com/';
  const FEED_URLS = {
    home: YT_HOME,
    music: 'https://www.youtube.com/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ',
    gaming: 'https://www.youtube.com/gaming',
    news: 'https://www.youtube.com/channel/UCYfdidRxbB8Qhf0Nx7ioOYw',
    shorts: 'https://www.youtube.com/shorts',
    subscriptions: 'https://www.youtube.com/feed/subscriptions',
    history: 'https://www.youtube.com/feed/history'
  };
  // Các trang con của YouTube có giao diện khác hẳn, adapter này không điều khiển được.
  const EXCLUDE_HOSTS = ['music.youtube.com', 'studio.youtube.com', 'tv.youtube.com', 'm.youtube.com', 'accounts.youtube.com'];
  const LIST_LIMIT = 6;
  const LIST_WAIT_MS = 9000;
  const POLL_MS = 350;

  function foldVi(str = '') {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function searchUrlFor(query) {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  }

  function parseUrl(raw) {
    try {
      return new URL(String(raw || ''));
    } catch {
      return null;
    }
  }

  function watchIdOf(raw) {
    const u = parseUrl(raw);
    if (!u || !/(^|\.)youtube\.com$/i.test(u.hostname)) return '';
    if (u.pathname === '/watch') return u.searchParams.get('v') || '';
    const shorts = u.pathname.match(/^\/shorts\/([\w-]{6,})/);
    return shorts ? shorts[1] : '';
  }

  // ---------- Hàm chạy TRONG trang (phải tự chứa, không dùng biến bên ngoài) ----------

  // Gom danh sách video đang hiện trên trang YouTube hiện tại. Dùng CHUNG cho liệt kê và
  // bấm chọn, nên số thứ tự trả cho AI luôn khớp với video được bấm.
  function pageCollectVideos(maxCount, pickIndex, pickNeedle) {
    const fold = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
    const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const AD_SEL =
      'ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-promoted-sparkles-web-renderer, ytd-promoted-video-renderer, ytd-display-ad-renderer, ytd-search-pyv-renderer, ytd-banner-promo-renderer';
    const SHORTS_SEL =
      'ytd-reel-shelf-renderer, ytd-reel-item-renderer, ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytd-rich-shelf-renderer[is-shorts]';
    const CARD_SEL =
      'yt-lockup-view-model, ytd-video-renderer, ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer';

    const found = [];
    const seenEls = new Set();
    const pushAnchor = (a, card) => {
      if (!a || seenEls.has(a)) return;
      seenEls.add(a);
      found.push({ a, card: card || a.closest(CARD_SEL) });
    };
    document
      .querySelectorAll(
        'ytd-video-renderer a#video-title, ytd-rich-item-renderer a#video-title-link, ytd-compact-video-renderer a#video-title, ytd-grid-video-renderer a#video-title, ytd-playlist-video-renderer a#video-title'
      )
      .forEach((a) => pushAnchor(a));
    document.querySelectorAll('yt-lockup-view-model').forEach((card) => {
      const a =
        card.querySelector(
          'a.ytLockupMetadataViewModelTitle, a[class*="LockupMetadataViewModelTitle"], a.yt-lockup-metadata-view-model__title, a.yt-lockup-metadata-view-model-wiz__title, h3 a[href*="/watch"]'
        ) || card.querySelector('a[href*="/watch?v="]');
      pushAnchor(a, card);
    });
    // Giữ đúng thứ tự hiển thị trên trang (thứ tự DOM).
    found.sort((x, y) => (x.a.compareDocumentPosition(y.a) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    // Băng chuyền ngang (thẻ "nghệ sĩ chính thức", gợi ý...) xếp sau danh sách kết quả chính;
    // video có ở cả hai chỗ thì lấy bản trong danh sách chính.
    const SHELF_SEL =
      'horizontal-shelf-view-model, yt-official-card-view-model, ytd-horizontal-card-list-renderer, ytd-universal-watch-card-renderer';
    const ordered = found
      .filter((f) => !f.a.closest(SHELF_SEL))
      .concat(found.filter((f) => f.a.closest(SHELF_SEL)));
    const DURATION_RE = /^(\d{1,2}:)?\d{1,2}:\d{2}$/;
    const videos = [];
    const shelfVideos = [];
    const playlists = [];
    const seenIds = new Set();
    for (const { a, card } of ordered) {
      if (!a.isConnected) continue;
      if (a.closest(AD_SEL) || a.closest(SHORTS_SEL)) continue;
      // Trang ẩn (YouTube giữ trang cũ trong DOM) có kích thước 0 -> bỏ.
      const box = (card || a).getBoundingClientRect();
      if (box.width < 8 || box.height < 8) continue;
      let url;
      try {
        url = new URL(a.getAttribute('href') || a.href || '', location.href);
      } catch {
        continue;
      }
      if (!/(^|\.)youtube\.com$/i.test(url.hostname) || url.pathname !== '/watch') continue;
      const videoId = url.searchParams.get('v') || '';
      if (!videoId || seenIds.has(videoId)) continue;
      const h3 = card ? card.querySelector('h3[title], h3') : null;
      const title = clean(a.getAttribute('title') || (h3 && h3.getAttribute('title')) || a.textContent || a.getAttribute('aria-label'));
      if (!title) continue;
      seenIds.add(videoId);
      const channelEl = card
        ? card.querySelector(
            '#channel-name a, ytd-channel-name #text, a[href^="/@"], a[href^="/channel/"], .yt-content-metadata-view-model__metadata-text'
          )
        : null;
      let duration = '';
      if (card) {
        const badges = card.querySelectorAll(
          'ytd-thumbnail-overlay-time-status-renderer #text, [class*="adgeShapeText"], [class*="badge-shape__text"], [class*="badge-shape-wiz__text"]'
        );
        for (const b of badges) {
          const t = clean(b.textContent);
          if (DURATION_RE.test(t) || /^(live|trực tiếp)$/i.test(t)) {
            duration = t;
            break;
          }
        }
      }
      // list=RD<id>&start_radio=1 chỉ là "radio" tự phát tiếp của chính video đó -> vẫn là video lẻ.
      const list = url.searchParams.get('list') || '';
      const isPlaylist = Boolean(list) && list !== `RD${videoId}`;
      const item = {
        el: a,
        title: title.slice(0, 110),
        channel: clean(channelEl && channelEl.textContent).slice(0, 50),
        duration,
        videoId,
        url: `https://www.youtube.com/watch?v=${videoId}${isPlaylist ? `&list=${list}` : ''}`,
        isPlaylist
      };
      // Mix/danh sách phát xếp sau video lẻ: "mở bài X" nên ra đúng bài, không ra Mix.
      if (isPlaylist) playlists.push(item);
      else if (a.closest(SHELF_SEL)) shelfVideos.push(item);
      else videos.push(item);
      if (videos.length + shelfVideos.length + playlists.length >= 40) break;
    }
    const all = videos.concat(shelfVideos, playlists);
    const results = all.slice(0, Math.max(1, maxCount)).map((v, i) => ({
      index: i + 1,
      title: v.title,
      channel: v.channel,
      duration: v.duration,
      url: v.url,
      ...(v.isPlaylist ? { playlist: true } : {})
    }));
    const page = {
      url: location.href,
      path: location.pathname,
      query: new URLSearchParams(location.search).get('search_query') || '',
      title: document.title || ''
    };

    let target = null;
    let pickError = '';
    const needle = fold(pickNeedle);
    if (needle) {
      const words = needle.split(' ').filter((w) => w.length > 1);
      let best = null;
      let bestScore = 0;
      for (const v of all) {
        const t = fold(v.title);
        let score = t.includes(needle) ? 1 : 0;
        if (!score && words.length) {
          score = words.filter((w) => t.includes(w)).length / words.length;
        }
        if (score > bestScore) {
          bestScore = score;
          best = v;
        }
      }
      if (best && bestScore >= 0.6) target = best;
      else pickError = 'nomatch';
    } else if (pickIndex > 0) {
      if (pickIndex <= all.length) target = all[pickIndex - 1];
      else pickError = 'range';
    }

    let picked = null;
    if (target) {
      target.el.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = target.el.getBoundingClientRect();
      picked = {
        index: all.indexOf(target) + 1,
        title: target.title,
        channel: target.channel,
        url: target.url,
        videoId: target.videoId,
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        onScreen: r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight
      };
    }
    return { ok: true, page, total: all.length, results, picked, pickError };
  }

  // Đọc trạng thái player (chạy ở world MAIN để dùng được API của #movie_player).
  function pageReadPlayer() {
    const path = location.pathname;
    const isShorts = path.startsWith('/shorts/');
    const isWatchPage = path === '/watch' || isShorts;
    const player = isShorts ? document.querySelector('#shorts-player') : document.getElementById('movie_player');
    const video = (player && player.querySelector('video')) || null;
    const box = player ? player.getBoundingClientRect() : null;
    // Player của trang đã rời đi vẫn nằm ẩn trong DOM -> kích thước 0, coi như không có.
    const visible = Boolean(box && box.width > 40 && box.height > 40);
    const hasVideo = Boolean(video && visible && (video.currentSrc || video.src));
    let data = null;
    try {
      data = player && typeof player.getVideoData === 'function' ? player.getVideoData() : null;
    } catch {
      data = null;
    }
    const domTitle = document.querySelector(
      'ytd-watch-flexy:not([hidden]) ytd-watch-metadata h1 yt-formatted-string, ytd-watch-flexy:not([hidden]) h1.title yt-formatted-string'
    );
    const domChannel = document.querySelector('ytd-watch-flexy:not([hidden]) ytd-watch-metadata #channel-name a');
    const urlId = isShorts ? (path.split('/')[2] || '') : new URLSearchParams(location.search).get('v') || '';
    let muted = video ? video.muted : null;
    let volume = video ? Math.round((video.volume || 0) * 100) : null;
    try {
      if (player && typeof player.isMuted === 'function') muted = Boolean(player.isMuted());
      if (player && typeof player.getVolume === 'function') volume = Math.round(player.getVolume());
    } catch {
      // giữ số đọc từ thẻ video
    }
    return {
      ok: true,
      url: location.href,
      isWatchPage,
      hasVideo,
      videoId: (data && data.video_id) || urlId,
      videoTitle: String((data && data.title) || (domTitle && domTitle.textContent) || '').trim() ||
        (isWatchPage ? String(document.title || '').replace(/\s*-\s*YouTube\s*$/, '') : ''),
      channel: String((data && data.author) || (domChannel && domChannel.textContent) || '').trim(),
      paused: hasVideo ? Boolean(video.paused) : null,
      playing: hasVideo ? !video.paused && !video.ended && video.readyState > 2 : false,
      ended: hasVideo ? Boolean(video.ended) : null,
      currentTimeSec: hasVideo ? Math.round(video.currentTime || 0) : null,
      durationSec: hasVideo && Number.isFinite(video.duration) ? Math.round(video.duration) : null,
      muted,
      volume,
      adShowing: Boolean(player && player.classList.contains('ad-showing')),
      fullscreen: Boolean(document.fullscreenElement)
    };
  }

  // Lệnh player không cần thao tác chuột: dùng API của YouTube (giữ giao diện đồng bộ),
  // không có thì dùng thẻ <video>.
  function pagePlayerCommand(command) {
    const isShorts = location.pathname.startsWith('/shorts/');
    const player = isShorts ? document.querySelector('#shorts-player') : document.getElementById('movie_player');
    const video = (player && player.querySelector('video')) || null;
    const box = player ? player.getBoundingClientRect() : null;
    if (!video || !box || box.width < 40 || !(video.currentSrc || video.src)) {
      return { ok: false, noPlayer: true, error: 'Tab YouTube hiện chưa mở video nào.' };
    }
    const api = (name) => (player && typeof player[name] === 'function' ? player[name].bind(player) : null);
    const play = () => {
      if (api('playVideo')) api('playVideo')();
      else video.play().catch(() => {});
    };
    const pause = () => {
      if (api('pauseVideo')) api('pauseVideo')();
      else video.pause();
    };
    const seekBy = (delta) => {
      const target = Math.max(0, (video.currentTime || 0) + delta);
      if (api('seekTo')) api('seekTo')(target, true);
      else video.currentTime = target;
    };
    const isMuted = () => (api('isMuted') ? Boolean(api('isMuted')()) : video.muted);
    const getVolume = () => (api('getVolume') ? Number(api('getVolume')()) : Math.round(video.volume * 100));
    const setVolume = (v) => {
      const clamped = Math.max(0, Math.min(100, Math.round(v)));
      if (api('setVolume')) api('setVolume')(clamped);
      else video.volume = clamped / 100;
      if (clamped > 0 && isMuted()) {
        if (api('unMute')) api('unMute')();
        else video.muted = false;
      }
    };
    switch (command) {
      case 'play':
        if (video.paused) play();
        return { ok: true, want: 'playing' };
      case 'pause':
        if (!video.paused) pause();
        return { ok: true, want: 'paused' };
      case 'play_pause':
        if (video.paused) {
          play();
          return { ok: true, want: 'playing' };
        }
        pause();
        return { ok: true, want: 'paused' };
      case 'mute':
        if (isMuted()) {
          if (api('unMute')) api('unMute')();
          else video.muted = false;
          return { ok: true, want: 'unmuted' };
        }
        if (api('mute')) api('mute')();
        else video.muted = true;
        return { ok: true, want: 'muted' };
      case 'seek_forward':
        seekBy(10);
        return { ok: true };
      case 'seek_back':
        seekBy(-10);
        return { ok: true };
      case 'restart':
        seekBy(-1e9);
        return { ok: true };
      case 'volume_up':
        setVolume(getVolume() + 15);
        return { ok: true };
      case 'volume_down':
        setVolume(getVolume() - 15);
        return { ok: true };
      case 'next_api':
        if (!api('nextVideo')) return { ok: false };
        api('nextVideo')();
        return { ok: true };
      default:
        return { ok: false, error: `Lệnh player không hợp lệ: ${command}` };
    }
  }

  // Tìm nút trên thanh điều khiển player (next/prev/skip ad/fullscreen) và trả toạ độ để bấm.
  function pageFindPlayerButton(kind, doDomClick) {
    const SELECTORS = {
      next: '.ytp-next-button',
      previous: '.ytp-prev-button',
      skip_ad: '.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button',
      fullscreen: '.ytp-fullscreen-button'
    };
    const isShorts = location.pathname.startsWith('/shorts/');
    const player = isShorts ? document.querySelector('#shorts-player') : document.getElementById('movie_player');
    const pbox = player ? player.getBoundingClientRect() : null;
    if (!player || !pbox || pbox.width < 40) {
      return { ok: true, found: false, noPlayer: true };
    }
    const adShowing = player.classList.contains('ad-showing');
    const btn = Array.from(player.querySelectorAll(SELECTORS[kind] || '')).find((el) => {
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      if (el.getAttribute('aria-disabled') === 'true' || el.disabled) return false;
      const r = el.getBoundingClientRect();
      return r.width > 4 && r.height > 4;
    });
    if (!btn) return { ok: true, found: false, adShowing, url: location.href };
    const r = btn.getBoundingClientRect();
    if (doDomClick) btn.click();
    return {
      ok: true,
      found: true,
      adShowing,
      url: location.href,
      x: r.left + r.width / 2,
      y: r.top + r.height / 2
    };
  }

  // ---------- Phía service worker ----------

  async function runInPage(tabId, func, args = [], world) {
    const attempt = async (useWorld) => {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId },
        func,
        args,
        ...(useWorld ? { world: useWorld } : {})
      });
      return res ? res.result : null;
    };
    try {
      return await attempt(world);
    } catch (err) {
      if (world) {
        try {
          return await attempt(undefined);
        } catch {
          return null;
        }
      }
      return null; // trang đang chuyển/tải lại
    }
  }

  async function collectVideos(tabId, { index = 0, needle = '' } = {}) {
    return await runInPage(tabId, pageCollectVideos, [LIST_LIMIT, Number(index) || 0, String(needle || '')]);
  }

  async function readPlayer(tabId) {
    return await runInPage(tabId, pageReadPlayer, [], 'MAIN');
  }

  // Chờ tới khi trang đúng là trang mình vừa mở (expect) và có video, thay vì ngủ cố định.
  async function waitForVideoList(tabId, ctx, { timeoutMs = LIST_WAIT_MS, expect } = {}) {
    const start = Date.now();
    let lastMatched = null;
    for (;;) {
      const data = await collectVideos(tabId);
      if (data && data.ok && (!expect || expect(data.page || {}))) {
        lastMatched = data;
        if (data.results.length > 0) return { data, pageMatched: true };
      }
      if (Date.now() - start >= timeoutMs) {
        return lastMatched
          ? { data: lastMatched, pageMatched: true }
          : { data: data || { ok: false, results: [], page: {} }, pageMatched: false };
      }
      await ctx.sleep(POLL_MS);
    }
  }

  async function waitForWatchUrl(tabId, videoId, timeoutMs, ctx) {
    const start = Date.now();
    for (;;) {
      const t = await chrome.tabs.get(tabId).catch(() => null);
      if (t && watchIdOf(t.url) === videoId) return true;
      if (Date.now() - start >= timeoutMs) return false;
      await ctx.sleep(250);
    }
  }

  async function navigate(tabId, url, ctx) {
    if (typeof ctx.navigateTab === 'function') return await ctx.navigateTab(tabId, url, 6000);
    await chrome.tabs.update(tabId, { url });
    return await ctx.waitForTabLoad(tabId, 6000);
  }

  // Bấm chuột thật. Gắn debugger TRƯỚC rồi mới đo toạ độ (locate): lần gắn đầu tiên Opera hiện
  // thanh "đang được gỡ lỗi" đẩy trang xuống, toạ độ đo trước đó sẽ bấm lệch.
  async function tryHardwareClick(tabId, locate, ctx) {
    if (!ctx.bridgeConfig?.useDebugger) return false;
    const attached = await ctx.ensureDebuggerAttached(tabId);
    if (!attached) return false;
    try {
      await ctx.sleep(120);
      const pos = await locate();
      if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return false;
      await ctx.hardwareClickAt(tabId, pos.x, pos.y);
      return true;
    } catch {
      return false;
    } finally {
      ctx.scheduleAutoDetach(tabId);
    }
  }

  // Mở 1 video: bấm chuột thật (nhanh, giữ ngữ cảnh) rồi xác minh URL; không được thì mở thẳng URL.
  async function openVideo(tabId, picked, ctx) {
    let mode = 'url';
    const locate = async () => {
      const again = await collectVideos(tabId, { index: picked.index });
      const p = again?.picked;
      return p && p.videoId === picked.videoId && p.onScreen !== false ? p : null;
    };
    if (await tryHardwareClick(tabId, locate, ctx)) {
      mode = 'hardware';
      if (await waitForWatchUrl(tabId, picked.videoId, 2500, ctx)) return { ok: true, mode };
    }
    await chrome.tabs.update(tabId, { url: picked.url });
    mode = mode === 'hardware' ? 'hardware+url' : 'url';
    if (await waitForWatchUrl(tabId, picked.videoId, 5000, ctx)) return { ok: true, mode };
    return { ok: false, mode, error: `Đã bấm nhưng YouTube không mở được video "${picked.title}".` };
  }

  // Sau khi mở: xác nhận video thật sự đang phát (hoặc đang chạy quảng cáo trước video).
  async function confirmPlaying(tabId, videoId, ctx, timeoutMs = 3000) {
    const start = Date.now();
    let st = null;
    while (Date.now() - start < timeoutMs) {
      st = await readPlayer(tabId);
      if (st && st.hasVideo && (st.adShowing || (st.playing && (!videoId || st.videoId === videoId)))) {
        return st;
      }
      await ctx.sleep(400);
    }
    if (st && st.hasVideo && st.paused && !st.adShowing) {
      // Trình duyệt chặn tự phát -> gọi play một lần.
      await runInPage(tabId, pagePlayerCommand, ['play'], 'MAIN');
      await ctx.sleep(700);
      st = (await readPlayer(tabId)) || st;
    }
    return st;
  }

  function summarizePlayer(st) {
    if (!st) return null;
    return {
      videoTitle: st.videoTitle,
      channel: st.channel,
      url: st.url,
      playing: Boolean(st.playing),
      paused: st.paused,
      adShowing: Boolean(st.adShowing),
      currentTimeSec: st.currentTimeSec,
      durationSec: st.durationSec,
      muted: st.muted,
      volume: st.volume
    };
  }

  async function playPicked(tab, picked, ctx, extra = {}) {
    const opened = await openVideo(tab.id, picked, ctx);
    if (!opened.ok) {
      return { ok: false, tabId: String(tab.id), ...extra, error: opened.error };
    }
    const st = await confirmPlaying(tab.id, picked.videoId, ctx);
    const nowPlaying = summarizePlayer(st);
    const playing = Boolean(st && (st.playing || st.adShowing));
    return {
      ok: true,
      tabId: String(tab.id),
      ...extra,
      played: { index: picked.index, title: picked.title, channel: picked.channel, url: picked.url, mode: opened.mode },
      nowPlaying,
      ...(playing
        ? {}
        : { note: 'Video đã mở nhưng chưa thấy chạy (có thể trình duyệt chặn tự phát). Có thể gọi control play_pause.' })
    };
  }

  function pickYouTubeTab(tabs) {
    return (
      tabs.find((t) => t.audible) ||
      tabs.find((t) => watchIdOf(t.url)) ||
      tabs.find((t) => t.active) ||
      tabs[0]
    );
  }

  async function handleControl(tab, params, ctx) {
    const cmd = String(params.command || 'play_pause').trim().toLowerCase();
    const base = { action: 'youtube:control', command: cmd, tabId: String(tab.id) };

    if (['next', 'previous', 'skip_ad', 'fullscreen'].includes(cmd)) {
      const before = await readPlayer(tab.id);
      if (!before || !before.hasVideo) return { ...base, ok: false, error: 'Tab YouTube hiện chưa mở video nào.' };
      const useHw = Boolean(ctx.bridgeConfig?.useDebugger);
      let btn = await runInPage(tab.id, pageFindPlayerButton, [cmd, false]);

      if (cmd === 'skip_ad') {
        if (!before.adShowing) return { ...base, ok: false, error: 'Hiện không có quảng cáo nào đang chạy.' };
        if (!btn?.found) return { ...base, ok: false, error: 'Quảng cáo chưa cho bỏ qua, đợi vài giây nữa nha.' };
      }
      if (cmd === 'previous' && !btn?.found) {
        // Không có danh sách phát -> "bài trước" hợp lý nhất là phát lại từ đầu.
        await runInPage(tab.id, pagePlayerCommand, ['restart'], 'MAIN');
        await ctx.sleep(300);
        return {
          ...base,
          ok: true,
          restarted: true,
          note: 'Video này không nằm trong danh sách phát nên không có bài trước; em đã tua về đầu bài.',
          nowPlaying: summarizePlayer(await readPlayer(tab.id))
        };
      }

      let mode = 'none';
      if (btn?.found) {
        const locate = async () => {
          const again = await runInPage(tab.id, pageFindPlayerButton, [cmd, false]);
          return again?.found ? again : null;
        };
        if (useHw && (await tryHardwareClick(tab.id, locate, ctx))) mode = 'hardware';
        else {
          btn = await runInPage(tab.id, pageFindPlayerButton, [cmd, true]);
          mode = 'dom';
        }
      } else if (cmd === 'next') {
        const res = await runInPage(tab.id, pagePlayerCommand, ['next_api'], 'MAIN');
        mode = res?.ok ? 'api' : 'none';
      } else if (cmd === 'fullscreen') {
        return { ...base, ok: false, error: 'Không thấy nút toàn màn hình trên player.' };
      }
      if (mode === 'none') return { ...base, ok: false, error: 'Không có bài tiếp theo để chuyển.' };

      // Xác minh kết quả thật.
      const start = Date.now();
      let after = null;
      while (Date.now() - start < 3000) {
        await ctx.sleep(300);
        after = await readPlayer(tab.id);
        if (!after) continue;
        if (cmd === 'next' || cmd === 'previous') {
          if (after.videoId && after.videoId !== before.videoId) break;
        } else if (cmd === 'skip_ad') {
          if (!after.adShowing) break;
        } else if (cmd === 'fullscreen') {
          if (after.fullscreen !== before.fullscreen) break;
        }
      }
      const changed =
        cmd === 'skip_ad'
          ? Boolean(after && !after.adShowing)
          : cmd === 'fullscreen'
            ? Boolean(after && after.fullscreen !== before.fullscreen)
            : Boolean(after && after.videoId && after.videoId !== before.videoId);
      if (!changed) {
        const why =
          cmd === 'fullscreen' && !useHw
            ? 'Toàn màn hình cần bật chế độ thao tác phần cứng (Debugger) trong popup extension.'
            : 'Em đã bấm nhưng player không đổi trạng thái.';
        return { ...base, ok: false, mode, error: why, nowPlaying: summarizePlayer(after || before) };
      }
      return {
        ...base,
        ok: true,
        mode,
        ...(cmd === 'fullscreen' ? { fullscreen: Boolean(after.fullscreen) } : {}),
        nowPlaying: summarizePlayer(after)
      };
    }

    const known = ['play_pause', 'play', 'pause', 'mute', 'seek_forward', 'seek_back', 'volume_up', 'volume_down'];
    if (!known.includes(cmd)) return { ...base, ok: false, error: `Lệnh player không hợp lệ: ${cmd}` };
    const res = await runInPage(tab.id, pagePlayerCommand, [cmd], 'MAIN');
    if (!res?.ok) return { ...base, ok: false, error: res?.error || 'Không điều khiển được player YouTube.' };
    await ctx.sleep(cmd === 'play' || cmd === 'play_pause' ? 450 : 250);
    const st = await readPlayer(tab.id);
    let ok = true;
    let error;
    if (st && res.want === 'playing' && !st.playing && !st.adShowing) {
      ok = false;
      error = 'Em đã bấm phát nhưng video vẫn đứng (có thể trình duyệt chặn tự phát khi tab ở nền).';
    } else if (st && res.want === 'paused' && st.playing) {
      ok = false;
      error = 'Em đã bấm dừng nhưng video vẫn chạy.';
    }
    return { ...base, ok, ...(error ? { error } : {}), nowPlaying: summarizePlayer(st) };
  }

  async function handleYouTube(subAction = 'home', params = {}, ctx) {
    const act = String(subAction || 'home').trim().toLowerCase();
    const passive = act === 'control' || act === 'now_playing';
    const needsFocus = act === 'control' && ['fullscreen'].includes(String(params.command || '').toLowerCase());

    // Điều khiển/hỏi bài đang phát: không mở tab mới, không giật focus của anh sang YouTube.
    const tab = await ctx.findOrOpenSiteTab(['youtube.com'], YT_HOME, {
      excludeHosts: EXCLUDE_HOSTS,
      activate: !passive || needsFocus,
      createIfMissing: !passive,
      pick: passive ? pickYouTubeTab : undefined
    });
    if (!tab) {
      return { ok: false, action: `youtube:${act}`, error: 'Opera chưa mở tab YouTube nào đang phát video.' };
    }
    const tabId = String(tab.id);

    if (act === 'home') {
      await navigate(tab.id, YT_HOME, ctx);
      const { data } = await waitForVideoList(tab.id, ctx, { timeoutMs: 6000, expect: (p) => p.path === '/' });
      return {
        ok: true,
        action: 'youtube:home',
        tabId,
        url: data.page?.url || YT_HOME,
        results: data.results || [],
        ...(data.results?.length
          ? {}
          : { note: 'Trang chủ YouTube không hiện video gợi ý (có thể do tắt lịch sử xem hoặc chưa đăng nhập).' })
      };
    }

    if (act === 'search' || (act === 'browse' && String(params.topic || params.query || '').trim())) {
      const query = String(act === 'search' ? params.query || params.text || '' : params.topic || params.query || '').trim();
      if (!query) return { ok: false, action: 'youtube:search', error: 'Thiếu từ khóa tìm kiếm trên YouTube.' };
      await navigate(tab.id, searchUrlFor(query), ctx);
      const { data, pageMatched } = await waitForVideoList(tab.id, ctx, {
        expect: (p) => p.path === '/results' && foldVi(p.query) === foldVi(query)
      });
      const base = { action: `youtube:${act}`, tabId, ...(act === 'search' ? { query } : { topic: query }) };
      if (!pageMatched) return { ...base, ok: false, error: 'YouTube tải trang kết quả quá chậm, anh thử lại giúp em nha.' };
      if (!data.results.length) return { ...base, ok: false, results: [], error: `Không thấy video nào cho "${query}".` };
      if (act === 'browse' && params.auto_play) {
        const pick = await collectVideos(tab.id, { index: 1 });
        if (pick?.picked) return await playPicked(tab, pick.picked, ctx, { ...base, results: data.results });
      }
      return { ...base, ok: true, url: data.page.url, results: data.results };
    }

    if (act === 'browse') {
      const feedKey = String(params.feed || 'home').trim().toLowerCase();
      const targetUrl = FEED_URLS[feedKey] || YT_HOME;
      const base = { action: 'youtube:browse', tabId, feed: FEED_URLS[feedKey] ? feedKey : 'home' };
      let note;
      if (feedKey === 'trending') {
        // YouTube đã bỏ trang Thịnh hành (/feed/trending tự chuyển về trang chủ).
        note = 'YouTube đã bỏ mục Thịnh hành, em mở trang chủ thay thế.';
      }
      await navigate(tab.id, targetUrl, ctx);
      if (feedKey === 'shorts') {
        // /shorts tự phát luôn 1 video ngắn, không có danh sách để liệt kê.
        const st = await confirmPlaying(tab.id, '', ctx, 4000);
        return { ...base, ok: Boolean(st?.hasVideo), nowPlaying: summarizePlayer(st), ...(st?.hasVideo ? {} : { error: 'Không mở được Shorts.' }) };
      }
      // Trang có thể bị YouTube chuyển hướng -> chờ theo đường dẫn thực tế sau khi tải xong.
      const landed = await chrome.tabs.get(tab.id).catch(() => null);
      const wantPath = parseUrl(landed?.url)?.pathname || parseUrl(targetUrl)?.pathname || '/';
      let { data } = await waitForVideoList(tab.id, ctx, { timeoutMs: 7000, expect: (p) => p.path === wantPath });
      if (!data.results?.length && feedKey !== 'home' && wantPath !== '/') {
        // Mục này có thể đã bị YouTube bỏ/đổi (VD: Thịnh hành) -> về trang chủ.
        await navigate(tab.id, YT_HOME, ctx);
        ({ data } = await waitForVideoList(tab.id, ctx, { timeoutMs: 5000, expect: (p) => p.path === '/' }));
        note = `Mục "${feedKey}" không có video, em mở trang chủ thay thế.`;
      }
      if (params.auto_play && data.results?.length) {
        const pick = await collectVideos(tab.id, { index: 1 });
        if (pick?.picked) return await playPicked(tab, pick.picked, ctx, { ...base, results: data.results, ...(note ? { note } : {}) });
      }
      return { ...base, ok: true, url: data.page?.url || targetUrl, results: data.results || [], ...(note ? { note } : {}) };
    }

    if (act === 'play') {
      const query = String(params.query || params.text || '').trim();
      if (!query) {
        return {
          ok: false,
          action: 'youtube:play',
          error: 'Thiếu tên bài/video cần phát. Muốn chọn video đang hiện trong danh sách thì dùng pick; muốn phát tiếp video đang dừng thì dùng control play_pause.'
        };
      }
      const index = Math.max(1, Math.round(Number(params.index) || 1));
      await navigate(tab.id, searchUrlFor(query), ctx);
      const { data, pageMatched } = await waitForVideoList(tab.id, ctx, {
        expect: (p) => p.path === '/results' && foldVi(p.query) === foldVi(query)
      });
      const base = { action: 'youtube:play', tabId, query };
      if (!pageMatched) return { ...base, ok: false, error: 'YouTube tải kết quả tìm kiếm quá chậm, anh thử lại giúp em nha.' };
      if (!data.results.length) return { ...base, ok: false, error: `Không tìm thấy video nào cho "${query}".` };
      const pick = await collectVideos(tab.id, { index });
      if (!pick?.picked) {
        return { ...base, ok: false, results: data.results, error: `Chỉ có ${data.results.length} kết quả, không có video số ${index}.` };
      }
      const out = await playPicked(tab, pick.picked, ctx, base);
      return { ...out, otherResults: data.results.filter((r) => r.index !== pick.picked.index).slice(0, 4) };
    }

    if (act === 'pick') {
      const text = String(params.text || '').trim();
      const index = Math.max(1, Math.round(Number(params.index) || 1));
      const pick = await collectVideos(tab.id, text ? { needle: text } : { index });
      const base = { action: 'youtube:pick', tabId };
      if (!pick || !pick.total) {
        return { ...base, ok: false, error: 'Trang YouTube hiện tại không có danh sách video để chọn. Hãy search hoặc browse trước.' };
      }
      if (!pick.picked) {
        return {
          ...base,
          ok: false,
          results: pick.results,
          error: text
            ? `Không có video nào khớp "${text}" trong danh sách đang hiện. Chọn theo index từ results.`
            : `Danh sách chỉ có ${pick.total} video, không có số ${index}.`
        };
      }
      return await playPicked(tab, pick.picked, ctx, base);
    }

    if (act === 'control') {
      return await handleControl(tab, params, ctx);
    }

    if (act === 'now_playing') {
      const st = await readPlayer(tab.id);
      if (!st || !st.hasVideo) {
        return { ok: true, action: 'youtube:now_playing', tabId, playing: false, note: 'YouTube đang không mở video nào.' };
      }
      return { ok: true, action: 'youtube:now_playing', tabId, ...summarizePlayer(st) };
    }

    return { ok: false, error: `YouTube adapter không hỗ trợ action "${subAction}".` };
  }

  globalObj.LymAdapters.youtube = handleYouTube;
  globalObj.LymYouTubeInternals = { pageCollectVideos, pageReadPlayer, pagePlayerCommand, pageFindPlayerButton, watchIdOf, foldVi };
})(self);
