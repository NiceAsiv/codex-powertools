// Ask the Windows shell to launch the installed app with its package identity.
// No second executable, alternate profile, shortcut changes or direct fallback.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class StoreLaunch {
    [ComImport, Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Manager {
        [PreserveSig]
        int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id,
            [MarshalAs(UnmanagedType.LPWStr)] string args, uint options, out uint pid);
    }
    public static uint Activate(string id, string args, bool probe) {
        if (id != "OpenAI.Codex_2p2nqsd0c76g0!App" ||
            args != "--remote-debugging-port=0 --remote-debugging-address=127.0.0.1")
            throw new ArgumentException("Unexpected application or arguments.");
        var type = Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"), true);
        var manager = (Manager)Activator.CreateInstance(type);
        try {
            if (probe) return 0;
            uint pid;
            Marshal.ThrowExceptionForHR(manager.ActivateApplication(id, args, 0, out pid));
            if (pid == 0) throw new InvalidOperationException("Missing application process.");
            return pid;
        } finally {
            Marshal.FinalReleaseComObject(manager);
        }
    }
}

// Activity is scoped to Codex Desktop session files. Window checks are process-local.
public static class LoginCheck {
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd, int mode);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder buffer, int max);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr window);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr64(IntPtr window, int index);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong32(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out WindowRect rect);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int attr, out int value, int size);
    delegate bool Callback(IntPtr window, IntPtr unused);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback cb, IntPtr data);

    [StructLayout(LayoutKind.Sequential)]
    struct WindowRect { public int Left, Top, Right, Bottom; }

    sealed class SessionFileCacheEntry {
        public long Length;
        public long LastWriteTicks;
        public bool NonDesktop;
        public bool BootstrapOnly;
        public bool TurnOpen;
        public bool SawTurnClosed;
    }

    static readonly object CacheLock = new object();
    static readonly Dictionary<string, SessionFileCacheEntry> SessionCache =
        new Dictionary<string, SessionFileCacheEntry>(StringComparer.OrdinalIgnoreCase);

    static long GetExStyle(IntPtr window) {
        return IntPtr.Size == 8 ? GetWindowLongPtr64(window, -20).ToInt64() : (long)GetWindowLong32(window, -20);
    }

    static bool IsAuxiliaryClass(string cls) {
        if (string.IsNullOrEmpty(cls)) return true;
        return cls.Equals("IME", StringComparison.OrdinalIgnoreCase)
            || cls.Equals("MSCTFIME UI", StringComparison.OrdinalIgnoreCase)
            || cls.Equals("tray_icon_app", StringComparison.OrdinalIgnoreCase)
            || cls.Equals("OwlElectron_NotifyIconHostWindow", StringComparison.OrdinalIgnoreCase)
            || cls.Equals("OleDdeWndClass", StringComparison.OrdinalIgnoreCase)
            || cls.Equals("Base_PowerMessageWindow", StringComparison.OrdinalIgnoreCase)
            || cls.Equals("Chrome_SystemMessageWindow", StringComparison.OrdinalIgnoreCase)
            || cls.Equals("Tao Thread Event Target", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsVisibleAppWindow(IntPtr window) {
        if (window == IntPtr.Zero || !IsWindowVisible(window)) return false;
        int cloaked = 0;
        try {
            if (DwmGetWindowAttribute(window, 14, out cloaked, 4) == 0 && cloaked != 0) return false;
        } catch (Exception) { }
        var sb = new StringBuilder(128);
        int len = GetClassName(window, sb, sb.Capacity);
        string cls = len > 0 ? sb.ToString() : "";
        if (IsAuxiliaryClass(cls)) return false;
        long ex = GetExStyle(window);
        bool isApp = (ex & 0x00040000L) != 0;
        WindowRect rect;
        bool hasSize = GetWindowRect(window, out rect) && (rect.Right - rect.Left) > 0 && (rect.Bottom - rect.Top) > 0;
        if (!hasSize && !isApp) return false;
        return true;
    }

    public static IntPtr FindMainAppWindow(int pid) {
        IntPtr best = IntPtr.Zero;
        int bestScore = 0;
        EnumWindows(delegate(IntPtr w, IntPtr unused) {
            uint owner;
            GetWindowThreadProcessId(w, out owner);
            if ((int)owner != pid || !IsVisibleAppWindow(w)) return true;
            var sb = new StringBuilder(128);
            int len = GetClassName(w, sb, sb.Capacity);
            string cls = len > 0 ? sb.ToString() : "";
            long ex = GetExStyle(w);
            int score = 1;
            if (GetWindowTextLength(w) > 0) score += 2;
            if ((ex & 0x00040000L) != 0) score += 4;
            if (cls.Equals("Chrome_WidgetWin_1", StringComparison.OrdinalIgnoreCase)) score += 8;
            if (score > bestScore) {
                bestScore = score;
                best = w;
            }
            return true;
        }, IntPtr.Zero);
        return best;
    }

    // Explicit tray gesture only. Hidden utility windows must not affect takeover checks.
    static IntPtr FindHiddenMainWindow(int pid) {
        IntPtr candidate = IntPtr.Zero;
        EnumWindows(delegate(IntPtr w, IntPtr unused) {
            uint owner;
            GetWindowThreadProcessId(w, out owner);
            if ((int)owner != pid || IsWindowVisible(w) || !IsWindowEnabled(w) || GetWindow(w, 4) != IntPtr.Zero ||
                GetWindowTextLength(w) == 0 || (GetExStyle(w) & 0x08000080L) != 0) return true;
            var cls = new StringBuilder(128);
            GetClassName(w, cls, cls.Capacity);
            WindowRect rect;
            if (cls.ToString() != "Chrome_WidgetWin_1" || !GetWindowRect(w, out rect) ||
                rect.Right - rect.Left < 240 || rect.Bottom - rect.Top < 120) return true;
            if (candidate != IntPtr.Zero) { candidate = IntPtr.Zero; return false; }
            candidate = w;
            return true;
        }, IntPtr.Zero);
        return candidate;
    }

    public static bool RestoreMainWindow(int pid, IntPtr window) {
        if (window == IntPtr.Zero) window = FindHiddenMainWindow(pid);
        uint owner;
        if (window == IntPtr.Zero || GetWindowThreadProcessId(window,out owner) == 0 || (int)owner != pid) return false;
        if (IsIconic(window)) ShowWindowAsync(window, 9);
        else if (!IsWindowVisible(window)) ShowWindowAsync(window, 5);
        SetForegroundWindow(window);
        return true;
    }

    public static bool HasAnyVisibleAppWindow(int pid) {
        bool found = false;
        EnumWindows(delegate(IntPtr w, IntPtr unused) {
            uint owner;
            GetWindowThreadProcessId(w, out owner);
            if ((int)owner == pid && IsVisibleAppWindow(w)) {
                found = true;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    // Backward-compatible entry used by start.ps1 and legacy tests.
    public static string CheckSessionWrites(string root, long fromTicks) {
        long openCutoff = DateTime.UtcNow.AddMinutes(-15).Ticks;
        string state = InspectSessionActivity(root, fromTicks, fromTicks, openCutoff);
        if (state == "active-turn" || state == "active-recent") return "active";
        return state;
    }

    public static void ClearSessionCache() {
        lock (CacheLock) { SessionCache.Clear(); }
    }

    // Resumed threads are appended in their original date directory. Filter by
    // file mtime from directory listings, then inspect only recent session files.
    // - Ignores non-Desktop originators (e.g., Codex CLI) and bootstrap-only files (e.g., 3-line guardian init).
    // - Detects open turns (task_started / pending tool call without task_complete/turn_aborted) even across >20s silent periods.
    public static string InspectSessionActivity(string root, long recentCutoffTicks, long postCompleteCutoffTicks, long openTurnCutoffTicks) {
        try {
            if (string.IsNullOrEmpty(root) || !Directory.Exists(root)) return "unavailable";
            var rootInfo = new DirectoryInfo(root);
            if ((rootInfo.Attributes & FileAttributes.ReparsePoint) != 0) return "link";

            long minRelevantTicks = Math.Min(openTurnCutoffTicks, Math.Min(recentCutoffTicks, postCompleteCutoffTicks));
            var pending = new Stack<DirectoryInfo>();
            pending.Push(rootInfo);
            var watch = Stopwatch.StartNew();
            bool sawRecent = false;

            while (pending.Count > 0) {
                var dir = pending.Pop();
                if ((dir.Attributes & FileAttributes.ReparsePoint) != 0) return "link";
                foreach (var entry in dir.EnumerateFileSystemInfos()) {
                    if (watch.ElapsedMilliseconds > 750) return "timeout";
                    var sub = entry as DirectoryInfo;
                    if (sub != null) {
                        pending.Push(sub);
                        continue;
                    }
                    var file = entry as FileInfo;
                    if (file == null || !String.Equals(file.Extension, ".jsonl", StringComparison.OrdinalIgnoreCase)) continue;
                    if ((file.Attributes & FileAttributes.ReparsePoint) != 0) return "link";
                    long mtime = file.LastWriteTimeUtc.Ticks;
                    if (mtime < minRelevantTicks) continue;

                    SessionFileCacheEntry parsed = InspectFileCached(file.FullName, file.Length, mtime);
                    if (parsed == null) {
                        // File vanished or temporarily unreadable: fail-safe only if freshly written.
                        if (mtime >= recentCutoffTicks) sawRecent = true;
                        continue;
                    }
                    if (parsed.NonDesktop || parsed.BootstrapOnly) continue;
                    if (parsed.TurnOpen && mtime >= openTurnCutoffTicks) return "active-turn";
                    long effectiveCutoff = parsed.SawTurnClosed ? postCompleteCutoffTicks : recentCutoffTicks;
                    if (mtime >= effectiveCutoff) sawRecent = true;
                }
            }
            return sawRecent ? "active-recent" : "quiet";
        } catch (Exception) {
            return "unavailable";
        }
    }

    static SessionFileCacheEntry InspectFileCached(string path, long length, long mtimeTicks) {
        lock (CacheLock) {
            SessionFileCacheEntry cached;
            if (SessionCache.TryGetValue(path, out cached) &&
                cached.Length == length && cached.LastWriteTicks == mtimeTicks) {
                return cached;
            }
        }
        SessionFileCacheEntry fresh = AnalyzeSessionFile(path, length, mtimeTicks);
        if (fresh != null) {
            lock (CacheLock) {
                if (SessionCache.Count >= 256) SessionCache.Clear();
                SessionCache[path] = fresh;
            }
        }
        return fresh;
    }

    static SessionFileCacheEntry AnalyzeSessionFile(string path, long expectedLength, long mtimeTicks) {
        try {
            using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 8192)) {
                long length = fs.Length;
                var result = new SessionFileCacheEntry {
                    Length = length > 0 ? length : expectedLength,
                    LastWriteTicks = mtimeTicks
                };
                if (length == 0) {
                    // Empty brand-new file: conservatively treat as non-bootstrap recent write.
                    return result;
                }

                // 1. Read first line prefix (up to 8192 bytes) to inspect session_meta originator/source.
                string firstLineHead = ReadFirstLineHeader(fs, 8192);
                string firstOuterType = ExtractJsonStringField(firstLineHead, "\"type\"", 0);
                bool sawSessionMeta = firstOuterType == "session_meta";
                if (sawSessionMeta) {
                    string originator = ExtractJsonStringField(firstLineHead, "\"originator\"", 0);
                    string sourceStr = ExtractJsonStringField(firstLineHead, "\"source\"", 0);
                    if (IsNonDesktopOriginator(originator, sourceStr)) {
                        result.NonDesktop = true;
                        return result;
                    }
                }

                // 2. Scan either entire file (<= 256 KiB) or tail (256 KiB, fallback 1 MiB) line-by-line,
                // capturing only the first 512 bytes of each line so huge compaction/image lines stay O(1) memory.
                const long SmallLimit = 262144;
                bool fromStart = length <= SmallLimit;
                bool hasRealActivity = false;
                bool turnOpen = false;
                bool sawTurnClosed = false;
                int openCalls = 0;
                int parsedLines = 0;

                long scanStart = fromStart ? 0 : (length - SmallLimit);
                ScanLinesFrom(fs, scanStart, !fromStart, ref parsedLines, ref sawSessionMeta,
                    ref hasRealActivity, ref turnOpen, ref sawTurnClosed, ref openCalls);

                if (!fromStart && parsedLines == 0 && length > SmallLimit) {
                    long widerStart = Math.Max(0, length - 1048576);
                    ScanLinesFrom(fs, widerStart, widerStart > 0, ref parsedLines, ref sawSessionMeta,
                        ref hasRealActivity, ref turnOpen, ref sawTurnClosed, ref openCalls);
                }

                if (parsedLines == 0) {
                    // Could not parse any complete line (e.g. partial line or >1 MiB single record): conservative.
                    result.BootstrapOnly = false;
                    result.TurnOpen = false;
                    result.SawTurnClosed = false;
                    return result;
                }

                result.BootstrapOnly = fromStart && sawSessionMeta && !hasRealActivity && !turnOpen && openCalls == 0;
                result.TurnOpen = turnOpen || openCalls > 0;
                result.SawTurnClosed = sawTurnClosed && !result.TurnOpen;
                return result;
            }
        } catch (FileNotFoundException) {
            return null;
        } catch (DirectoryNotFoundException) {
            return null;
        } catch (IOException) {
            return null;
        } catch (UnauthorizedAccessException) {
            return null;
        }
    }

    static bool IsNonDesktopOriginator(string originator, string sourceStr) {
        if (!string.IsNullOrEmpty(sourceStr) && sourceStr.Equals("cli", StringComparison.OrdinalIgnoreCase)) {
            return true;
        }
        if (string.IsNullOrEmpty(originator)) return false;
        if (originator.IndexOf("desktop", StringComparison.OrdinalIgnoreCase) >= 0) return false;
        // Known non-Desktop originators (Codex CLI, exec, IDE extensions) share ~/.codex/sessions.
        return originator.IndexOf("cli", StringComparison.OrdinalIgnoreCase) >= 0
            || originator.IndexOf("exec", StringComparison.OrdinalIgnoreCase) >= 0
            || originator.IndexOf("vscode", StringComparison.OrdinalIgnoreCase) >= 0
            || originator.IndexOf("cursor", StringComparison.OrdinalIgnoreCase) >= 0;
    }

    static string ReadFirstLineHeader(FileStream fs, int maxBytes) {
        fs.Seek(0, SeekOrigin.Begin);
        var buf = new byte[Math.Min(maxBytes, (int)Math.Min(fs.Length, (long)maxBytes))];
        int total = 0;
        while (total < buf.Length) {
            int n = fs.Read(buf, total, buf.Length - total);
            if (n <= 0) break;
            for (int i = total; i < total + n; i++) {
                if (buf[i] == (byte)'\n') {
                    return Encoding.UTF8.GetString(buf, 0, i);
                }
            }
            total += n;
        }
        return Encoding.UTF8.GetString(buf, 0, total);
    }

    static void ScanLinesFrom(FileStream fs, long offset, bool skipFirstPartial,
        ref int parsedLines, ref bool sawSessionMeta, ref bool hasRealActivity,
        ref bool turnOpen, ref bool sawTurnClosed, ref int openCalls) {
        fs.Seek(offset, SeekOrigin.Begin);
        var ioBuf = new byte[16384];
        var lineHead = new byte[512];
        int headLen = 0;
        bool skipping = skipFirstPartial;
        bool inLine = false;

        int n;
        while ((n = fs.Read(ioBuf, 0, ioBuf.Length)) > 0) {
            for (int i = 0; i < n; i++) {
                byte b = ioBuf[i];
                if (b == (byte)'\n') {
                    if (skipping) {
                        skipping = false;
                        headLen = 0;
                        inLine = false;
                        continue;
                    }
                    if (inLine && headLen > 0) {
                        ClassifyLineHeader(Encoding.UTF8.GetString(lineHead, 0, headLen),
                            ref parsedLines, ref sawSessionMeta, ref hasRealActivity,
                            ref turnOpen, ref sawTurnClosed, ref openCalls);
                    }
                    headLen = 0;
                    inLine = false;
                } else if (!skipping) {
                    if (b == (byte)'\r') continue;
                    inLine = true;
                    if (headLen < lineHead.Length) {
                        lineHead[headLen++] = b;
                    }
                }
            }
        }
        if (!skipping && inLine && headLen > 0) {
            ClassifyLineHeader(Encoding.UTF8.GetString(lineHead, 0, headLen),
                ref parsedLines, ref sawSessionMeta, ref hasRealActivity,
                ref turnOpen, ref sawTurnClosed, ref openCalls);
        }
    }

    static void ClassifyLineHeader(string head, ref int parsedLines, ref bool sawSessionMeta,
        ref bool hasRealActivity, ref bool turnOpen, ref bool sawTurnClosed, ref int openCalls) {
        string trimmed = head.TrimStart();
        if (trimmed.Length == 0 || trimmed[0] != '{') return;
        parsedLines++;

        int payloadIdx = trimmed.IndexOf("\"payload\"", StringComparison.Ordinal);
        string outerType = ExtractJsonStringField(trimmed, "\"type\"", 0, payloadIdx > 0 ? payloadIdx : trimmed.Length);
        if (string.IsNullOrEmpty(outerType)) {
            // Unrecognized/synthetic line (e.g. "{}" in test fixtures): treat conservatively as real activity.
            hasRealActivity = true;
            return;
        }

        if (outerType == "session_meta") {
            sawSessionMeta = true;
            return;
        }
        if (outerType == "turn_context" || outerType == "compacted") {
            return;
        }
        if (outerType == "token_usage_record") {
            hasRealActivity = true;
            return;
        }

        string payloadType = payloadIdx >= 0
            ? ExtractJsonStringField(trimmed, "\"type\"", payloadIdx, trimmed.Length)
            : "";

        if (outerType == "response_item") {
            if (payloadType == "compaction") {
                return;
            }
            hasRealActivity = true;
            if (payloadType == "function_call" || payloadType == "custom_tool_call" ||
                payloadType == "local_shell_call" || payloadType == "web_search_call" ||
                payloadType == "image_generation_call") {
                openCalls++;
            } else if (payloadType.EndsWith("call_output", StringComparison.Ordinal)) {
                if (openCalls > 0) openCalls--;
            }
            return;
        }

        if (outerType == "event_msg") {
            if (payloadType == "thread_settings_applied") {
                return;
            }
            hasRealActivity = true;
            if (payloadType == "task_started") {
                turnOpen = true;
                openCalls = 0;
            } else if (payloadType == "task_complete" || payloadType == "turn_aborted") {
                turnOpen = false;
                openCalls = 0;
                sawTurnClosed = true;
            }
            return;
        }

        hasRealActivity = true;
    }

    static string ExtractJsonStringField(string text, string quotedKey, int startIndex) {
        return ExtractJsonStringField(text, quotedKey, startIndex, text.Length);
    }

    static string ExtractJsonStringField(string text, string quotedKey, int startIndex, int endIndex) {
        if (string.IsNullOrEmpty(text) || startIndex >= endIndex) return "";
        int limit = Math.Min(endIndex, text.Length);
        int pos = startIndex;
        while (pos < limit) {
            int idx = text.IndexOf(quotedKey, pos, limit - pos, StringComparison.Ordinal);
            if (idx < 0) return "";
            int cursor = idx + quotedKey.Length;
            while (cursor < limit && (text[cursor] == ' ' || text[cursor] == '\t' || text[cursor] == '\r' || text[cursor] == '\n')) cursor++;
            if (cursor >= limit || text[cursor] != ':') {
                pos = idx + quotedKey.Length;
                continue;
            }
            cursor++;
            while (cursor < limit && (text[cursor] == ' ' || text[cursor] == '\t' || text[cursor] == '\r' || text[cursor] == '\n')) cursor++;
            if (cursor >= limit) return "";
            if (text[cursor] != '"') return "";
            cursor++;
            var sb = new StringBuilder();
            while (cursor < limit) {
                char c = text[cursor++];
                if (c == '\\' && cursor < limit) {
                    char esc = text[cursor++];
                    if (esc == '"' || esc == '\\' || esc == '/') sb.Append(esc);
                    else if (esc == 'n') sb.Append('\n');
                    else if (esc == 't') sb.Append('\t');
                    else if (esc == 'r') sb.Append('\r');
                    else sb.Append(esc);
                    continue;
                }
                if (c == '"') return sb.ToString();
                sb.Append(c);
            }
            return sb.ToString();
        }
        return "";
    }

    static bool NoExtraWindows(int id, IntPtr allowed) {
        return EnumWindows(delegate(IntPtr w, IntPtr unused) {
            uint owner;
            GetWindowThreadProcessId(w, out owner);
            if ((int)owner != id || !IsVisibleAppWindow(w)) return true;
            return w == allowed && IsWindowEnabled(w);
        }, IntPtr.Zero);
    }

    public static string BlockReason(int id, IntPtr allowed) {
        if (!NoExtraWindows(id, allowed)) return allowed == IntPtr.Zero ? "still-visible" : "extra-window";
        return "";
    }

    public static bool AtLogin(long born) {
        uint shellId;
        if (GetWindowThreadProcessId(GetShellWindow(), out shellId) == 0) return false;
        using (var shell = Process.GetProcessById((int)shellId)) {
            var since = (born - shell.StartTime.ToUniversalTime().Ticks) / TimeSpan.TicksPerMillisecond;
            return shell.ProcessName == "explorer" && since >= 0 && since <= 90000;
        }
    }
}
