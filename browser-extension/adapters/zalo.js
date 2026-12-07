(function registerZaloAdapter(globalObj) {
  globalObj.LymAdapters = globalObj.LymAdapters || {};

  const UI_CHROME_LABELS = new Set([
    'tim kiem',
    'tat ca',
    'chua doc',
    'phan loai',
    'lien he',
    'tin nhan',
    'tim gan day',
    'tim kiem gan day',
    'tin nhan tu nguoi la',
    'ket ban',
    'danh ba',
    'tao nhom',
    'da xem',
    'uu tien',
    'khac',
    'zalo',
    'cloud cua toi',
    'xem tat ca trong messenger',
    'see all in messenger',
    'doan chat',
    'chats',
    'hop thu',
    'cong dong',
    'dang hoat dong'
  ]);

  function foldVi(str = '') {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isUiChromeLabel(foldedText = '') {
    if (!foldedText) return true;
    if (UI_CHROME_LABELS.has(foldedText)) return true;
    if (/^\d{1,2}[:h]\d{2}$/.test(foldedText)) return true;
    if (/^(vai giay|\d+ (phut|gio|ngay)|hom qua|hom nay)$/.test(foldedText)) return true;
    if (/^(xem tat ca|see all)\b/.test(foldedText)) return true;
    return false;
  }

  function scoreNameMatch(candidateName = '', queryName = '') {
    // Chỉ coi là khớp khi TRÙNG tên hiển thị (bỏ qua hoa/thường, dấu, emoji, khoảng trắng).
    // Hiểu "mẹ" là "Má yêu dấu của con" là việc của AI (chọn từ danh sách), không đoán ở đây.
    // 100 = trùng cả dấu, 99 = trùng khi bỏ dấu, 98 = tên bị cắt "…" nhưng phần đầu trùng.
    const stripPrefix = (s) =>
      String(s || '')
        .replace(/^(?:chat with|trò chuyện với|tin nhắn với|conversation with|cuộc trò chuyện với)\s+/i, '')
        .trim();
    const cand = stripPrefix(candidateName);
    const query = stripPrefix(queryName);
    const fc = foldVi(cand);
    const fq = foldVi(query);
    if (!fc || !fq || isUiChromeLabel(fc)) return 0;
    const lower = (s) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
    if (lower(cand) === lower(query)) return 100;
    if (fc === fq) return 99;
    const cut = cand.match(/^(.*?)(?:\.\.\.|…)\s*$/);
    if (cut) {
      const fp = foldVi(cut[1]);
      if (fp.length >= 5 && fq.startsWith(fp)) return 98;
    }
    return 0;
  }

  function isValidZaloRowRect(rect) {
    if (!rect) return false;
    const right = typeof rect.right === 'number' ? rect.right : (rect.left || 0) + (rect.width || 0);
    return (
      rect.width >= 120 &&
      rect.width <= 470 &&
      rect.height >= 34 &&
      rect.height <= 118 &&
      rect.top >= 85 &&
      rect.left >= 40 &&
      rect.left <= 460 &&
      right <= 500
    );
  }

  // Export pure matchers for verification and reuse without touching MV3 worker behavior
  globalObj.LymZaloMatchers = {
    foldVi,
    scoreNameMatch,
    isValidZaloRowRect
  };

  async function checkZaloLogin(tabId) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const hasQr = Boolean(document.querySelector('.qrcode-wrapper, [class*="qrcode"]'));
        const txt = (document.body?.innerText || '').slice(0, 300);
        const needLogin = hasQr || /quét mã qr|đăng nhập zalo/i.test(txt);
        const hasMain = Boolean(
          document.querySelector('#contact-search-input, #richInput, .conv-item, #sidebarNav')
        );
        return { loggedIn: hasMain && !needLogin };
      }
    });
    return Boolean(result?.loggedIn);
  }

  async function getActiveHeaderInfo(tabId) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        let title = '';
        const headerEl = document.querySelector(
          '.header-title, #header-title, .chat-header__title, header .truncate, [data-id="lbl_ChatTitle"]'
        );
        if (headerEl) {
          title = (headerEl.innerText || '').replace(/\s+/g, ' ').trim();
        }

        // Fallback A: Top-right chat header band
        if (!title) {
          const bandEls = Array.from(document.querySelectorAll('div, span, h1, h2, h3, strong'));
          for (const el of bandEls) {
            const r = el.getBoundingClientRect();
            if (r.left < 340 || r.top < 0 || r.top > 75 || r.height < 16 || r.height > 44 || r.width < 16) continue;
            if (el.children.length > 2) continue;
            const line = (el.innerText || '')
              .split(/\r?\n/)
              .map((s) => s.replace(/\s+/g, ' ').trim())
              .find(Boolean);
            if (!line || line.length > 80) continue;
            if (/^(vừa truy cập|truy cập .* trước|hoạt động|đang hoạt động|tin nhắn|thành viên|\d+ thành viên|tìm kiếm|ưu tiên|khác|phân loại)$/i.test(line)) {
              continue;
            }
            title = line;
            break;
          }
        }

        // Fallback B: Read recipient name from bottom-right input placeholder ("Nhập @, tin nhắn tới ...")
        if (!title) {
          const inputCandidates = Array.from(
            document.querySelectorAll('#richInput, #input_line_0, [id^="input_line"], [data-id="txt_ChatInput"], [contenteditable="true"]')
          );
          for (const inp of inputCandidates) {
            const r = inp.getBoundingClientRect();
            if (r.left < 320 || r.top < window.innerHeight - 180 || r.width < 100 || r.height < 16) continue;
            const hints = [
              inp.getAttribute('placeholder') || '',
              inp.getAttribute('data-placeholder') || '',
              inp.getAttribute('aria-label') || '',
              inp.parentElement ? inp.parentElement.innerText || '' : ''
            ];
            for (const h of hints) {
              const m = String(h).match(/tin nhắn tới\s+(.+?)(?:\.\.\.|…|\r|\n|$)/i);
              if (m && m[1]) {
                title = m[1].replace(/(?:\.\.\.|…)+$/, '').trim();
                break;
              }
            }
            if (title) break;
          }
        }

        const searchInput = document.querySelector(
          '#contact-search-input, input[data-translate-placeholder*="STR_SEARCH"], input[placeholder*="Tìm kiếm"]'
        );
        const sr = searchInput ? searchInput.getBoundingClientRect() : null;
        return {
          title,
          hasSearch: Boolean(sr && sr.width > 20),
          searchX: sr ? sr.left + sr.width / 2 : 0,
          searchY: sr ? sr.top + sr.height / 2 : 0
        };
      }
    });
    return result || { title: '', hasSearch: false, searchX: 0, searchY: 0 };
  }

  async function findBestRowInLeftPanel(tabId, query = '', options = {}) {
    const isSearchMode = Boolean(options.isSearchMode);
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [String(query || ''), isSearchMode],
      func: (rawQuery, searchMode) => {
        const UI_CHROME = new Set([
          'tim kiem',
          'tat ca',
          'chua doc',
          'phan loai',
          'lien he',
          'tin nhan',
          'tim gan day',
          'tim kiem gan day',
          'tin nhan tu nguoi la',
          'ket ban',
          'danh ba',
          'tao nhom',
          'da xem',
          'uu tien',
          'khac',
          'zalo',
          'cloud cua toi',
          'ket qua tim kiem',
          'ban be',
          'nhom',
          'xem tat ca trong messenger',
          'see all in messenger',
          'doan chat',
          'chats',
          'hop thu',
          'cong dong',
          'dang hoat dong'
        ]);

        function localFold(s = '') {
          return String(s || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D')
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        }

        function localIsUiChrome(f = '') {
          if (!f) return true;
          if (UI_CHROME.has(f)) return true;
          if (/^\d{1,2}[:h]\d{2}$/.test(f)) return true;
          if (/^(vai giay|\d+ (phut|gio|ngay)|hom qua|hom nay)$/.test(f)) return true;
          if (/^(xem tat ca|see all)\b/.test(f)) return true;
          return false;
        }

        function localScore(candidateName = '', qName = '') {
          // Chỉ coi là khớp khi TRÙNG tên hiển thị (bỏ qua hoa/thường, dấu, emoji, khoảng trắng).
          // Hiểu "mẹ" là "Má yêu dấu của con" là việc của AI (chọn từ danh sách), không đoán ở đây.
          // 100 = trùng cả dấu, 99 = trùng khi bỏ dấu, 98 = tên bị cắt "…" nhưng phần đầu trùng.
          const stripPrefix = (s) =>
            String(s || '')
              .replace(/^(?:chat with|trò chuyện với|tin nhắn với|conversation with|cuộc trò chuyện với)\s+/i, '')
              .trim();
          const cand = stripPrefix(candidateName);
          const query = stripPrefix(qName);
          const fc = localFold(cand);
          const fq = localFold(query);
          if (!fc || !fq || localIsUiChrome(fc)) return 0;
          const lower = (s) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
          if (lower(cand) === lower(query)) return 100;
          if (fc === fq) return 99;
          const cut = cand.match(/^(.*?)(?:\.\.\.|…)\s*$/);
          if (cut) {
            const fp = localFold(cut[1]);
            if (fp.length >= 5 && fq.startsWith(fp)) return 98;
          }
          return 0;
        }

        function extractRowInfo(el) {
          const titleEl = el.querySelector(
            '.conv-item-title__name, .conv-item-title, [class*="title"], [class*="name"], .truncate'
          );
          const rawTitle = (titleEl?.innerText || '').replace(/\s+/g, ' ').trim();
          if (rawTitle && !localIsUiChrome(localFold(rawTitle))) {
            return { title: rawTitle, titleEl };
          }
          const lines = (el.innerText || '')
            .split(/\r?\n/)
            .map((line) => line.replace(/\s+/g, ' ').trim())
            .filter((line) => line && !localIsUiChrome(localFold(line)));
          return { title: lines[0] || '', titleEl: null };
        }

        function localIsValidRowRect(r) {
          return (
            r.width >= 120 &&
            r.width <= 470 &&
            r.height >= 34 &&
            r.height <= 118 &&
            r.top >= 85 &&
            r.left >= 40 &&
            r.left <= 460 &&
            r.right <= 500
          );
        }

        const selectorMatches = Array.from(
          document.querySelectorAll(
            '.conv-item, [id^="conv-item"], [id^="friend-item"], [data-id*="div_Contact"], .search-result-item, #search-result-list .conv-item, #search-result-list [id^="friend-item"]'
          )
        );
        const geoMatches = Array.from(document.querySelectorAll('div, li, a')).filter((el) => {
          const r = el.getBoundingClientRect();
          if (!localIsValidRowRect(r)) return false;
          if (el.querySelector('.conv-item, [id^="conv-item"], [id^="friend-item"]')) return false;
          const txt = (el.innerText || '').trim();
          return Boolean(txt && txt.length <= 220);
        });

        const seenEls = new Set();
        const combined = [];
        for (const el of selectorMatches) {
          if (!seenEls.has(el)) {
            seenEls.add(el);
            combined.push({ el, fromSelector: true });
          }
        }
        for (const el of geoMatches) {
          if (!seenEls.has(el)) {
            seenEls.add(el);
            combined.push({ el, fromSelector: false });
          }
        }

        const bucketSeen = new Set();
        const rows = [];
        const visibleNames = [];
        const visibleNameSet = new Set();

        for (const entry of combined) {
          const { el, fromSelector } = entry;
          const r = el.getBoundingClientRect();
          if (!localIsValidRowRect(r)) continue;
          if (el.querySelector('.conv-item, [id^="conv-item"], [id^="friend-item"]')) continue;
          if (el.querySelectorAll('.conv-item-title__name, .conv-item-title').length > 1) continue;

          const { title, titleEl } = extractRowInfo(el);
          if (!title) continue;
          const foldedTitle = localFold(title);
          if (!foldedTitle || localIsUiChrome(foldedTitle)) continue;

          const tr = titleEl ? titleEl.getBoundingClientRect() : null;
          const cx =
            tr && tr.width >= 16 && tr.height >= 12 && tr.height <= 45
              ? tr.left + Math.min(tr.width / 2, 120)
              : r.left + Math.min(r.width * 0.45, 160);
          const cy =
            tr && tr.width >= 16 && tr.height >= 12 && tr.height <= 45
              ? tr.top + tr.height / 2
              : r.top + r.height / 2;

          const hit = document.elementFromPoint(cx, cy);
          if (hit && !el.contains(hit) && !hit.contains(el)) continue;

          const bucketKey = `${Math.round(r.top / 16)}:${foldedTitle}`;
          if (bucketSeen.has(bucketKey)) continue;
          bucketSeen.add(bucketKey);

          const fullLine = (el.innerText || '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 2)
            .join(' ');
          // Score ONLY primary display name (never line 2 message preview)
          const score = rawQuery ? localScore(title, rawQuery) : 0;

          const rowObj = {
            title: title.slice(0, 90),
            preview: fullLine.slice(0, 120),
            score,
            fromSelector,
            top: r.top,
            x: cx,
            y: cy
          };
          rows.push(rowObj);

          if (!visibleNameSet.has(title) && visibleNames.length < 30) {
            visibleNameSet.add(title);
            visibleNames.push(title.slice(0, 80));
          }
        }

        rows.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          if (a.fromSelector !== b.fromSelector) return a.fromSelector ? -1 : 1;
          return a.top - b.top;
        });

        const best = rows.length > 0 && rows[0].score > 0 ? rows[0] : null;

        return {
          best,
          visibleNames,
          topResults: rows.slice(0, 6).map((row, idx) => ({
            index: idx + 1,
            name: row.title,
            score: row.score
          }))
        };
      }
    });
    return result || { best: null, visibleNames: [], topResults: [] };
  }

  // Điểm tối thiểu để coi là "đúng người": 100 trùng cả dấu, 99 trùng khi bỏ dấu, 98 tên bị cắt "…".
  const NAME_MATCH_MIN = 98;

  // Chờ tiêu đề khung chat đổi sang đúng người (thay vì ngủ cố định rồi đoán).
  async function waitForHeader(tabId, isMatch, timeoutMs = 1600) {
    const start = Date.now();
    let info = await getActiveHeaderInfo(tabId);
    while (!isMatch(info.title) && Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 150));
      info = await getActiveHeaderInfo(tabId);
    }
    return info;
  }

  async function clickRowAndVerify(tabId, row, ctx, wantedName = '') {
    if (!row) return { clicked: false, verified: false, headerTitle: '' };

    const isHeaderMatch = (headerTitle) =>
      Boolean(
        headerTitle &&
          (scoreNameMatch(headerTitle, row.title) >= NAME_MATCH_MIN ||
            (wantedName && scoreNameMatch(headerTitle, wantedName) >= NAME_MATCH_MIN))
      );

    const attached = await ctx.ensureDebuggerAttached(tabId);
    if (attached) {
      await ctx.hardwareClickAt(tabId, row.x, row.y);
    }
    let after = await waitForHeader(tabId, isHeaderMatch, attached ? 1600 : 300);

    if (!isHeaderMatch(after.title)) {
      await chrome.scripting.executeScript({
        target: { tabId },
        args: [row.x, row.y, row.title],
        func: (x, y, expectedTitle) => {
          const targetEl = document.elementFromPoint(x, y);
          const closestRow = targetEl?.closest(
            '.conv-item, [id^="conv-item"], [id^="friend-item"], [data-id*="div_Contact"], .search-result-item'
          );
          const validClosest =
            closestRow && closestRow.getBoundingClientRect().height <= 118 ? closestRow : null;
          const candidates = [targetEl, validClosest].filter(Boolean);
          if (candidates.length === 0 && expectedTitle) {
            const all = Array.from(
              document.querySelectorAll('.conv-item, [id^="conv-item"], [id^="friend-item"], [data-id*="div_Contact"]')
            );
            const found = all.find(
              (el) => el.getBoundingClientRect().height <= 118 && (el.innerText || '').includes(expectedTitle)
            );
            if (found) candidates.push(found);
          }
          for (const el of candidates) {
            const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y };
            el.dispatchEvent(new MouseEvent('mousedown', opts));
            el.dispatchEvent(new MouseEvent('mouseup', opts));
            el.dispatchEvent(new MouseEvent('click', opts));
            if (typeof el.click === 'function') el.click();
          }
        }
      });
      after = await waitForHeader(tabId, isHeaderMatch, 1200);
    }

    return {
      clicked: true,
      verified: isHeaderMatch(after.title),
      headerTitle: after.title || ''
    };
  }

  async function scrollZaloListOnce(tabId, dy = 360) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [dy],
      func: (deltaY) => {
        const explicit = document.querySelector('#conversationListId, .virtualized-scroll');
        const conv = document.querySelector('.conv-item, [id^="conv-item"]');
        let container = explicit;
        if (!container && conv) {
          let cur = conv.parentElement;
          while (cur && cur !== document.body) {
            if (cur.scrollHeight > cur.clientHeight + 40) {
              container = cur;
              break;
            }
            cur = cur.parentElement;
          }
        }
        if (!container || container.scrollHeight <= container.clientHeight + 40) {
          return { scrolled: false };
        }
        container.scrollTop = deltaY === 0 ? 0 : container.scrollTop + deltaY;
        return { scrolled: true, scrollTop: container.scrollTop };
      }
    });
    return result || { scrolled: false };
  }

  // Chọn dòng TRÙNG tên. Nếu nhiều dòng cùng điểm cao nhất (VD: "Hồi Thái" và "Hội Thái" khi bỏ dấu)
  // thì không tự chọn. Ở kết quả tìm kiếm, cùng một người hay hiện 2 lần (mục Liên hệ + Tin nhắn)
  // nên allowSameName cho phép chọn khi các dòng trùng nhau đúng từng chữ.
  function pickExactRow(scan, { allowSameName = false } = {}) {
    const best = scan && scan.best;
    if (!best || (best.score || 0) < NAME_MATCH_MIN) return { row: null, ties: [] };
    const ties = (scan.topResults || []).filter((r) => r.score === best.score).map((r) => r.name);
    if (ties.length > 1 && !(allowSameName && new Set(ties).size === 1)) return { row: null, ties };
    return { row: best, ties: [] };
  }

  function uniqueNames(list = []) {
    return Array.from(new Set(list.map((n) => String(n || '').trim()).filter(Boolean)));
  }

  // Trả cho AI danh sách tên đang hiện để AI tự hiểu "mẹ" là ai, thay vì code đoán bừa.
  function needsChoiceResult(spokenName, candidates = []) {
    return {
      ok: false,
      needsChoice: true,
      recipient: spokenName,
      candidates: uniqueNames(candidates).slice(0, 30),
      error: `Chưa có cuộc trò chuyện nào tên đúng "${spokenName}" trên màn hình Zalo nên em CHƯA mở/gửi gì.`,
      hint:
        'candidates là tên các cuộc trò chuyện đang hiện trong Zalo. Nếu CHẮC CHẮN đúng 1 tên là người anh muốn ' +
        '(VD: "mẹ" là "Má yêu dấu của con", "dì Hồi" là "Hồi Thái"), gọi lại zalo_action y như cũ nhưng thêm ' +
        'contact_name = đúng tên đó (giữ nguyên recipient). Nếu có từ 2 tên đều có thể đúng, hoặc không thấy ai phù hợp, ' +
        'HỎI LẠI anh (VD: "Trong Zalo anh lưu dì Hồi tên gì?") rồi dùng tên anh nói làm contact_name. Không được đoán.'
    };
  }

  function ambiguousResult(name, ties = []) {
    const names = uniqueNames(ties);
    if (names.length > 1) {
      return needsChoiceResult(name, names);
    }
    return {
      ok: false,
      ambiguous: true,
      error: `Có ${ties.length} cuộc trò chuyện cùng tên "${names[0] || name}" nên em không biết chọn cái nào. Anh mở giúp em đúng khung chat đó rồi bảo em gửi nhé.`
    };
  }

  // Mở đúng cuộc trò chuyện. recipient = cách anh gọi ("mẹ"), contactName = tên hiển thị thật
  // ("Má yêu dấu của con") do AI chọn từ danh sách hoặc lấy từ danh bạ biệt danh của app.
  // Chỉ mở khi trùng tên; ô tìm kiếm chỉ dùng với contactName (tên chính xác).
  async function ensureZaloChatOpen(tab, target = {}, ctx) {
    const recipient = String(target.recipient || '').trim();
    const contactName = String(target.contactName || '').trim();
    const wanted = contactName || recipient;
    if (!wanted) {
      return { ok: false, error: 'Thiếu tên người/nhóm Zalo cần mở.' };
    }

    // Bước 1: khung chat đang mở đã đúng người chưa
    const headerInfo = await getActiveHeaderInfo(tab.id);
    if (headerInfo.title && scoreNameMatch(headerInfo.title, wanted) >= NAME_MATCH_MIN) {
      return { ok: true, alreadyOpen: true, openedName: headerInfo.title };
    }

    const seenNames = [];
    const remember = (scan) => {
      for (const n of scan?.visibleNames || []) {
        if (!seenNames.includes(n)) seenNames.push(n);
      }
    };

    const openPicked = async (row, matchedFrom) => {
      const clickRes = await clickRowAndVerify(tab.id, row, ctx, wanted);
      ctx.scheduleAutoDetach(tab.id);
      if (!clickRes.verified) {
        return {
          ok: false,
          error: clickRes.headerTitle
            ? `Zalo đang mở "${clickRes.headerTitle}" chứ không phải "${wanted}", em dừng lại để tránh gửi nhầm.`
            : `Em đã bấm vào "${row.title}" nhưng không đọc được tên khung chat để kiểm tra lại, em dừng lại để tránh gửi nhầm.`
        };
      }
      return { ok: true, openedName: clickRes.headerTitle, matchedFrom };
    };

    // Bước 2: tìm trong danh sách chat đang hiện (cuộn thêm 1 lần nếu chưa thấy)
    let scan = await findBestRowInLeftPanel(tab.id, wanted, { isSearchMode: false });
    remember(scan);
    let pick = pickExactRow(scan);
    if (!pick.row && pick.ties.length === 0) {
      const didScroll = await scrollZaloListOnce(tab.id, 360);
      if (didScroll.scrolled) {
        await ctx.sleep(300);
        scan = await findBestRowInLeftPanel(tab.id, wanted, { isSearchMode: false });
        remember(scan);
        pick = pickExactRow(scan);
        if (!pick.row) {
          await scrollZaloListOnce(tab.id, 0);
          await ctx.sleep(150);
        }
      }
    }
    if (pick.ties.length > 1) return ambiguousResult(wanted, pick.ties);
    if (pick.row) return await openPicked(pick.row, 'visible_list');

    // Bước 3: không có trên màn hình. Chưa có tên chính xác thì để AI chọn / hỏi anh.
    if (!contactName) return needsChoiceResult(recipient, seenNames);

    // Có tên chính xác -> gõ đúng tên đó vào ô tìm kiếm
    if (!headerInfo.hasSearch) {
      return {
        ok: false,
        notFound: true,
        error: `Không thấy "${contactName}" trong danh sách chat và cũng không thấy ô tìm kiếm của Zalo Web.`,
        candidates: uniqueNames(seenNames).slice(0, 30)
      };
    }
    const attached = await ctx.ensureDebuggerAttached(tab.id);
    if (!attached) {
      return { ok: false, error: 'Cần bật chế độ phần cứng (chrome.debugger) để gõ tìm tên trong Zalo Web.' };
    }
    await ctx.hardwareClickAt(tab.id, headerInfo.searchX, headerInfo.searchY);
    await ctx.sleep(100);
    await ctx.hardwarePressKey(tab.id, 'Ctrl+A');
    await ctx.hardwarePressKey(tab.id, 'Backspace');
    await ctx.hardwareInsertText(tab.id, contactName);

    let searchScan = { best: null, visibleNames: [], topResults: [] };
    const searchStart = Date.now();
    do {
      await ctx.sleep(350);
      searchScan = await findBestRowInLeftPanel(tab.id, contactName, { isSearchMode: true });
      pick = pickExactRow(searchScan, { allowSameName: true });
    } while (!pick.row && pick.ties.length === 0 && Date.now() - searchStart < 2500);

    if (pick.ties.length > 1) {
      ctx.scheduleAutoDetach(tab.id);
      return ambiguousResult(contactName, pick.ties);
    }
    if (!pick.row) {
      ctx.scheduleAutoDetach(tab.id);
      return {
        ok: false,
        notFound: true,
        error: `Không tìm thấy ai tên đúng "${contactName}" trên Zalo Web.`,
        candidates: uniqueNames(searchScan.visibleNames).slice(0, 30)
      };
    }
    return await openPicked(pick.row, 'search_result');
  }

  const COMPOSER_SELECTOR =
    '#richInput, #input_line_0, [id^="input_line"], [data-id="txt_ChatInput"], #chat-input-content-id [contenteditable="true"], #chatInput [contenteditable="true"], [contenteditable="true"][role="textbox"]';

  // Đọc ô soạn tin: vị trí, chữ đang có, và con trỏ có đang nằm trong đó không.
  async function readZaloComposer(tabId) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [COMPOSER_SELECTOR],
      func: (sel) => {
        let el = document.querySelector(sel);
        if (!el) {
          el = Array.from(document.querySelectorAll('[contenteditable="true"]')).find((node) => {
            const r = node.getBoundingClientRect();
            return r.left >= 320 && r.top >= window.innerHeight - 180 && r.width >= 100 && r.height >= 16;
          });
        }
        if (!el) return { found: false };
        el.scrollIntoView({ block: 'nearest' });
        const r = el.getBoundingClientRect();
        const active = document.activeElement;
        return {
          found: true,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          text: (el.innerText || '').replace(/​/g, '').trim(),
          focused: Boolean(active && (active === el || el.contains(active)))
        };
      }
    });
    return result || { found: false };
  }

  // Gõ và gửi vào khung chat ĐÃ được kiểm tra đúng người. Xoá nháp cũ trước khi gõ (để nháp không bị
  // gửi kèm) và chỉ báo thành công khi ô nhập đã trống lại sau khi gửi.
  async function typeAndSendZalo(tabId, message, ctx) {
    // Gắn debugger TRƯỚC rồi mới đo toạ độ: thanh "đang gỡ lỗi" hiện ra làm trang co lại.
    const attached = await ctx.ensureDebuggerAttached(tabId);
    let box = await readZaloComposer(tabId);
    if (!box.found) return { ok: false, error: 'Chưa thấy ô nhập tin nhắn Zalo.' };

    if (attached) {
      await ctx.hardwareClickAt(tabId, box.x, box.y);
      await ctx.sleep(80);
      box = await readZaloComposer(tabId);
      if (!box.found || !box.focused) {
        ctx.scheduleAutoDetach(tabId);
        return {
          ok: false,
          error: 'Em bấm vào ô nhập tin nhắn nhưng con trỏ không nằm trong đó, em dừng lại để tránh gõ nhầm chỗ.'
        };
      }
      if (box.text) {
        await ctx.hardwarePressKey(tabId, 'Ctrl+A');
        await ctx.hardwarePressKey(tabId, 'Backspace');
      }
      await ctx.hardwareInsertText(tabId, message);
      await ctx.sleep(90);
      await ctx.hardwarePressKey(tabId, 'Enter');
      ctx.scheduleAutoDetach(tabId);
    } else {
      const [{ result: domRes }] = await chrome.scripting.executeScript({
        target: { tabId },
        args: [COMPOSER_SELECTOR, message],
        func: (sel, msgText) => {
          let el = document.querySelector(sel);
          if (!el) {
            el = Array.from(document.querySelectorAll('[contenteditable="true"]')).find((node) => {
              const r = node.getBoundingClientRect();
              return r.left >= 320 && r.top >= window.innerHeight - 180 && r.width >= 100 && r.height >= 16;
            });
          }
          if (!el) return { ok: false, error: 'Chưa thấy ô nhập tin nhắn Zalo.' };
          el.focus();
          document.execCommand('selectAll', false);
          document.execCommand('delete', false);
          document.execCommand('insertText', false, msgText);
          const btn = document.querySelector('#send-btn, [data-id="btn_SendMsg"], [icon="send"]');
          if (btn) {
            btn.click();
          } else {
            const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
            el.dispatchEvent(new KeyboardEvent('keydown', opts));
            el.dispatchEvent(new KeyboardEvent('keyup', opts));
          }
          return { ok: true };
        }
      });
      if (!domRes?.ok) return domRes || { ok: false, error: 'Không gõ được tin nhắn Zalo.' };
    }

    // Kiểm tra đã gửi thật: nội dung không còn nằm trong ô nhập.
    const probe = message.slice(0, 12);
    let after = { found: false };
    const start = Date.now();
    do {
      await ctx.sleep(200);
      after = await readZaloComposer(tabId);
    } while (after.found && after.text && after.text.includes(probe) && Date.now() - start < 1500);

    if (after.found && after.text && after.text.includes(probe)) {
      return {
        ok: false,
        typedButNotSent: true,
        error: 'Em đã gõ nội dung nhưng tin chưa gửi đi (ô nhập vẫn còn chữ). Anh xem giúp em khung chat nhé.'
      };
    }
    return { ok: true, mode: attached ? 'hardware' : 'dom' };
  }

  async function waitForZaloLogin(tabId, timeoutMs = 3000) {
    const start = Date.now();
    let loggedIn = await checkZaloLogin(tabId);
    while (!loggedIn && Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 300));
      loggedIn = await checkZaloLogin(tabId);
    }
    return loggedIn;
  }

  async function handleZalo(subAction = 'list_unread', params = {}, ctx) {
    const tab = await ctx.findOrOpenSiteTab(['chat.zalo.me'], 'https://chat.zalo.me/');
    // Tab mới mở cần vài trăm ms để Zalo dựng giao diện: chờ có điều kiện thay vì báo "chưa đăng nhập" ngay.
    const loggedIn = await waitForZaloLogin(tab.id, 3000);
    if (!loggedIn) {
      return {
        ok: false,
        action: `zalo:${subAction}`,
        error: 'Tab Zalo Web hiện chưa đăng nhập (đang ở màn hình mã QR). Anh hãy quét mã đăng nhập Zalo Web trên Opera trước nhé.'
      };
    }

    const act = String(subAction || 'list_unread').trim().toLowerCase();

    if (act === 'list_chats') {
      const scan = await findBestRowInLeftPanel(tab.id, '', { isSearchMode: false });
      const chats = scan.visibleNames || [];
      return {
        ok: true,
        action: 'zalo:list_chats',
        count: chats.length,
        chats
      };
    }

    if (act === 'search_contact') {
      const query = String(params.contact_name || params.query || params.recipient || params.text || '').trim();
      if (!query) {
        return { ok: false, action: 'zalo:search_contact', error: 'Thiếu tên cần tìm trên Zalo.' };
      }

      const headerInfo = await getActiveHeaderInfo(tab.id);
      if (!headerInfo.hasSearch) {
        return { ok: false, action: 'zalo:search_contact', error: 'Không thấy ô tìm kiếm Zalo Web.' };
      }
      const attached = await ctx.ensureDebuggerAttached(tab.id);
      if (!attached) {
        return { ok: false, action: 'zalo:search_contact', error: 'Cần bật chế độ phần cứng (chrome.debugger) để gõ tìm trong Zalo Web.' };
      }
      // Gõ nguyên văn (không tự bỏ "dì/cô/chú"), vì tên lưu trong Zalo có thể chứa chính các chữ đó.
      await ctx.hardwareClickAt(tab.id, headerInfo.searchX, headerInfo.searchY);
      await ctx.sleep(80);
      await ctx.hardwarePressKey(tab.id, 'Ctrl+A');
      await ctx.hardwarePressKey(tab.id, 'Backspace');
      await ctx.hardwareInsertText(tab.id, query);
      ctx.scheduleAutoDetach(tab.id);
      await ctx.sleep(950);
      const searchScan = await findBestRowInLeftPanel(tab.id, query, { isSearchMode: true });
      return {
        ok: true,
        action: 'zalo:search_contact',
        query,
        results: uniqueNames(searchScan.visibleNames).slice(0, 15),
        hint: 'Đây là tên hiển thị trong Zalo. Muốn mở/nhắn ai thì gọi lại với contact_name = đúng một tên trong danh sách.'
      };
    }

    if (act === 'open_chat') {
      const recipient = String(params.recipient || params.query || params.text || '').trim();
      const contactName = String(params.contact_name || '').trim();
      if (!recipient && !contactName) {
        return { ok: false, action: 'zalo:open_chat', error: 'Thiếu tên người/nhóm Zalo cần mở.' };
      }
      const res = await ensureZaloChatOpen(tab, { recipient, contactName }, ctx);
      return { action: 'zalo:open_chat', recipient: recipient || contactName, ...res };
    }

    if (act === 'send_message') {
      const recipient = String(params.recipient || '').trim();
      const contactName = String(params.contact_name || '').trim();
      const message = String(params.message ?? params.text ?? '').trim();
      if (!message) {
        return { ok: false, action: 'zalo:send_message', error: 'Thiếu nội dung tin nhắn Zalo.' };
      }
      if (!recipient && !contactName) {
        return {
          ok: false,
          action: 'zalo:send_message',
          error: 'Thiếu tên người nhận. Em không tự gửi vào khung chat đang mở để tránh gửi nhầm, anh nói rõ gửi cho ai nhé.'
        };
      }
      const openRes = await ensureZaloChatOpen(tab, { recipient, contactName }, ctx);
      if (!openRes?.ok) return { action: 'zalo:send_message', recipient: recipient || contactName, ...openRes };

      const sendRes = await typeAndSendZalo(tab.id, message, ctx);
      return {
        action: 'zalo:send_message',
        recipient: recipient || contactName,
        openedName: openRes.openedName,
        message,
        ...sendRes
      };
    }

    if (act === 'call') {
      const recipient = String(params.recipient || '').trim();
      const contactName = String(params.contact_name || '').trim();
      const callType = String(params.call_type || 'voice').trim().toLowerCase();
      if (!recipient && !contactName) {
        return { ok: false, action: 'zalo:call', error: 'Thiếu tên người cần gọi. Em không tự gọi cho khung chat đang mở để tránh gọi nhầm.' };
      }
      const openRes = await ensureZaloChatOpen(tab, { recipient, contactName }, ctx);
      if (!openRes?.ok) return { action: 'zalo:call', recipient: recipient || contactName, ...openRes };

      const [{ result: btnInfo }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [callType === 'video'],
        func: (isVideo) => {
          // Chỉ tìm nút gọi trên thanh tiêu đề của khung chat đang mở, không quét cả trang.
          const header = document.querySelector('header, #header, .chat-header');
          const pool = header
            ? Array.from(header.querySelectorAll('button, [role="button"], a, div[icon], i'))
            : Array.from(document.querySelectorAll('button, [role="button"], a, div[icon], i')).filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.top >= 0 && r.top < 90 && r.left > 340;
              });
          const target = pool.find((el) => {
            const title = (
              el.getAttribute('title') ||
              el.getAttribute('data-translate-title') ||
              el.getAttribute('aria-label') ||
              el.className ||
              ''
            )
              .toString()
              .toLowerCase();
            if (isVideo) {
              return /video|call.*video|gọi video|fa-video/.test(title);
            }
            return /gọi thoại|voice.*call|audio.*call|call|fa-phone/.test(title) && !/video/.test(title);
          });
          if (!target) {
            return { ok: false, error: `Không thấy nút ${isVideo ? 'gọi video' : 'gọi thoại'} trên thanh tiêu đề khung chat Zalo.` };
          }
          const r = target.getBoundingClientRect();
          return {
            ok: true,
            label: target.getAttribute('title') || target.getAttribute('aria-label') || 'call_btn',
            x: r.left + r.width / 2,
            y: r.top + r.height / 2
          };
        }
      });

      if (!btnInfo?.ok) return { action: 'zalo:call', ...btnInfo };

      const attached = await ctx.ensureDebuggerAttached(tab.id);
      if (attached) {
        await ctx.hardwareClickAt(tab.id, btnInfo.x, btnInfo.y);
        ctx.scheduleAutoDetach(tab.id);
      } else {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          args: [btnInfo.x, btnInfo.y],
          func: (x, y) => {
            const el = document.elementFromPoint(x, y);
            if (el) el.click();
          }
        });
      }

      await ctx.sleep(750);
      const [{ result: modalCheck }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const modal = document.querySelector('.zl-modal__dialog, [role="dialog"]');
          const txt = modal ? (modal.innerText || '').replace(/\s+/g, ' ').trim() : '';
          if (txt && /zalo pc|tải zalo|trình duyệt chưa hỗ trợ/i.test(txt)) {
            return { warning: txt.slice(0, 180) };
          }
          return { warning: '' };
        }
      });

      if (modalCheck?.warning) {
        return {
          ok: false,
          action: 'zalo:call',
          error: `Zalo Web thông báo: ${modalCheck.warning}`
        };
      }

      return {
        ok: true,
        action: 'zalo:call',
        recipient: recipient || contactName,
        openedName: openRes.openedName,
        callType,
        note: 'Nếu Opera hiện popup hỏi quyền Micro/Camera lần đầu, anh bấm Allow giúp em nha.'
      };
    }

    if (act === 'read_messages') {
      const recipient = String(params.recipient || '').trim();
      const contactName = String(params.contact_name || '').trim();
      const limit = Math.max(3, Math.min(20, Number(params.limit) || 8));
      if (recipient || contactName) {
        const openRes = await ensureZaloChatOpen(tab, { recipient, contactName }, ctx);
        if (!openRes?.ok) return { action: 'zalo:read_messages', ...openRes };
      }
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [limit],
        func: (maxCount) => {
          const msgs = Array.from(
            document.querySelectorAll('#messageViewScroll .card, .chat-message .text, [data-id^="div_TextMsg_"], .message-view__scroll [class*="text"]')
          )
            .map((el) => (el.innerText || '').replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          return { ok: true, messages: msgs.slice(-maxCount) };
        }
      });
      return { action: 'zalo:read_messages', recipient, ...(result || { ok: true, messages: [] }) };
    }

    if (act === 'list_unread') {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const items = Array.from(document.querySelectorAll('.conv-item, [id^="conv-item"]'));
          const unread = [];
          for (const it of items) {
            const badge = it.querySelector('.conv-unread, .unread-badge, [class*="unread"]');
            if (!badge) continue;
            const badgeTxt = (badge.innerText || '').trim();
            if (!badgeTxt || badgeTxt === '0') continue;
            const title = (it.querySelector('.conv-item-title__name, .conv-item-title')?.innerText || '').trim();
            const preview = (it.querySelector('.conv-message')?.innerText || '').replace(/\s+/g, ' ').trim();
            if (title) {
              unread.push({ name: title, unread: badgeTxt, preview: preview.slice(0, 80) });
            }
          }
          return { ok: true, count: unread.length, unread: unread.slice(0, 10) };
        }
      });
      return { action: 'zalo:list_unread', ...(result || { ok: true, count: 0, unread: [] }) };
    }

    return { ok: false, error: `Zalo adapter không hỗ trợ action "${subAction}".` };
  }

  globalObj.LymAdapters.zalo = handleZalo;
})(self);
