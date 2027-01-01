// Native Windows supervisor for Codex PowerTools.
// Replaces per-event PowerShell cold starts with an in-process state machine,
// direct Win32 probing, semantic session checks, and guarded hide-to-tray handling.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Xml;

// Installer and tray share one ownership check for the optional per-user shortcut.
internal static class TrayStartup {
    const string Description = "Codex PowerTools (codex-powertools-tray)";
    const string Tray = "PowerTools.Tray.exe";
    public const string Shortcut = "Codex PowerTools.lnk";

    public static bool Link(string file, string root, bool create) {
        var tray = Path.Combine(root,Tray);
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true));
        try {
            dynamic link = shell.CreateShortcut(file);
            try {
                if (create) {
                    link.TargetPath = tray;
                    link.Description = Description;
                    link.Arguments = "--login";
                    link.IconLocation = tray + ",0";
                    link.WorkingDirectory = root;
                    link.Save();
                }
                return string.Equals((string)link.TargetPath,tray,StringComparison.OrdinalIgnoreCase)
                    && (string)link.Description == Description && (string)link.Arguments == "--login";
            } finally { Marshal.FinalReleaseComObject(link); }
        } finally { Marshal.FinalReleaseComObject(shell); }
    }

    public static bool Enabled(string startup, string root) {
        string file = Path.Combine(startup, Shortcut);
        return Path.IsPathRooted(startup) && File.Exists(file) &&
            (File.GetAttributes(file) & FileAttributes.ReparsePoint) == 0 && Link(file, root, false);
    }

    public static void Set(string startup, string root, bool enable) {
        if (!Path.IsPathRooted(startup)) throw new InvalidDataException();
        var file = Path.Combine(startup, Shortcut);
        if (File.Exists(file)) {
            if (!Enabled(startup, root)) throw new IOException("Unrelated startup shortcut");
            if (!enable) File.Delete(file);
        } else if (enable) {
            Directory.CreateDirectory(startup);
            string pending = Path.Combine(root, Guid.NewGuid().ToString("N") + ".lnk");
            try {
                if (!Link(pending, root, true)) throw new IOException("Invalid startup shortcut");
                File.Copy(pending, file, false);
            } finally { File.Delete(pending); }
        }
    }
}

public sealed class InstanceKey : IEquatable<InstanceKey> {
    public readonly int Pid;
    public readonly long BirthFileTime;
    public readonly DateTime BornUtc;

    public InstanceKey(int pid, long birthFileTime) {
        Pid = pid;
        BirthFileTime = birthFileTime;
        BornUtc = birthFileTime > 0 ? DateTime.FromFileTimeUtc(birthFileTime) : DateTime.MinValue;
    }

    public bool Equals(InstanceKey other) {
        if (ReferenceEquals(other, null)) return false;
        return Pid == other.Pid && BirthFileTime == other.BirthFileTime;
    }

    public override bool Equals(object obj) {
        return Equals(obj as InstanceKey);
    }

    public override int GetHashCode() {
        unchecked { return (Pid * 397) ^ BirthFileTime.GetHashCode(); }
    }

    public string KeyString {
        get { return Pid.ToString(CultureInfo.InvariantCulture) + "|" + BirthFileTime.ToString(CultureInfo.InvariantCulture); }
    }
}

// The tray's message loop can wake the normal policy check on first show.
// Never observe the whole desktop (pid 0), run code in the client, or use
// an event as authorization to close anything. Polling remains the fallback.
public sealed class FirstWindowSignal : IDisposable {
    const uint ObjectShow = 0x8002; // EVENT_OBJECT_SHOW
    const uint OutOfContext = 0;
    delegate void WinEvent(IntPtr handle, uint kind, IntPtr window, int obj, int child, uint thread, uint time);
    [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint first, uint last,
        IntPtr module, WinEvent callback, uint pid, uint thread, uint flags);
    [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr handle);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint which);

    readonly Action wake;
    InstanceKey watching;
    IntPtr hook;
    GCHandle callback;
    bool signaled;

    public FirstWindowSignal(Action wake) { this.wake = wake; }

    public void Watch(InstanceKey key) {
        if (object.Equals(watching, key)) return;
        Dispose();
        if (key == null || key.Pid <= 0 || key.BirthFileTime <= 0 || hook != IntPtr.Zero) return;
        watching = key;
        signaled = false;
        WinEvent handler = OnShow;
        callback = GCHandle.Alloc(handler);
        hook = SetWinEventHook(ObjectShow, ObjectShow, IntPtr.Zero, handler, (uint)key.Pid, 0, OutOfContext);
        if (hook == IntPtr.Zero) callback.Free();
    }

    void OnShow(IntPtr sender, uint kind, IntPtr window, int obj, int child, uint thread, uint time) {
        if (watching == null || sender != hook || signaled || obj != 0 || child != 0 || window == IntPtr.Zero) return;
        try {
            if (GetAncestor(window, 2 /* GA_ROOT */) != window || !LoginCheck.IsVisibleAppWindow(window)) return;
            signaled = true;
            wake(); // Schedule only. Never re-enter the supervisor inside a native callback.
        } catch (Exception) { /* A failed hint must not disrupt polling. */ }
    }

    public void Dispose() {
        watching = null;
        if (hook != IntPtr.Zero && UnhookWinEvent(hook)) {
            hook = IntPtr.Zero;
            callback.Free();
        }
    }
}

public enum ClientKind {
    Ignore = 0,
    Plain = 1,
    Enhanced = 2,
    Other = 3
}

public sealed class ClientInstance {
    public InstanceKey Key;
    public ClientKind Kind;
    public string Mode;
    public string ExePath;
    public IntPtr MainWindow;
    public bool HasVisibleWindow;
    public string WindowBlock;
    public QuitFocus QuitTarget;
}

// A foreground Electron splash can own focus before shortcuts are handled.
// Wait for a primary renderer milestone before the normal quit checks.
internal sealed class DesktopStartup {
    readonly string root;
    InstanceKey owner;
    string file;
    long offset;
    const int MaxBytes = 1024 * 1024;
    const int Block = 256 * 1024;
    const string Prefix = " info [electron-message-handler] client.performance.span ";
    internal string Marker { get; private set; }

    internal DesktopStartup() : this(Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Packages", Win32Native.CodexFamily, @"LocalCache\Local\Codex\Logs")) {}
    internal DesktopStartup(string root) { this.root = root; }

    string FindLog(DateTime date) {
        string dir = Path.Combine(root, date.ToString("yyyy'/'MM'/'dd", CultureInfo.InvariantCulture));
        if (!Directory.Exists(dir) || (File.GetAttributes(dir) & FileAttributes.ReparsePoint) != 0) return null;
        string suffix = "-" + owner.Pid.ToString(CultureInfo.InvariantCulture) + "-t0-i1-";
        foreach (string path in Directory.EnumerateFiles(dir, "codex-desktop-*" + suffix + "??????-0.log")) {
            var info = new FileInfo(path);
            if ((info.Attributes & FileAttributes.ReparsePoint) == 0 && info.CreationTimeUtc >= owner.BornUtc &&
                info.Name.IndexOf(suffix, StringComparison.Ordinal) >= 0) return path;
        }
        return null;
    }

    static string Milestone(string line, DateTime born, DateTime now) {
        DateTime timestamp;
        if (line.IndexOf(Prefix, StringComparison.Ordinal) != 24 ||
            !DateTime.TryParseExact(line.Substring(0, 24), "yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out timestamp) ||
            timestamp < born || timestamp > now) return null;
        string fields = line.TrimEnd('\r') + " ";
        if (!fields.Contains(" rendererWindowAppearance=primary ")) return null;
        if (fields.Contains(" name=home_composer_editable ")) return "composer";
        if (fields.Contains(" name=app_start ")) return "app-start";
        return null;
    }

    // Only poll a new plain instance. Consume complete lines incrementally,
    // retain no log contents and never hold a file open across tray ticks.
    internal bool Ready(InstanceKey key, DateTime now) {
        if (!key.Equals(owner)) {
            owner = key;
            Marker = file = null;
            offset = 0;
        }
        if (Marker != null) return true;
        if (offset >= MaxBytes) return false;
        try {
            if (file == null) {
                file = FindLog(key.BornUtc);
                if (file == null && now.Date != key.BornUtc.Date) file = FindLog(now);
            }
            if (file == null || (File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) return false;
            using (var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
                long end = Math.Min(stream.Length, MaxBytes);
                if (end < offset) offset = 0;
                if (end == offset) return false;
                stream.Position = offset;
                var buffer = new byte[(int)Math.Min(end - offset, Block)];
                int count = stream.Read(buffer, 0, buffer.Length);
                int start = 0;
                for (int i = 0; i < count; i++) {
                    if (buffer[i] != '\n') continue;
                    int length = i - start;
                    if (length >= 24 + Prefix.Length && length <= 8192 && buffer[start+24] == ' ') {
                        Marker = Milestone(Encoding.UTF8.GetString(buffer, start, length), key.BornUtc, now);
                        if (Marker != null) return true;
                    }
                    start = i + 1;
                }
                offset += start == 0 && (count == Block || offset + count == MaxBytes) ? count : start;
            }
        } catch (IOException) { file = null; offset = 0; }
          catch (UnauthorizedAccessException) { file = null; offset = 0; }
        return false;
    }
}

// The Windows client assigns Ctrl+Q to Quit. Closing the last window may
// instead hide it. Never focus a window or deliver a shortcut in the background.
public sealed class QuitFocus {
    public readonly IntPtr Window, Focus;
    public readonly uint InputTime;
    public QuitFocus(IntPtr window, IntPtr focus, uint inputTime) {
        Window = window; Focus = focus; InputTime = inputTime;
    }
    public bool Matches(QuitFocus other) {
        return other != null && Window == other.Window && Focus == other.Focus && InputTime == other.InputTime;
    }
}

internal static class ForegroundQuit {
    [StructLayout(LayoutKind.Sequential)]
    struct GuiInfo {
        public uint Size, Flags;
        public IntPtr Active, Focus, Capture, Menu, MoveSize, Caret;
        public int Left, Top, Right, Bottom;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct LastInput { public uint Size, Time; }
    // INPUT's union has the size/alignment of MOUSEINPUT on both x86 and x64.
    [StructLayout(LayoutKind.Sequential)]
    struct Mouse { public int X, Y; public uint Data, Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)]
    struct Key { public ushort Code, Scan; public uint Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Explicit)]
    struct Data {
        [FieldOffset(0)] public Key Key;
        [FieldOffset(0)] public Mouse Mouse;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Input {
        public uint Type;
        public Data Data;
        public Input(ushort code, bool up) {
            Type = 1;
            Data = new Data { Key = new Key { Code = code, Flags = up ? 2u : 0u } };
        }
    }
    static readonly Input[] Quit = {
        new Input(0x11, false), new Input(0x51, false), new Input(0x51, true), new Input(0x11, true)
    };
    // Mouse buttons, Shift/Ctrl/Alt, Q and the two Windows keys.
    static readonly int[] BlockingKeys = { 1, 2, 4, 5, 6, 0x10, 0x11, 0x12, 0x51, 0x5B, 0x5C };
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint pid);
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GuiInfo info);
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput input);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr w);
    [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr w);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr w, uint flags);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder text, int max);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern uint SendInput(uint count, Input[] inputs, int size);

    public static QuitFocus Capture(int pid, IntPtr window) {
        if (window == IntPtr.Zero || window != GetForegroundWindow()) return null;
        uint owner;
        var gui = new GuiInfo { Size = (uint)Marshal.SizeOf(typeof(GuiInfo)) };
        var name = new StringBuilder(64);
        if (GetWindowThreadProcessId(window, out owner) == 0 || owner != pid ||
            IsIconic(window) || !IsWindowEnabled(window) || IsHungAppWindow(window) ||
            GetClassName(window, name, name.Capacity) == 0 || name.ToString() != "Chrome_WidgetWin_1" ||
            !GetGUIThreadInfo(0, ref gui) || gui.Active != window || (gui.Flags & ~1u) != 0 ||
            gui.Menu != IntPtr.Zero || gui.Capture != IntPtr.Zero || gui.MoveSize != IntPtr.Zero ||
            gui.Focus == IntPtr.Zero || GetAncestor(gui.Focus, 2) != window ||
            GetWindowThreadProcessId(gui.Focus, out owner) == 0 || owner != pid) return null;
        // Sample only while this exact client owns focus. Never use desktop
        // activity to infer session state, and never read text or record keys.
        var last = new LastInput { Size = (uint)Marshal.SizeOf(typeof(LastInput)) };
        if (!GetLastInputInfo(ref last)) return null;
        foreach (int vk in BlockingKeys) if (GetAsyncKeyState(vk) < 0) return null;
        return GetForegroundWindow() == window ? new QuitFocus(window, gui.Focus, last.Time) : null;
    }

    public static string Request(int pid, QuitFocus target) {
        if (target == null || !target.Matches(Capture(pid, target.Window))) return "focus-changed";
        // SendInput has no HWND parameter. Minimize the race with a last
        // foreground check and a single batch. Never replay a partial batch.
        int size = Marshal.SizeOf(typeof(Input));
        if (GetForegroundWindow() != target.Window) return "focus-changed";
        uint sent = SendInput((uint)Quit.Length, Quit, size);
        return sent == Quit.Length ? "sent" : sent == 0 ? "rejected" : "partial";
    }
}

