const { execFile } = require('node:child_process');
const toolLog = require('./toolLog.cjs');
const path = require('node:path');
const operaBridgeService = require('./operaBridgeService.cjs');
const telemetry = require('./telemetry.cjs');
const contactAliasStore = require('./contactAliasStore.cjs');

const VRM_EMOTIONS = [
  'tsundere',
  'teasing',
  'excited',
  'happy',
  'angry',
  'sad',
  'shy',
  'neutral'
];

const VRM_GESTURES = ['none', 'wave', 'tilt', 'bounce', 'sassy_shake', 'nod'];
// 2.3k: động tác cả người (file .vrma theo ô). Khớp LIVE_MOTION_SLOTS trong src/motionLibrary.js.
const VRM_MOTIONS = ['none', 'vui', 'khoe', 'treu', 'co_vu', 'giat_minh', 'ngai', 'buon', 'gian', 'tam_biet', 'nhay', 'xoay', 'khoe_do', 'tap', 'xin_loi'];

const MEDIA_KEYS = {
  play_pause: 179, // VK_MEDIA_PLAY_PAUSE (0xB3)
  next: 176,       // VK_MEDIA_NEXT_TRACK (0xB0)
  previous: 177,   // VK_MEDIA_PREV_TRACK (0xB1)
  volume_up: 175,  // VK_VOLUME_UP (0xAF)
  volume_down: 174,// VK_VOLUME_DOWN (0xAE)
  mute: 173        // VK_VOLUME_MUTE (0xAD)
};

