// Native notification icon and in-process supervisor. All UI in Codex is in the JS renderer.
// Built with Windows .NET Framework csc during opt-in installation.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using System.Runtime.InteropServices;

// Preserved for legacy PowerShell worker flag tests (test-cold.ps1).
static class ColdStart {
    public static string Flags(int owner,DateTime born,DateTime after,DateTime now,
        bool discovered,bool enabled,int tray) {
        var age=(now-born).TotalSeconds;
        string reason=!discovered?"resume":!enabled?"disabled":born<=after?"existing":
            age<0||age>30?"age-limit":"fresh";
        string flags=String.Format(CultureInfo.InvariantCulture,
            "-ResumeOwner {0} -Born {1} -Probe {2}",owner,born.Ticks,reason);
        if(reason=="fresh")flags+=String.Format(CultureInfo.InvariantCulture,
            " -WatchOwner {0}",tray);
        return flags;
    }
}

sealed class PowerTools : ApplicationContext {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly FirstWindowSignal firstWindow;
    long firstShowMs;
    readonly DateTime started = DateTime.UtcNow;
    readonly object stateLock = new object();
    readonly NativeSupervisorHost host;
    readonly TakeoverExecutor executor;
    readonly SupervisorState supState = new SupervisorState();
    readonly string name;
    readonly Icon image;

    StoreAppInfo cachedApp;
    long cachedAppAtMs;
    Process nodeProcess;
    InstanceKey attachedInstance;
    bool executorBusy;
    bool loginPending;
    bool hasAnyClient;
    bool hasPlainClient;
    bool canTakeoverNow;
    bool canSkipCurrent;
    InstanceKey currentPlainKey;
    string runId = Guid.NewGuid().ToString("N").Substring(0, 12);
    string lastDecisionKey = "";
    string lastError;
    string state;
    PanelUI.Flyout menu;
    bool reopen;
    volatile bool paused;

    string FileIn(string file) { return Path.Combine(root, file); }
    bool LoginEnabled { get { return File.Exists(FileIn("launch-at-login.enabled")); } }
    bool ResolveLogin { get { return File.Exists(FileIn("login-conflict.enabled")); } }
    bool WatchNew { get { return File.Exists(FileIn("new-window.enabled")); } }
    bool NodeAlive { get { return nodeProcess != null && !nodeProcess.HasExited; } }
    bool Busy { get { lock (stateLock) { return executorBusy; } } }

    void Trace(string message) { TraceWith(runId, "tray", message); }

    void TraceWith(string rid, string src, string message) {
        try {
            var file = FileIn("launch.log");
            if (File.Exists(file) && new FileInfo(file).Length >= 524288) {
                File.Copy(file, FileIn("launch.previous.log"), true);
                File.WriteAllText(file, "");
            }
            File.AppendAllText(file, DateTime.UtcNow.ToString("O") + " run=" + rid + " src=" + src + " " + message + Environment.NewLine);
        } catch (Exception) { /* Diagnostics must never interfere with the client. */ }
    }

    void Status(string s) {
        if (state == s) return;
        state = s;
        icon.Text = "Codex PowerTools · " + PanelUI.TrayLanguage.Status(s,PanelUI.TrayLanguage.English());
        try { File.WriteAllText(FileIn("tray.status"), s); } catch (IOException) { }
        SyncPanel();
    }

    void SyncPanel() {
        if (menu != null) {
            bool attached = state == "PowerTools 已加载" || state == "输入框已连接";
            menu.Refresh(state, reopen, hasAnyClient || Busy, attached, Busy, !paused,
                LoginEnabled, ResolveLogin, WatchNew, canTakeoverNow, canSkipCurrent);
        }
    }

    void ShowPanel() {
        try {
            bool english=PanelUI.TrayLanguage.English();
            if (menu != null && menu.English != english) {menu.Close();menu=null;}
            if (menu == null) menu = new PanelUI.Flyout(Command,null,english);
            icon.Text = "Codex PowerTools · " + PanelUI.TrayLanguage.Status(state,english);
            menu.ResetPage();
            SyncPanel();
            menu.Pop();
        } catch (Exception) {
            menu = null;
            Status("面板未打开，请再点一次");
        }
    }

