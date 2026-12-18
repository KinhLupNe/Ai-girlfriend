(function registerFacebookAdapter(globalObj) {
  globalObj.LymAdapters = globalObj.LymAdapters || {};

  const SEARCH_PATHS = {
    all: 'https://www.facebook.com/search/top/?q=',
    people: 'https://www.facebook.com/search/people/?q=',
    groups: 'https://www.facebook.com/search/groups/?q=',
    pages: 'https://www.facebook.com/search/pages/?q=',
    posts: 'https://www.facebook.com/search/posts/?q='
  };

  const FB_UI_CHROME_LABELS = new Set([
    'tim kiem',
    'tim kiem tren messenger',
    'search messenger',
    'tim kiem tren doan chat',
    'tat ca',
    'chua doc',
    'phan loai',
    'lien he',
    'tin nhan',
    'doan chat',
    'chats',
    'hop thu',
    'cong dong',
    'xem tat ca trong messenger',
    'see all in messenger',
    'dang hoat dong',
    'active now',
    'da xem',
    'nguoi lien he',
    'contacts',
    'ban',
    'you',
    'tin nhan dang cho',
    'message requests',
    'nhom',
    'ban be',
    'trang chu',
    'messenger'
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

  function stripChatPrefix(str = '') {
    return String(str || '')
      .replace(/^(?:chat with|trò chuyện với|tin nhắn với|conversation with|cuộc trò chuyện với)\s+/i, '')
      .trim();
  }

  function isFbUiChromeLabel(foldedText = '') {
    if (!foldedText) return true;
    if (FB_UI_CHROME_LABELS.has(foldedText)) return true;
    if (/^\d{1,2}[:h]\d{2}$/.test(foldedText)) return true;
    if (/^(vai giay|\d+ (phut|gio|ngay|tuan|nam)|hoat dong .* truoc|active .* ago|hom qua|hom nay|just now|\d+[mhdw])$/.test(foldedText)) {
      return true;
    }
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
    if (!fc || !fq || isFbUiChromeLabel(fc)) return 0;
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

  globalObj.LymFacebookMatchers = {
    foldVi,
    stripChatPrefix,
    scoreNameMatch
  };

  async function extractSearchResults(tabId, limit = 6) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [limit],
      func: (maxCount) => {
        const main = document.querySelector('[role="main"]') || document.body;
        const articles = Array.from(main.querySelectorAll('[role="article"]'));
        const scopes = articles.length > 0 ? articles : [main];
        const out = [];
        const seenHref = new Set();

        for (const box of scopes) {
          if (out.length >= maxCount) break;
          const links = Array.from(box.querySelectorAll('a[role="link"][href], h2 a[href], h3 a[href], strong a[href]'));
          for (const a of links) {
            if (out.length >= maxCount) break;
            const href = a.href || '';
            const text = (a.innerText || a.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text || text.length < 2 || text.length > 110) continue;
            if (!href || href.includes('/search/') || href.includes('/hashtag/')) continue;
            const rect = a.getBoundingClientRect();
            if (rect.width < 10 || rect.height < 10) continue;
            const cleanUrl = href.split('?__cft__')[0].split('&__cft__')[0];
            if (seenHref.has(cleanUrl)) continue;
            seenHref.add(cleanUrl);
            const snippet = (box.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140);
            out.push({
              index: out.length + 1,
              name: text,
              url: cleanUrl,
              snippet
            });
            break;
          }
        }
        window.__yuiismFbResults = out;
        return { url: location.href || '', title: document.title || '', results: out };
      }
    });
    return result || { url: '', title: '', results: [] };
  }

  async function scanMessengerList(tabId, query = '', options = {}) {
    const includeSidebar = options.includeSidebar !== false;
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [String(query || ''), includeSidebar],
      func: (rawQuery, allowSidebar) => {
        const UI_CHROME = new Set([
          'tim kiem', 'tim kiem tren messenger', 'search messenger', 'tim kiem tren doan chat', 'search chats',
          'tat ca', 'chua doc', 'phan loai', 'lien he', 'tin nhan', 'doan chat', 'chats',
          'hop thu', 'cong dong', 'inbox', 'communities', 'requests', 'marketplace',
          'xem tat ca trong messenger', 'see all in messenger',
          'dang hoat dong', 'active now', 'da xem', 'seen', 'nguoi lien he', 'contacts',
          'ban', 'you', 'tin nhan dang cho', 'message requests', 'nhom', 'ban be',
          'trang chu', 'messenger', 'search facebook', 'tim kiem tren facebook'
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
        function localStripChatPrefix(s = '') {
          return String(s || '')
            .replace(/^(?:chat with|trò chuyện với|tin nhắn với|conversation with|cuộc trò chuyện với)\s+/i, '')
            .trim();
        }
        function localIsUiChrome(f = '') {
          if (!f) return true;
          if (UI_CHROME.has(f)) return true;
          if (/^\d{1,2}[:h]\d{2}$/.test(f)) return true;
          if (/^(vai giay|\d+ (phut|gio|ngay|tuan|nam)|hoat dong .* truoc|active .* ago|hom qua|hom nay|just now|\d+[mhdw])$/.test(f)) {
            return true;
          }
          if (/^(xem tat ca|see all)\b/.test(f)) return true;
          return false;
        }
        function localScore(cand = '', q = '') {
          // Chỉ coi là khớp khi TRÙNG tên hiển thị (bỏ qua hoa/thường, dấu, emoji, khoảng trắng).
          // Hiểu "mẹ" là "Má yêu dấu của con" là việc của AI (chọn từ danh sách), không đoán ở đây.
          // 100 = trùng cả dấu, 99 = trùng khi bỏ dấu, 98 = tên bị cắt "…" nhưng phần đầu trùng.
          const stripPrefix = (s) =>
            String(s || '')
              .replace(/^(?:chat with|trò chuyện với|tin nhắn với|conversation with|cuộc trò chuyện với)\s+/i, '')
              .trim();
          const candText = stripPrefix(cand);
          const query = stripPrefix(q);
          const fc = localFold(candText);
          const fq = localFold(query);
          if (!fc || !fq || localIsUiChrome(fc)) return 0;
          const lower = (s) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
          if (lower(candText) === lower(query)) return 100;
          if (fc === fq) return 99;
          const cut = candText.match(/^(.*?)(?:\.\.\.|…)\s*$/);
          if (cut) {
            const fp = localFold(cut[1]);
            if (fp.length >= 5 && fq.startsWith(fp)) return 98;
          }
          return 0;
        }

        function extractPrimaryDisplayName(el) {
          const rawText = el.innerText || el.getAttribute('aria-label') || '';
          const lines = rawText
            .split(/\r?\n/)
            .map((line) => line.replace(/\s+/g, ' ').trim())
            .filter((line) => line && !localIsUiChrome(localFold(line)));
          if (lines.length > 0) return lines[0];
          const spans = Array.from(el.querySelectorAll('span[dir="auto"]'))
            .map((sp) => (sp.innerText || '').replace(/\s+/g, ' ').trim())
            .filter((t) => t && !localIsUiChrome(localFold(t)));
          return spans[0] || '';
        }

        const primaryContainers = [];
        const containerSet = new Set();
        const addContainer = (container, priority) => {
          if (!container || containerSet.has(container)) return;
          containerSet.add(container);
          primaryContainers.push({ container, priority });
        };

        // 1. Messenger dropdown via ARIA roles (excluding docked chat popups that contain a chat textbox)
        const roleNodes = Array.from(document.querySelectorAll('[role="dialog"], [role="region"]'));
        for (const d of roleNodes) {
          if (d.querySelector('[role="textbox"][contenteditable="true"]')) continue;
          const r = d.getBoundingClientRect();
          if (r.width < 220 || r.height < 180) continue;
          const lbl = localFold((d.getAttribute('aria-label') || '') + ' ' + (d.innerText || '').slice(0, 140));
          const hasMsgLinksOrInput = Boolean(
            d.querySelector(
              'input[placeholder*="Messenger"], input[aria-label*="Messenger"], input[placeholder*="Đoạn chat"], input[aria-label*="Chats"], a[href*="/messages/"], a[href*="/t/"]'
            )
          );
          if (hasMsgLinksOrInput || /doan chat|chats|messenger|hop thu|inbox|search messenger|tim kiem tren messenger/.test(lbl)) {
            addContainer(d, 3);
          }
        }

        // 2. Geometry fallback for top-right Messenger dropdown tray (without textbox)
        const floatingDivs = Array.from(document.querySelectorAll('div'));
        for (const el of floatingDivs) {
          const r = el.getBoundingClientRect();
          if (
            r.top < 45 ||
            r.top > 115 ||
            r.right < window.innerWidth - 80 ||
            r.width < 260 ||
            r.width > 480 ||
            r.height < 220 ||
            r.height > window.innerHeight
          ) {
            continue;
          }
          if (el.querySelector('[role="textbox"][contenteditable="true"]')) continue;
          const rowCount = el.querySelectorAll('[role="row"], [role="listitem"], a[href*="/messages/"], a[href*="/t/"]').length;
          if (rowCount >= 2) {
            addContainer(el, 2);
          }
        }

        // 3. Dedicated messenger.com / facebook.com/messages thread lists
        if (location.hostname.includes('messenger.com') || location.pathname.startsWith('/messages')) {
          const grids = Array.from(document.querySelectorAll('[role="grid"], [role="navigation"]'));
          for (const g of grids) {
            addContainer(g, 2);
          }
        }

        // 4. Right-sidebar Contacts as secondary fallback (when allowed)
        if (allowSidebar) {
          const contactSidebars = Array.from(
            document.querySelectorAll('[aria-label*="Người liên hệ"], [aria-label*="Contacts"]')
          );
          for (const c of contactSidebars) {
            addContainer(c, 1);
          }
        }

        const candidateSelector =
          '[role="row"], [role="listitem"], a[role="link"], a[href*="/messages/"], a[href*="/t/"], div[role="button"]';
        const seenEls = new Set();
        const bucketSeen = new Set();
        const rows = [];
        const visibleNames = [];
        const visibleNameSet = new Set();

        for (const { container, priority } of primaryContainers) {
          const items = Array.from(container.querySelectorAll(candidateSelector));
          for (const el of items) {
            if (seenEls.has(el)) continue;
            seenEls.add(el);
            const r = el.getBoundingClientRect();
            if (r.width < 140 || r.height < 36 || r.height > 125) continue;
            if (r.bottom < 0 || r.top > window.innerHeight + 60) continue;

            const title = extractPrimaryDisplayName(el);
            if (!title) continue;
            const foldedTitle = localFold(title);
            if (!foldedTitle || localIsUiChrome(foldedTitle)) continue;

            const bucketKey = `${Math.round(r.top / 16)}:${foldedTitle}`;
            if (bucketSeen.has(bucketKey)) continue;
            bucketSeen.add(bucketKey);

            // Score ONLY primary display name (never line 2 message preview)
            const score = rawQuery ? localScore(title, rawQuery) : 0;
            rows.push({
              title: title.slice(0, 90),
              score,
              sourcePriority: priority,
              top: r.top,
              x: r.left + Math.min(80, r.width / 2),
              y: r.top + r.height / 2
            });

            if (!visibleNameSet.has(title) && visibleNames.length < 30) {
              visibleNameSet.add(title);
              visibleNames.push(title.slice(0, 80));
            }
          }
        }

        rows.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          if (b.sourcePriority !== a.sourcePriority) return b.sourcePriority - a.sourcePriority;
          return a.top - b.top;
        });

        const best = rows.length > 0 && rows[0].score > 0 ? rows[0] : null;
        // Các dòng cùng điểm cao nhất: >1 nghĩa là không chắc chọn ai.
        const ties = best ? rows.filter((row) => row.score === best.score).map((row) => row.title) : [];
        return { best, visibleNames, ties };
      }
    });
    return result || { best: null, visibleNames: [], ties: [] };
  }

  async function scrollMessengerListOnce(tabId, dy = 340) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [dy],
      func: (deltaY) => {
        const candidates = [];
        const roleNodes = Array.from(document.querySelectorAll('[role="dialog"], [role="region"]'));
        for (const d of roleNodes) {
          if (d.querySelector('[role="textbox"][contenteditable="true"]')) continue;
          const hasMsg = Boolean(
            d.querySelector(
              'input[placeholder*="Messenger"], input[aria-label*="Messenger"], input[aria-label*="Chats"], a[href*="/messages/"], a[href*="/t/"]'
            )
          );
          if (hasMsg) candidates.push(d);
        }
        for (const el of Array.from(document.querySelectorAll('div'))) {
          const r = el.getBoundingClientRect();
          if (
            r.top >= 45 &&
            r.top <= 115 &&
            r.right >= window.innerWidth - 80 &&
            r.width >= 260 &&
            r.width <= 480 &&
            r.height >= 220 &&
            !el.querySelector('[role="textbox"][contenteditable="true"]')
          ) {
            candidates.push(el);
          }
        }
        if (location.hostname.includes('messenger.com') || location.pathname.startsWith('/messages')) {
          candidates.push(...Array.from(document.querySelectorAll('[role="grid"], [role="navigation"]')));
        }
        for (const container of candidates) {
          const scrollables = [container, ...Array.from(container.querySelectorAll('div'))].filter((el) => {
            if (el.scrollHeight <= el.clientHeight + 40) return false;
            const r = el.getBoundingClientRect();
            return r.width >= 180 && r.height >= 150;
          });
          if (scrollables.length > 0) {
            const target = scrollables[0];
            target.scrollTop = deltaY === 0 ? 0 : target.scrollTop + deltaY;
            return { scrolled: true, scrollTop: target.scrollTop };
          }
        }
        return { scrolled: false };
      }
    });
    return result || { scrolled: false };
  }

  async function findOpenChatBoxForRecipient(tabId, recipient = '') {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [String(recipient || '').trim()],
      func: (rawQuery) => {
        const UI_CHROME = new Set([
          'aa', 'close', 'close chat', 'dong doan chat', 'minimize', 'thu nho',
          'call', 'voice call', 'video call', 'goi thoai', 'goi video',
          'conversation information', 'thong tin ve doan chat', 'send', 'gui',
          'open in messenger', 'mo trong messenger', 'like', 'thich'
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
        function localStripChatPrefix(s = '') {
          return String(s || '')
            .replace(/^(?:chat with|trò chuyện với|tin nhắn với|conversation with|cuộc trò chuyện với)\s+/i, '')
            .trim();
        }
        function localScore(cand = '', q = '') {
          // Chỉ coi là khớp khi TRÙNG tên hiển thị (bỏ qua hoa/thường, dấu, emoji, khoảng trắng).
          // Hiểu "mẹ" là "Má yêu dấu của con" là việc của AI (chọn từ danh sách), không đoán ở đây.
          // 100 = trùng cả dấu, 99 = trùng khi bỏ dấu, 98 = tên bị cắt "…" nhưng phần đầu trùng.
          const stripPrefix = (s) =>
            String(s || '')
              .replace(/^(?:chat with|trò chuyện với|tin nhắn với|conversation with|cuộc trò chuyện với)\s+/i, '')
              .trim();
          const candText = stripPrefix(cand);
          const query = stripPrefix(q);
          const fc = localFold(candText);
          const fq = localFold(query);
          if (!fc || !fq || ((x) => UI_CHROME.has(x))(fc)) return 0;
          const lower = (s) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
          if (lower(candText) === lower(query)) return 100;
          if (fc === fq) return 99;
          const cut = candText.match(/^(.*?)(?:\.\.\.|…)\s*$/);
          if (cut) {
            const fp = localFold(cut[1]);
            if (fp.length >= 5 && fq.startsWith(fp)) return 98;
          }
          return 0;
        }

        const isMessengerView =
          location.hostname.includes('messenger.com') || location.pathname.startsWith('/messages');
        const allBoxes = Array.from(document.querySelectorAll('[role="textbox"][contenteditable="true"]'));
        const matches = [];

        for (const tb of allBoxes) {
          const tbRect = tb.getBoundingClientRect();
          if (tbRect.width <= 40 || tbRect.height <= 12) continue;
          if (tbRect.bottom <= 0 || tbRect.top >= window.innerHeight + 60) continue;

          const tbMeta = (
            (tb.getAttribute('aria-label') || '') +
            ' ' +
            (tb.getAttribute('aria-placeholder') || '') +
            ' ' +
            (tb.getAttribute('placeholder') || '')
          ).toLowerCase();
          if (
            /comment|bình luận|what's on your mind|bạn đang nghĩ gì|write a|viết bình luận|search|tìm kiếm/.test(
              tbMeta
            )
          ) {
            continue;
          }
          if (tb.closest('[role="article"]')) continue;

          let container = null;
          const candidateNames = [];
          let cur = tb.parentElement;
          let depth = 0;
          let fallbackAncestor = tb.parentElement;

          while (cur && cur !== document.body && depth < 16) {
            const lbl = (cur.getAttribute('aria-label') || '').trim();
            if (lbl) {
              const cleaned = localStripChatPrefix(lbl);
              if (cleaned && !UI_CHROME.has(localFold(cleaned))) {
                candidateNames.push(cleaned);
              }
            }
            const cr = cur.getBoundingClientRect();
            if (
              !container &&
              ((isMessengerView && cur.matches('[role="main"]')) ||
                (cr.width >= 240 && cr.width <= 540 && cr.height >= 220 && cr.height <= 760))
            ) {
              container = cur;
            }
            if (depth === 8) fallbackAncestor = cur;
            cur = cur.parentElement;
            depth += 1;
          }

          if (!container) {
            container = tb.closest('[role="main"]') || fallbackAncestor;
          }

          if (container) {
            const boxRect = container.getBoundingClientRect();
            const headerEls = Array.from(
              container.querySelectorAll('a, h1, h2, h3, h4, span[dir="auto"], [role="button"]')
            );
            for (const hel of headerEls) {
              const hr = hel.getBoundingClientRect();
              if (hr.width < 16 || hr.height < 8 || hr.height > 60) continue;
              if (hr.top < boxRect.top - 4 || hr.top > boxRect.top + 85) continue;
              const lines = (hel.innerText || hel.getAttribute('aria-label') || '')
                .split(/\r?\n/)
                .map((l) => localStripChatPrefix(l.replace(/\s+/g, ' ').trim()))
                .filter((l) => l && l.length <= 90 && !UI_CHROME.has(localFold(l)));
              for (const line of lines) {
                candidateNames.push(line);
              }
            }
          }

          const uniqueNames = Array.from(new Set(candidateNames));
          const displayTitle = uniqueNames[0] || '';
          const isDockedBottom = tbRect.bottom > window.innerHeight * 0.45;
          let bestScore = rawQuery ? 0 : 100;
          let bestMatchedTitle = displayTitle;

          if (rawQuery) {
            for (const cand of uniqueNames) {
              const sc = localScore(cand, rawQuery);
              if (sc > bestScore) {
                bestScore = sc;
                bestMatchedTitle = cand;
              }
            }
          }

          matches.push({
            title: (bestMatchedTitle || displayTitle).slice(0, 90),
            score: bestScore,
            isDockedBottom,
            textboxX: tbRect.left + tbRect.width / 2,
            textboxY: tbRect.top + tbRect.height / 2
          });
        }

        if (matches.length === 0) {
          return { found: false };
        }

        if (rawQuery) {
          const hit = matches
            .filter((m) => m.score >= 55)
            .sort((a, b) => b.score - a.score || Number(b.isDockedBottom) - Number(a.isDockedBottom))[0];
          return hit ? { found: true, ...hit } : { found: false };
        }

        const firstBox = matches.sort(
          (a, b) => Number(b.isDockedBottom) - Number(a.isDockedBottom) || b.textboxY - a.textboxY
        )[0];
        return firstBox ? { found: true, ...firstBox } : { found: false };
      }
    });
    return result || { found: false };
  }

  // Bấm vào dòng chat rồi CHỜ thấy khung chat của đúng người mở ra (đọc tên quanh ô nhập tin).
  // Không thấy thì verified:false để nơi gọi dừng lại, không gõ vào khung chat khác.
  async function clickMessengerRowAndVerify(tabId, row, ctx, wantedName = '') {
    if (!row) return { clicked: false, verified: false };
    const names = Array.from(new Set([wantedName, row.title].map((n) => String(n || '').trim()).filter(Boolean)));

    const waitForBox = async (timeoutMs) => {
      const start = Date.now();
      do {
        await ctx.sleep(200);
        for (const name of names) {
          const box = await findOpenChatBoxForRecipient(tabId, name);
          if (box?.found) return box;
        }
      } while (Date.now() - start < timeoutMs);
      return null;
    };

    const attached = await ctx.ensureDebuggerAttached(tabId);
    if (attached) {
      await ctx.hardwareClickAt(tabId, row.x, row.y);
      ctx.scheduleAutoDetach(tabId);
    } else {
      await chrome.scripting.executeScript({
        target: { tabId },
        args: [row.x, row.y],
        func: (x, y) => {
          const el = document.elementFromPoint(x, y);
          if (el) el.click();
        }
      });
    }

    let box = await waitForBox(1800);
    if (!box) {
      await chrome.scripting.executeScript({
        target: { tabId },
        args: [row.x, row.y],
        func: (x, y) => {
          const target = document.elementFromPoint(x, y);
          const parent = target?.closest('a, [role="link"], [role="row"], [role="button"]');
          for (const el of [target, parent].filter(Boolean)) {
            const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y };
            el.dispatchEvent(new MouseEvent('mousedown', opts));
            el.dispatchEvent(new MouseEvent('mouseup', opts));
            el.dispatchEvent(new MouseEvent('click', opts));
            if (typeof el.click === 'function') el.click();
          }
        }
      });
      box = await waitForBox(1200);
    }

    return box
      ? { clicked: true, verified: true, title: box.title, textboxX: box.textboxX, textboxY: box.textboxY }
      : { clicked: true, verified: false };
  }

  async function findTopMessengerIconCoords(tabId) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const icons = Array.from(
          document.querySelectorAll(
            '[aria-label*="Messenger"][role="button"], [aria-label*="Đoạn chat"][role="button"], [aria-label*="Chats"][role="button"]'
          )
        )
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(
            ({ r }) => r.top >= 0 && r.top < 85 && r.width >= 24 && r.width <= 76 && r.height >= 24 && r.height <= 76
          )
          .sort((a, b) => b.r.right - a.r.right || a.r.top - b.r.top);
        const topIcon = icons[0];
        if (!topIcon) return { hasIcon: false };
        return {
          hasIcon: true,
          iconX: topIcon.r.left + topIcon.r.width / 2,
          iconY: topIcon.r.top + topIcon.r.height / 2
        };
      }
    });
    return result || { hasIcon: false };
  }

  async function findMessengerSearchBoxCoords(tabId) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const isMessengerPage =
          location.hostname.includes('messenger.com') || location.pathname.startsWith('/messages');
        function isGlobalFbSearch(el, r) {
          const meta = (
            (el.getAttribute('placeholder') || '') +
            ' ' +
            (el.getAttribute('aria-label') || '')
          ).toLowerCase();
          if (/search facebook|tìm kiếm trên facebook/.test(meta)) return true;
          if (!isMessengerPage && r.top < 85 && r.left < window.innerWidth * 0.45) return true;
          return false;
        }

        const primarySelectors = [
          'input[placeholder*="Tìm kiếm trên Messenger"]',
          'input[aria-label*="Tìm kiếm trên Messenger"]',
          'input[placeholder*="Search Messenger"]',
          'input[aria-label*="Search Messenger"]',
          'input[placeholder*="Tìm kiếm trên Đoạn chat"]',
          'input[aria-label*="Search Chats"]'
        ];
        for (const sel of primarySelectors) {
          for (const el of Array.from(document.querySelectorAll(sel))) {
            const r = el.getBoundingClientRect();
            if (r.width > 20 && r.height > 10 && !isGlobalFbSearch(el, r)) {
              return { found: true, x: r.left + r.width / 2, y: r.top + r.height / 2 };
            }
          }
        }

        const fallbackInputs = Array.from(
          document.querySelectorAll('[role="dialog"] input[type="search"], [role="region"] input[type="search"]')
        );
        for (const el of fallbackInputs) {
          const r = el.getBoundingClientRect();
          if (r.width <= 20 || r.height <= 10) continue;
          if (isGlobalFbSearch(el, r)) continue;
          if (isMessengerPage || r.left > window.innerWidth * 0.35) {
            return { found: true, x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
        }
        return { found: false };
      }
    });
    return result || { found: false };
  }

  // Điểm tối thiểu để coi là "đúng người": 100 trùng cả dấu, 99 trùng khi bỏ dấu, 98 tên bị cắt "…".
  const NAME_MATCH_MIN = 98;

  function uniqueNames(list = []) {
    return Array.from(new Set(list.map((n) => String(n || '').trim()).filter(Boolean)));
  }

  // Chọn dòng TRÙNG tên. Cùng một người có thể hiện 2 lần (danh sách chat + danh bạ bên phải) nên
  // nhiều dòng cùng đúng một tên vẫn chọn được; chỉ khi các tên KHÁC nhau cùng khớp mới là không chắc.
  function pickExact(scan) {
    const best = scan && scan.best;
    if (!best || (best.score || 0) < NAME_MATCH_MIN) return { row: null, ties: [] };
    const distinct = uniqueNames(scan.ties || []);
    if (distinct.length > 1) return { row: null, ties: distinct };
    return { row: best, ties: [] };
  }

  // Trả cho AI danh sách tên đang hiện để AI tự hiểu "mẹ" là ai, thay vì code đoán bừa.
  function needsChoiceResult(spokenName, candidates = []) {
    return {
      ok: false,
      needsChoice: true,
      recipient: spokenName,
      candidates: uniqueNames(candidates).slice(0, 30),
      error: `Chưa thấy đoạn chat nào tên đúng "${spokenName}" trên Messenger nên em CHƯA mở/gửi gì.`,
      hint:
        'candidates là tên các đoạn chat/liên hệ đang hiện trên Messenger. Nếu CHẮC CHẮN đúng 1 tên là người anh muốn ' +
        '(VD: "mẹ" là "Má yêu dấu của con", "thằng Hoàng" là "Hoàng Nguyễn"), gọi lại facebook_action y như cũ nhưng thêm ' +
        'contact_name = đúng tên đó (giữ nguyên recipient). Nếu có từ 2 tên đều có thể đúng, hoặc không thấy ai phù hợp, ' +
        'HỎI LẠI anh tên hiển thị trên Facebook rồi dùng tên đó làm contact_name. Không được đoán.'
    };
  }

  async function openMessengerDropdown(tab, ctx) {
    const existingSearchBox = await findMessengerSearchBoxCoords(tab.id);
    if (existingSearchBox?.found) return false;
    const iconInfo = await findTopMessengerIconCoords(tab.id);
    if (!iconInfo?.hasIcon) return false;
    const attached = await ctx.ensureDebuggerAttached(tab.id);
    if (attached) {
      await ctx.hardwareClickAt(tab.id, iconInfo.iconX, iconInfo.iconY);
      ctx.scheduleAutoDetach(tab.id);
    } else {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [iconInfo.iconX, iconInfo.iconY],
        func: (x, y) => {
          const el = document.elementFromPoint(x, y);
          if (el) el.click();
        }
      });
    }
    // Chờ danh sách thả xuống hiện ô tìm kiếm thay vì ngủ cố định.
    const start = Date.now();
    while (Date.now() - start < 1500) {
      await ctx.sleep(200);
      const box = await findMessengerSearchBoxCoords(tab.id);
      if (box?.found) break;
    }
    await ctx.sleep(250);
    return true;
  }

  // Lấy các mục trong kết quả tìm kiếm Messenger (chỉ đọc tên + toạ độ; việc so tên làm ở dưới).
  async function readMessengerSearchItems(tabId) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const items = Array.from(
          document.querySelectorAll(
            '[role="listbox"] [role="option"], [role="dialog"] a[role="link"], [role="dialog"] [role="row"], [role="grid"] [role="row"], ul li a[href*="/messages/"]'
          )
        );
        const out = [];
        for (const el of items) {
          if (el.closest('[role="textbox"]') || el.querySelector('[role="textbox"][contenteditable="true"]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 30 || r.height < 20) continue;
          const title = (el.innerText || el.getAttribute('aria-label') || '')
            .split(/\r?\n/)
            .map((l) => l.replace(/\s+/g, ' ').trim())
            .filter(Boolean)[0];
          if (!title) continue;
          out.push({
            title: title.slice(0, 90),
            x: r.left + Math.min(80, r.width / 2),
            y: r.top + r.height / 2
          });
        }
        return out;
      }
    });
    return Array.isArray(result) ? result : [];
  }

  // Mở đúng đoạn chat. recipient = cách anh gọi ("mẹ"), contactName = tên hiển thị thật trên Messenger
  // do AI chọn từ danh sách hoặc lấy từ danh bạ biệt danh của app. Chỉ mở khi trùng tên;
  // ô tìm kiếm chỉ dùng với contactName (tên chính xác).
  async function ensureChatOpen(tab, target = {}, ctx) {
    const recipient = String(target.recipient || '').trim();
    const contactName = String(target.contactName || '').trim();
    const wanted = contactName || recipient;
    if (!wanted) {
      return { ok: false, error: 'Thiếu tên người/nhóm cần mở chat trên Messenger.' };
    }

    // Bước 1: khung chat của đúng người đã mở sẵn chưa
    const alreadyOpen = await findOpenChatBoxForRecipient(tab.id, wanted);
    if (alreadyOpen?.found) {
      return {
        ok: true,
        alreadyOpen: true,
        openedName: alreadyOpen.title,
        textboxX: alreadyOpen.textboxX,
        textboxY: alreadyOpen.textboxY
      };
    }

    const seenNames = [];
    const tryScan = async (includeSidebar) => {
      const scan = await scanMessengerList(tab.id, wanted, { includeSidebar });
      for (const n of scan?.visibleNames || []) {
        if (!seenNames.includes(n)) seenNames.push(n);
      }
      return pickExact(scan);
    };

    const openPicked = async (row, matchedFrom) => {
      const res = await clickMessengerRowAndVerify(tab.id, row, ctx, wanted);
      if (!res.verified) {
        return {
          ok: false,
          error: `Em đã bấm vào "${row.title}" nhưng không thấy khung chat của "${wanted}" mở ra để kiểm tra, em dừng lại để tránh gửi nhầm.`
        };
      }
      return {
        ok: true,
        openedName: res.title || row.title,
        matchedFrom,
        textboxX: res.textboxX,
        textboxY: res.textboxY
      };
    };

    // Bước 2: tìm trong danh sách đang hiện -> mở danh sách Messenger trên đầu -> cuộn 1 lần -> danh bạ bên phải
    let pick = await tryScan(false);
    if (!pick.row && pick.ties.length === 0 && (await openMessengerDropdown(tab, ctx))) {
      pick = await tryScan(true);
      if (!pick.row && pick.ties.length === 0) {
        const didScroll = await scrollMessengerListOnce(tab.id, 340);
        if (didScroll.scrolled) {
          await ctx.sleep(400);
          pick = await tryScan(false);
          if (!pick.row) await scrollMessengerListOnce(tab.id, 0);
        }
      }
    }
    if (!pick.row && pick.ties.length === 0) pick = await tryScan(true);
    if (pick.ties.length > 1) return needsChoiceResult(wanted, pick.ties);
    if (pick.row) return await openPicked(pick.row, 'visible_list');

    // Bước 3: không có trên màn hình. Chưa có tên chính xác thì để AI chọn / hỏi anh.
    if (!contactName) return needsChoiceResult(recipient, seenNames);

    const searchLoc = await findMessengerSearchBoxCoords(tab.id);
    if (!searchLoc?.found) {
      return {
        ok: false,
        notFound: true,
        error: `Không thấy "${contactName}" trong danh sách Messenger và cũng không thấy ô tìm kiếm.`,
        candidates: uniqueNames(seenNames).slice(0, 30)
      };
    }
    const attached = await ctx.ensureDebuggerAttached(tab.id);
    if (!attached) {
      return { ok: false, error: 'Cần bật chế độ phần cứng (chrome.debugger) để gõ tìm người nhận trên Messenger.' };
    }
    await ctx.hardwareClickAt(tab.id, searchLoc.x, searchLoc.y);
    await ctx.sleep(100);
    await ctx.hardwarePressKey(tab.id, 'Ctrl+A');
    await ctx.hardwarePressKey(tab.id, 'Backspace');
    await ctx.hardwareInsertText(tab.id, contactName);

    let items = [];
    let matches = [];
    const searchStart = Date.now();
    do {
      await ctx.sleep(350);
      items = await readMessengerSearchItems(tab.id);
      matches = items.filter((it) => scoreNameMatch(it.title, contactName) >= NAME_MATCH_MIN);
    } while (matches.length === 0 && Date.now() - searchStart < 2500);
    ctx.scheduleAutoDetach(tab.id);

    if (matches.length === 0) {
      return {
        ok: false,
        notFound: true,
        error: `Không tìm thấy ai tên đúng "${contactName}" trên Messenger.`,
        candidates: uniqueNames(items.map((it) => it.title)).slice(0, 15)
      };
    }
    const distinct = uniqueNames(matches.map((m) => m.title));
    if (distinct.length > 1) return needsChoiceResult(contactName, distinct);
    return await openPicked(matches[0], 'search_result');
  }

  // Đọc ô nhập tin tại toạ độ: có tồn tại không, đang có chữ gì, con trỏ có ở trong không.
  async function readFbTextboxAt(tabId, x, y) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [x, y],
      func: (px, py) => {
        const hit = document.elementFromPoint(px, py);
        const tb = hit?.closest('[role="textbox"][contenteditable="true"]');
        if (!tb) return { found: false };
        const active = document.activeElement;
        return {
          found: true,
          text: (tb.innerText || '').replace(/​/g, '').trim(),
          focused: Boolean(active && (active === tb || tb.contains(active)))
        };
      }
    });
    return result || { found: false };
  }

  // Gõ và gửi vào khung chat ĐÃ kiểm tra đúng người. Xoá nháp cũ trước khi gõ và chỉ báo thành công
  // khi nội dung không còn nằm trong ô nhập sau khi gửi.
  async function typeAndSendFacebook(tabId, chatName, message, ctx) {
    // Gắn debugger TRƯỚC rồi mới lấy toạ độ: thanh "đang gỡ lỗi" hiện ra làm trang co lại.
    const attached = await ctx.ensureDebuggerAttached(tabId);
    const box = await findOpenChatBoxForRecipient(tabId, chatName);
    if (!box?.found) {
      return {
        ok: false,
        error: `Không còn thấy khung chat của "${chatName}" để gõ, em dừng lại để tránh gửi nhầm.`
      };
    }
    const bx = box.textboxX;
    const by = box.textboxY;

    if (attached) {
      await ctx.hardwareClickAt(tabId, bx, by);
      await ctx.sleep(80);
      const state = await readFbTextboxAt(tabId, bx, by);
      if (!state.found || !state.focused) {
        ctx.scheduleAutoDetach(tabId);
        return {
          ok: false,
          error: 'Em bấm vào ô nhập tin nhắn nhưng con trỏ không nằm trong đó, em dừng lại để tránh gõ nhầm chỗ.'
        };
      }
      if (state.text) {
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
        args: [bx, by, message],
        func: (x, y, msgText) => {
          const hit = document.elementFromPoint(x, y);
          const tb = hit?.closest('[role="textbox"][contenteditable="true"]');
          if (!tb) return { ok: false, error: 'Không thấy ô nhập tin nhắn trong khung chat.' };
          tb.focus();
          document.execCommand('selectAll', false);
          document.execCommand('delete', false);
          document.execCommand('insertText', false, msgText);
          let cur = tb.parentElement;
          let scope = null;
          for (let i = 0; i < 10 && cur; i += 1) {
            const cr = cur.getBoundingClientRect();
            if (cr.width >= 240 && cr.height >= 200) {
              scope = cur;
              break;
            }
            cur = cur.parentElement;
          }
          const sendBtn = (scope || tb.parentElement || document).querySelector(
            '[aria-label*="Nhấn Enter để gửi"], [aria-label*="Press Enter to send"], [aria-label*="Gửi"], [aria-label*="Send"]'
          );
          if (sendBtn) {
            sendBtn.click();
          } else {
            const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
            tb.dispatchEvent(new KeyboardEvent('keydown', opts));
            tb.dispatchEvent(new KeyboardEvent('keyup', opts));
          }
          return { ok: true };
        }
      });
      if (!domRes?.ok) return domRes || { ok: false, error: 'Không gõ được tin nhắn Messenger.' };
    }

    const probe = message.slice(0, 12);
    let after = { found: false };
    const start = Date.now();
    do {
      await ctx.sleep(200);
      after = await readFbTextboxAt(tabId, bx, by);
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

  async function handleFacebook(subAction = 'home', params = {}, ctx) {
    const act = String(subAction || 'home').trim().toLowerCase();
    const preferFbMain = ['home', 'search', 'open_result', 'scroll_feed', 'notifications'].includes(act);
    const domains = preferFbMain ? ['facebook.com'] : ['facebook.com', 'messenger.com'];
    const tab = await ctx.findOrOpenSiteTab(domains, 'https://www.facebook.com/');

    if (act === 'list_chats') {
      let scan = await scanMessengerList(tab.id, '', { includeSidebar: true });
      if (!scan.visibleNames || scan.visibleNames.length === 0) {
        const iconInfo = await findTopMessengerIconCoords(tab.id);
        if (iconInfo?.hasIcon) {
          const attached = await ctx.ensureDebuggerAttached(tab.id);
          if (attached) {
            await ctx.hardwareClickAt(tab.id, iconInfo.iconX, iconInfo.iconY);
            ctx.scheduleAutoDetach(tab.id);
          } else {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              args: [iconInfo.iconX, iconInfo.iconY],
              func: (x, y) => {
                const el = document.elementFromPoint(x, y);
                if (el) el.click();
              }
            });
          }
          await ctx.sleep(900);
          scan = await scanMessengerList(tab.id, '', { includeSidebar: true });
        }
      }
      const chats = scan.visibleNames || [];
      return { ok: true, action: 'facebook:list_chats', count: chats.length, chats };
    }

    if (act === 'home') {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const homeLink = document.querySelector(
            'a[aria-label="Facebook"], a[aria-label="Trang chủ"], a[aria-label="Home"], a[href="https://www.facebook.com/"], a[href="/"]'
          );
          if (homeLink) {
            homeLink.click();
            return { clicked: true };
          }
          return { clicked: false };
        }
      });
      if (!result?.clicked) {
        await chrome.tabs.update(tab.id, { url: 'https://www.facebook.com/' });
        await ctx.waitForTabLoad(tab.id, 4500);
      } else {
        await ctx.sleep(800);
      }
      const updated = await chrome.tabs.get(tab.id).catch(() => tab);
      return { ok: true, action: 'facebook:home', tabId: String(tab.id), url: updated.url || '' };
    }

    if (act === 'search') {
      const query = String(params.query || params.text || '').trim();
      if (!query) {
        return { ok: false, action: 'facebook:search', error: 'Thiếu tên người, hội nhóm hoặc từ khóa cần tìm trên Facebook.' };
      }
      const filterKey = String(params.filter || 'all').trim().toLowerCase();
      const baseSearch = SEARCH_PATHS[filterKey] || SEARCH_PATHS.all;
      await chrome.tabs.update(tab.id, { url: `${baseSearch}${encodeURIComponent(query)}` });
      await ctx.waitForTabLoad(tab.id, 4500);
      await ctx.sleep(2100);
      const data = await extractSearchResults(tab.id, 6);
      if (params.open_first && data.results.length > 0) {
        await chrome.tabs.update(tab.id, { url: data.results[0].url });
        await ctx.waitForTabLoad(tab.id, 4500);
        return {
          ok: true,
          action: 'facebook:search',
          query,
          filter: filterKey,
          opened: data.results[0],
          results: data.results
        };
      }
      return { ok: true, action: 'facebook:search', query, filter: filterKey, ...data };
    }

    if (act === 'open_result') {
      const idx = Math.max(1, Number(params.index) || 1);
      const needle = foldVi(params.name || params.text || params.query || '');
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [idx, needle],
        func: (targetIdx, nameNeedle) => {
          function localFold(s = '') {
            return String(s || '')
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/đ/g, 'd')
              .replace(/Đ/g, 'D')
              .toLowerCase()
              .trim();
          }
          const list = Array.isArray(window.__yuiismFbResults) ? window.__yuiismFbResults : [];
          if (list.length === 0) {
            return { ok: false, error: 'Chưa có danh sách kết quả tìm kiếm Facebook.' };
          }
          let picked = null;
          if (nameNeedle) {
            picked = list.find((r) => localFold(r.name).includes(nameNeedle)) || null;
          }
          if (!picked) {
            picked = list[Math.min(list.length - 1, targetIdx - 1)];
          }
          return { ok: true, picked };
        }
      });
      if (!result?.ok) return result || { ok: false, error: 'Không mở được kết quả.' };
      await chrome.tabs.update(tab.id, { url: result.picked.url });
      await ctx.waitForTabLoad(tab.id, 4500);
      return { ok: true, action: 'facebook:open_result', opened: result.picked };
    }

    if (act === 'open_chat') {
      const recipient = String(params.recipient || params.text || '').trim();
      const contactName = String(params.contact_name || '').trim();
      if (!recipient && !contactName) {
        return { ok: false, action: 'facebook:open_chat', error: 'Thiếu tên người/nhóm cần mở chat.' };
      }
      const chatRes = await ensureChatOpen(tab, { recipient, contactName }, ctx);
      return { action: 'facebook:open_chat', recipient: recipient || contactName, ...chatRes };
    }

    if (act === 'send_message') {
      const recipient = String(params.recipient || '').trim();
      const contactName = String(params.contact_name || '').trim();
      const message = String(params.message ?? params.text ?? '').trim();
      if (!message) {
        return { ok: false, action: 'facebook:send_message', error: 'Thiếu nội dung tin nhắn cần gửi.' };
      }
      if (!recipient && !contactName) {
        return {
          ok: false,
          action: 'facebook:send_message',
          error: 'Thiếu tên người nhận. Em không tự gửi vào khung chat đang mở để tránh gửi nhầm, anh nói rõ gửi cho ai nhé.'
        };
      }
      const chatRes = await ensureChatOpen(tab, { recipient, contactName }, ctx);
      if (!chatRes?.ok) return { action: 'facebook:send_message', recipient: recipient || contactName, ...chatRes };

      const chatName = chatRes.openedName || contactName || recipient;
      const sendRes = await typeAndSendFacebook(tab.id, chatName, message, ctx);
      return {
        action: 'facebook:send_message',
        recipient: recipient || contactName,
        openedName: chatRes.openedName,
        message,
        ...sendRes
      };
    }

    if (act === 'read_messages') {
      const recipient = String(params.recipient || '').trim();
      const contactName = String(params.contact_name || '').trim();
      const limit = Math.max(3, Math.min(20, Number(params.limit) || 8));
      let targetBox = null;
      if (recipient || contactName) {
        const chatRes = await ensureChatOpen(tab, { recipient, contactName }, ctx);
        if (!chatRes?.ok) return { action: 'facebook:read_messages', recipient: recipient || contactName, ...chatRes };
        targetBox = chatRes;
      } else {
        // Chỉ đọc (không gửi) nên được phép đọc khung chat đang mở.
        targetBox = await findOpenChatBoxForRecipient(tab.id, '');
      }
      const bx = targetBox?.textboxX || 0;
      const by = targetBox?.textboxY || 0;
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [bx, by, limit],
        func: (px, py, maxCount) => {
          let scope = null;
          if (px > 0 && py > 0) {
            const hit = document.elementFromPoint(px, py);
            const tb = hit?.closest('[role="textbox"][contenteditable="true"]');
            let cur = tb?.parentElement;
            for (let i = 0; i < 16 && cur && cur !== document.body; i += 1) {
              const cr = cur.getBoundingClientRect();
              if (cr.width >= 240 && cr.width <= 540 && cr.height >= 220 && cr.height <= 760) {
                scope = cur;
                break;
              }
              if (cur.matches('[role="main"]')) {
                scope = cur;
                break;
              }
              cur = cur.parentElement;
            }
          }
          if (!scope) scope = document.querySelector('[role="main"]') || document.body;
          const rows = Array.from(scope.querySelectorAll('[role="row"] [dir="auto"], [data-scope="messages_table"] [dir="auto"]'));
          const msgs = rows
            .map((el) => (el.innerText || '').replace(/\s+/g, ' ').trim())
            .filter((t) => t && t.length > 0 && !/^(đã xem|seen|đang hoạt động|active now)$/i.test(t));
          return { ok: true, messages: msgs.slice(-maxCount) };
        }
      });
      return {
        action: 'facebook:read_messages',
        recipient: recipient || contactName,
        openedName: targetBox?.openedName || targetBox?.title || '',
        ...(result || { ok: false })
      };
    }

    if (act === 'call') {
      const recipient = String(params.recipient || '').trim();
      const contactName = String(params.contact_name || '').trim();
      const callType = String(params.call_type || 'voice').trim().toLowerCase();
      if (!recipient && !contactName) {
        return {
          ok: false,
          action: 'facebook:call',
          error: 'Thiếu tên người cần gọi. Em không tự gọi cho khung chat đang mở để tránh gọi nhầm.'
        };
      }
      const chatRes = await ensureChatOpen(tab, { recipient, contactName }, ctx);
      if (!chatRes?.ok) return { action: 'facebook:call', recipient: recipient || contactName, ...chatRes };
      if (!chatRes.textboxX || !chatRes.textboxY) {
        return { ok: false, action: 'facebook:call', error: 'Không xác định được khung chat vừa mở để tìm nút gọi.' };
      }

      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [chatRes.textboxX, chatRes.textboxY, callType],
        func: (px, py, cType) => {
          function localFold(s = '') {
            return String(s || '')
              .normalize('NFD')
              .replace(/[̀-ͯ]/g, '')
              .replace(/đ/g, 'd')
              .replace(/Đ/g, 'D')
              .toLowerCase()
              .trim();
          }
          // Chỉ tìm nút gọi trong đúng khung chat vừa mở (đi lên từ ô nhập tin), không quét cả trang.
          const hit = document.elementFromPoint(px, py);
          const tb = hit?.closest('[role="textbox"][contenteditable="true"]');
          let scope = null;
          let cur = tb?.parentElement;
          for (let i = 0; i < 18 && cur && cur !== document.body; i += 1) {
            if (cur.matches('[role="dialog"], [role="main"]')) {
              scope = cur;
              break;
            }
            const cr = cur.getBoundingClientRect();
            if (cr.width >= 240 && cr.width <= 540 && cr.height >= 220 && cr.height <= 760) {
              scope = cur;
              break;
            }
            cur = cur.parentElement;
          }
          if (!scope) return { ok: false, error: 'Không xác định được khung chat để tìm nút gọi.' };
          const isVideo = cType === 'video';
          const btns = Array.from(scope.querySelectorAll('[role="button"][aria-label], button[aria-label]'));
          const targetBtn = btns.find((b) => {
            const lbl = localFold(b.getAttribute('aria-label') || '');
            return isVideo
              ? /goi video|video call|bat dau cuoc goi video/.test(lbl)
              : /goi thoai|audio call|voice call|bat dau cuoc goi thoai/.test(lbl);
          });
          if (!targetBtn) {
            return { ok: false, error: `Không thấy nút ${isVideo ? 'gọi video' : 'gọi thoại'} trong khung chat.` };
          }
          const r = targetBtn.getBoundingClientRect();
          return {
            ok: true,
            label: targetBtn.getAttribute('aria-label'),
            x: r.left + r.width / 2,
            y: r.top + r.height / 2
          };
        }
      });
      if (!result?.ok) return { action: 'facebook:call', ...result };
      const attached = await ctx.ensureDebuggerAttached(tab.id);
      if (attached) {
        await ctx.hardwareClickAt(tab.id, result.x, result.y);
        ctx.scheduleAutoDetach(tab.id);
      } else {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          args: [result.x, result.y],
          func: (x, y) => {
            const el = document.elementFromPoint(x, y);
            const btn = el?.closest('[role="button"], button');
            if (btn) btn.click();
          }
        });
      }
      return {
        ok: true,
        action: 'facebook:call',
        recipient: recipient || contactName,
        openedName: chatRes.openedName,
        callType,
        button: result.label
      };
    }

    if (act === 'scroll_feed') {
      const dir = String(params.direction || 'down').toLowerCase();
      const amount = Math.max(150, Math.min(2000, Number(params.amount) || 650)) * (dir === 'up' ? -1 : 1);
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [amount],
        func: (dy) => {
          window.scrollBy({ top: dy, behavior: 'smooth' });
          const posts = Array.from(document.querySelectorAll('[role="main"] [role="article"]'))
            .slice(0, 3)
            .map((a) => (a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140))
            .filter(Boolean);
          return { ok: true, scrollY: window.scrollY, visiblePosts: posts };
        }
      });
      return { action: 'facebook:scroll_feed', ...(result || { ok: true }) };
    }

    if (act === 'notifications') {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const btn = document.querySelector(
            '[aria-label*="Thông báo"][role="button"], [aria-label*="Notifications"][role="button"]'
          );
          if (!btn) return { found: false };
          const r = btn.getBoundingClientRect();
          btn.click();
          return { found: true, x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      });
      if (!result?.found) {
        return { ok: false, action: 'facebook:notifications', error: 'Không thấy nút Thông báo trên Facebook.' };
      }
      await ctx.sleep(900);
      const [{ result: listRes }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).find((d) =>
            /thông báo|notifications/i.test((d.getAttribute('aria-label') || '') + ' ' + d.innerText.slice(0, 60))
          );
          const rows = Array.from((dialog || document).querySelectorAll('a[role="link"]'))
            .map((a) => (a.innerText || '').replace(/\s+/g, ' ').trim())
            .filter((t) => t.length > 10 && t.length < 180)
            .slice(0, 6);
          return { ok: true, notifications: rows };
        }
      });
      return { action: 'facebook:notifications', ...(listRes || { ok: true, notifications: [] }) };
    }

    return { ok: false, error: `Facebook adapter không hỗ trợ action "${subAction}".` };
  }

  globalObj.LymAdapters.facebook = handleFacebook;
})(self);