const DANGEROUS_SHELL_PATTERNS = [
  {
    pattern: /\b(format-volume|clear-disk|initialize-disk|diskpart|bcdedit|cipher\s+\/w)\b/i,
    reason: 'Lệnh liên quan đến format/phân vùng ổ đĩa hoặc boot hệ thống bị chặn bởi Safe Guard.'
  },
  {
    pattern: /\b(stop-computer|restart-computer)\b|shutdown\s+\/[srphf]/i,
    reason: 'Lệnh tắt hoặc khởi động lại máy bị chặn bởi Safe Guard.'
  },
  {
    pattern:
      /(?:\bremove-item\b[^\r\n]*-r(?:ecurse)?\b[^\r\n]*(?:[a-z]:\\(?:windows|program files|users)|\\\*|\$env:))|(?:\bremove-item\b[^\r\n]*(?:[a-z]:\\(?:windows|program files|users)|\\\*|\$env:)[^\r\n]*-r(?:ecurse)?\b)/i,
    reason: 'Lệnh xóa đệ quy vào thư mục hệ thống/ổ đĩa bị chặn bởi Safe Guard.'
  },
  {
    pattern: /\b(rm\s+-rf|del\s+\/[sqf]+|rmdir\s+\/[sq]+)\b[^\r\n]*([a-z]:\\|\/\*|~)/i,
    reason: 'Lệnh xóa hàng loạt bị chặn bởi Safe Guard.'
  },
  {
    pattern: /\b(reg\s+delete|set-mppreference|net\s+user|net\s+localgroup\s+administrators)\b/i,
    reason: 'Lệnh chỉnh sửa registry/bảo mật/tài khoản quản trị bị chặn bởi Safe Guard.'
  },
  {
    pattern: /(?:invoke-webrequest|iwr|irm|curl|wget)[^\r\n]*\|\s*(?:iex|invoke-expression)\b/i,
    reason: 'Lệnh tải script từ xa rồi chạy trực tiếp (pipe vào iex) bị chặn bởi Safe Guard.'
  },
  {
    // iex (iwr ...), iex (New-Object Net.WebClient).DownloadString(...), Start-BitsTransfer + chạy...
    pattern:
      /\b(?:iex|invoke-expression)\b[^\r\n]*(?:\b(?:iwr|irm|invoke-webrequest|invoke-restmethod|curl|wget)\b|downloadstring|downloadfile|net\.webclient)/i,
    reason: 'Lệnh tải script từ xa rồi chạy trực tiếp (iex) bị chặn bởi Safe Guard.'
  },
  {
    // PowerShell chấp nhận mọi tiền tố của -EncodedCommand: -e, -ec, -en, -enc, ...
    pattern: /(?:^|\s)-(?:e|ec|en|enc|enco|encod|encode|encoded|encodedc\w*|encodedcommand)(?=\s|$)/i,
    reason: 'Lệnh mã hóa Base64 (-EncodedCommand) bị chặn bởi Safe Guard.'
  },
  {
    // Alias của Remove-Item (ri, rm, del, erase, rd, rmdir) + đệ quy trỏ vào ổ đĩa / thư mục người dùng
    pattern:
      /\b(?:ri|rm|del|erase|rd|rmdir)\b[^\r\n]*-r(?:ecurse)?\b[^\r\n]*(?:[a-z]:\\(?:\s|$|['"]|windows|program files|users)|\$env:|\$home|~)/i,
    reason: 'Lệnh xóa đệ quy vào ổ đĩa/thư mục hệ thống bị chặn bởi Safe Guard.'
  },
  {
    pattern: /\btaskkill\b[^\r\n]*(explorer\.exe|lsass\.exe|csrss\.exe|wininit\.exe|smss\.exe)/i,
    reason: 'Lệnh kill tiến trình cốt lõi của Windows bị chặn bởi Safe Guard.'
  }
];

// Main process cắm hàm hỏi xác nhận (hộp thoại Electron) vào đây.
// Không có hàm xác nhận mà cấu hình yêu cầu xác nhận => từ chối chạy (an toàn mặc định).
let shellConfirmHandler = null;
let shellConfirmChain = Promise.resolve();

function setShellConfirmHandler(fn) {
  shellConfirmHandler = typeof fn === 'function' ? fn : null;
}

function requestShellConfirmation(payload) {
  if (!shellConfirmHandler) return Promise.resolve(false);
  // Xếp hàng để không bật nhiều hộp thoại chồng nhau khi model gọi nhiều lệnh liền
  const next = shellConfirmChain.then(async () => {
    try {
      return Boolean(await shellConfirmHandler(payload));
    } catch {
      return false;
    }
  });
  shellConfirmChain = next.catch(() => false);
  return next;
}

function checkShellSafety(command = '') {
  const text = String(command || '').trim();
  if (!text) {
    return { allowed: false, reason: 'Lệnh PowerShell trống.' };
  }
  for (const rule of DANGEROUS_SHELL_PATTERNS) {
    if (rule.pattern.test(text)) {
      return { allowed: false, reason: rule.reason };
    }
  }
  return { allowed: true, reason: '' };
}

function truncateText(text, maxChars = 3500) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars)}\n... [đã rút gọn ${s.length - maxChars} ký tự]`;
}

function runHiddenPowerShell(script, { cwd = '', timeoutMs = 12000 } = {}) {
  const safeTimeout = Math.max(1000, Math.min(30000, Number(timeoutMs) || 12000));
  const resolvedCwd = cwd ? path.resolve(String(cwd)) : process.cwd();
  const wrapped = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$OutputEncoding = [System.Text.Encoding]::UTF8',
    script
  ].join('; ');

  const startedAt = Date.now();
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-Command',
        wrapped
      ],
      {
        cwd: resolvedCwd,
        timeout: safeTimeout,
        windowsHide: true,
        maxBuffer: 512 * 1024
      },
      (err, stdout, stderr) => {
        const durationMs = Date.now() - startedAt;
        if (err) {
          resolve({
            ok: false,
            exitCode: typeof err.code === 'number' ? err.code : 1,
            timedOut: Boolean(err.killed),
            durationMs,
            stdout: truncateText(stdout, 3500),
            stderr: truncateText(stderr || err.message, 2000)
          });
          return;
        }
        resolve({
          ok: true,
          exitCode: 0,
          timedOut: false,
          durationMs,
          stdout: truncateText(stdout, 3500),
          stderr: truncateText(stderr, 1500)
        });
      }
    );
  });
}

function decodeHtmlEntities(input = '') {
  return String(input)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function stripHtmlTags(html = '') {
  return decodeHtmlEntities(String(html).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapDuckDuckGoUrl(rawHref = '') {
  const decoded = decodeHtmlEntities(rawHref).trim();
  const full = decoded.startsWith('//') ? `https:${decoded}` : decoded;
  try {
    const parsed = new URL(full, 'https://duckduckgo.com');
    const uddg = parsed.searchParams.get('uddg');
    if (uddg) return decodeURIComponent(uddg);
    return parsed.href;
  } catch {
    return full;
  }
}

async function executeWebSearch(args = {}) {
  const query = String(args.query || '').trim();
  if (!query) {
    return { ok: false, error: 'Thiếu từ khóa tìm kiếm (query).' };
  }
  const limit = Math.max(1, Math.min(8, Number(args.limit) || 5));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8'
      },
      signal: controller.signal
    });
    if (!resp.ok) {
      return { ok: false, error: `Tìm kiếm trả về HTTP ${resp.status}.` };
    }
    const html = await resp.text();
    const results = [];
    const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRegex = /<(?:a|div|span)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/gi;

    const snippets = [];
    let sMatch;
    while ((sMatch = snippetRegex.exec(html)) !== null) {
      snippets.push(stripHtmlTags(sMatch[1]));
    }

    let match;
    let idx = 0;
    while ((match = linkRegex.exec(html)) !== null && results.length < limit) {
      const url = unwrapDuckDuckGoUrl(match[1]);
      const title = stripHtmlTags(match[2]);
      const snippet = snippets[idx] || '';
      idx += 1;
      if (!title && !url) continue;
      results.push({ title, url, snippet });
    }

    return {
      ok: true,
      query,
      count: results.length,
      results
    };
  } catch (err) {
    return { ok: false, query, error: err?.message || 'Lỗi khi tìm kiếm Internet.' };
  } finally {
    clearTimeout(timer);
  }
}

async function executeReadWebpage(args = {}) {
  const rawUrl = String(args.url || '').trim();
  if (!rawUrl) {
    return { ok: false, error: 'Thiếu url trang web cần đọc.' };
  }
  const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  let parsed;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return { ok: false, error: `URL không hợp lệ: ${rawUrl}` };
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { ok: false, error: 'Chỉ hỗ trợ đọc URL http:// hoặc https://.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(parsed.href, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      },
      signal: controller.signal
    });
    if (!resp.ok) {
      return { ok: false, url: parsed.href, error: `Trang web trả về HTTP ${resp.status}.` };
    }
    const contentType = String(resp.headers.get('content-type') || '');
    const rawBody = await resp.text();
    if (!contentType.includes('html') && contentType.includes('json')) {
      return {
        ok: true,
        url: parsed.href,
        title: parsed.hostname,
        text: truncateText(rawBody, 5500)
      };
    }

    const titleMatch = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripHtmlTags(titleMatch[1]) : parsed.hostname;
    const cleanedHtml = rawBody
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
    const text = truncateText(stripHtmlTags(cleanedHtml), 5500);
    return {
      ok: true,
      url: parsed.href,
      title,
      text
    };
  } catch (err) {
    return { ok: false, url: parsed.href, error: err?.message || 'Không đọc được trang web.' };
  } finally {
    clearTimeout(timer);
  }
}

const TOOL_DEFINITIONS = {
  vrm_action: {
    meta: {
      slow: false,
      label: 'Điều khiển biểu cảm & cử chỉ VRM'
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && cfg.toolsVrmEnabled !== false,
    schema: {
      type: 'function',
      function: {
        name: 'vrm_action',
        description:
          'Thay đổi biểu cảm khuôn mặt và động tác cơ thể của nhân vật 3D VRM trên màn hình theo câu nói hoặc tâm trạng hiện tại.',
        parameters: {
          type: 'object',
          properties: {
            emotion: {
              type: 'string',
              enum: VRM_EMOTIONS,
              description: 'Biểu cảm khuôn mặt VRM.'
            },
            gesture: {
              type: 'string',
              enum: VRM_GESTURES,
              description: 'Cử chỉ đầu của nhân vật (nod: gật đầu, tilt: nghiêng đầu, sassy_shake: lắc đầu hờn dỗi; wave và bounce cũng thành gật hay nghiêng đầu).'
            },
            hold_seconds: {
              type: 'number',
              description: 'Thời gian giữ biểu cảm (tính bằng giây, từ 1 đến 8).'
            },
            dong_tac: {
              type: 'string',
              enum: VRM_MOTIONS,
              description:
                'Động tác cả người, dùng THƯA (vài phút một lần), chỉ khi thật hợp: vui (được khen), khoe (khoe, làm điệu), treu (trêu anh, bắn tim), co_vu (anh buồn hay mệt), giat_minh (bất ngờ), ngai (ngại, đỏ mặt), buon (tủi, buồn), gian (dỗi, giận), tam_biet (anh chào đi). Chỉ khi anh bảo rõ: nhay (nhảy), xoay (xoay một vòng), khoe_do (khoe đồ), tap (tập thể dục), xin_loi (quỳ xin lỗi đùa). Còn lại để none.'
            }
          },
          required: ['emotion']
        }
      }
    },
    execute: async (args = {}, { context }) => {
      const emotion = VRM_EMOTIONS.includes(args.emotion) ? args.emotion : 'neutral';
      const gesture = VRM_GESTURES.includes(args.gesture) ? args.gesture : 'none';
      const holdSeconds = Math.max(1, Math.min(8, Number(args.hold_seconds) || 3.5));
      const motion = VRM_MOTIONS.includes(args.dong_tac) && args.dong_tac !== 'none' ? args.dong_tac : '';
      if (typeof context?.onVrmAction === 'function') {
        context.onVrmAction({ emotion, gesture, holdSeconds, motion });
      }
      return { ok: true, emotion, gesture, holdSeconds, motion };
    }
  },

  media_control: {
    meta: {
      slow: false,
      label: 'Điều khiển phát nhạc / âm lượng Windows'
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && cfg.toolsMediaEnabled !== false,
    schema: {
      type: 'function',
      function: {
        name: 'media_control',
        description:
          'Điều khiển phát/tạm dừng nhạc, chuyển bài hoặc tăng/giảm/tắt âm lượng trên Windows.',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: ['play_pause', 'next', 'previous', 'volume_up', 'volume_down', 'mute'],
              description: 'Hành động media cần thực hiện.'
            }
          },
          required: ['action']
        }
      }
    },
    execute: async (args = {}) => {
      const action = String(args.action || '').trim();
      const keyCode = MEDIA_KEYS[action];
      if (!keyCode) {
        return { ok: false, error: `Hành động media không hợp lệ: ${action}` };
      }
      const repeat = action === 'volume_up' || action === 'volume_down' ? 2 : 1;
      const sendExpr = Array.from({ length: repeat }, () => `$ws.SendKeys([char]${keyCode})`).join('; ');
      const ps = `$ws = New-Object -ComObject WScript.Shell; ${sendExpr}`;
      const res = await runHiddenPowerShell(ps, { timeoutMs: 4000 });
      return { ok: res.ok, action, error: res.ok ? undefined : res.stderr };
    }
  },

  run_powershell: {
    meta: {
      slow: true,
      label: 'Chạy lệnh PowerShell ngầm',
      fillerVi: 'Đợi em một chút nha, em đang chạy lệnh kiểm tra trên máy cho anh.'
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && Boolean(cfg.toolsShellEnabled),
    schema: {
      type: 'function',
      function: {
        name: 'run_powershell',
        description:
          'Chạy lệnh PowerShell hoặc terminal ngầm (ẩn cửa sổ) trên máy Windows của người dùng để kiểm tra thông tin hệ thống, file, tiến trình, git hoặc chạy script. Chỉ dùng khi người dùng yêu cầu hoặc cần thao tác trên máy.',
        parameters: {
          type: 'object',
          properties: {
            command: {
              type: 'string',
              description: 'Lệnh PowerShell cần chạy ngầm.'
            },
            cwd: {
              type: 'string',
              description: 'Thư mục làm việc tùy chọn (ví dụ D:\\My gf).'
            },
            timeout_ms: {
              type: 'number',
              description: 'Giới hạn thời gian chạy (1000-30000 ms, mặc định 12000).'
            }
          },
          required: ['command']
        }
      }
    },
    execute: async (args = {}, { cfg }) => {
      if (!cfg?.toolsShellEnabled) {
        return { ok: false, error: 'Công cụ chạy PowerShell ngầm đang tắt trong Cài đặt.' };
      }
      const command = String(args.command || '').trim();
      if (cfg.toolsShellSafeGuard !== false) {
        const safety = checkShellSafety(command);
        if (!safety.allowed) {
          return { ok: false, blocked: true, error: safety.reason };
        }
      }
      if (cfg.toolsShellConfirm !== false) {
        const approved = await requestShellConfirmation({
          command,
          cwd: args.cwd ? String(args.cwd) : ''
        });
        if (!approved) {
          return {
            ok: false,
            blocked: true,
            error: 'Anh đã không cho phép chạy lệnh PowerShell này (hoặc hết thời gian chờ xác nhận).'
          };
        }
      }
      return await runHiddenPowerShell(command, {
        cwd: args.cwd,
        timeoutMs: args.timeout_ms
      });
    }
  },

  web_search: {
    meta: {
      slow: true,
      label: 'Tìm kiếm trên Internet',
      fillerVi: 'Để em tra nhanh trên mạng cho anh nhé.'
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && cfg.toolsWebEnabled !== false,
    schema: {
      type: 'function',
      function: {
        name: 'web_search',
        description: 'Tìm kiếm thông tin mới nhất trên Internet (tin tức, tài liệu, giá cả, câu hỏi thực tế).',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Từ khóa tìm kiếm.'
            },
            limit: {
              type: 'number',
              description: 'Số kết quả tối đa (1 đến 8, mặc định 5).'
            }
          },
          required: ['query']
        }
      }
    },
    execute: async (args = {}) => executeWebSearch(args)
  },

  read_webpage: {
    meta: {
      slow: true,
      label: 'Đọc nội dung trang web',
      fillerVi: 'Chờ em xíu, em đang đọc nội dung trang web đó.'
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && cfg.toolsWebEnabled !== false,
    schema: {
      type: 'function',
      function: {
        name: 'read_webpage',
        description: 'Đọc nội dung văn bản từ một URL web cụ thể để tóm tắt hoặc trả lời câu hỏi cho anh.',
        parameters: {
          type: 'object',
          properties: {
            url: {
              type: 'string',
              description: 'Địa chỉ URL http:// hoặc https:// cần đọc.'
            }
          },
          required: ['url']
        }
      }
    },
    execute: async (args = {}) => executeReadWebpage(args)
  },

  opera_browser: {
    meta: {
      slow: true,
      label: 'Điều khiển trình duyệt Opera (Extension v2)',
      fillerVi: ['Để em làm trên trình duyệt cho anh nha.', 'Dạ, đợi em xíu nha anh.'],
      fastActions: ['list_tabs', 'switch_tab']
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && Boolean(cfg.toolsOperaExtEnabled),
    schema: {
      type: 'function',
      function: {
        name: 'opera_browser',
        description:
          'Điều khiển trực tiếp Opera chính qua Extension Bridge (hỗ trợ phần cứng chrome.debugger & Snapshot Refs). Quy trình chuẩn: list_tabs -> switch_tab (nếu tab đã mở) -> snapshot_page lấy mã [e1, e2...] -> click/type bằng ref (không tự open_url tạo tab trùng nếu trang đã mở).',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: [
                'list_tabs',
                'switch_tab',
                'open_url',
                'close_tab',
                'navigate',
                'go_back',
                'snapshot_page',
                'read_page',
                'click',
                'type',
                'press_key',
                'scroll',
                'wait'
              ],
              description: 'Hành động cần thực hiện trên trình duyệt Opera.'
            },
            ref: {
              type: 'string',
              description: 'Mã phần tử từ snapshot_page (VD: "e12", "e18") dùng cho click hoặc type.'
            },
            url: {
              type: 'string',
              description: 'URL cần mở hoặc điều hướng (dùng cho open_url, navigate).'
            },
            selector: {
              type: 'string',
              description: 'CSS selector dự phòng nếu không dùng ref.'
            },
            text: {
              type: 'string',
              description: 'Nội dung cần nhập (type), hoặc chữ trên nút (click), hoặc từ khóa tên/URL tab (switch_tab).'
            },
            tab_id: {
              type: 'string',
              description:
                'ID tab Opera (lấy từ list_tabs). BẮT BUỘC với close_tab — muốn đóng tab đang xem thì dùng activeTabId của list_tabs.'
            },
            scroll_y: {
              type: 'number',
              description: 'Số pixel cuộn dọc (mặc định 500, âm để cuộn lên).'
            },
            press_enter: {
              type: 'boolean',
              description: 'Nhấn Enter sau khi nhập text (dùng cho action type, VD tìm YouTube hoặc gửi tin nhắn).'
            },
            clear_first: {
              type: 'boolean',
              description: 'Xóa sạch nội dung cũ trong ô trước khi gõ (Ctrl+A rồi Backspace).'
            },
            key: {
              type: 'string',
              description: 'Tên phím cho action press_key (VD: Enter, Space, Escape, ArrowDown, Backspace, Tab, Ctrl+A).'
            },
            ms: {
              type: 'number',
              description: 'Thời gian chờ ms cho action wait (200-5000, mặc định 1000).'
            },
            mode: {
              type: 'string',
              enum: ['interactive', 'read'],
              description: 'interactive: chỉ lấy phần tử bấm/gõ được (tiết kiệm token, mặc định); read: lấy thêm nội dung bài viết dài để đọc/tóm tắt.'
            },
            active: {
              type: 'boolean',
              description: 'Focus tab mới ngay hay không (dùng cho open_url, mặc định true).'
            }
          },
          required: ['action']
        }
      }
    },
    execute: async (args = {}, { cfg }) => {
      if (!cfg?.toolsOperaExtEnabled) {
        return { ok: false, error: 'Công cụ điều khiển Opera Extension đang tắt trong Cài đặt.' };
      }
      return await operaBridgeService.executeBrowserAction({
        action: args.action,
        ref: args.ref,
        url: args.url,
        selector: args.selector,
        text: args.text,
        tab_id: args.tab_id,
        scroll_y: args.scroll_y,
        press_enter: args.press_enter,
        clear_first: args.clear_first,
        key: args.key,
        ms: args.ms,
        mode: args.mode,
        active: args.active
      });
    }
  },

  youtube_action: {
    meta: {
      slow: true,
      label: 'Thao tác YouTube trên Opera',
      fillerVi: ['Dạ, em mở liền nè anh.', 'Để em mở cho anh nha.', 'Đợi em xíu nha anh.'],
      fastActions: ['control', 'now_playing']
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && Boolean(cfg.toolsOperaExtEnabled),
    schema: {
      type: 'function',
      function: {
        name: 'youtube_action',
        description:
          'Adapter chuyên biệt cho YouTube trên đúng 1 tab Opera: quay về trang chủ (home), mở nội dung nổi bật/chủ đề (browse), tìm kiếm (search), phát ngay bài hát/video (play), chọn video (pick), điều khiển player (control), xem bài đang phát (now_playing).',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: ['home', 'browse', 'search', 'play', 'pick', 'control', 'now_playing'],
              description: 'Hành động YouTube cần thực hiện.'
            },
            query: {
              type: 'string',
              description: 'Tên bài hát, ca sĩ hoặc từ khóa tìm kiếm trên YouTube.'
            },
            feed: {
              type: 'string',
              enum: ['home', 'music', 'gaming', 'news', 'shorts', 'subscriptions', 'history'],
              description: 'Chuyên mục cần mở cho action browse (mặc định home). YouTube đã bỏ mục Thịnh hành.'
            },
            topic: {
              type: 'string',
              description: 'Chủ đề/nội dung chung muốn mở (VD: nhạc lofi chill, review công nghệ, hài hước) khi dùng action browse.'
            },
            index: {
              type: 'number',
              description: 'Số thứ tự video (theo index trong results lần search/browse trước) khi dùng play hoặc pick.'
            },
            command: {
              type: 'string',
              enum: [
                'play',
                'pause',
                'play_pause',
                'next',
                'previous',
                'skip_ad',
                'mute',
                'fullscreen',
                'seek_forward',
                'seek_back',
                'volume_up',
                'volume_down'
              ],
              description:
                'Lệnh điều khiển player cho action control. Anh bảo "dừng/tắt nhạc" dùng pause, "phát tiếp/bật lại" dùng play (play_pause chỉ đảo trạng thái). Kết quả trả về trạng thái THẬT của player (nowPlaying); ok=false nghĩa là chưa làm được, đừng báo đã xong.'
            },
            auto_play: {
              type: 'boolean',
              description: 'Có tự bấm phát video đầu tiên sau khi browse không.'
            },
            text: {
              type: 'string',
              description: 'Tên video khớp gần đúng khi dùng action pick.'
            }
          },
          required: ['action']
        }
      }
    },
    execute: async (args = {}, { cfg }) => {
      if (!cfg?.toolsOperaExtEnabled) {
        return { ok: false, error: 'Công cụ điều khiển Opera Extension đang tắt trong Cài đặt.' };
      }
      return await operaBridgeService.executeBrowserAction({
        action: `youtube:${args.action || 'home'}`,
        query: args.query,
        feed: args.feed,
        topic: args.topic,
        index: args.index,
        command: args.command,
        auto_play: args.auto_play,
        text: args.text,
        // Mở tab mới + tìm + bấm phát + xác nhận đang phát có thể quá 12s mặc định.
        timeout_ms: ['control', 'now_playing'].includes(String(args.action || '')) ? 12000 : 25000
      });
    }
  },

  facebook_action: {
    meta: {
      slow: true,
      label: 'Thao tác Facebook & Messenger',
      fillerVi: ['Để em mở Facebook cho anh nha.', 'Dạ, đợi em xíu nha anh.']
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && Boolean(cfg.toolsOperaExtEnabled),
    schema: {
      type: 'function',
      function: {
        name: 'facebook_action',
        description:
          'Adapter chuyên biệt cho Facebook & Messenger trên Opera chính. CÁCH CHỌN NGƯỜI NHẬN: recipient = đúng cách anh gọi (VD "mẹ", "dì Hồi"). Adapter chỉ mở chat khi TRÙNG tên hiển thị; nếu không trùng nó trả needsChoice + candidates (tên các đoạn chat đang hiện) và CHƯA làm gì. Khi đó tự hiểu ai là người anh muốn (VD "mẹ" = "Má yêu dấu của con", "dì Hồi" = "Hồi Thái") rồi gọi lại y như cũ kèm contact_name = đúng tên trong candidates; nếu có từ 2 tên đều có thể đúng hoặc không ai phù hợp thì HỎI anh tên hiển thị, không đoán. App tự nhớ recipient = contact_name sau lần mở đúng đầu tiên nên lần sau chỉ cần recipient. Không có tên người nhận thì không gửi/gọi. LƯU Ý BẮT BUỘC: CHỈ dùng send_message khi anh đã nói rõ nội dung cần gửi; nếu anh chỉ bảo "nhắn tin cho <tên>" mà chưa nói nội dung thì CHỈ gọi open_chat, tuyệt đối không tự bịa tin nhắn! Hỗ trợ: về trang chủ (home), danh sách đoạn chat (list_chats), tìm người/hội nhóm/trang (search), mở kết quả (open_result), mở chat (open_chat), gửi tin nhắn tiếng Việt (send_message), đọc tin nhắn (read_messages), gọi thoại/video (call), lướt feed (scroll_feed), xem thông báo (notifications).',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: [
                'home',
                'list_chats',
                'search',
                'open_result',
                'open_chat',
                'send_message',
                'read_messages',
                'call',
                'scroll_feed',
                'notifications'
              ],
              description: 'Hành động Facebook / Messenger cần thực hiện.'
            },
            query: {
              type: 'string',
              description: 'Tên người, hội nhóm, trang hoặc từ khóa tìm kiếm trên Facebook.'
            },
            filter: {
              type: 'string',
              enum: ['all', 'people', 'groups', 'pages', 'posts'],
              description: 'Bộ lọc tìm kiếm Facebook cho action search.'
            },
            recipient: {
              type: 'string',
              description: 'Cách anh gọi người nhận, giữ nguyên lời anh nói (VD: "mẹ", "thằng Hoàng", "nhóm lớp").'
            },
            contact_name: {
              type: 'string',
              description:
                'Tên hiển thị CHÍNH XÁC của đoạn chat (chép đúng từ candidates mà công cụ trả về, hoặc đúng tên anh nói là tên đã lưu). Chỉ điền khi chắc chắn; không chắc thì bỏ trống.'
            },
            message: {
              type: 'string',
              description:
                'Nội dung tin nhắn tiếng Việt anh muốn gửi (CHỈ dùng với send_message khi anh đã nói rõ nội dung; nếu chưa có nội dung thì dùng open_chat, không tự bịa).'
            },
            call_type: {
              type: 'string',
              enum: ['voice', 'video'],
              description: 'Loại cuộc gọi Messenger (thoại hoặc video).'
            },
            index: {
              type: 'number',
              description: 'Số thứ tự kết quả tìm kiếm (1-6) cho action open_result.'
            },
            name: {
              type: 'string',
              description: 'Tên kết quả muốn mở cho action open_result.'
            },
            open_first: {
              type: 'boolean',
              description: 'Tự mở ngay kết quả tìm kiếm đầu tiên hay không.'
            },
            limit: {
              type: 'number',
              description: 'Số lượng tin nhắn muốn đọc.'
            },
            direction: {
              type: 'string',
              enum: ['down', 'up'],
              description: 'Hướng lướt bảng tin cho scroll_feed.'
            },
            amount: {
              type: 'number',
              description: 'Khoảng cuộn pixel cho scroll_feed.'
            }
          },
          required: ['action']
        }
      }
    },
    execute: async (args = {}, { cfg }) => {
      if (!cfg?.toolsOperaExtEnabled) {
        return { ok: false, error: 'Công cụ điều khiển Opera Extension đang tắt trong Cài đặt.' };
      }
      return await dispatchChatBrowserAction('facebook', args);
    }
  },

  zalo_action: {
    meta: {
      slow: true,
      label: 'Thao tác Zalo Web trên Opera',
      fillerVi: ['Để em mở Zalo cho anh nha.', 'Dạ, đợi em xíu nha anh.']
    },
    isEnabled: (cfg) => cfg.toolsEnabled !== false && Boolean(cfg.toolsOperaExtEnabled),
    schema: {
      type: 'function',
      function: {
        name: 'zalo_action',
        description:
          'Adapter chuyên biệt cho Zalo Web (chat.zalo.me) trên Opera chính. CÁCH CHỌN NGƯỜI NHẬN: recipient = đúng cách anh gọi (VD "mẹ", "dì Hồi"). Adapter chỉ mở chat khi TRÙNG tên hiển thị; nếu không trùng nó trả needsChoice + candidates (tên các đoạn chat đang hiện) và CHƯA làm gì. Khi đó tự hiểu ai là người anh muốn (VD "mẹ" = "Má yêu dấu của con", "dì Hồi" = "Hồi Thái") rồi gọi lại y như cũ kèm contact_name = đúng tên trong candidates; nếu có từ 2 tên đều có thể đúng hoặc không ai phù hợp thì HỎI anh tên hiển thị, không đoán. App tự nhớ recipient = contact_name sau lần mở đúng đầu tiên nên lần sau chỉ cần recipient. Không có tên người nhận thì không gửi/gọi. LƯU Ý BẮT BUỘC: CHỈ dùng send_message khi anh đã nói rõ nội dung cần gửi; nếu anh chỉ bảo "nhắn tin cho <tên>" mà chưa nói nội dung thì CHỈ gọi open_chat để mở sẵn khung chat, tuyệt đối không tự bịa tin nhắn! Hỗ trợ: đọc danh sách chat đang hiện (list_chats), tìm người/nhóm theo tên hiển thị (search_contact), mở cuộc trò chuyện (open_chat), gửi tin nhắn tiếng Việt (send_message), gọi thoại/video (call), đọc tin nhắn (read_messages), kiểm tra tin chưa đọc (list_unread).',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: [
                'list_chats',
                'search_contact',
                'open_chat',
                'send_message',
                'call',
                'read_messages',
                'list_unread'
              ],
              description: 'Hành động Zalo Web cần thực hiện.'
            },
            query: {
              type: 'string',
              description: 'Tên người hoặc nhóm cần tìm trên Zalo.'
            },
            recipient: {
              type: 'string',
              description: 'Cách anh gọi người nhận, giữ nguyên lời anh nói (VD: "mẹ", "dì Hồi", "nhóm lớp").'
            },
            contact_name: {
              type: 'string',
              description:
                'Tên hiển thị CHÍNH XÁC của đoạn chat (chép đúng từ candidates mà công cụ trả về, hoặc đúng tên anh nói là tên đã lưu). Chỉ điền khi chắc chắn; không chắc thì bỏ trống.'
            },
            message: {
              type: 'string',
              description:
                'Nội dung tin nhắn tiếng Việt anh muốn gửi qua Zalo (CHỈ dùng với send_message khi anh đã nói rõ nội dung; nếu chưa có nội dung thì dùng open_chat, không tự bịa).'
            },
            call_type: {
              type: 'string',
              enum: ['voice', 'video'],
              description: 'Loại cuộc gọi Zalo (thoại hoặc video).'
            },
            limit: {
              type: 'number',
              description: 'Số lượng tin nhắn cần đọc.'
            }
          },
          required: ['action']
        }
      }
    },
    execute: async (args = {}, { cfg }) => {
      if (!cfg?.toolsOperaExtEnabled) {
        return { ok: false, error: 'Công cụ điều khiển Opera Extension đang tắt trong Cài đặt.' };
      }
      return await dispatchChatBrowserAction('zalo', args);
    }
  }
};

// Các thao tác chat/gọi chạy lâu (quét danh sách, mở chat, kiểm tra tiêu đề, gõ, gửi) nên cần
// hạn chờ dài hơn mặc định 12s, để app không báo "timeout" trong khi extension vẫn đang gửi.
const CHAT_ACTION_TIMEOUT_MS = 25000;
const RECIPIENT_ACTIONS = new Set(['open_chat', 'send_message', 'call', 'read_messages']);

/**
 * Gửi lệnh Zalo/Facebook xuống extension.
 * - send_message không có nội dung -> chỉ open_chat (không bao giờ gửi tin rỗng/bịa).
 * - recipient là cách anh gọi ("mẹ", "dì Hồi"); contact_name là tên hiển thị thật trong danh sách chat.
 *   Nếu đã từng xác nhận recipient -> contact_name thì tự điền từ danh bạ biệt danh.
 * - Mở đúng chat (adapter đã đối chiếu tiêu đề) xong thì nhớ lại recipient -> contact_name.
 */
async function dispatchChatBrowserAction(sitePrefix, args = {}) {
  const rawAction = String(args.action || (sitePrefix === 'facebook' ? 'home' : 'list_unread'))
    .trim()
    .toLowerCase();
  const msgText = String(args.message ?? '').trim();
  const downgradedFromSend = rawAction === 'send_message' && !msgText;
  const effectiveAction = downgradedFromSend ? 'open_chat' : rawAction;

  const recipient = String(args.recipient || '').trim();
  let contactName = String(args.contact_name || '').trim();
  let aliasUsed = false;
  const usesRecipient = RECIPIENT_ACTIONS.has(effectiveAction);
  if (usesRecipient && recipient && !contactName) {
    const remembered = contactAliasStore.getAlias(sitePrefix, recipient);
    if (remembered) {
      contactName = remembered;
      aliasUsed = true;
    }
  }

  const common = {
    action: `${sitePrefix}:${effectiveAction}`,
    query: args.query,
    recipient: recipient || undefined,
    contact_name: contactName || undefined,
    message: downgradedFromSend ? undefined : args.message,
    call_type: args.call_type,
    limit: args.limit,
    timeout_ms: usesRecipient ? CHAT_ACTION_TIMEOUT_MS : undefined
  };
  const payload =
    sitePrefix === 'facebook'
      ? {
          ...common,
          filter: args.filter,
          index: args.index,
          name: args.name,
          open_first: args.open_first,
          direction: args.direction,
          amount: args.amount
        }
      : common;

  let result = await operaBridgeService.executeBrowserAction(payload);
  if (!result || typeof result !== 'object') return result;

  if (usesRecipient && recipient && contactName) {
    if (result.ok && result.openedName) {
      if (!aliasUsed && contactAliasStore.setAlias(sitePrefix, recipient, contactName)) {
        result = { ...result, rememberedAlias: `${recipient} = ${contactName}` };
      }
    } else if (aliasUsed && result.notFound) {
      // Tên đã nhớ không còn trong danh bạ (có thể anh đã đổi tên hiển thị): quên đi để lần sau hỏi lại.
      contactAliasStore.removeAlias(sitePrefix, recipient);
      result = {
        ...result,
        forgotAlias: `${recipient} = ${contactName}`,
        hint: `Không còn thấy "${contactName}" (tên đã nhớ cho "${recipient}"). Hãy hỏi anh tên hiển thị mới.`
      };
    }
  }
  if (aliasUsed) result = { ...result, usedAlias: `${recipient} = ${contactName}` };

  if (downgradedFromSend) {
    return {
      ...result,
      downgradedFromSend: true,
      note: 'Đã chỉ mở sẵn khung chat và không gửi gì vì anh chưa nói nội dung tin nhắn.'
    };
  }
  return result;
}

function getEnabledToolSchemas(cfg = {}) {
  if (cfg.toolsEnabled === false) return [];
  const schemas = [];
  for (const def of Object.values(TOOL_DEFINITIONS)) {
    if (def.isEnabled(cfg)) {
      schemas.push(def.schema);
    }
  }
  return schemas;
}

function getToolMeta(name) {
  const def = TOOL_DEFINITIONS[String(name || '').trim()];
  return def ? { ...def.meta } : null;
}

async function executeToolCall({ name, rawArgs, cfg = {}, context = {} } = {}) {
  const toolName = String(name || '').trim();
  const def = TOOL_DEFINITIONS[toolName];
  if (!def) {
    return JSON.stringify({ ok: false, error: `Công cụ không tồn tại: ${toolName}` });
  }
  if (!def.isEnabled(cfg)) {
    return JSON.stringify({ ok: false, error: `Công cụ ${toolName} hiện đang tắt trong Cài đặt.` });
  }

  let args = {};
  if (rawArgs && typeof rawArgs === 'object') {
    args = rawArgs;
  } else if (typeof rawArgs === 'string' && rawArgs.trim()) {
    try {
      args = JSON.parse(rawArgs);
    } catch {
      args = {};
    }
  }

  // 11/12/2026: một dòng log mỗi lần gọi để dò lỗi: việc gì, kết quả, vì sao lỗi (không ghi nội dung, tên người).
  const startedAt = Date.now();
  const argsLine = toolLog.summarizeToolArgs(args);
  try {
    const result = await def.execute(args, { cfg, context });
    const failed = result && typeof result === 'object' && result.ok === false;
    telemetry.recordEvent(
      'tools',
      `${toolName} [${argsLine}] → ${toolLog.summarizeToolResult(result)} · ${Date.now() - startedAt}ms`,
      failed ? 'warn' : 'info'
    );
    return JSON.stringify(result);
  } catch (err) {
    telemetry.recordEvent('tools', `${toolName} [${argsLine}] → ném lỗi: ${toolLog.summarizeToolResult({ ok: false, error: err?.message })} · ${Date.now() - startedAt}ms`, 'error');
    telemetry.recordError('tools', `execute:${toolName}`, err);
    return JSON.stringify({
      ok: false,
      error: err?.message || `Lỗi khi chạy tool ${toolName}`
    });
  }
}

module.exports = {
  VRM_EMOTIONS,
  VRM_GESTURES,
  checkShellSafety,
  setShellConfirmHandler,
  getEnabledToolSchemas,
  getToolMeta,
  executeToolCall
};