    void Command(string action) {
        try {
            switch (action) {
            case "exit": ExitThread(); return;
            case "watchNew":
                if (paused) break;
                string watchFile = FileIn("new-window.enabled");
                if (WatchNew) File.Delete(watchFile); else File.WriteAllText(watchFile, "1");
                lock (stateLock) { supState.WatchAfterUtc = DateTime.UtcNow; }
                break;
            case "login":
                string flag = FileIn("launch-at-login.enabled");
                if (LoginEnabled) {
                    File.Delete(flag);
                    File.Delete(FileIn("login-conflict.enabled"));
                } else File.WriteAllText(flag, "1");
                break;
            case "conflict":
                if (!LoginEnabled || paused) break;
                string conflict = FileIn("login-conflict.enabled");
                if (ResolveLogin) File.Delete(conflict); else File.WriteAllText(conflict, "1");
                break;
            case "folder": Process.Start("explorer.exe", "\"" + root.TrimEnd('\\') + "\""); return;
            case "auto":
                lock (stateLock) { supState.WatchAfterUtc = DateTime.UtcNow; }
                paused = !paused;
                if (paused) {
                    File.WriteAllText(FileIn("paused"), "1");
                    if (reopen) CancelWait();
                } else File.Delete(FileIn("paused"));
                if (!Busy) Status(paused ? "已暂停" : hasAnyClient ? "当前窗口未加载" : "等待新窗口");
                break;
            case "cancel": CancelWait(); break;
            case "show": ShowCodex(); break;
            case "arm":
                if (!paused && hasAnyClient) {
                    reopen = true;
                    lock (stateLock) { supState.ReopenClientSeen = true; }
                    Status("等待你按 Ctrl+Q 退出 Codex");
                    ShowCodex();
                }
                break;
            case "skipInstance":
                if (currentPlainKey != null) {
                    lock (stateLock) { supState.PausedInstance = currentPlainKey; }
                    Trace("event=paused-instance pid=" + currentPlainKey.Pid);
                    Status("已跳过本次实例");
                }
                break;
            case "takeoverNow":
                TriggerManualTakeover();
                break;
            case "open":
                if (!hasAnyClient && !Busy) DispatchOpen("manual-open");
                break;
            }
            SyncPanel();
        } catch (Exception) { Status("操作未完成，请重试"); }
    }

    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd, int mode);

    void ShowCodex() {
        StoreAppInfo app = GetAppInfo(false);
        List<ClientInstance> instances;
        if (!Win32Native.TryEnumerateCodexInstances(app, host.CurrentSessionId(), out instances)) return;
        for (int i = 0; i < instances.Count; i++) {
            IntPtr h = instances[i].MainWindow;
            if (h == IntPtr.Zero) continue;
            if (IsIconic(h)) ShowWindowAsync(h, 9);
            SetForegroundWindow(h);
            return;
        }
    }

    PowerTools(string[] args) {
        name = File.ReadAllText(FileIn("app.name")).Trim();
        if (name != "ChatGPT" && name != "Codex") throw new InvalidDataException();
        paused = File.Exists(FileIn("paused"));
        host = new NativeSupervisorHost(root, TraceWith,
            delegate { return paused; },
            delegate { return WatchNew; },
            delegate { return LoginEnabled && ResolveLogin; });
        executor = new TakeoverExecutor(host);
        firstWindow = new FirstWindowSignal(delegate {
            firstShowMs = host.MonoNowMs();
            timer.Interval = 1;
        });

        supState.WatchAfterUtc = started;
        supState.LoginStartUtc = started;
        supState.StartedMonoMs = host.MonoNowMs();

        Trace("event=start version=__PT_VERSION__ mode=supervisor paused=" + paused + " watch=" + WatchNew + " login=" + LoginEnabled + " loginConflict=" + ResolveLogin);
        image = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        icon.Icon = image;
        icon.MouseUp += delegate(object sender, MouseEventArgs e) {
            if (e.Button == MouseButtons.Left || e.Button == MouseButtons.Right) ShowPanel();
        };
        Status("等待新窗口");
        icon.Visible = true;

        // Only the per-user Windows Startup shortcut supplies --login.
        // Never schedule a login launch in Tick, including after Ctrl+Q.
        if (args.Length==1 && args[0]=="--login" && !paused && LoginEnabled) {
            loginPending = true;
        }

        timer.Interval = 500;
        timer.Tick += delegate {
            if (timer.Interval == 1) timer.Interval = 500;
            try { Tick(); }
            catch (Exception error) {
                var reason = error.GetType().Name;
                if (reason != lastError) Trace("event=probe-error type=" + reason);
                lastError = reason;
                Status("已跳过无法确认的窗口");
            }
        };
        timer.Start();
    }

    void CancelWait() {
        reopen = false;
        lock (stateLock) { supState.ReopenClientSeen = false; }
        Status(paused ? "已暂停" : Busy ? "正在连接" : "已保留原版窗口");
    }

    StoreAppInfo GetAppInfo(bool forceRefresh) {
        long now = host.MonoNowMs();
        if (forceRefresh || cachedApp == null || (now - cachedAppAtMs) >= 10000) {
            StoreAppInfo resolved = host.ResolveStoreApp();
            if (resolved != null) {
                cachedApp = resolved;
                cachedAppAtMs = now;
            }
        }
        return cachedApp;
    }

    string ReadLauncherStatus() {
        try {
            string p = FileIn("launcher.status");
            return File.Exists(p) ? File.ReadAllText(p).Trim() : "";
        } catch (IOException) { return ""; }
    }

    void UpdateTimerCadence(bool fast) {
        int want = fast ? 500 : 1800;
        if (timer.Interval != want) timer.Interval = want;
    }

    void TriggerManualTakeover() {
        if (Busy) return;
        StoreAppInfo app = GetAppInfo(true);
        List<ClientInstance> instances;
        if (!host.TryEnumerateInstances(app, out instances) || instances.Count != 1 || instances[0].Kind != ClientKind.Plain) {
            Status("当前窗口状态已变化");
            return;
        }
        ClientInstance target = instances[0];
        lock (stateLock) {
            if (TakeoverPolicy.RestartsInWindow(supState.RestartHistoryMonoMs, host.MonoNowMs()) >= TakeoverPolicy.MaxRestartsPerWindow) {
                Status("自动重启已达上限");
                return;
            }
            if (supState.PausedInstance != null && supState.PausedInstance.Equals(target.Key)) {
                supState.PausedInstance = null;
            }
        }
        DispatchTakeover(target, false, true, "manual-takeover");
    }

    void RunSerialized(string rid, Action work) {
        lock (stateLock) {
            if (executorBusy) return;
            executorBusy = true;
            runId = rid;
        }
        Status("正在连接");
        var thread = new Thread(new ThreadStart(delegate {
            bool locked = false;
            Mutex mutex = null;
            try {
                mutex = new Mutex(false, @"Local\CodexPowerTools.Native");
                try { locked = mutex.WaitOne(0); } catch (AbandonedMutexException) { locked = true; }
                if (!locked) {
                    TraceWith(rid, "supervisor", "blocked=worker-busy");
                    return;
                }
                work();
            } catch (Exception ex) {
                TraceWith(rid, "supervisor", "error=" + ex.GetType().Name);
                host.ReportStatus("startup-error");
            } finally {
                if (locked && mutex != null) {
                    try { mutex.ReleaseMutex(); } catch (Exception) { }
                }
                if (mutex != null) mutex.Dispose();
                lock (stateLock) { executorBusy = false; }
            }
        }));
        thread.IsBackground = true;
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
    }

    void DispatchAttach(ClientInstance target, string reason) {
        string rid = Guid.NewGuid().ToString("N").Substring(0, 12);
        TraceWith(rid, "tray", "event=dispatch action=attach reason=" + reason + " pid=" + target.Key.Pid);
        RunSerialized(rid, delegate {
            StoreAppInfo app = GetAppInfo(true);
            string portStatus;
            int port = host.FindVerifiedCdpPort(app, target.Key.Pid, out portStatus);
            if (port <= 0) {
                TraceWith(rid, "supervisor", "event=attach-skip portStatus=" + portStatus);
                return;
            }
            TakeoverResult res = executor.AttachExisting(target, port, rid);
            if (res.Succeeded && res.NodeProcess != null) {
                lock (stateLock) {
                    if (nodeProcess != null) { try { nodeProcess.Dispose(); } catch (Exception) { } }
                    nodeProcess = res.NodeProcess;
                    attachedInstance = res.AttachedInstance;
                }
            }
        });
    }

    void DispatchOpen(string reason) {
        string rid = Guid.NewGuid().ToString("N").Substring(0, 12);
        TraceWith(rid, "tray", "event=dispatch action=open reason=" + reason);
        lock (stateLock) {
            supState.PostLaunchGraceUntilMonoMs = host.MonoNowMs() + TakeoverPolicy.PostLaunchGraceMs;
        }
        RunSerialized(rid, delegate {
            TakeoverResult res = executor.OpenAndAttach(rid, reason);
            lock (stateLock) {
                long now = host.MonoNowMs();
                supState.PostLaunchGraceUntilMonoMs = now + TakeoverPolicy.PostLaunchGraceMs;
                if (res.Succeeded && res.NodeProcess != null) {
                    if (nodeProcess != null) { try { nodeProcess.Dispose(); } catch (Exception) { } }
                    nodeProcess = res.NodeProcess;
                    attachedInstance = res.AttachedInstance;
                } else if (res.CountAsFailure) {
                    supState.ConsecutiveFailures++;
                    supState.LastFailureMonoMs = now;
                }
            }
        });
    }

    void DispatchTakeover(ClientInstance target, bool isLoginConflict, bool manual, string reason) {
        string rid = Guid.NewGuid().ToString("N").Substring(0, 12);
        TraceWith(rid, "tray", "event=dispatch action=takeover reason=" + reason + " manual=" + manual + " pid=" + target.Key.Pid);
        RunSerialized(rid, delegate {
            Action onCommit = delegate {
                lock (stateLock) {
                    long now = host.MonoNowMs();
                    if (supState.RestartUnconfirmed) {
                        supState.ConsecutiveFailures++;
                        supState.RestartUnconfirmed = false;
                    }
                    supState.LastAttemptMonoMs = now;
                    supState.PostLaunchGraceUntilMonoMs = now + TakeoverPolicy.PostLaunchGraceMs;
                    TakeoverPolicy.RecordRestart(supState.RestartHistoryMonoMs, now);
                    if (supState.AttemptedInstanceKey == null || !supState.AttemptedInstanceKey.Equals(target.Key)) {
                        supState.AttemptedInstanceKey = target.Key;
                        supState.InstanceAttempts = 1;
                    } else {
                        supState.InstanceAttempts++;
                    }
                    supState.PlainConfirmStreak = 0;
                }
            };

            TakeoverResult res = executor.ExecuteTakeover(target, isLoginConflict, manual, rid, onCommit);
            lock (stateLock) {
                long now = host.MonoNowMs();
                if (res.Succeeded && res.NodeProcess != null) {
                    if (nodeProcess != null) { try { nodeProcess.Dispose(); } catch (Exception) { } }
                    nodeProcess = res.NodeProcess;
                    attachedInstance = res.AttachedInstance;
                    supState.RestartUnconfirmed = true;
                    supState.LastAttemptMonoMs = now;
                    supState.PostLaunchGraceUntilMonoMs = now + TakeoverPolicy.PostLaunchGraceMs;
                } else if (res.CountAsFailure) {
                    supState.ConsecutiveFailures++;
                    supState.LastFailureMonoMs = now;
                    supState.RestartUnconfirmed = false;
                }
            }
            TraceWith(rid, "tray", "event=takeover-done ok=" + res.Succeeded + " outcome=" + res.Outcome);
        });
    }

    void Tick() {
        if (!File.Exists(FileIn("launcher.enabled"))) { ExitThread(); return; }
        long shownAt = firstShowMs;
        firstShowMs = 0;

        bool busy;
        bool nodeAlive;
        InstanceKey currentAttached;
        lock (stateLock) {
            busy = executorBusy;
            if (nodeProcess != null && nodeProcess.HasExited) {
                int code = -1;
                try { code = nodeProcess.ExitCode; } catch (Exception) { }
                Trace("event=runtime-exit code=" + code);
                try { nodeProcess.Dispose(); } catch (Exception) { }
                nodeProcess = null;
                attachedInstance = null;
            }
            nodeAlive = nodeProcess != null;
            currentAttached = attachedInstance;
        }

        string lstatus = ReadLauncherStatus();
        if (busy) {
            firstWindow.Watch(null);
            UpdateTimerCadence(true);
            if (reopen) return;
            if (lstatus == "connected" || lstatus == "waiting-for-sidebar") Status("等待 Codex 侧栏");
            else if (lstatus == "login-wait") Status("正在处理登录启动冲突");
            else if (lstatus == "session-busy") Status("等待 Codex 会话空闲");
            else if (lstatus == "cold-wait") Status("正在切换新开的窗口");
            else if (lstatus == "composer-ready") Status("输入框已连接");
            else if (lstatus == "sidebar-ready") Status("PowerTools 已加载");
            return;
        }

        if (loginPending && (DateTime.UtcNow - started).TotalSeconds > 15) {
            loginPending = false;
        }

        StoreAppInfo app = GetAppInfo(false);
        List<ClientInstance> instances;
        bool probeOk = host.TryEnumerateInstances(app, out instances);
        if (!probeOk || instances == null) instances = new List<ClientInstance>();

        hasAnyClient = instances.Count > 0;
        hasPlainClient = instances.Count == 1 && instances[0].Kind == ClientKind.Plain;
        currentPlainKey = hasPlainClient ? instances[0].Key : null;

        bool nodeMounted = nodeAlive && (lstatus == "sidebar-ready" || lstatus == "composer-ready");
        int fastPortHint = 0;
        if (probeOk && instances.Count == 1 && instances[0].Kind == ClientKind.Enhanced && !nodeAlive) {
            // Fast non-blocking check: only dispatch attach worker if DevToolsActivePort exists & listener matches.
            fastPortHint = HasCandidatePortFile(app, instances[0].Key.Pid) ? 1 : 0;
        }

        string sessionState = "quiet";
        bool isAtLogin = false;
        bool eligibleCold = hasPlainClient && WatchNew && currentPlainKey.BornUtc > supState.WatchAfterUtc
            && !currentPlainKey.Equals(supState.PausedInstance);
        if (probeOk && hasPlainClient && !paused && !reopen && (eligibleCold || (loginPending && LoginEnabled && ResolveLogin))) {
            sessionState = host.InspectSessionActivity();
            if (loginPending) {
                try { isAtLogin = host.IsAtLogin(instances[0].Key.BornUtc.Ticks); } catch (Exception) { isAtLogin = false; }
            }
        }

        var snap = new ProbeSnapshot {
            ProbeOk = probeOk,
            Enabled = true,
            Paused = paused,
            WatchNew = WatchNew,
            LoginEnabled = LoginEnabled,
            ResolveLogin = ResolveLogin,
            LoginPending = loginPending,
            ReopenArmed = reopen,
            ExecutorBusy = false,
            NodeAttached = nodeAlive,
            NodeMounted = nodeMounted,
            AttachedInstance = currentAttached,
            Instances = instances,
            VerifiedCdpPort = fastPortHint,
            SessionState = sessionState,
            IsAtLogin = isAtLogin,
            UtcNow = host.UtcNow(),
            MonoNowMs = host.MonoNowMs()
        };

        PolicyDecision decision;
        bool isPausedInstance;
        lock (stateLock) {
            decision = TakeoverPolicy.Decide(snap, supState);
            isPausedInstance = hasPlainClient && supState.PausedInstance != null && supState.PausedInstance.Equals(currentPlainKey);
        }

        // Only the first seconds of a newly launched, idle, ordinary instance.
        // This hint does not change the two observations, session or identity checks.
        bool watchShow = decision.Reason == "window-pending" && snap.WatchNew && hasPlainClient
            && sessionState == "quiet" && snap.UtcNow >= currentPlainKey.BornUtc
            && (snap.UtcNow - currentPlainKey.BornUtc).TotalSeconds < 10;
        firstWindow.Watch(watchShow ? currentPlainKey : null);
        if (shownAt != 0) Trace("event=first-show checkMs=" + (host.MonoNowMs() - shownAt) + " reason=" + decision.Reason);

        string dkey = decision.Category + ":" + decision.Reason;
        if (dkey != lastDecisionKey) {
            lastDecisionKey = dkey;
            Trace("event=decision cat=" + decision.Category + " reason=" + decision.Reason +
                " clients=" + instances.Count + " session=" + sessionState);
        }

        canTakeoverNow = hasPlainClient && !paused && decision.Category != "degraded";
        canSkipCurrent = hasPlainClient && !paused && !isPausedInstance && WatchNew;

        // Clear one-shot loginPending once we see a non-plain client or initiate login action.
        if (loginPending && instances.Count > 0 && !hasPlainClient) {
            loginPending = false;
        }

        // Update tray status cleanly from current state.
        if (reopen && hasAnyClient) {
            Status("等待你按 Ctrl+Q 退出 Codex");
        } else if (nodeAlive) {
            if (lstatus == "sidebar-ready") Status("PowerTools 已加载");
            else if (lstatus == "composer-ready") Status("输入框已连接");
            else Status("等待 Codex 侧栏");
        } else if (paused) {
            Status("已暂停");
        } else if (decision.Action == TakeoverActionKind.None) {
            if (decision.Reason == "app-not-running") Status("等待新窗口");
            else if (decision.Reason == "session-busy") Status("等待 Codex 会话空闲");
            else if (decision.Reason == "backoff") Status("等待退避重试");
            else if (decision.Reason == "paused-for-instance") Status("已跳过本次实例");
            else if (decision.Reason == "restart-budget-exhausted") Status("自动重启已达上限");
            else if (decision.Reason == "waiting-cdp-port") Status("等待本机调试端口");
            else if (decision.Reason == "confirming-plain" || decision.Reason == "window-pending" || decision.Reason == "post-launch-grace" || decision.Reason == "wake-grace") {
                if (hasAnyClient) Status("正在检查新窗口");
            } else if (hasAnyClient) {
                Status("已保留原版窗口");
            } else {
                Status("等待新窗口");
            }
        }

        // Adaptive polling cadence: fast (500ms) during active transitions, calm (1800ms) when stably idle/attached.
        bool needFast = decision.Action != TakeoverActionKind.None
            || (hasPlainClient && !isPausedInstance && WatchNew && decision.Reason != "instance-retry-limit" && decision.Reason != "existing-instance")
            || (instances.Count == 1 && instances[0].Kind == ClientKind.Enhanced && !nodeMounted)
            || reopen;
        UpdateTimerCadence(needFast);

        if (decision.Action == TakeoverActionKind.Attach) {
            DispatchAttach(decision.Target, decision.Reason);
        } else if (decision.Action == TakeoverActionKind.Takeover) {
            if (decision.IsLoginConflict) loginPending = false;
            DispatchTakeover(decision.Target, decision.IsLoginConflict, false, decision.Reason);
        } else if (decision.Action == TakeoverActionKind.OpenStore) {
            if (decision.Reason == "reopen-after-exit") {
                reopen = false;
                lock (stateLock) { supState.ReopenClientSeen = false; }
            }
            if (decision.Reason == "login-launch") loginPending = false;
            DispatchOpen(decision.Reason);
        }
    }

    static bool HasCandidatePortFile(StoreAppInfo app, int ownerPid) {
        if (app == null || app.Profiles == null) return false;
        var suffixes = new string[] { @"web\Codex\DevToolsActivePort", "DevToolsActivePort" };
        for (int s = 0; s < suffixes.Length; s++) {
            for (int p = 0; p < app.Profiles.Length; p++) {
                string path = Path.Combine(app.Profiles[p], suffixes[s]);
                if (!File.Exists(path)) continue;
                try {
                    using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                    using (var sr = new StreamReader(fs)) {
                        string line = sr.ReadLine();
                        int port;
                        if (line != null && int.TryParse(line.Trim(), out port) &&
                            Win32Native.IsLoopbackPortOwnedByPid(port, ownerPid)) {
                            return true;
                        }
                    }
                } catch (Exception) { }
            }
        }
        return false;
    }

    protected override void ExitThreadCore() {
        Trace("event=tray-exit");
        firstWindow.Dispose();
        timer.Stop();
        timer.Dispose();
        if (menu != null) menu.Close();
        icon.Visible = false;
        icon.Dispose();
        image.Dispose();
        lock (stateLock) {
            if (nodeProcess != null) {
                try { nodeProcess.Dispose(); } catch (Exception) { }
                nodeProcess = null;
            }
        }
        base.ExitThreadCore();
    }

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread] static void Main(string[] args) {
        SetProcessDPIAware();
        if (args.Length == 1 && args[0] == "--self-test") {
            try {
                SupervisorSelfTest.RunAll();
            } catch (Exception failure) {
                File.WriteAllText(Path.Combine(Environment.CurrentDirectory, "self-test-error.txt"), failure.ToString());
                Environment.ExitCode = 1;
            }
            return;
        }
        if (args.Length == 1 && args[0] == "--preview") {
            try {
                var now = DateTime.UtcNow;
                var born = now.AddMilliseconds(-5624);
                var after = now.AddHours(-1);
                if (!ColdStart.Flags(42, born, after, now, true, true, 7).EndsWith("-WatchOwner 7") ||
                   !ColdStart.Flags(42, born, now, now, true, true, 7).EndsWith("existing") ||
                   !ColdStart.Flags(42, born, after, now.AddSeconds(30), true, true, 7).EndsWith("age-limit") ||
                   !ColdStart.Flags(42, born, after, now, false, true, 7).EndsWith("resume") ||
                   !ColdStart.Flags(42, born, after, now, true, false, 7).EndsWith("disabled"))
                    throw new InvalidOperationException("Unexpected cold start decision");
                foreach (bool dark in new bool[] { false, true }) {
                    var commands = new List<string>();
                    var preview = new PanelUI.Flyout(delegate(string action) { commands.Add(action); }, dark,false);
                    preview.Refresh(dark ? "PowerTools 已加载" : "等待 Codex 退出", !dark, true, dark, dark, true, dark, dark, dark);
                    preview.Snapshot(Path.Combine(Environment.CurrentDirectory, dark ? "tray-dark.png" : "tray-light.png"));
                    preview.CheckMenu();
                    preview.CheckStartupOptions(Path.Combine(Environment.CurrentDirectory,dark?"startup-dark.png":"startup-light.png"));
                    var english = new PanelUI.Flyout(delegate(string action) {},dark,true);
                    english.Refresh("PowerTools 已加载",false,true,true,false,true,true,true,true);
                    english.Snapshot(Path.Combine(Environment.CurrentDirectory,dark?"tray-en-dark.png":"tray-en-light.png"));
                    english.CheckMenu();
                    english.CheckStartupOptions(Path.Combine(Environment.CurrentDirectory,dark?"startup-en-dark.png":"startup-en-light.png"));
                    english.Close();
                    if (string.Join(",", commands) != (dark ? "auto,watchNew,login,conflict,show" : "auto,watchNew,login,cancel"))
                        throw new InvalidOperationException("Unexpected tray commands: " + string.Join(",", commands));
                    preview.Close();
                }
            } catch (Exception failure) {
                File.WriteAllText(Path.Combine(Environment.CurrentDirectory, "menu-test-error.txt"), failure.ToString());
                Environment.ExitCode = 1;
            }
            return;
        }
        bool first;
        using (var mutex = new Mutex(true, @"Local\CodexPowerTools.Tray", out first)) {
            if (!first) return;
            Application.EnableVisualStyles();
            Application.Run(new PowerTools(args));
            mutex.ReleaseMutex();
        }
    }
}