public sealed class StoreAppInfo {
    public string PackageFamily;
    public string AppId;
    public string ExePath;
    public string ExeName;
    public string Version;
    public string[] Profiles;
}

public enum TakeoverActionKind {
    None = 0,
    Attach = 1,
    Takeover = 2,
    OpenStore = 3
}

public sealed class PolicyDecision {
    public TakeoverActionKind Action;
    public string Category; // wait | skip | degraded | attach | takeover | open
    public string Reason;
    public ClientInstance Target;
    public int Port;
    public bool IsLoginConflict;

    public static PolicyDecision Wait(string reason) {
        return new PolicyDecision { Action = TakeoverActionKind.None, Category = "wait", Reason = reason };
    }
    public static PolicyDecision Skip(string reason) {
        return new PolicyDecision { Action = TakeoverActionKind.None, Category = "skip", Reason = reason };
    }
    public static PolicyDecision Degraded(string reason) {
        return new PolicyDecision { Action = TakeoverActionKind.None, Category = "degraded", Reason = reason };
    }
    public static PolicyDecision Attach(ClientInstance target, int port, string reason) {
        return new PolicyDecision { Action = TakeoverActionKind.Attach, Category = "attach", Reason = reason, Target = target, Port = port };
    }
    public static PolicyDecision Takeover(ClientInstance target, bool isLoginConflict, string reason) {
        return new PolicyDecision { Action = TakeoverActionKind.Takeover, Category = "takeover", Reason = reason, Target = target, IsLoginConflict = isLoginConflict };
    }
    public static PolicyDecision OpenStore(string reason) {
        return new PolicyDecision { Action = TakeoverActionKind.OpenStore, Category = "open", Reason = reason };
    }
}

public sealed class ProbeSnapshot {
    public bool RequireQuit;
    public bool DesktopReady;
    public bool ProbeOk;
    public bool Enabled;
    public bool Paused;
    public bool WatchNew;
    public bool LoginEnabled;
    public bool ResolveLogin;
    public bool LoginPending;
    public bool ReopenArmed;
    public bool ExecutorBusy;
    public bool NodeAttached;
    public bool NodeMounted;
    public InstanceKey AttachedInstance;
    public List<ClientInstance> Instances;
    public int VerifiedCdpPort;
    public string SessionState;
    public bool IsAtLogin;
    public DateTime UtcNow;
    public long MonoNowMs;
}

public sealed class SupervisorState {
    public DateTime WatchAfterUtc;
    public DateTime LoginStartUtc;
    // A sign-in may start Codex once. Seeing any real client spends that
    // opportunity, even if it exits before the next probe.
    public bool SignInHandled;
    public long StartedMonoMs;
    public long LastTickMonoMs;
    public DateTime LastTickWallUtc;
    public bool HasTicked;
    public long WakeGraceUntilMonoMs;
    public long PostLaunchGraceUntilMonoMs;
    public long LastAttemptMonoMs;
    public long LastFailureMonoMs;
    public int ConsecutiveFailures;
    public bool RestartUnconfirmed;
    public InstanceKey PlainTrackedKey;
    public int PlainConfirmStreak;
    public InstanceKey AttemptedInstanceKey;
    public int InstanceAttempts;
    public InstanceKey PausedInstance;
    public InstanceKey AwaitingHide;
    public QuitFocus LastFocus;
    public long FocusSinceMs;
    public bool ReopenClientSeen;
    public readonly List<long> RestartHistoryMonoMs = new List<long>();
}

