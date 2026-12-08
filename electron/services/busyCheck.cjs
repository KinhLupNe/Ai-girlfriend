// Is the window in front a fullscreen app (game, film, slideshow)? Stage 2.2I.
// Best effort: asked only right before Lym would speak on her own, never on a
// loop. Any error or timeout counts as "not fullscreen". The desktop, the
// taskbar and Lym's own windows (same process id) never count.

const { execFile } = require('child_process');

const TIMEOUT_MS = 4000;

function scriptFor(pid) {
  const own = Number.isInteger(pid) && pid > 0 ? pid : 0;
  return `
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class LymFg {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int cb; public RECT m; public RECT w; public int f; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, int f);
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MI i);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  public static int Check(uint own) {
    IntPtr h = GetForegroundWindow(); if (h == IntPtr.Zero) return 0;
    uint pid; GetWindowThreadProcessId(h, out pid); if (pid == own) return 0;
    var sb = new StringBuilder(256); GetClassName(h, sb, 256); var c = sb.ToString();
    if (c == "WorkerW" || c == "Progman" || c == "Shell_TrayWnd") return 0;
    if (IsZoomed(h)) return 0;
    RECT r; if (!GetWindowRect(h, out r)) return 0;
    var mi = new MI(); mi.cb = Marshal.SizeOf(mi);
    if (!GetMonitorInfo(MonitorFromWindow(h, 2), ref mi)) return 0;
    return (r.L <= mi.m.L && r.T <= mi.m.T && r.R >= mi.m.R && r.B >= mi.m.B) ? 1 : 0;
  }
}
"@
[LymFg]::Check(${own})
`;
}

function foregroundFullscreen({ pid = process.pid, execFileImpl = execFile } = {}) {
  return new Promise((resolve) => {
    try {
      execFileImpl(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', scriptFor(pid)],
        { timeout: TIMEOUT_MS, windowsHide: true },
        (err, stdout) => resolve(!err && String(stdout || '').trim() === '1')
      );
    } catch {
      resolve(false);
    }
  });
}

module.exports = { foregroundFullscreen };