static class SupervisorSelfTest {
    static void Assert(bool cond, string msg) {
        if (!cond) throw new InvalidOperationException("SelfTest failed: " + msg);
    }

    public static void RunAll() {
        TestCommandLineClassifier();
        TestPolicyDecisionMatrix();
        TestSemanticSessionActivity();
        TestExecutorFlows();
    }

    static void TestCommandLineClassifier() {
        string exe = @"C:\Program Files\WindowsApps\OpenAI.Codex_26.1215.8310.0_x64__2p2nqsd0c76g0\app\ChatGPT.exe";
        string mode;
        Assert(CommandLineClassifier.Classify(exe, "\"" + exe + "\"", out mode) == ClientKind.Plain && mode == "no-args", "plain");
        Assert(CommandLineClassifier.Classify(exe, "\"" + exe + "\" " + CommandLineClassifier.PtFlags, out mode) == ClientKind.Enhanced && mode == "managed", "enhanced");
        string upd = "--codex-update-attempt=01234567-89ab-4cde-8abc-0123456789ab";
        Assert(CommandLineClassifier.Classify(exe, "\"" + exe + "\" " + upd, out mode) == ClientKind.Plain && mode == "store-update", "store-update");
        Assert(CommandLineClassifier.Classify(exe, "\"" + exe + "\" " + CommandLineClassifier.PtFlags + " " + upd, out mode) == ClientKind.Enhanced && mode == "enhanced-update", "enhanced-update");
        Assert(CommandLineClassifier.Classify(exe, "\"" + exe + "\" --type=renderer", out mode) == ClientKind.Ignore, "renderer child");
        Assert(CommandLineClassifier.Classify(exe, "\"" + exe + "\" --user-data-dir=\"C:\\path --type=main\"", out mode) == ClientKind.Other && mode == "custom-profile", "quoted --type in user-data-dir");
        Assert(CommandLineClassifier.Classify(exe, "\"" + exe + "\" --remote-debugging-port=9229", out mode) == ClientKind.Other && mode == "other-debug", "foreign debug");
        // Store upgrade version change still matches same package family.
        string oldExe = @"C:\Program Files\WindowsApps\OpenAI.Codex_26.1100.0.0_x64__2p2nqsd0c76g0\app\Codex.exe";
        Assert(CommandLineClassifier.Classify(exe, "\"" + oldExe + "\"", out mode) == ClientKind.Plain, "store family match across versions");
    }