public static class CommandLineClassifier {
    public const string PtFlags = "--remote-debugging-port=0 --remote-debugging-address=127.0.0.1";
    static readonly Regex UpdateRe = new Regex(
        @"^--codex-update-attempt=[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);
    static readonly Regex EnhancedUpdateRe = new Regex(
        @"^" + Regex.Escape(PtFlags) + @"\s+--codex-update-attempt=[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);
    static readonly Regex ChildTypeRe = new Regex(@"(?:^|\s)--type(?:=|\s|$)", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public static bool IsElectronChild(string commandLine) {
        if (string.IsNullOrEmpty(commandLine)) return false;
        // Strip quoted segments so a path containing "--type=" cannot trigger false positives.
        var unquoted = StripQuotedArguments(commandLine);
        return ChildTypeRe.IsMatch(unquoted);
    }

    static string StripQuotedArguments(string line) {
        var sb = new StringBuilder(line.Length);
        bool inQuotes = false;
        int backslashes = 0;
        for (int i = 0; i < line.Length; i++) {
            char c = line[i];
            if (c == '"' && (backslashes % 2 == 0)) {
                inQuotes = !inQuotes;
                sb.Append(' ');
            } else if (!inQuotes) {
                sb.Append(c);
            }
            backslashes = (c == '\\') ? (backslashes + 1) : 0;
        }
        return sb.ToString();
    }

    public static bool IsStoreCodexExecutable(string exePath) {
        if (string.IsNullOrEmpty(exePath)) return false;
        try {
            string file = Path.GetFileName(exePath);
            if (!file.Equals("ChatGPT.exe", StringComparison.OrdinalIgnoreCase) &&
                !file.Equals("Codex.exe", StringComparison.OrdinalIgnoreCase)) return false;
            string appDir = Path.GetDirectoryName(exePath);
            if (string.IsNullOrEmpty(appDir) ||
                !Path.GetFileName(appDir).Equals("app", StringComparison.OrdinalIgnoreCase)) return false;
            string pkgDir = Path.GetDirectoryName(appDir);
            if (string.IsNullOrEmpty(pkgDir)) return false;
            string pkgName = Path.GetFileName(pkgDir);
            return pkgName.StartsWith("OpenAI.Codex_", StringComparison.OrdinalIgnoreCase)
                && pkgName.EndsWith("__2p2nqsd0c76g0", StringComparison.OrdinalIgnoreCase);
        } catch (Exception) {
            return false;
        }
    }

    public static string ExtractTail(string commandLine, string exePath) {
        if (string.IsNullOrEmpty(commandLine)) return null;
        string trimmed = commandLine.TrimStart();
        if (trimmed.Length == 0) return null;
        string argv0;
        int restIdx;
        if (trimmed[0] == '"') {
            int close = trimmed.IndexOf('"', 1);
            if (close < 0) return null;
            argv0 = trimmed.Substring(1, close - 1);
            restIdx = close + 1;
        } else {
            // Unquoted WindowsApps paths contain spaces ("C:\Program Files\WindowsApps\...").
            if (!string.IsNullOrEmpty(exePath) &&
                trimmed.StartsWith(exePath, StringComparison.OrdinalIgnoreCase) &&
                (trimmed.Length == exePath.Length || char.IsWhiteSpace(trimmed[exePath.Length]))) {
                return trimmed.Substring(exePath.Length).Trim();
            }
            int sp = trimmed.IndexOfAny(new char[] { ' ', '\t' });
            if (sp < 0) { argv0 = trimmed; restIdx = trimmed.Length; }
            else { argv0 = trimmed.Substring(0, sp); restIdx = sp; }
        }
        if (!string.IsNullOrEmpty(exePath)) {
            bool exact = argv0.Equals(exePath, StringComparison.OrdinalIgnoreCase);
            bool sameFamily = IsStoreCodexExecutable(argv0) && IsStoreCodexExecutable(exePath);
            if (!exact && !sameFamily) return null;
        }
        if (restIdx < trimmed.Length && !char.IsWhiteSpace(trimmed[restIdx])) return null;
        return restIdx < trimmed.Length ? trimmed.Substring(restIdx).Trim() : "";
    }

    public static ClientKind Classify(string exePath, string commandLine, out string mode) {
        mode = "ignore";
        if (string.IsNullOrEmpty(commandLine)) return ClientKind.Ignore;
        string tail = ExtractTail(commandLine, exePath);
        if (tail == null) return ClientKind.Ignore;
        if (IsElectronChild(tail)) return ClientKind.Ignore;
        if (tail.Length == 0) { mode = "no-args"; return ClientKind.Plain; }
        if (tail.Equals(PtFlags, StringComparison.Ordinal)) { mode = "managed"; return ClientKind.Enhanced; }
        if (UpdateRe.IsMatch(tail)) { mode = "store-update"; return ClientKind.Plain; }
        if (EnhancedUpdateRe.IsMatch(tail)) { mode = "enhanced-update"; return ClientKind.Enhanced; }
        // A click can carry a navigation target. Keep the window and never log the tag.
        if (Regex.IsMatch(tail, @"\Atype=click&tag=[0-9]{1,20}\z")) mode = "click-activation";
        else if (Regex.IsMatch(tail, @"(?:^|\s)--user-data-dir(?:=|\s)", RegexOptions.IgnoreCase)) mode = "custom-profile";
        else if (Regex.IsMatch(tail, @"(?:^|\s)--remote-debugging-", RegexOptions.IgnoreCase)) mode = "other-debug";
        else if (Regex.IsMatch(tail, @"(?:^|\s)--codex-update-attempt", RegexOptions.IgnoreCase)) mode = "other-update";
        else if (tail.IndexOf("://", StringComparison.Ordinal) >= 0) mode = "protocol";
        else mode = "unknown-arguments";
        return ClientKind.Other;
    }
}

public static class TakeoverPolicy {
    public const long WakeGapThresholdMs = 90000;
    public const long WakeGraceMs = 30000;
    public const long PostLaunchGraceMs = 12000;
    public const long RestartWindowMs = 3600000; // 1 hour
    public const int MaxRestartsPerWindow = 6;
    public const int MaxAttemptsPerInstance = 3;
    public const int PlainConfirmRequired = 2;
    public const int FocusSettleMs = 400;

    // The first window can appear before its input control is ready. Only
    // accelerate that brief transition, never a busy session or a retry.
    public static int ForegroundProbeMs(string reason, long stableMs) {
        if (reason == "quit-focus") return 125;
        if (reason == "quit-settle" || reason == "confirming-plain")
            return (int)Math.Max(60, FocusSettleMs - Math.Max(0, stableMs));
        return 500;
    }
    // Never deliver a shortcut to a client long after it started. After the
    // startup window the tray offers a user-initiated reopen on actual exit.
    // Allow time for a slow initial window, a 12s quit and one 15s backoff.
    public static bool CanRequestQuit(ClientInstance inst, DateTime now) {
        return inst.Kind == ClientKind.Plain && inst.Mode == "no-args" &&
            now >= inst.Key.BornUtc && (now - inst.Key.BornUtc).TotalSeconds <= 45;
    }

    public static void RecordUnfinished(SupervisorState st, InstanceKey key, TakeoverResult res, long now) {
        // A still-visible app may have rejected Quit or opened a confirmation.
        // Do not keep sending shortcuts into the same visible window.
        if (res.Outcome == "quit-unconfirmed" || res.Outcome == "quit-partial")
            st.AwaitingHide = key;
        if (res.CountAsFailure) {
            st.ConsecutiveFailures++;
            st.LastFailureMonoMs = now;
            st.RestartUnconfirmed = false;
        }
    }
    public const long BackoffCapMs = 1800000; // 30 minutes

    public static bool IsWakeGap(long monoGapMs, long wallGapMs, long thresholdMs) {
        return monoGapMs > thresholdMs || Math.Abs(wallGapMs) > thresholdMs;
    }

    public static long BackoffDelayMs(int consecutiveFailures) {
        if (consecutiveFailures <= 0) return 0;
        // 15s -> 45s -> 120s -> 240s -> ... capped at 30min.
        if (consecutiveFailures == 1) return 15000;
        if (consecutiveFailures == 2) return 45000;
        int shift = Math.Min(consecutiveFailures - 3, 10);
        long delay = 120000L << shift;
        return delay > BackoffCapMs ? BackoffCapMs : delay;
    }

    public static int RestartsInWindow(List<long> historyMonoMs, long nowMonoMs) {
        int count = 0;
        for (int i = 0; i < historyMonoMs.Count; i++) {
            long age = nowMonoMs - historyMonoMs[i];
            if (age >= 0 && age < RestartWindowMs) count++;
        }
        return count;
    }

    public static void RecordRestart(List<long> historyMonoMs, long nowMonoMs) {
        for (int i = historyMonoMs.Count - 1; i >= 0; i--) {
            long age = nowMonoMs - historyMonoMs[i];
            if (age < 0 || age >= RestartWindowMs) historyMonoMs.RemoveAt(i);
        }
        historyMonoMs.Add(nowMonoMs);
    }

    public static bool IsFreshLogin(DateTime bornUtc, DateTime trayBornUtc, DateTime nowUtc) {
        return bornUtc >= trayBornUtc.AddSeconds(-25)
            && bornUtc <= trayBornUtc.AddSeconds(2)
            && nowUtc >= bornUtc
            && nowUtc >= trayBornUtc
            && (nowUtc - bornUtc).TotalSeconds <= 30
            && (nowUtc - trayBornUtc).TotalSeconds <= 15;
    }

    public static bool IsResident(ProbeSnapshot snap) {
        if (!snap.ProbeOk || !snap.NodeAttached || !snap.NodeMounted || snap.AttachedInstance == null ||
            snap.Instances == null || snap.Instances.Count != 1) return false;
        ClientInstance app = snap.Instances[0];
        return app.Kind == ClientKind.Enhanced && snap.AttachedInstance.Equals(app.Key) && !app.HasVisibleWindow;
    }

    // Ordinary clients observed during sign-in belong to the user. This
    // includes a native activation that wins between the last check and the
    // Store call. Never reinterpret that same launch as a fresh cold start.
    public static void PreserveSignInClients(SupervisorState st, DateTime observed) {
        st.SignInHandled = true;
        if (observed > st.WatchAfterUtc) st.WatchAfterUtc = observed;
    }

    // Pure state-machine decision function (no I/O, no Thread.Sleep).
    public static PolicyDecision Decide(ProbeSnapshot snap, SupervisorState st) {
        if (st.HasTicked) {
            long monoGap = snap.MonoNowMs - st.LastTickMonoMs;
            long wallGap = (long)(snap.UtcNow - st.LastTickWallUtc).TotalMilliseconds;
            if (IsWakeGap(monoGap, wallGap, WakeGapThresholdMs)) {
                st.WakeGraceUntilMonoMs = snap.MonoNowMs + WakeGraceMs;
            }
        }
        st.HasTicked = true;
        st.LastTickMonoMs = snap.MonoNowMs;
        st.LastTickWallUtc = snap.UtcNow;

        var instances = snap.Instances ?? new List<ClientInstance>();
        if (snap.ProbeOk && instances.Count > 0) {
            st.SignInHandled = true;
            if (snap.LoginPending && snap.LoginEnabled && !snap.ResolveLogin)
                PreserveSignInClients(st, snap.UtcNow);
        }

        if (!snap.ProbeOk || instances.Count != 1 || instances[0].Kind != ClientKind.Plain ||
            !instances[0].HasVisibleWindow || !snap.RequireQuit || !snap.DesktopReady ||
            instances[0].QuitTarget == null || snap.Paused || snap.ReopenArmed ||
            snap.SessionState != "quiet" || !string.IsNullOrEmpty(instances[0].WindowBlock)) {
            st.LastFocus = null;
        } else if (!object.Equals(instances[0].Key, st.PlainTrackedKey) || !instances[0].QuitTarget.Matches(st.LastFocus)) {
            st.LastFocus = instances[0].QuitTarget;
            st.FocusSinceMs = snap.MonoNowMs;
        }
        if (snap.ProbeOk) {
            // Confirm healthy enhanced attachment -> clear unconfirmed failure debt.
            if (instances.Count == 1 && instances[0].Kind == ClientKind.Enhanced &&
                snap.NodeAttached && snap.NodeMounted &&
                snap.AttachedInstance != null && snap.AttachedInstance.Equals(instances[0].Key)) {
                st.RestartUnconfirmed = false;
                st.ConsecutiveFailures = 0;
            }

            // Expire per-instance skip and retry counters as soon as that instance exits or changes.
            if (st.PausedInstance != null && !ContainsKey(instances, st.PausedInstance)) {
                st.PausedInstance = null;
            }
            if (st.AwaitingHide != null && (!ContainsKey(instances, st.AwaitingHide) ||
                (instances.Count == 1 && !instances[0].HasVisibleWindow))) st.AwaitingHide = null;
            if (st.AttemptedInstanceKey != null && !ContainsKey(instances, st.AttemptedInstanceKey)) {
                st.AttemptedInstanceKey = null;
                st.InstanceAttempts = 0;
            }

            if (instances.Count == 1 && instances[0].Kind == ClientKind.Plain) {
                if (st.PlainTrackedKey == null || !st.PlainTrackedKey.Equals(instances[0].Key)) {
                    st.PlainTrackedKey = instances[0].Key;
                    st.PlainConfirmStreak = 1;
                } else if (!snap.ExecutorBusy) {
                    st.PlainConfirmStreak = Math.Min(100, st.PlainConfirmStreak + 1);
                }
            } else {
                st.PlainTrackedKey = null;
                st.PlainConfirmStreak = 0;
            }
        }

        if (!snap.Enabled) return PolicyDecision.Skip("disabled");
        if (snap.Paused) return PolicyDecision.Skip("paused");
        if (snap.ExecutorBusy) return PolicyDecision.Wait("takeover-in-progress");
        if (!snap.ProbeOk) return PolicyDecision.Skip("probe-unknown");
        if (instances.Count > 1) return PolicyDecision.Skip("multiple-clients");

        if (instances.Count == 0) {
            if (snap.ReopenArmed && st.ReopenClientSeen) {
                return PolicyDecision.OpenStore("reopen-after-exit");
            }
            if (snap.LoginPending && snap.LoginEnabled && !st.SignInHandled) {
                st.SignInHandled = true;
                return PolicyDecision.OpenStore("login-launch");
            }
            return PolicyDecision.Wait("app-not-running");
        }

        ClientInstance inst = instances[0];
        if (snap.ReopenArmed) {
            st.ReopenClientSeen = true;
            return PolicyDecision.Wait("waiting-manual-exit");
        }

        if (inst.Kind == ClientKind.Other) {
            return PolicyDecision.Skip(inst.Mode == "click-activation" ? "click-activation" : "unrecognized-launch");
        }

        if (inst.Kind == ClientKind.Enhanced) {
            if (snap.NodeAttached && snap.AttachedInstance != null && snap.AttachedInstance.Equals(inst.Key)) {
                if (IsResident(snap)) return PolicyDecision.Wait("resident");
                return PolicyDecision.Wait(snap.NodeMounted ? "already-attached" : "waiting-for-sidebar");
            }
            if (snap.VerifiedCdpPort > 0) {
                return PolicyDecision.Attach(inst, snap.VerifiedCdpPort, "attach-enhanced");
            }
            return PolicyDecision.Wait("waiting-cdp-port");
        }

        // Plain instance.
        if (st.PausedInstance != null && st.PausedInstance.Equals(inst.Key)) {
            return PolicyDecision.Wait("paused-for-instance");
        }

        bool loginConflict = snap.LoginPending && snap.LoginEnabled
            && IsFreshLogin(inst.Key.BornUtc, st.LoginStartUtc, snap.UtcNow)
            && snap.IsAtLogin;
        // A sign-in conflict can also satisfy the cold-start timestamp. Never
        // let the reconnect preference authorize this instance on a later tick.
        if (snap.LoginPending && snap.LoginEnabled && !snap.ResolveLogin) {
            st.PausedInstance = inst.Key;
            return PolicyDecision.Wait("sign-in-existing");
        }
        bool coldWatch = snap.WatchNew && inst.Key.BornUtc > st.WatchAfterUtc;

        if (!loginConflict && !coldWatch) {
            return PolicyDecision.Skip(snap.WatchNew ? "existing-instance" : "watch-disabled");
        }
        if (inst.Key.Equals(st.AwaitingHide)) return PolicyDecision.Wait("quit-unconfirmed");
        if (!loginConflict && snap.RequireQuit && !CanRequestQuit(inst, snap.UtcNow))
            return PolicyDecision.Wait("quit-manual");

        if (snap.MonoNowMs < st.WakeGraceUntilMonoMs) {
            return PolicyDecision.Wait("wake-grace");
        }
        if (snap.MonoNowMs < st.PostLaunchGraceUntilMonoMs) {
            return PolicyDecision.Wait("post-launch-grace");
        }
        if (RestartsInWindow(st.RestartHistoryMonoMs, snap.MonoNowMs) >= MaxRestartsPerWindow) {
            return PolicyDecision.Degraded("restart-budget-exhausted");
        }
        if (st.AttemptedInstanceKey != null && st.AttemptedInstanceKey.Equals(inst.Key) &&
            st.InstanceAttempts >= MaxAttemptsPerInstance) {
            return PolicyDecision.Skip("instance-retry-limit");
        }

        int effectiveFailures = st.ConsecutiveFailures + (st.RestartUnconfirmed ? 1 : 0);
        if (effectiveFailures > 0) {
            long anchor = Math.Max(st.LastAttemptMonoMs, st.LastFailureMonoMs);
            long delay = BackoffDelayMs(effectiveFailures);
            if (anchor > 0 && (snap.MonoNowMs - anchor) < delay) {
                return PolicyDecision.Wait("backoff");
            }
        }

        if (!loginConflict) {
            if (!inst.HasVisibleWindow) return PolicyDecision.Wait("window-pending");
            if (st.PlainConfirmStreak < PlainConfirmRequired) return PolicyDecision.Wait("confirming-plain");
        }

        if (!string.IsNullOrEmpty(inst.WindowBlock)) {
            return PolicyDecision.Wait(inst.WindowBlock);
        }

        if (snap.SessionState == "active-turn" || snap.SessionState == "active-recent") {
            return PolicyDecision.Wait("session-busy");
        }
        if (snap.SessionState != "quiet") {
            return PolicyDecision.Skip("sessions-" + (string.IsNullOrEmpty(snap.SessionState) ? "unavailable" : snap.SessionState));
        }

        if (!loginConflict && snap.RequireQuit) {
            if (!snap.DesktopReady) return PolicyDecision.Wait("waiting-desktop-ui");
            if (st.LastFocus == null) return PolicyDecision.Wait("quit-focus");
            if (snap.MonoNowMs - st.FocusSinceMs < FocusSettleMs) return PolicyDecision.Wait("quit-settle");
        }
        return PolicyDecision.Takeover(inst, loginConflict, loginConflict ? "login-conflict" : "cold-takeover");
    }

    static bool ContainsKey(List<ClientInstance> list, InstanceKey key) {
        for (int i = 0; i < list.Count; i++) {
            if (list[i].Key != null && list[i].Key.Equals(key)) return true;
        }
        return false;
    }
}

public interface IHeldProcess : IDisposable {
    int Pid { get; }
    long BirthFileTime { get; }
    string ExePath { get; }
    bool IsAlive();
    bool WaitForExit(int timeoutMs);
    bool VerifyStillMatches(int expectedSessionId);
    bool RequestClose(IntPtr hwnd);
    bool TerminateVerified();
}

public sealed class VerifiedEndpoint {
    public readonly InstanceKey Owner;
    public readonly int Port;
    public readonly string BrowserPath;

    public VerifiedEndpoint(InstanceKey owner, int port, string browserPath) {
        Owner = owner;
        Port = port;
        BrowserPath = browserPath;
    }
}

public interface ISupervisorHost {
    long MonoNowMs();
    DateTime UtcNow();
    int CurrentSessionId();
    StoreAppInfo ResolveStoreApp();
    string ResolveNodeRuntime(StoreAppInfo app);
    bool TryEnumerateInstances(StoreAppInfo app, out List<ClientInstance> instances);
    VerifiedEndpoint FindVerifiedCdpPort(StoreAppInfo app, InstanceKey owner, out string portStatus);
    string InspectSessionActivity();
    bool IsAtLogin(long bornUtcTicks);
    bool HasAnyVisibleAppWindow(int pid);
    IntPtr FindMainAppWindow(int pid);
    string WindowBlockReason(int pid, IntPtr allowed);
    string RequestQuit(ClientInstance target);
    IHeldProcess OpenVerifiedProcess(InstanceKey key, StoreAppInfo app, bool forTerminate);
    uint ActivateStoreApp(StoreAppInfo app);
    Process StartNodeRenderer(string nodeExe, VerifiedEndpoint endpoint, string runId);
    bool IsEnabled();
    bool IsPaused();
    bool IsWatchEnabled();
    bool IsColdForceEnabled();
    bool IsLoginConflictEnabled();
    void Sleep(int ms);
    void Trace(string runId, string src, string message);
    void ReportStatus(string launcherStatus);
    void WriteAttachedPid(int pid);
    void ClearAttachedPid();
}

public static class Win32Native {
    public const string CodexFamily = "OpenAI.Codex_2p2nqsd0c76g0";
    public const string CodexAppId = "OpenAI.Codex_2p2nqsd0c76g0!App";

    const uint TH32CS_SNAPPROCESS = 0x00000002;
    const uint PROCESS_TERMINATE = 0x0001;
    const uint PROCESS_VM_READ = 0x0010;
    const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
    const uint PROCESS_SYNCHRONIZE = 0x00100000;
    const uint WAIT_OBJECT_0 = 0x00000000;
    const uint WM_CLOSE = 0x0010;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct PROCESSENTRY32W {
        public uint dwSize;
        public uint cntUsage;
        public uint th32ProcessID;
        public IntPtr th32DefaultHeapID;
        public uint th32ModuleID;
        public uint cntThreads;
        public uint th32ParentProcessID;
        public int pcPriClassBase;
        public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string szExeFile;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct PROCESS_BASIC_INFORMATION {
        public IntPtr ExitStatus;
        public IntPtr PebBaseAddress;
        public IntPtr AffinityMask;
        public IntPtr BasePriority;
        public IntPtr UniqueProcessId;
        public IntPtr InheritedFromUniqueProcessId;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct FILETIME {
        public uint dwLowDateTime;
        public uint dwHighDateTime;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool Process32FirstW(IntPtr snapshot, ref PROCESSENTRY32W entry);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool Process32NextW(IntPtr snapshot, ref PROCESSENTRY32W entry);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetProcessTimes(IntPtr handle, out FILETIME creation, out FILETIME exit, out FILETIME kernel, out FILETIME user);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool QueryFullProcessImageNameW(IntPtr handle, uint flags, StringBuilder path, ref uint size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool ProcessIdToSessionId(uint pid, out uint sessionId);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool TerminateProcess(IntPtr handle, uint exitCode);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool ReadProcessMemory(IntPtr handle, IntPtr baseAddress, byte[] buffer, int size, out IntPtr bytesRead);
    [DllImport("ntdll.dll")]
    static extern int NtQueryInformationProcess(IntPtr handle, int infoClass, ref PROCESS_BASIC_INFORMATION pbi, int size, out int returnLength);
    [DllImport("ntdll.dll", EntryPoint = "NtQueryInformationProcess")]
    static extern int NtQueryInformationProcessPtr(IntPtr handle, int infoClass, out IntPtr val, int size, out int returnLength);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern int GetPackagesByPackageFamily(string family, ref uint count, IntPtr[] fullNames, ref uint bufferLength, char[] buffer);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern int GetPackagePathByFullName(string fullName, ref uint pathLength, StringBuilder path);
    [DllImport("iphlpapi.dll", SetLastError = true)]
    static extern uint GetExtendedTcpTable(byte[] table, ref uint size, bool order, uint family, int tableClass, uint reserved);
    [DllImport("user32.dll", SetLastError = true)]
    static extern bool PostMessageW(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);

    public static StoreAppInfo ResolveStoreApp() {
        uint count = 0, bufLen = 0;
        int rc = GetPackagesByPackageFamily(CodexFamily, ref count, null, ref bufLen, null);
        if (count == 0 || (rc != 0 && rc != 122)) return null;
        var names = new IntPtr[count];
        var buf = new char[bufLen];
        rc = GetPackagesByPackageFamily(CodexFamily, ref count, names, ref bufLen, buf);
        if (rc != 0 || count == 0) return null;

        StoreAppInfo best = null;
        Version bestVer = null;
        for (uint i = 0; i < count; i++) {
            string fullName = Marshal.PtrToStringUni(names[i]);
            if (string.IsNullOrEmpty(fullName)) continue;
            uint pathLen = 0;
            GetPackagePathByFullName(fullName, ref pathLen, null);
            if (pathLen == 0) continue;
            var pathSb = new StringBuilder((int)pathLen);
            if (GetPackagePathByFullName(fullName, ref pathLen, pathSb) != 0) continue;
            string root = pathSb.ToString();
            string manifestPath = Path.Combine(root, "AppxManifest.xml");
            if (!File.Exists(manifestPath)) continue;
            try {
                var doc = new XmlDocument();
                doc.XmlResolver = null;
                doc.Load(manifestPath);
                string versionText = "";
                var identities = doc.GetElementsByTagName("Identity");
                if (identities.Count > 0 && identities[0].Attributes["Version"] != null) {
                    versionText = identities[0].Attributes["Version"].Value;
                }
                string relExe = null;
                var apps = doc.GetElementsByTagName("Application");
                for (int a = 0; a < apps.Count; a++) {
                    var attrs = apps[a].Attributes;
                    if (attrs != null && attrs["Id"] != null && attrs["Id"].Value == "App" && attrs["Executable"] != null) {
                        relExe = attrs["Executable"].Value;
                        break;
                    }
                }
                if (string.IsNullOrEmpty(relExe)) continue;
                string exe = Path.Combine(root, relExe);
                if (!File.Exists(exe)) continue;

                Version parsedVer;
                if (!Version.TryParse(versionText, out parsedVer)) parsedVer = new Version(0, 0);
                if (best == null || parsedVer > bestVer) {
                    bestVer = parsedVer;
                    string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                    string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
                    best = new StoreAppInfo {
                        PackageFamily = CodexFamily,
                        AppId = CodexAppId,
                        ExePath = exe,
                        ExeName = Path.GetFileNameWithoutExtension(exe),
                        Version = versionText,
                        Profiles = new string[] {
                            Path.Combine(localAppData, @"Packages\" + CodexFamily + @"\LocalCache\Roaming\Codex"),
                            Path.Combine(appData, "Codex")
                        }
                    };
                }
            } catch (Exception) { }
        }
        return best;
    }

    static long ReadBirthFileTime(IntPtr handle) {
        FILETIME creation, exit, kernel, user;
        if (!GetProcessTimes(handle, out creation, out exit, out kernel, out user)) return 0;
        return (long)(((ulong)creation.dwHighDateTime << 32) | creation.dwLowDateTime);
    }

    static string ReadImagePath(IntPtr handle) {
        var sb = new StringBuilder(1024);
        uint len = (uint)sb.Capacity;
        if (!QueryFullProcessImageNameW(handle, 0, sb, ref len)) return null;
        return sb.ToString(0, (int)len);
    }

    static bool IsHandleAlive(IntPtr handle) {
        return WaitForSingleObject(handle, 0) != WAIT_OBJECT_0;
    }

    static string ReadCommandLine(IntPtr handle) {
        IntPtr wow64Peb;
        int ret;
        if (IntPtr.Size == 8 && NtQueryInformationProcessPtr(handle, 26, out wow64Peb, IntPtr.Size, out ret) >= 0 && wow64Peb != IntPtr.Zero) {
            return ReadCommandLine32(handle, wow64Peb.ToInt64());
        }
        PROCESS_BASIC_INFORMATION pbi = new PROCESS_BASIC_INFORMATION();
        if (NtQueryInformationProcess(handle, 0, ref pbi, Marshal.SizeOf(typeof(PROCESS_BASIC_INFORMATION)), out ret) < 0 ||
            pbi.PebBaseAddress == IntPtr.Zero) {
            return null;
        }
        if (IntPtr.Size == 8) return ReadCommandLine64(handle, pbi.PebBaseAddress.ToInt64());
        return ReadCommandLine32(handle, pbi.PebBaseAddress.ToInt64());
    }

    static string ReadCommandLine64(IntPtr handle, long pebAddr) {
        byte[] ptrBuf = new byte[8];
        IntPtr rd;
        if (!ReadProcessMemory(handle, new IntPtr(pebAddr + 0x20), ptrBuf, 8, out rd) || rd.ToInt64() != 8) return null;
        long procParams = BitConverter.ToInt64(ptrBuf, 0);
        if (procParams == 0) return null;
        byte[] usBuf = new byte[16];
        if (!ReadProcessMemory(handle, new IntPtr(procParams + 0x70), usBuf, 16, out rd) || rd.ToInt64() != 16) return null;
        ushort len = BitConverter.ToUInt16(usBuf, 0);
        ushort maxLen = BitConverter.ToUInt16(usBuf, 2);
        long strPtr = BitConverter.ToInt64(usBuf, 8);
        if (len == 0 || (len % 2) != 0 || len > 65534 || len > maxLen || strPtr == 0) return null;
        byte[] strBuf = new byte[len];
        if (!ReadProcessMemory(handle, new IntPtr(strPtr), strBuf, len, out rd) || rd.ToInt64() != len) return null;
        return Encoding.Unicode.GetString(strBuf);
    }

    static string ReadCommandLine32(IntPtr handle, long pebAddr) {
        byte[] ptrBuf = new byte[4];
        IntPtr rd;
        if (!ReadProcessMemory(handle, new IntPtr(pebAddr + 0x10), ptrBuf, 4, out rd) || rd.ToInt64() != 4) return null;
        uint procParams = BitConverter.ToUInt32(ptrBuf, 0);
        if (procParams == 0) return null;
        byte[] usBuf = new byte[8];
        if (!ReadProcessMemory(handle, new IntPtr((long)procParams + 0x40), usBuf, 8, out rd) || rd.ToInt64() != 8) return null;
        ushort len = BitConverter.ToUInt16(usBuf, 0);
        ushort maxLen = BitConverter.ToUInt16(usBuf, 2);
        uint strPtr = BitConverter.ToUInt32(usBuf, 4);
        if (len == 0 || (len % 2) != 0 || len > 65534 || len > maxLen || strPtr == 0) return null;
        byte[] strBuf = new byte[len];
        if (!ReadProcessMemory(handle, new IntPtr((long)strPtr), strBuf, len, out rd) || rd.ToInt64() != len) return null;
        return Encoding.Unicode.GetString(strBuf);
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int GetPackageFamilyName(IntPtr process, ref uint length, StringBuilder family);

    static bool MatchesStoreImage(IntPtr process, StoreAppInfo app, string image) {
        if (string.IsNullOrEmpty(image)) return false;
        if (app != null && string.Equals(image, app.ExePath, StringComparison.OrdinalIgnoreCase)) return true;
        // During an update the active version may predate the current manifest.
        // A folder name that resembles a Store package is not proof of membership.
        if (!CommandLineClassifier.IsStoreCodexExecutable(image)) return false;
        uint size = 256;
        var family = new StringBuilder((int)size);
        return GetPackageFamilyName(process, ref size, family) == 0 &&
            string.Equals(family.ToString(), CodexFamily, StringComparison.OrdinalIgnoreCase);
    }

    public static bool TryEnumerateCodexInstances(StoreAppInfo app, int currentSessionId, out List<ClientInstance> instances) {
        instances = new List<ClientInstance>();
        IntPtr snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if (snap == IntPtr.Zero || snap == new IntPtr(-1)) return false;
        try {
            var entry = new PROCESSENTRY32W { dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32W)) };
            if (!Process32FirstW(snap, ref entry)) return false;
            do {
                string exeFile = entry.szExeFile ?? "";
                bool nameMatch = exeFile.Equals("ChatGPT.exe", StringComparison.OrdinalIgnoreCase)
                    || exeFile.Equals("Codex.exe", StringComparison.OrdinalIgnoreCase)
                    || (app != null && !string.IsNullOrEmpty(app.ExeName) &&
                        exeFile.Equals(app.ExeName + ".exe", StringComparison.OrdinalIgnoreCase));
                if (!nameMatch) {
                    continue;
                }
                uint pid = entry.th32ProcessID;
                if (pid == 0) continue;
                uint procSession;
                if (!ProcessIdToSessionId(pid, out procSession)) {
                    int err = Marshal.GetLastWin32Error();
                    if (err == 87) continue; // Process already exited.
                    continue;
                }
                if ((int)procSession != currentSessionId) continue;

                IntPtr h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE | PROCESS_VM_READ, false, pid);
                if (h == IntPtr.Zero) {
                    int err = Marshal.GetLastWin32Error();
                    if (err == 87) continue; // Exited between snapshot and OpenProcess.
                    return false; // Fail closed on unexpected access denial for same-session Codex candidate.
                }
                try {
                    if (!IsHandleAlive(h)) continue;
                    string image = ReadImagePath(h);
                    if (string.IsNullOrEmpty(image)) {
                        if (!IsHandleAlive(h)) continue;
                        return false;
                    }
                    if (!MatchesStoreImage(h, app, image)) continue;

                    long birth = ReadBirthFileTime(h);
                    if (birth <= 0) {
                        if (!IsHandleAlive(h)) continue;
                        return false;
                    }
                    string cmd = ReadCommandLine(h);
                    if (string.IsNullOrEmpty(cmd)) {
                        if (!IsHandleAlive(h)) continue;
                        return false; // Fail closed: cannot verify whether child or custom profile.
                    }
                    string mode;
                    ClientKind kind = CommandLineClassifier.Classify(image, cmd, out mode);
                    if (kind == ClientKind.Ignore) continue;

                    IntPtr mainWin = LoginCheck.FindMainAppWindow((int)pid);
                    bool vis = mainWin != IntPtr.Zero || LoginCheck.HasAnyVisibleAppWindow((int)pid);
                    string block = mainWin != IntPtr.Zero ? LoginCheck.BlockReason((int)pid, mainWin) : "";
                    instances.Add(new ClientInstance {
                        Key = new InstanceKey((int)pid, birth),
                        Kind = kind,
                        Mode = mode,
                        ExePath = image,
                        MainWindow = mainWin,
                        HasVisibleWindow = vis,
                        WindowBlock = block
                    });
                } finally {
                    CloseHandle(h);
                }
            } while (Process32NextW(snap, ref entry));
            return true;
        } finally {
            CloseHandle(snap);
        }
    }

    // Query both owner tables. A wildcard row must never satisfy a loopback check,
    // including when a valid IPv4 row appears first.
    static byte[] ListenerTable(uint family) {
        uint size = 0;
        for (int attempt = 0; attempt < 3; attempt++) {
            if (GetExtendedTcpTable(null, ref size, false, family, 3, 0) != 122 ||
                size < 4 || size > 16 * 1024 * 1024) return null;
            byte[] table = new byte[size];
            uint rc = GetExtendedTcpTable(table, ref size, false, family, 3, 0);
            if (rc == 0 && size >= 4 && size <= table.Length) return table;
            if (rc != 122) return null;
        }
        return null;
    }

    internal static bool AcceptListeners(byte[] table, bool v6, int port, int ownerPid) {
        if (table == null || table.Length < 4 || port < 1 || port > 65535 || ownerPid <= 0) return false;
        int count = BitConverter.ToInt32(table, 0), row = v6 ? 56 : 24;
        if (count < 0 || count > (table.Length - 4) / row) return false;
        int matches = 0;
        for (int i = 0; i < count; i++) {
            int start = 4 + i * row;
            int offset = start + (v6 ? 20 : 8);
            if (((table[offset] << 8) | table[offset+1]) != port) continue;
            if (BitConverter.ToInt32(table, start + (v6 ? 48 : 0)) != 2 ||
                BitConverter.ToInt32(table, start + row - 4) != ownerPid || ++matches != 1) return false;
            int addr = start + (v6 ? 0 : 4), last = v6 ? 15 : 3;
            for (int j = 0; j <= last; j++) {
                byte expected = (byte)(j == last ? 1 : !v6 && j == 0 ? 127 : 0);
                if (table[addr+j] != expected) return false;
            }
        }
        // We connect only over IPv4. An optional ::1 on the same port must have the same owner.
        return v6 || matches == 1;
    }

    public static bool IsLoopbackPortOwnedByPid(int port, int ownerPid) {
        return AcceptListeners(ListenerTable(2), false, port, ownerPid) &&
               AcceptListeners(ListenerTable(23), true, port, ownerPid);
    }

    static string ReadBounded(Stream input, int limit) {
        var bytes = new byte[limit + 1];
        int pos = 0, n;
        while ((n = input.Read(bytes, pos, bytes.Length - pos)) > 0) {
            pos += n;
            if (pos > limit) throw new InvalidDataException();
        }
        return new UTF8Encoding(false, true).GetString(bytes, 0, pos);
    }

    internal static bool ReadPortRecord(string path, out int port, out string browserPath) {
        port = 0;
        browserPath = null;
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) return false;
        string text;
        using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
            text = ReadBounded(fs, 512);
        }
        var match = Regex.Match(text, @"\A([1-9][0-9]{0,4})\r?\n(/devtools/browser/[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12})(?:\r?\n)?\z");
        if (!match.Success || !int.TryParse(match.Groups[1].Value, out port) || port > 65535) return false;
        browserPath = match.Groups[2].Value;
        return true;
    }

    internal static bool MatchesEndpoint(string body, int port, string browserPath) {
        if (string.IsNullOrEmpty(body) || body.Length > 16384) return false;
        try {
            var json = new System.Web.Script.Serialization.JavaScriptSerializer { MaxJsonLength = 16384, RecursionLimit = 8 };
            var obj = json.DeserializeObject(body) as Dictionary<string, object>;
            object value;
            string expected = "ws://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture) + browserPath;
            return obj != null && obj.TryGetValue("webSocketDebuggerUrl", out value) &&
                string.Equals(value as string, expected, StringComparison.Ordinal);
        } catch (Exception) { return false; }
    }

    public static VerifiedEndpoint FindVerifiedCdpPort(StoreAppInfo app, InstanceKey owner, out string status) {
        status = "no-port-file";
        if (app == null || app.Profiles == null || owner == null) return null;
        foreach (string suffix in new[] { @"web\Codex\DevToolsActivePort", "DevToolsActivePort" }) {
            foreach (string profile in app.Profiles) {
                string path = Path.Combine(profile, suffix);
                if (!File.Exists(path)) continue;
                try {
                    status = "invalid-record";
                    int port; string wsPath;
                    if (!ReadPortRecord(path, out port, out wsPath)) continue;
                    status = "no-matching-listener";
                    if (!IsLoopbackPortOwnedByPid(port, owner.Pid)) continue;
                    status = "endpoint-unavailable";
                    var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/json/version");
                    req.Method = "GET";
                    req.AllowAutoRedirect = false;
                    req.Proxy = null;
                    req.KeepAlive = false;
                    req.Timeout = req.ReadWriteTimeout = 1500;
                    using (var resp = (HttpWebResponse)req.GetResponse()) {
                        status = "identity-mismatch";
                        if (resp.StatusCode != HttpStatusCode.OK || resp.ContentLength > 16384 ||
                            !MatchesEndpoint(ReadBounded(resp.GetResponseStream(),16384),port,wsPath)) continue;
                        if (!IsLoopbackPortOwnedByPid(port, owner.Pid)) continue;
                        status = "verified";
                        return new VerifiedEndpoint(owner, port, wsPath);
                    }
                } catch (Exception) { }
            }
        }
        return null;
    }

    public static IHeldProcess OpenVerifiedProcess(InstanceKey key, StoreAppInfo app, int currentSessionId, bool forTerminate) {
        if (key == null || key.Pid <= 0 || key.BirthFileTime <= 0) return null;
        uint access = PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE;
        if (forTerminate) access |= PROCESS_TERMINATE;
        IntPtr h = OpenProcess(access, false, (uint)key.Pid);
        if (h == IntPtr.Zero) return null;
        bool keep = false;
        try {
            if (!IsHandleAlive(h)) return null;
            long birth = ReadBirthFileTime(h);
            if (birth != key.BirthFileTime) return null;
            string image = ReadImagePath(h);
            if (!MatchesStoreImage(h, app, image)) return null;
            uint procSession;
            if (!ProcessIdToSessionId((uint)key.Pid, out procSession) || (int)procSession != currentSessionId) return null;
            keep = true;
            return new NativeHeldProcess(h, key.Pid, birth, image);
        } finally {
            if (!keep) CloseHandle(h);
        }
    }

    sealed class NativeHeldProcess : IHeldProcess {
        IntPtr handle;
        readonly int pid;
        readonly long birth;
        readonly string exe;

        public NativeHeldProcess(IntPtr handle, int pid, long birth, string exe) {
            this.handle = handle;
            this.pid = pid;
            this.birth = birth;
            this.exe = exe;
        }

        public int Pid { get { return pid; } }
        public long BirthFileTime { get { return birth; } }
        public string ExePath { get { return exe; } }

        public bool IsAlive() {
            return handle != IntPtr.Zero && IsHandleAlive(handle);
        }

        public bool WaitForExit(int timeoutMs) {
            if (handle == IntPtr.Zero) return true;
            return WaitForSingleObject(handle, (uint)Math.Max(0, timeoutMs)) == WAIT_OBJECT_0;
        }

        public bool VerifyStillMatches(int expectedSessionId) {
            if (!IsAlive()) return false;
            if (ReadBirthFileTime(handle) != birth) return false;
            string currentImage = ReadImagePath(handle);
            if (!string.Equals(currentImage, exe, StringComparison.OrdinalIgnoreCase)) return false;
            uint procSession;
            return ProcessIdToSessionId((uint)pid, out procSession) && (int)procSession == expectedSessionId;
        }

        public bool RequestClose(IntPtr hwnd) {
            if (!IsAlive() || hwnd == IntPtr.Zero) return false;
            uint owner;
            GetWindowThreadProcessId(hwnd, out owner);
            if ((int)owner != pid) return false;
            return PostMessageW(hwnd, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
        }

        public bool TerminateVerified() {
            if (handle == IntPtr.Zero) return false;
            if (!IsAlive()) return true;
            if (!TerminateProcess(handle, 0)) {
                // Another shutdown path may have won the race just before TerminateProcess.
                return WaitForSingleObject(handle, 1000) == WAIT_OBJECT_0;
            }
            return true;
        }

        public void Dispose() {
            if (handle != IntPtr.Zero) {
                CloseHandle(handle);
                handle = IntPtr.Zero;
            }
        }
    }
}

public sealed class NativeSupervisorHost : ISupervisorHost {
    readonly string root;
    readonly Action<string, string, string> traceSink;
    readonly Func<bool> isPausedFn;
    readonly Func<bool> isWatchFn;
    readonly Func<bool> isLoginConflictFn;
    readonly int sessionId;
    string cachedNodeExe;
    string cachedAppExeForNode;

    public NativeSupervisorHost(string root, Action<string, string, string> traceSink,
        Func<bool> isPausedFn, Func<bool> isWatchFn, Func<bool> isLoginConflictFn) {
        this.root = root;
        this.traceSink = traceSink;
        this.isPausedFn = isPausedFn;
        this.isWatchFn = isWatchFn;
        this.isLoginConflictFn = isLoginConflictFn;
        using (var self = Process.GetCurrentProcess()) {
            this.sessionId = self.SessionId;
        }
    }

    public long MonoNowMs() {
        return (long)(Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency);
    }

    public DateTime UtcNow() { return DateTime.UtcNow; }
    public int CurrentSessionId() { return sessionId; }
    public StoreAppInfo ResolveStoreApp() { return Win32Native.ResolveStoreApp(); }

    public string ResolveNodeRuntime(StoreAppInfo app) {
        string appExe = app != null ? app.ExePath : "";
        if (!string.IsNullOrEmpty(cachedNodeExe) && cachedAppExeForNode == appExe && File.Exists(cachedNodeExe)) {
            return cachedNodeExe;
        }
        var candidates = new List<string>();
        if (!string.IsNullOrEmpty(appExe)) {
            string appDir = Path.GetDirectoryName(appExe);
            if (!string.IsNullOrEmpty(appDir)) {
                candidates.Add(Path.Combine(appDir, @"resources\cua_node\bin\node.exe"));
            }
        }
        string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (string seg in pathEnv.Split(';')) {
            string dir = seg.Trim();
            if (dir.Length == 0) continue;
            string p = Path.Combine(dir, "node.exe");
            if (File.Exists(p)) { candidates.Add(p); break; }
        }
        foreach (string candidate in candidates) {
            if (!File.Exists(candidate)) continue;
            if (CheckNodeVersion(candidate)) {
                cachedNodeExe = candidate;
                cachedAppExeForNode = appExe;
                return candidate;
            }
        }
        return null;
    }

    static bool CheckNodeVersion(string nodePath) {
        try {
            var psi = new ProcessStartInfo(nodePath, "--version") {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            using (var p = Process.Start(psi)) {
                if (p == null) return false;
                string output = p.StandardOutput.ReadToEnd().Trim();
                if (!p.WaitForExit(3000) || p.ExitCode != 0) return false;
                var m = Regex.Match(output, @"^v(\d+)\.(\d+)\.\d+$");
                if (!m.Success) return false;
                int major = int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture);
                int minor = int.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture);
                return major > 22 || (major == 22 && minor >= 14);
            }
        } catch (Exception) {
            return false;
        }
    }

    public bool TryEnumerateInstances(StoreAppInfo app, out List<ClientInstance> instances) {
        return Win32Native.TryEnumerateCodexInstances(app, sessionId, out instances);
    }

    public VerifiedEndpoint FindVerifiedCdpPort(StoreAppInfo app, InstanceKey owner, out string portStatus) {
        portStatus = "identity-mismatch";
        if (app == null) return null;
        using (var held = OpenVerifiedProcess(owner, app, false)) {
            if (held == null || !held.VerifyStillMatches(sessionId)) return null;
            var endpoint = Win32Native.FindVerifiedCdpPort(app, owner, out portStatus);
            if (endpoint != null && !held.VerifyStillMatches(sessionId)) {
                portStatus = "identity-mismatch";
                return null;
            }
            return endpoint;
        }
    }

    public string InspectSessionActivity() {
        string codexHome = Environment.GetEnvironmentVariable("CODEX_HOME");
        if (string.IsNullOrEmpty(codexHome)) {
            codexHome = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".codex");
        }
        DateTime now = DateTime.UtcNow;
        // 15s recent cutoff for unclosed/unknown files, 5s cooldown after explicit task_complete/turn_aborted,
        // and 15m protection for an open task_started/pending tool call.
        return LoginCheck.InspectSessionActivity(
            Path.Combine(codexHome, "sessions"),
            now.AddSeconds(-15).Ticks,
            now.AddSeconds(-5).Ticks,
            now.AddMinutes(-15).Ticks);
    }

    public bool IsAtLogin(long bornUtcTicks) { return LoginCheck.AtLogin(bornUtcTicks); }
    public bool HasAnyVisibleAppWindow(int pid) { return LoginCheck.HasAnyVisibleAppWindow(pid); }
    public IntPtr FindMainAppWindow(int pid) { return LoginCheck.FindMainAppWindow(pid); }
    public string WindowBlockReason(int pid, IntPtr allowed) { return LoginCheck.BlockReason(pid, allowed); }
    public string RequestQuit(ClientInstance target) {
        return ForegroundQuit.Request(target.Key.Pid, target.QuitTarget);
    }

    public IHeldProcess OpenVerifiedProcess(InstanceKey key, StoreAppInfo app, bool forTerminate) {
        return Win32Native.OpenVerifiedProcess(key, app, sessionId, forTerminate);
    }

    public uint ActivateStoreApp(StoreAppInfo app) {
        return StoreLaunch.Activate(app.AppId, CommandLineClassifier.PtFlags, false);
    }

    public Process StartNodeRenderer(string nodeExe, VerifiedEndpoint endpoint, string runId) {
        var app = ResolveStoreApp();
        if (app == null || endpoint == null || IsPaused() || !IsEnabled()) return null;
        using (var owner = OpenVerifiedProcess(endpoint.Owner, app, false)) {
            if (owner == null || !Win32Native.IsLoopbackPortOwnedByPid(endpoint.Port, endpoint.Owner.Pid) ||
                !owner.VerifyStillMatches(sessionId)) return null;
            string args = "\"" + Path.Combine(root, "main.mjs") + "\" " +
                endpoint.Port.ToString(CultureInfo.InvariantCulture) + " --managed " + runId + " --tray";
            var start = new ProcessStartInfo(nodeExe, args) {
                WorkingDirectory = root, UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true,
                CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden
            };
            // Only this child receives the identity. No command-line or log copy.
            start.EnvironmentVariables["PT_BROWSER_PATH"] = endpoint.BrowserPath;
            start.EnvironmentVariables["PT_TRAY_PREFS"] = "1";
            start.EnvironmentVariables.Remove("NODE_USE_ENV_PROXY");
            return Process.Start(start);
        }
    }

    public bool IsEnabled() { return File.Exists(Path.Combine(root, "launcher.enabled")); }
    public bool IsPaused() { return isPausedFn(); }
    public bool IsWatchEnabled() { return isWatchFn(); }
    public bool IsColdForceEnabled() { return IsWatchEnabled() && File.Exists(Path.Combine(root, "new-window-force.enabled")); }
    public bool IsLoginConflictEnabled() { return isLoginConflictFn(); }
    public void Sleep(int ms) { Thread.Sleep(ms); }
    public void Trace(string runId, string src, string message) { traceSink(runId, src, message); }

    public void ReportStatus(string launcherStatus) {
        try {
            File.WriteAllText(Path.Combine(root, "launcher.status"), launcherStatus, Encoding.ASCII);
            if (launcherStatus != "idle" && launcherStatus != "starting") {
                File.WriteAllText(Path.Combine(root, "last-launch.status"),
                    DateTime.Now.ToString("O") + " " + launcherStatus, Encoding.ASCII);
            }
        } catch (IOException) { }
    }

    public void WriteAttachedPid(int pid) {
        try {
            File.WriteAllText(Path.Combine(root, "attached.pid"), pid.ToString(CultureInfo.InvariantCulture), Encoding.ASCII);
        } catch (IOException) { }
    }

    public void ClearStalePid(int expectedPid, List<ClientInstance> live) {
        try {
            string path = Path.Combine(root, "attached.pid");
            if (!File.Exists(path)) return;
            int pid;
            if (!int.TryParse(File.ReadAllText(path).Trim(), out pid)) return;
            if (expectedPid != 0 && expectedPid != pid) return;
            if (live != null && live.Exists(delegate(ClientInstance item) {
                return item.Kind == ClientKind.Enhanced && item.Key.Pid == pid;
            })) return;
            File.Delete(path);
        } catch (IOException) { } catch (UnauthorizedAccessException) { }
    }

    public void ClearAttachedPid() {
        try {
            string p = Path.Combine(root, "attached.pid");
            if (File.Exists(p)) File.Delete(p);
        } catch (IOException) { }
    }
}

public sealed class TakeoverResult {
    public bool Succeeded;
    public bool RestartCommitted;
    public string Outcome; // attached | exited-normal | window-reopened | close-not-hidden | session-became-busy | ...
    public Process NodeProcess;
    public InstanceKey AttachedInstance;
    public bool CountAsFailure;
}

public sealed class TakeoverExecutor {
    public int QuitTimeoutMs = 12000;
    public int PollIntervalMs = 150;
    public int HiddenSettleWatchMs = 1800;
    public int HiddenSettleLoginMs = 3000;
    public int VisibleCloseTimeoutWatchMs = 4000;
    public int VisibleCloseTimeoutLoginMs = 15000;
    public int TerminateWaitMs = 5000;
    public int CleanupWaitMs = 2000;
    public int ActivationEarlyExitMs = 12000;
    public int ActivationDeadlineMs = 60000;
    public int ActivationPollMs = 300;

    readonly ISupervisorHost host;

    public TakeoverExecutor(ISupervisorHost host) {
        this.host = host;
    }

    TakeoverResult StartVerified(ClientInstance target, string nodeExe, VerifiedEndpoint endpoint, string runId) {
        if (!host.IsEnabled() || host.IsPaused() || !target.Key.Equals(endpoint.Owner))
            return new TakeoverResult { Outcome = "cancelled" };
        host.ReportStatus("connected");
        Process node = host.StartNodeRenderer(nodeExe, endpoint, runId);
        if (node == null) {
            host.ReportStatus("startup-error");
            return new TakeoverResult { Outcome = "runtime-start-failed", CountAsFailure = true };
        }
        host.WriteAttachedPid(target.Key.Pid);
        host.Trace(runId, "supervisor", "attached=" + target.Key.Pid);
        return new TakeoverResult { Succeeded = true, Outcome = "attached", NodeProcess = node, AttachedInstance = target.Key };
    }

    public TakeoverResult AttachExisting(ClientInstance target, string runId) {
        StoreAppInfo app = host.ResolveStoreApp();
        List<ClientInstance> live;
        if (app == null || !host.IsEnabled() || host.IsPaused() || !host.TryEnumerateInstances(app, out live) ||
            live.Count != 1 || live[0].Kind != ClientKind.Enhanced || !live[0].Key.Equals(target.Key))
            return new TakeoverResult { Outcome = "client-changed" };
        string portStatus;
        var endpoint = host.FindVerifiedCdpPort(app, target.Key, out portStatus);
        if (endpoint == null) {
            host.Trace(runId, "supervisor", "event=attach-skip portStatus=" + portStatus);
            return new TakeoverResult { Outcome = "port-unavailable" };
        }
        string nodeExe = host.ResolveNodeRuntime(app);
        if (string.IsNullOrEmpty(nodeExe)) {
            host.Trace(runId, "supervisor", "blocked=runtime-unavailable");
            host.ReportStatus("not-enhanced");
            return new TakeoverResult { Outcome = "runtime-unavailable", CountAsFailure = true };
        }
        return StartVerified(target, nodeExe, endpoint, runId);
    }

    public TakeoverResult OpenAndAttach(string runId, string reason) {
        if (!host.IsEnabled() || host.IsPaused()) {
            host.ReportStatus("cancelled");
            return new TakeoverResult { Succeeded = false, Outcome = "cancelled" };
        }
        StoreAppInfo app = host.ResolveStoreApp();
        if (app == null) {
            host.Trace(runId, "supervisor", "blocked=manifest-unavailable");
            host.ReportStatus("startup-error");
            return new TakeoverResult { Succeeded = false, Outcome = "manifest-unavailable", CountAsFailure = true };
        }
        string nodeExe = host.ResolveNodeRuntime(app);
        if (string.IsNullOrEmpty(nodeExe)) {
            host.Trace(runId, "supervisor", "blocked=runtime-unavailable");
            host.ReportStatus("startup-error");
            return new TakeoverResult { Succeeded = false, Outcome = "runtime-unavailable", CountAsFailure = true };
        }
        return ActivateAndAttach(app, nodeExe, runId, reason, null,
            delegate { return host.IsEnabled() && !host.IsPaused(); });
    }

    bool Permitted(bool login, bool manual) {
        return host.IsEnabled() && !host.IsPaused() &&
            (manual || (login ? host.IsLoginConflictEnabled() : host.IsWatchEnabled()));
    }

    bool CanTerminate(bool login, bool manual) {
        return !manual && Permitted(login, false) && (login || host.IsColdForceEnabled());
    }

    public TakeoverResult ExecuteTakeover(ClientInstance target, bool isLoginConflict, bool manual, string runId, Action onCommitRestart = null) {
        if (!Permitted(isLoginConflict, manual)) {
            return new TakeoverResult { Succeeded = false, Outcome = "cancelled" };
        }
        StoreAppInfo app = host.ResolveStoreApp();
        if (app == null) {
            host.Trace(runId, "supervisor", "blocked=manifest-unavailable");
            return new TakeoverResult { Succeeded = false, Outcome = "manifest-unavailable", CountAsFailure = true };
        }
        string nodeExe = host.ResolveNodeRuntime(app);
        if (string.IsNullOrEmpty(nodeExe)) {
            host.Trace(runId, "supervisor", "blocked=runtime-unavailable");
            return new TakeoverResult { Succeeded = false, Outcome = "runtime-unavailable", CountAsFailure = true };
        }

        // Under-lock live re-verification before touching any window or process.
        List<ClientInstance> fresh;
        if (!host.TryEnumerateInstances(app, out fresh) ||
            fresh.Count != 1 || fresh[0].Kind != ClientKind.Plain || !fresh[0].Key.Equals(target.Key)) {
            host.Trace(runId, "supervisor", "blocked=client-changed");
            return new TakeoverResult { Succeeded = false, Outcome = "client-changed" };
        }

        {
            // Every path, including a manual request, uses the same busy guard.
            string activity = host.InspectSessionActivity();
            host.Trace(runId, "supervisor", "event=session-check phase=before-close state=" + activity);
            if (activity != "quiet") {
                host.ReportStatus("session-busy");
                return new TakeoverResult { Succeeded = false, Outcome = "session-busy" };
            }
        }

        // A preflighted Quit never escalates to WM_CLOSE or termination even
        // if an advanced setting changes while the client is shutting down.
        bool useQuit = !isLoginConflict && !manual && target.QuitTarget != null;
        bool mayTerminate = !useQuit && CanTerminate(isLoginConflict, manual);
        if (!mayTerminate && !useQuit) {
            host.Trace(runId, "supervisor", "blocked=no-quit-target");
            return new TakeoverResult { Outcome = "quit-manual" };
        }
        using (IHeldProcess held = host.OpenVerifiedProcess(target.Key, app, mayTerminate)) {
            if (held == null || !held.VerifyStillMatches(host.CurrentSessionId())) {
                host.Trace(runId, "supervisor", "blocked=identity-changed");
                return new TakeoverResult { Succeeded = false, Outcome = "identity-changed" };
            }

            IntPtr mainHwnd = host.FindMainAppWindow(target.Key.Pid);
            if (!isLoginConflict && mainHwnd == IntPtr.Zero) {
                host.Trace(runId, "supervisor", "blocked=window-pending");
                return new TakeoverResult { Succeeded = false, Outcome = "window-pending" };
            }
            if (mainHwnd != IntPtr.Zero) {
                string block = host.WindowBlockReason(target.Key.Pid, mainHwnd);
                if (!string.IsNullOrEmpty(block)) {
                    host.Trace(runId, "supervisor", "blocked=" + block);
                    return new TakeoverResult { Succeeded = false, Outcome = block };
                }
            }

            if (!Permitted(isLoginConflict, manual) || !held.VerifyStillMatches(host.CurrentSessionId()))
                return new TakeoverResult { Outcome = "cancelled" };
            long closeSentMs = host.MonoNowMs();
            if (useQuit) {
                // Recheck after session scanning. Retain the ORIGINAL focus
                // sample so typing, focus changes and new dialogs cancel Quit.
                if (mainHwnd != target.QuitTarget.Window || mainHwnd != target.MainWindow ||
                    !host.TryEnumerateInstances(app, out fresh) || fresh.Count != 1 ||
                    !fresh[0].Key.Equals(target.Key) || fresh[0].MainWindow != mainHwnd ||
                    !fresh[0].HasVisibleWindow || !string.IsNullOrEmpty(fresh[0].WindowBlock) ||
                    !TakeoverPolicy.CanRequestQuit(fresh[0], host.UtcNow()) ||
                    !Permitted(false, false) || !held.VerifyStillMatches(host.CurrentSessionId())) {
                    host.Trace(runId, "supervisor", "blocked=quit-target-changed");
                    return new TakeoverResult { Outcome = "quit-target-changed" };
                }
                if (host.InspectSessionActivity() != "quiet") {
                    host.Trace(runId, "supervisor", "blocked=busy-before-quit");
                    return new TakeoverResult { Outcome = "session-busy" };
                }
                if (!Permitted(false, false) || !held.VerifyStillMatches(host.CurrentSessionId()) ||
                    !string.IsNullOrEmpty(host.WindowBlockReason(target.Key.Pid, mainHwnd)))
                    return new TakeoverResult { Outcome = "quit-target-changed" };
                string result = host.RequestQuit(target);
                host.Trace(runId, "supervisor", "event=quit-request method=ctrl-q result=" + result);
                if (result != "sent")
                    return new TakeoverResult { Outcome = "quit-" + result, CountAsFailure = result != "focus-changed" };
            } else if (mainHwnd != IntPtr.Zero) {
                if (!CanTerminate(isLoginConflict, manual)) return new TakeoverResult { Outcome = "cancelled" };
                bool sentClose = held.RequestClose(mainHwnd);
                host.Trace(runId, "supervisor", "event=close-request accepted=" + sentClose);
                if (!sentClose && !isLoginConflict) {
                    return new TakeoverResult { Outcome = "close-refused", CountAsFailure = true };
                }
            } else {
                host.Trace(runId, "supervisor", "event=close-request accepted=false reason=no-window");
            }
            if (onCommitRestart != null) onCommitRestart();
            host.ReportStatus(isLoginConflict ? "login-wait" : "cold-wait");

            int hiddenSettleMs = isLoginConflict ? HiddenSettleLoginMs : HiddenSettleWatchMs;
            int visibleTimeoutMs = isLoginConflict ? VisibleCloseTimeoutLoginMs : VisibleCloseTimeoutWatchMs;
            long hiddenAtMs = 0;
            bool exitedNormally = false;
            bool dialogSeen = false;

            while (true) {
                if (!held.IsAlive()) {
                    exitedNormally = true;
                    host.Trace(runId, "supervisor", "exit=normal");
                    break;
                }
                if (!Permitted(isLoginConflict, manual)) {
                    host.Trace(runId, "supervisor", "blocked=cancelled-during-close");
                    return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "cancelled" };
                }

                long nowMs = host.MonoNowMs();
                bool anyVisible = host.HasAnyVisibleAppWindow(target.Key.Pid);
                if (useQuit) {
                    // Electron may take several seconds to drain work and can
                    // cancel Quit. Never dismiss a prompt or start a competitor.
                    if (!dialogSeen && anyVisible && hiddenAtMs == 0 &&
                        !string.IsNullOrEmpty(host.WindowBlockReason(target.Key.Pid, mainHwnd))) {
                        host.Trace(runId, "supervisor", "event=waiting-quit-dialog");
                        dialogSeen = true;
                    }
                    if (nowMs - closeSentMs >= QuitTimeoutMs) {
                        string outcome = anyVisible || dialogSeen ? "quit-unconfirmed" : "resident-kept";
                        host.Trace(runId, "supervisor", "blocked=" + outcome);
                        host.ReportStatus(outcome);
                        return new TakeoverResult { RestartCommitted = true, Outcome = outcome, CountAsFailure = true };
                    }
                }
                if (!anyVisible) {
                    if (hiddenAtMs == 0) {
                        hiddenAtMs = nowMs;
                        host.Trace(runId, "supervisor", "event=window-hidden ms=" + (nowMs - closeSentMs));
                    }
                    if (!useQuit && (nowMs - hiddenAtMs) >= hiddenSettleMs) {
                        break;
                    }
                } else {
                    if (hiddenAtMs > 0) {
                        // Window reappeared after hiding (user clicked taskbar/tray or app surfaced a prompt).
                        // NEVER force-kill; abort cleanly and let Supervisor retry after backoff when idle.
                        host.Trace(runId, "supervisor", "blocked=window-reopened");
                        host.ReportStatus("not-enhanced");
                        return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "window-reopened", CountAsFailure = true };
                    }
                    if (!useQuit && (nowMs - closeSentMs) >= visibleTimeoutMs) {
                        host.Trace(runId, "supervisor", "blocked=close-not-hidden");
                        host.ReportStatus("not-enhanced");
                        return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "close-not-hidden", CountAsFailure = true };
                    }
                }

                // Wait on the already verified process handle. A signalled
                // handle wakes us immediately. Timeouts still recheck cancel,
                // visible windows and the original quit deadline above.
                if (useQuit) held.WaitForExit(PollIntervalMs);
                else host.Sleep(PollIntervalMs);
            }

            if (!exitedNormally) {
                // Electron stayed resident in tray after hiding its window.
                if (!mayTerminate || !CanTerminate(isLoginConflict, manual)) {
                    host.Trace(runId, "supervisor", "blocked=force-not-authorized");
                    host.ReportStatus("resident-kept");
                return new TakeoverResult { RestartCommitted = true, Outcome = "resident-kept", CountAsFailure = true };
                }
                if (!held.VerifyStillMatches(host.CurrentSessionId())) {
                    host.Trace(runId, "supervisor", "blocked=identity-changed-post-hide");
                    return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "identity-changed", CountAsFailure = true };
                }
                List<ClientInstance> postHide;
                if (!host.TryEnumerateInstances(app, out postHide) ||
                    postHide.Count != 1 || postHide[0].Kind != ClientKind.Plain || !postHide[0].Key.Equals(target.Key)) {
                    host.Trace(runId, "supervisor", "blocked=client-changed-post-hide");
                    return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "client-changed" };
                }
                string block = host.WindowBlockReason(target.Key.Pid, IntPtr.Zero);
                if (!string.IsNullOrEmpty(block)) {
                    host.Trace(runId, "supervisor", "blocked=" + block);
                    host.ReportStatus("not-enhanced");
                    return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "window-reopened", CountAsFailure = true };
                }
                {
                    string activity = host.InspectSessionActivity();
                    host.Trace(runId, "supervisor", "event=session-check phase=post-hide state=" + activity);
                    if (activity != "quiet") {
                        host.Trace(runId, "supervisor", "blocked=session-became-busy");
                        host.ReportStatus("session-busy");
                        return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "session-became-busy", CountAsFailure = true };
                    }
                }
                // Session inspection may take hundreds of milliseconds. A taskbar
                // click, a prompt or a pause during the scan must win this race.
                if (!CanTerminate(isLoginConflict, manual)) {
                    host.Trace(runId, "supervisor", "blocked=cancelled-after-scan");
                    return new TakeoverResult { RestartCommitted = true, Outcome = "cancelled" };
                }
                if (!held.VerifyStillMatches(host.CurrentSessionId())) {
                    host.Trace(runId, "supervisor", "blocked=identity-changed-after-scan");
                    return new TakeoverResult { RestartCommitted = true, Outcome = "identity-changed" };
                }
                if (!string.IsNullOrEmpty(host.WindowBlockReason(target.Key.Pid, IntPtr.Zero))) {
                    host.Trace(runId, "supervisor", "blocked=window-reopened-after-scan");
                    host.ReportStatus("not-enhanced");
                    return new TakeoverResult { RestartCommitted = true, Outcome = "window-reopened", CountAsFailure = true };
                }
                if (!CanTerminate(isLoginConflict, manual)) return new TakeoverResult { RestartCommitted = true, Outcome = "cancelled" };
                bool termOk = held.TerminateVerified();
                bool waited = termOk && held.WaitForExit(TerminateWaitMs);
                host.Trace(runId, "supervisor", "exit=resident-terminated ended=" + waited);
                if (!waited) {
                    host.ReportStatus("not-enhanced");
                    return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "terminate-timeout", CountAsFailure = true };
                }
            }
        }

        StoreAppInfo latest = host.ResolveStoreApp();
        if (latest != null && latest.AppId == app.AppId) {
            if (!string.Equals(latest.ExePath, app.ExePath, StringComparison.OrdinalIgnoreCase)) {
                host.Trace(runId, "supervisor", "event=store-updated version=" + latest.Version);
                app = latest;
                nodeExe = host.ResolveNodeRuntime(app);
                if (string.IsNullOrEmpty(nodeExe)) {
                    return new TakeoverResult { Succeeded = false, RestartCommitted = true, Outcome = "runtime-unavailable", CountAsFailure = true };
                }
            }
        }
        string reason = manual ? "manual" : isLoginConflict ? "login-conflict" : "cold-takeover";
        TakeoverResult activated = ActivateAndAttach(app, nodeExe, runId, reason, target.Key,
            delegate { return Permitted(isLoginConflict, manual); });
        activated.RestartCommitted = true;
        return activated;
    }

    // Both checks must be clear. After a verified exit, Windows can briefly
    // expose a dying process or fail a scan while its children are exiting.
    // Retry only the observation, never the quit or the Store activation.
    string ActivationBlock(StoreAppInfo app, string runId, bool afterExit, InstanceKey exited, Func<bool> permitted) {
        long started = host.MonoNowMs();
        int clearCount = 0;
        string previous = null;
        while (permitted()) {
            List<ClientInstance> live;
            bool known = host.TryEnumerateInstances(app, out live) && live != null;
            bool occupied = known && live.Count != 0;
            bool competing = occupied && (live.Count > 1 || live[0].Kind == ClientKind.Enhanced ||
                (!live[0].Key.Equals(exited) && (live[0].HasVisibleWindow || live[0].MainWindow != IntPtr.Zero)));
            string state = !known ? "unknown" : !occupied ? "clear" : competing ? "competing" : "pending";
            long elapsed = host.MonoNowMs() - started;
            if (state != previous) {
                host.Trace(runId, "supervisor", "event=activation-check state=" + state +
                    " clients=" + (known ? live.Count.ToString() : "unknown") + " ms=" + elapsed);
                previous = state;
            }
            if (!permitted()) return "cancelled";
            clearCount = known && !occupied ? clearCount + 1 : 0;
            if (clearCount == 2 && (!afterExit || elapsed <= CleanupWaitMs)) return null;
            if (competing || (!afterExit && clearCount == 0) || (afterExit && elapsed >= CleanupWaitMs))
                return occupied ? "competing-client" : "probe-unknown";
            if (afterExit) host.Sleep((int)Math.Min(100, CleanupWaitMs - elapsed));
        }
        return "cancelled";
    }

    TakeoverResult ActivateAndAttach(StoreAppInfo app, string nodeExe, string runId, string reason,
                                    InstanceKey exited, Func<bool> permitted) {
        string block = ActivationBlock(app, runId, exited != null || reason == "reopen-after-exit", exited, permitted);
        if (block != null) {
            host.Trace(runId, "supervisor", "blocked=" + block + " reason=" + reason);
            host.ReportStatus("cancelled");
            return new TakeoverResult { Succeeded = false, Outcome = block };
        }

        host.ClearAttachedPid();
        host.ReportStatus("starting");
        DateTime activationUtc = host.UtcNow();
        host.Trace(runId, "supervisor", "event=activate-store");
        uint activatedPid;
        try {
            activatedPid = host.ActivateStoreApp(app);
        } catch (Exception ex) {
            host.Trace(runId, "supervisor", "error=" + ex.GetType().Name + " phase=activate");
            host.ReportStatus("startup-error");
            return new TakeoverResult { Succeeded = false, Outcome = "activate-failed", CountAsFailure = true };
        }
        host.Trace(runId, "supervisor", "activated=" + activatedPid);

        long startMs = host.MonoNowMs();
        long earlyExitAt = startMs + ActivationEarlyExitMs;
        long deadlineMs = startMs + ActivationDeadlineMs;
        string prevPortStatus = "";
        int round = 0;

        while (host.MonoNowMs() < deadlineMs) {
            round++;
            // The Store often hands off its PID before the endpoint is ready.
            // Keep the verification and timeout unchanged, with a short burst
            // for the common case, then resume the normal retry cadence.
            long elapsed = host.MonoNowMs() - startMs;
            host.Sleep(elapsed < 1200 ? Math.Min(100, ActivationPollMs) : ActivationPollMs);
            if (!host.IsEnabled() || host.IsPaused()) {
                host.ReportStatus("cancelled");
                return new TakeoverResult { Succeeded = false, Outcome = "cancelled" };
            }
            List<ClientInstance> clients;
            if (!host.TryEnumerateInstances(app, out clients)) continue;
            if (round == 1 || (round % 10) == 0) {
                host.Trace(runId, "supervisor", "event=discover round=" + round + " clients=" + clients.Count);
            }
            if (clients.Count == 0) {
                if (host.MonoNowMs() >= earlyExitAt) {
                    host.ReportStatus("early-exit");
                    return new TakeoverResult { Succeeded = false, Outcome = "early-exit", CountAsFailure = true };
                }
                continue;
            }
            if (clients.Count > 1 || clients[0].Kind != ClientKind.Enhanced) {
                host.ReportStatus("client-changed");
                return new TakeoverResult { Succeeded = false, Outcome = "client-changed", CountAsFailure = true };
            }
            ClientInstance target = clients[0];
            // Accept either the exact activated PID or a freshly-handed-off enhanced instance
            // born during this activation (handles Store updater/stub PID handoff).
            bool ownerOk = target.Key.Pid == (int)activatedPid || target.Key.BornUtc >= activationUtc.AddSeconds(-2);
            if (!ownerOk) {
                host.ReportStatus("client-changed");
                return new TakeoverResult { Succeeded = false, Outcome = "client-changed", CountAsFailure = true };
            }
            string portStatus;
            var endpoint = host.FindVerifiedCdpPort(app, target.Key, out portStatus);
            if (portStatus != prevPortStatus || (round % 10) == 0) {
                host.Trace(runId, "supervisor", "event=port round=" + round + " result=" + portStatus);
                prevPortStatus = portStatus;
            }
            if (endpoint != null) {
                host.Trace(runId, "supervisor", "event=endpoint-ready ms=" + (host.MonoNowMs() - startMs));
                return StartVerified(target, nodeExe, endpoint, runId);
            }
        }

        host.ReportStatus("port-unavailable");
        return new TakeoverResult { Succeeded = false, Outcome = "port-unavailable", CountAsFailure = true };
    }
}