    static ProbeSnapshot BaseSnap(long monoMs, DateTime utcNow, ClientInstance inst) {
        return new ProbeSnapshot {
            ProbeOk = true,
            Enabled = true,
            Paused = false,
            WatchNew = true,
            LoginEnabled = false,
            ResolveLogin = false,
            LoginPending = false,
            ReopenArmed = false,
            ExecutorBusy = false,
            NodeAttached = false,
            NodeMounted = false,
            Instances = inst == null ? new List<ClientInstance>() : new List<ClientInstance> { inst },
            VerifiedCdpPort = 0,
            SessionState = "quiet",
            UtcNow = utcNow,
            MonoNowMs = monoMs
        };
    }

    static ClientInstance MakePlain(int pid, DateTime bornUtc) {
        return new ClientInstance {
            Key = new InstanceKey(pid, bornUtc.ToFileTimeUtc()),
            Kind = ClientKind.Plain,
            Mode = "no-args",
            MainWindow = new IntPtr(100),
            HasVisibleWindow = true,
            WindowBlock = ""
        };
    }

    static void TestPolicyDecisionMatrix() {
        var t0 = new DateTime(2026, 12, 21, 14, 0, 0, DateTimeKind.Utc);
        var st = new SupervisorState { WatchAfterUtc = t0, LoginStartUtc = t0, StartedMonoMs = 1000 };

        // 1. Plain instance older than 60s (NO 30s age cap!) still gets confirmed on 2nd tick -> Takeover.
        var plain = MakePlain(122280, t0.AddSeconds(10));
        var d1 = TakeoverPolicy.Decide(BaseSnap(75000, t0.AddSeconds(75), plain), st);
        Assert(d1.Action == TakeoverActionKind.None && d1.Reason == "confirming-plain", "first tick confirms plain: " + d1.Reason);
        var d2 = TakeoverPolicy.Decide(BaseSnap(75500, t0.AddSeconds(75.5), plain), st);
        Assert(d2.Action == TakeoverActionKind.Takeover && d2.Reason == "cold-takeover", "second tick >60s takes over: " + d2.Reason);

        // 2. Existing instance born BEFORE watchAfter is preserved.
        var oldPlain = MakePlain(999, t0.AddSeconds(-5));
        var dOld = TakeoverPolicy.Decide(BaseSnap(76000, t0.AddSeconds(76), oldPlain), st);
        Assert(dOld.Action == TakeoverActionKind.None && dOld.Reason == "existing-instance", "existing preserved");

        // 3. Sleep/wake gap triggers 30s wake-grace (even when monoGap is small, wallGap catches it).
        var stWake = new SupervisorState { WatchAfterUtc = t0, LoginStartUtc = t0, StartedMonoMs = 1000 };
        TakeoverPolicy.Decide(BaseSnap(10000, t0.AddSeconds(10), plain), stWake);
        var dWake = TakeoverPolicy.Decide(BaseSnap(10500, t0.AddSeconds(300), plain), stWake);
        Assert(dWake.Reason == "wake-grace", "wall clock wake gap: " + dWake.Reason);

        // 4. Backoff & recovery + retry limit + clear on new instance.
        var stBack = new SupervisorState { WatchAfterUtc = t0, LoginStartUtc = t0, StartedMonoMs = 1000 };
        stBack.PlainTrackedKey = plain.Key;
        stBack.PlainConfirmStreak = 2;
        stBack.ConsecutiveFailures = 1;
        stBack.LastFailureMonoMs = 50000;
        var dWaitBack = TakeoverPolicy.Decide(BaseSnap(60000, t0.AddSeconds(60), plain), stBack);
        Assert(dWaitBack.Reason == "backoff", "within 15s backoff: " + dWaitBack.Reason);
        var dRetry = TakeoverPolicy.Decide(BaseSnap(66000, t0.AddSeconds(66), plain), stBack);
        Assert(dRetry.Action == TakeoverActionKind.Takeover, "after 15s backoff retries: " + dRetry.Reason);

        // 5. PausedInstance skips current (pid, birth) and auto-clears on new instance.
        stBack.PausedInstance = plain.Key;
        Assert(TakeoverPolicy.Decide(BaseSnap(67000, t0.AddSeconds(67), plain), stBack).Reason == "paused-for-instance", "paused instance");
        var newerPlain = MakePlain(122280, t0.AddSeconds(68)); // same PID, different birth!
        TakeoverPolicy.Decide(BaseSnap(68500, t0.AddSeconds(68.5), newerPlain), stBack);
        Assert(stBack.PausedInstance == null, "paused cleared on rebirth");

        // 6. Storm gate: 6 restarts within 1 hour -> Degraded; expired -> recovers.
        var stStorm = new SupervisorState { WatchAfterUtc = t0, LoginStartUtc = t0 };
        stStorm.PlainTrackedKey = plain.Key;
        stStorm.PlainConfirmStreak = 3;
        for (int i = 0; i < TakeoverPolicy.MaxRestartsPerWindow; i++) {
            TakeoverPolicy.RecordRestart(stStorm.RestartHistoryMonoMs, 10000 + i * 1000);
        }
        var dStorm = TakeoverPolicy.Decide(BaseSnap(200000, t0.AddSeconds(200), plain), stStorm);
        Assert(dStorm.Category == "degraded" && dStorm.Reason == "restart-budget-exhausted", "storm gate: " + dStorm.Reason);
        var dAfterHour = TakeoverPolicy.Decide(BaseSnap(200000 + TakeoverPolicy.RestartWindowMs, t0.AddHours(2), plain), stStorm);
        // Wall jump triggers wake-grace first; advance past 30s wake grace.
        var dRecovered = TakeoverPolicy.Decide(BaseSnap(235000 + TakeoverPolicy.RestartWindowMs, t0.AddHours(2).AddSeconds(35), plain), stStorm);
        Assert(dRecovered.Action == TakeoverActionKind.Takeover, "storm gate recovered after window: " + dRecovered.Reason);

        // 7. Enhanced instance without node attached -> Attach (never restart!).
        var enh = new ClientInstance { Key = new InstanceKey(777, t0.AddSeconds(20).ToFileTimeUtc()), Kind = ClientKind.Enhanced, Mode = "managed" };
        var enhSnap = BaseSnap(80000, t0.AddSeconds(80), enh);
        enhSnap.VerifiedCdpPort = 51234;
        var dAttach = TakeoverPolicy.Decide(enhSnap, new SupervisorState { WatchAfterUtc = t0 });
        Assert(dAttach.Action == TakeoverActionKind.Attach && dAttach.Port == 51234, "auto attach enhanced: " + dAttach.Reason);
    }

    static void TestSemanticSessionActivity() {
        string dir = Path.Combine(Path.GetTempPath(), "pt-sem-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try {
            LoginCheck.ClearSessionCache();
            DateTime now = DateTime.UtcNow;
            string todayDir = Path.Combine(dir, Path.Combine(now.Year.ToString("0000"), Path.Combine(now.Month.ToString("00"), now.Day.ToString("00"))));
            Directory.CreateDirectory(todayDir);

            // Case A: Guardian initialization alone must be quiet, even with a large compaction record.
            string guardianFile = Path.Combine(todayDir, "rollout-guardian-bootstrap.jsonl");
            string bigCompaction = new string('A', 120000);
            File.WriteAllText(guardianFile,
                "{\"timestamp\":\"2026-12-21T14:36:29.731Z\",\"ordinal\":0,\"type\":\"session_meta\",\"payload\":{\"originator\":\"Codex Desktop\",\"source\":{\"subagent\":{\"other\":\"guardian\"}}}}\n" +
                "{\"timestamp\":\"2026-12-21T14:36:29.732Z\",\"ordinal\":1,\"type\":\"response_item\",\"payload\":{\"type\":\"compaction\",\"encrypted_content\":\"" + bigCompaction + "\"}}\n" +
                "{\"timestamp\":\"2026-12-21T14:36:29.747Z\",\"ordinal\":2,\"type\":\"event_msg\",\"payload\":{\"type\":\"thread_settings_applied\"}}\n");
            string s1 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-20).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            Assert(s1 == "quiet", "3-line guardian bootstrap must be quiet, got: " + s1);

            // Case B: CLI session actively writing -> MUST be quiet (does not block Desktop)!
            string cliFile = Path.Combine(todayDir, "rollout-cli.jsonl");
            File.WriteAllText(cliFile,
                "{\"timestamp\":\"2026-12-21T14:36:30.000Z\",\"type\":\"session_meta\",\"payload\":{\"originator\":\"codex_cli_rs\",\"source\":\"cli\"}}\n" +
                "{\"timestamp\":\"2026-12-21T14:36:30.100Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\"}}\n");
            string s2 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-20).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            Assert(s2 == "quiet", "CLI session must not block Desktop, got: " + s2);

            // Case C: Active guardian with open task_started -> MUST be active-turn!
            string activeGuardian = Path.Combine(todayDir, "rollout-guardian-active.jsonl");
            File.WriteAllText(activeGuardian,
                "{\"timestamp\":\"2026-12-21T14:37:38.000Z\",\"type\":\"session_meta\",\"payload\":{\"originator\":\"Codex Desktop\",\"source\":{\"subagent\":{\"other\":\"guardian\"}}}}\n" +
                "{\"timestamp\":\"2026-12-21T14:37:38.100Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\"}}\n");
            string s3 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-20).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            Assert(s3 == "active-turn", "active guardian must be active-turn, got: " + s3);

            // Case D: Long-running task silent for 45 seconds (mtime > 20s old!) -> MUST STILL be active-turn!
            File.SetLastWriteTimeUtc(activeGuardian, now.AddSeconds(-45));
            string s4 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-20).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            Assert(s4 == "active-turn", "45s silent open turn must still be active-turn, got: " + s4);

            // Case E: Task completes -> recent cooldown (2s old -> active-recent), then 6s old -> quiet!
            File.AppendAllText(activeGuardian,
                "{\"timestamp\":\"2026-12-21T14:38:25.000Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_complete\"}}\n");
            File.SetLastWriteTimeUtc(activeGuardian, now.AddSeconds(-2));
            string s5 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-15).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            Assert(s5 == "active-recent", "2s after task_complete should be active-recent, got: " + s5);
            File.SetLastWriteTimeUtc(activeGuardian, now.AddSeconds(-6));
            string s6 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-15).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            Assert(s6 == "quiet", "6s after task_complete should be quiet, got: " + s6);

            // Case F: historical logs use file mtime, not the date of thread creation.
            string oldDir = Path.Combine(dir, @"2024\01\01");
            Directory.CreateDirectory(oldDir);
            for (int i = 0; i < 1500; i++) {
                string path = Path.Combine(oldDir, "old-" + i + ".jsonl");
                File.WriteAllText(path, "{}\n");
                File.SetLastWriteTimeUtc(path, now.AddDays(-60));
            }
            var sw = Stopwatch.StartNew();
            string s7 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-15).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            sw.Stop();
            Assert(s7 == "quiet" && sw.ElapsedMilliseconds < 250, "old history metadata: state=" + s7 + " ms=" + sw.ElapsedMilliseconds);
            File.AppendAllText(Path.Combine(oldDir, "old-99.jsonl"),
                "{\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\"}}\n");
            string s8 = LoginCheck.InspectSessionActivity(dir, now.AddSeconds(-15).Ticks, now.AddSeconds(-5).Ticks, now.AddMinutes(-15).Ticks);
            Assert(s8 == "active-turn", "resumed thread in historical folder: " + s8);
        } finally {
            try { Directory.Delete(dir, true); } catch (Exception) { }
        }
    }

    sealed class MockHeld : IHeldProcess {
        public int Pid { get; set; }
        public long BirthFileTime { get; set; }
        public string ExePath { get; set; }
        public bool Alive = true;
        public bool Terminated;
        public int CloseRequests;
        public Action OnClose;
        public bool IsAlive() { return Alive; }
        public bool WaitForExit(int ms) { return !Alive; }
        public bool VerifyStillMatches(int s) { return Alive; }
        public bool RequestClose(IntPtr h) { CloseRequests++; if (OnClose != null) OnClose(); return true; }
        public bool TerminateVerified() { Terminated = true; Alive = false; return true; }
        public void Dispose() { }
    }

    sealed class MockHost : ISupervisorHost {
        public long NowMs = 10000;
        public DateTime NowUtc = new DateTime(2026, 12, 21, 14, 36, 20, DateTimeKind.Utc);
        public MockHeld Held;
        public List<ClientInstance> LiveInstances = new List<ClientInstance>();
        public bool Visible = true;
        public string Session = "quiet";
        public int Activations;
        public int NodeStarts;
        public Action<long> OnSleepTick;
        public Action OnSessionScan;

        public long MonoNowMs() { return NowMs; }
        public DateTime UtcNow() { return NowUtc; }
        public int CurrentSessionId() { return 1; }
        public StoreAppInfo ResolveStoreApp() { return new StoreAppInfo { AppId = Win32Native.CodexAppId, ExePath = @"C:\WindowsApps\OpenAI.Codex_1__2p2nqsd0c76g0\app\ChatGPT.exe", ExeName = "ChatGPT", Version = "1" }; }
        public string ResolveNodeRuntime(StoreAppInfo app) { return "mock-node.exe"; }
        public bool TryEnumerateInstances(StoreAppInfo app, out List<ClientInstance> list) { list = new List<ClientInstance>(LiveInstances); return true; }
        public int FindVerifiedCdpPort(StoreAppInfo app, int pid, out string st) { st = "verified"; return 43210; }
        public string InspectSessionActivity() {
            if (OnSessionScan != null) OnSessionScan();
            return Session;
        }
        public bool IsAtLogin(long ticks) { return false; }
        public bool HasAnyVisibleAppWindow(int pid) { return Visible; }
        public IntPtr FindMainAppWindow(int pid) { return Visible ? new IntPtr(100) : IntPtr.Zero; }
        public string WindowBlockReason(int pid, IntPtr allowed) { return (allowed == IntPtr.Zero && Visible) ? "still-visible" : ""; }
        public IHeldProcess OpenVerifiedProcess(InstanceKey key, StoreAppInfo app, bool term) { return Held; }
        public uint ActivateStoreApp(StoreAppInfo app) {
            Activations++;
            LiveInstances = new List<ClientInstance> {
                new ClientInstance { Key = new InstanceKey(9001, NowUtc.ToFileTimeUtc()), Kind = ClientKind.Enhanced, Mode = "managed" }
            };
            return 9001;
        }
        public Process StartNodeRenderer(string nodeExe, int port, string runId) { NodeStarts++; return Process.GetCurrentProcess(); }
        public bool IsEnabled() { return true; }
        public bool IsPaused() { return false; }
        public bool IsWatchEnabled() { return true; }
        public bool IsLoginConflictEnabled() { return false; }
        public void Sleep(int ms) {
            NowMs += ms;
            NowUtc = NowUtc.AddMilliseconds(ms);
            if (OnSleepTick != null) OnSleepTick(NowMs);
        }
        public void Trace(string runId, string src, string msg) { }
        public void ReportStatus(string s) { }
        public void WriteAttachedPid(int pid) { }
        public void ClearAttachedPid() { }
    }

    static void TestExecutorFlows() {
        // Flow 1: Electron hides on WM_CLOSE, stays resident -> guarded terminate after 1.8s -> activate -> attach.
        var host1 = new MockHost();
        var plain = MakePlain(500, host1.NowUtc.AddSeconds(-2));
        host1.LiveInstances = new List<ClientInstance> { plain };
        host1.Held = new MockHeld { Pid = 500, BirthFileTime = plain.Key.BirthFileTime, OnClose = delegate { host1.Visible = false; } };
        host1.OnSleepTick = delegate(long ms) { if (!host1.Held.Alive) host1.LiveInstances.RemoveAll(delegate(ClientInstance c) { return c.Key.Pid == 500; }); };
        var exec1 = new TakeoverExecutor(host1);
        var res1 = exec1.ExecuteTakeover(plain, false, false, "abcdef012345");
        Assert(res1.Succeeded && host1.Held.Terminated && host1.Activations == 1 && host1.NodeStarts == 1, "resident hide->terminate->activate: outcome=" + res1.Outcome);
        Assert(host1.NowMs - 10000 < 3500, "resident flow stayed fast (<3.5s), elapsed=" + (host1.NowMs - 10000));

        // Flow 2: Window reappears 600ms after hiding -> MUST abort without terminating, then retry succeeds!
        var host2 = new MockHost();
        var plain2 = MakePlain(501, host2.NowUtc.AddSeconds(-2));
        host2.LiveInstances = new List<ClientInstance> { plain2 };
        host2.Held = new MockHeld { Pid = 501, BirthFileTime = plain2.Key.BirthFileTime, OnClose = delegate { host2.Visible = false; } };
        host2.OnSleepTick = delegate(long ms) { if (ms >= 10600 && !host2.Visible) host2.Visible = true; };
        var exec2 = new TakeoverExecutor(host2);
        var res2 = exec2.ExecuteTakeover(plain2, false, false, "abcdef012346");
        Assert(!res2.Succeeded && res2.Outcome == "window-reopened" && !host2.Held.Terminated && host2.Activations == 0, "reopened window must never terminate: " + res2.Outcome);

        // Retry on the SAME instance once window stays hidden -> succeeds!
        host2.OnSleepTick = delegate(long ms) { if (!host2.Held.Alive) host2.LiveInstances.RemoveAll(delegate(ClientInstance c) { return c.Key.Pid == 501; }); };
        var res2b = exec2.ExecuteTakeover(plain2, false, false, "abcdef012347");
        Assert(res2b.Succeeded && host2.Held.Terminated && host2.Activations == 1, "retry on same instance succeeded: outcome=" + res2b.Outcome);

        // Flow 3: Real session turn starts while hidden -> aborts immediately without terminating!
        var host3 = new MockHost();
        var plain3 = MakePlain(502, host3.NowUtc.AddSeconds(-2));
        host3.LiveInstances = new List<ClientInstance> { plain3 };
        host3.Held = new MockHeld { Pid = 502, BirthFileTime = plain3.Key.BirthFileTime, OnClose = delegate { host3.Visible = false; host3.Session = "active-turn"; } };
        var exec3 = new TakeoverExecutor(host3);
        var res3 = exec3.ExecuteTakeover(plain3, false, false, "abcdef012348");
        Assert(!res3.Succeeded && res3.Outcome == "session-became-busy" && !host3.Held.Terminated, "session became busy must abort: " + res3.Outcome);

        // A re-show between the last visibility check and the end of the disk scan.
        var host4 = new MockHost();
        var plain4 = MakePlain(503, host4.NowUtc.AddSeconds(-2));
        host4.LiveInstances.Add(plain4);
        host4.Held = new MockHeld { Pid = 503, BirthFileTime = plain4.Key.BirthFileTime,
            OnClose = delegate { host4.Visible = false; } };
        host4.OnSessionScan = delegate { if (host4.Held.CloseRequests > 0) host4.Visible = true; };
        var res4 = new TakeoverExecutor(host4).ExecuteTakeover(plain4, false, false, "abcdef012349");
        Assert(res4.Outcome == "window-reopened" && !host4.Held.Terminated && host4.Activations == 0,
            "reopened during session scan: " + res4.Outcome);
    }
}
