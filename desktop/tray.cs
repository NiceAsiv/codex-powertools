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

// Only these fixed choices cross the existing tray/renderer child pipes.
// Native consent is required for sign-in, automatic restart and force-quit.
internal sealed class StartupSettings {
    readonly string root, startup;
    internal StartupSettings(string root, string startup) { this.root = root; this.startup = startup; }
    internal bool AtLogin { get; private set; }
    internal void Refresh() {
        AtLogin = false;
        AtLogin = TrayStartup.Enabled(startup, root);
    }
    bool Has(string name) { return File.Exists(Path.Combine(root, name)); }
    void Set(string name, bool value) {
        string path = Path.Combine(root, name);
        if (!value) File.Delete(path);
        else if (!Has(name)) using (new FileStream(path, FileMode.CreateNew, FileAccess.Write)) { }
    }
    internal bool Launch { get { return AtLogin && Has("launch-at-login.enabled"); } }
    internal bool Watch { get { return Has("new-window.enabled"); } }
    // The pre-split login-conflict flag is not consent for the new advanced option.
    internal bool LoginForce { get { return Launch && Has("login-force.enabled"); } }
    internal bool ColdForce { get { return Watch && Has("new-window-force.enabled"); } }

    internal string State(bool paused) {
        return (AtLogin ? (Launch ? "2" : "1") : "0") + (Watch ? "1" : "0") +
            (LoginForce ? "1" : "0") + (ColdForce ? "1" : "0") + (paused ? "0" : "1");
    }
    internal static bool Parse(string line, out string id, out string action) {
        id = action = null;
        if (line == null || line.Length > 32) return false;
        var m = System.Text.RegularExpressions.Regex.Match(line,
            @"\APT1 (0|[0-9a-f]{12}) (read|login[012]|watch[01]|loginForce[01]|coldForce[01])\z");
        if (!m.Success) return false;
        id = m.Groups[1].Value;
        action = m.Groups[2].Value;
        return id != "0" || action == "read";
    }
    internal string Apply(string action, Func<string,bool> confirm) {
        Refresh();
        switch (action) {
        case "read": return "ok";
        case "login0": case "login1": case "login2":
            if (!confirm(action)) return "cancel";
            var shortcut = Path.Combine(startup, TrayStartup.Shortcut);
            if (File.Exists(shortcut) && !TrayStartup.Enabled(startup, root)) return "error";
            if (action != "login2" || !Launch) Set("login-force.enabled", false);
            if (action != "login2") Set("launch-at-login.enabled", false);
            TrayStartup.Set(startup, root, action != "login0");
            Refresh();
            if (action == "login2" && AtLogin) Set("launch-at-login.enabled", true);
            return State(false)[0] == action[5] ? "ok" : "error";
        case "watch1":
            if (Watch) return "ok";
            if (!confirm(action)) return "cancel";
            Set("new-window-force.enabled", false);
            Set("new-window.enabled", true);
            break;
        case "watch0":
            Set("new-window-force.enabled", false);
            Set("new-window.enabled", false);
            break;
        case "loginForce1":
            if (!Launch || !confirm(action)) return "cancel";
            Refresh();
            if (!Launch) return "error";
            Set("login-force.enabled", true);
            break;
        case "loginForce0": Set("login-force.enabled", false); break;
        case "coldForce1":
            if (!Watch || !confirm(action)) return "cancel";
            if (!Watch) return "error";
            Set("new-window-force.enabled", true);
            break;
        case "coldForce0": Set("new-window-force.enabled", false); break;
        default: return "error";
        }
        return "ok";
    }
}

// The first click of a double-click must never display a flyout over Codex.
internal sealed class TrayClicks : IDisposable {
    readonly System.Windows.Forms.Timer delay = new System.Windows.Forms.Timer();
    readonly Action menu, show;
    public TrayClicks(Action menu, Action show) {
        this.menu = menu; this.show = show;
        delay.Interval = SystemInformation.DoubleClickTime;
        delay.Tick += delegate { Flush(); };
    }
    internal void Click(MouseButtons button, bool twice) {
        delay.Stop();
        if (button == MouseButtons.Right) menu();
        else if (button == MouseButtons.Left) {
            if (twice) show(); else delay.Start();
        }
    }
    internal void Flush() { if (delay.Enabled) { delay.Stop(); menu(); } }
    public void Dispose() { delay.Dispose(); }
}

sealed class PowerTools : ApplicationContext {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly FirstWindowSignal firstWindow;
    readonly DesktopStartup desktopStartup = new DesktopStartup();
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
    bool checkOldPid = true;
    bool loginPending;
    bool runtimeInBackground;
    readonly StartupSettings startup;
    readonly TrayClicks clicks;
    readonly SynchronizationContext ui = new WindowsFormsSynchronizationContext();
    bool hasAnyClient;
    bool hasPlainClient;
    bool canSkipCurrent;
    InstanceKey currentPlainKey;
    InstanceKey readyLogged;
    IHeldProcess reopenProcess;
    string runId = Guid.NewGuid().ToString("N").Substring(0, 12);
    string lastDecisionKey = "";
    string lastError;
    string state;
    PanelUI.Flyout menu;
    bool reopen;
    volatile bool paused;

    string FileIn(string file) { return Path.Combine(root, file); }
    bool LoginEnabled { get { return startup.Launch; } }
    bool ResolveLogin { get { return startup.LoginForce; } }
    bool WatchNew { get { return startup.Watch; } }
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
            bool attached = state == "PowerTools 已加载" || state == "输入框已连接" || state == "已连接后台实例";
            menu.Refresh(state, reopen, hasAnyClient, attached && NodeAlive, Busy, !paused, canSkipCurrent);
        }
    }

    void ShowPanel() {
        try {
            bool english=PanelUI.TrayLanguage.English();
            if (menu != null && menu.English != english) {menu.Close();menu=null;}
            if (menu == null) menu = new PanelUI.Flyout(Command,null,english);
            icon.Text = "Codex PowerTools · " + PanelUI.TrayLanguage.Status(state,english);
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
            case "settings":
                if (ShowCodex() && !SendSettings("0", "open")) Status("操作未完成，请重试");
                return;
            case "auto":
                lock (stateLock) { supState.WatchAfterUtc = DateTime.UtcNow; }
                paused = !paused;
                if (paused) {
                    loginPending = false;
                    File.WriteAllText(FileIn("paused"), "1");
                    if (reopen) CancelWait();
                } else File.Delete(FileIn("paused"));
                SendSettings("0", "ok");
                if (!Busy && !NodeAlive) Status(paused ? "已暂停" : hasAnyClient ? "当前窗口未加载" : "等待新窗口");
                break;
            case "cancel": CancelWait(); break;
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
            case "open":
                if (!paused && !hasAnyClient && !Busy) DispatchOpen("manual-open");
                break;
            }
            SyncPanel();
        } catch (Exception) { Status("操作未完成，请重试"); }
    }

    bool ShowCodex(bool openIfAbsent = false) {
        if (menu != null) menu.Hide();
        StoreAppInfo app = GetAppInfo(false);
        List<ClientInstance> instances;
        if (app == null || !host.TryEnumerateInstances(app, out instances) || instances == null) return false;
        // Only a deliberate double-click may also start a missing client.
        // A failed restore or uncertain probe must never launch another one.
        if (openIfAbsent && instances.Count == 0 && !paused && !reopen && !Busy) {
            DispatchOpen("tray-double-click");
            return true;
        }
        foreach (var item in instances) {
            if (attachedInstance != null && !item.Key.Equals(attachedInstance)) continue;
            if (instances.Count > 1 && attachedInstance == null) return false;
            if (item.Kind == ClientKind.Other) continue;
            // Only restore a known main window. Do not activate a new process.
            return LoginCheck.RestoreMainWindow(item.Key.Pid, item.MainWindow);
        }
        return false;
    }

    void Adopt(TakeoverResult res) {
        if (nodeProcess != null) { try { nodeProcess.Dispose(); } catch (Exception) { } }
        nodeProcess = res.NodeProcess;
        runtimeInBackground = false;
        attachedInstance = res.AttachedInstance;
        nodeProcess.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e) {
            string id, action;
            if (!StartupSettings.Parse(e.Data, out id, out action)) return;
            ui.Post(delegate { OnSetting((Process)sender, id, action); }, null);
        };
        nodeProcess.BeginOutputReadLine();
    }

    void SyncVisibility(bool background) {
        lock (stateLock) {
            if (runtimeInBackground == background || !NodeAlive) return;
            try {
                nodeProcess.StandardInput.WriteLine(background ? "PT1 background" : "PT1 foreground");
                nodeProcess.StandardInput.Flush();
                runtimeInBackground = background;
                Trace("event=visibility state=" + (background ? "background" : "foreground"));
            } catch (System.IO.IOException) { } catch (InvalidOperationException) { }
        }
    }

    bool SendSettings(string id, string result) {
        lock (stateLock) {
            try {
                if (!NodeAlive) return false;
                nodeProcess.StandardInput.WriteLine("PT1 " + id + " " + result + " " + startup.State(paused));
                nodeProcess.StandardInput.Flush();
                return true;
            } catch (Exception) { return false; }
        }
    }

    bool confirming;
    void OnSetting(Process child, string id, string action) {
        if (child != nodeProcess || !NodeAlive || confirming) return;
        confirming = true;
        string result = "error";
        try {
            result = startup.Apply(action, delegate(string choice) {
                bool accepted = PanelUI.Flyout.Confirm(choice);
                return accepted && child == nodeProcess && NodeAlive && File.Exists(FileIn("launcher.enabled"));
            });
            if (!LoginEnabled) loginPending = false;
            if (result == "ok" && (action == "watch0" || action == "watch1")) {
                lock (stateLock) { supState.WatchAfterUtc = DateTime.UtcNow; }
            }
        } catch (Exception ex) {
            Trace("event=settings-error type=" + ex.GetType().Name);
            try { startup.Refresh(); } catch (Exception) { }
        } finally { confirming = false; }
        if (child == nodeProcess) SendSettings(id, result);
    }

    // Reuse the tray's cancellable "reopen once" action after an in-place
    // update. Bind it to a verified, non-terminating handle, not a PID alone.
    internal static IHeldProcess BindReopen(string[] args, ISupervisorHost host, StoreAppInfo app) {
        List<ClientInstance> live;
        if (args.Length != 3 || args[0] != "--reopen-once" || app == null || host.IsPaused() ||
            !host.IsEnabled() || !host.TryEnumerateInstances(app, out live) || live == null ||
            live.Count != 1 || live[0].Kind != ClientKind.Plain) return null;
        InstanceKey key = live[0].Key;
        if (key.Pid.ToString(CultureInfo.InvariantCulture) != args[1] ||
            key.BirthFileTime.ToString(CultureInfo.InvariantCulture) != args[2]) return null;
        return host.OpenVerifiedProcess(key, app, false);
    }

    PowerTools(string[] args) {
        name = File.ReadAllText(FileIn("app.name")).Trim();
        if (name != "ChatGPT" && name != "Codex") throw new InvalidDataException();
        paused = File.Exists(FileIn("paused"));
        startup = new StartupSettings(root, Environment.GetFolderPath(Environment.SpecialFolder.Startup));
        try { startup.Refresh(); } catch (Exception) { }
        host = new NativeSupervisorHost(root, TraceWith,
            delegate { return paused; },
            delegate { return WatchNew; },
            delegate { return ResolveLogin; });
        executor = new TakeoverExecutor(host);
        firstWindow = new FirstWindowSignal(delegate {
            firstShowMs = host.MonoNowMs();
            timer.Interval = 1;
        });

        supState.WatchAfterUtc = started;
        supState.LoginStartUtc = started;
        supState.StartedMonoMs = host.MonoNowMs();

        Trace("event=start version=__PT_VERSION__ mode=supervisor paused=" + paused + " watch=" + WatchNew + " login=" + LoginEnabled + " loginConflict=" + ResolveLogin);
        Trace("event=cold-policy method=" + (startup.ColdForce ? "guarded-close" : "foreground-quit"));
        image = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        icon.Icon = image;
        clicks = new TrayClicks(ShowPanel, delegate {
            try { ShowCodex(true); } catch (Exception) { Status("操作未完成，请重试"); }
        });
        icon.MouseClick += delegate(object sender, MouseEventArgs e) { clicks.Click(e.Button, false); };
        icon.MouseDoubleClick += delegate(object sender, MouseEventArgs e) { clicks.Click(e.Button, true); };
        Status("等待新窗口");
        icon.Visible = true;

        // Only the per-user Windows Startup shortcut supplies --login.
        // Never schedule a login launch in Tick, including after Ctrl+Q.
        if (args.Length==1 && args[0]=="--login" && !paused && LoginEnabled) {
            loginPending = true;
        }
        if (args.Length == 3 && args[0] == "--reopen-once") {
            reopenProcess = BindReopen(args, host, GetAppInfo(false));
            reopen = supState.ReopenClientSeen = reopenProcess != null;
            Trace(reopen ? "event=reopen-once state=armed" : "event=reopen-once state=skipped");
        }

        // Probe on the first message loop turn at sign-in. Do not add a delay
        // that just lets a second startup entry open a competing window.
        timer.Interval = loginPending ? 1 : 500;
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

    void ClearReopen() {
        reopen = false;
        lock (stateLock) { supState.ReopenClientSeen = false; }
        if (reopenProcess != null) { reopenProcess.Dispose(); reopenProcess = null; }
    }

    void CancelWait() {
        ClearReopen();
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

    void UpdateTimerCadence(bool fast, int transitionMs = 500) {
        int want = fast ? transitionMs : 1800;
        if (timer.Interval != want) timer.Interval = want;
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
            TakeoverResult res = executor.AttachExisting(target, rid);
            if (res.Succeeded && res.NodeProcess != null) {
                lock (stateLock) {
                    Adopt(res);
                }
            }
        });
    }

    void DispatchOpen(string reason) {
        loginPending = false;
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
                if (reason == "login-launch" && !res.Succeeded) {
                    TakeoverPolicy.PreserveSignInClients(supState, host.UtcNow());
                    TraceWith(rid, "tray", "event=sign-in result=" + res.Outcome + " retry=False");
                }
                if (res.Succeeded && res.NodeProcess != null) {
                    Adopt(res);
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
                    Adopt(res);
                    supState.RestartUnconfirmed = true;
                    supState.LastAttemptMonoMs = now;
                    supState.PostLaunchGraceUntilMonoMs = now + TakeoverPolicy.PostLaunchGraceMs;
                } else {
                    TakeoverPolicy.RecordUnfinished(supState, target.Key, res, now);
                    supState.LastFocus = null;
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
                if (attachedInstance != null) host.ClearStalePid(attachedInstance.Pid, null);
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
        if (checkOldPid && probeOk && !nodeAlive) {
            host.ClearStalePid(0, instances);
            checkOldPid = false;
        }

        hasAnyClient = instances.Count > 0;
        hasPlainClient = instances.Count == 1 && instances[0].Kind == ClientKind.Plain;
        currentPlainKey = hasPlainClient ? instances[0].Key : null;
        if (reopenProcess != null && probeOk) {
            if (hasAnyClient && (!hasPlainClient || currentPlainKey.Pid != reopenProcess.Pid ||
                currentPlainKey.BirthFileTime != reopenProcess.BirthFileTime)) {
                Trace("event=reopen-once state=cancelled reason=client-changed");
                CancelWait();
            } else if (!hasAnyClient && !reopenProcess.WaitForExit(0)) {
                // A missing enumeration result alone never proves exit.
                return;
            }
        }

        bool nodeMounted = nodeAlive && (lstatus == "sidebar-ready" || lstatus == "composer-ready");
        int fastPortHint = 0;
        if (probeOk && instances.Count == 1 && instances[0].Kind == ClientKind.Enhanced && !nodeAlive) {
            // Fast non-blocking check: only dispatch attach worker if DevToolsActivePort exists & listener matches.
            fastPortHint = HasCandidatePortFile(app, instances[0].Key.Pid) ? 1 : 0;
        }

        string sessionState = "quiet";
        bool isAtLogin = false;
        bool eligibleCold = hasPlainClient && !loginPending && WatchNew && currentPlainKey.BornUtc > supState.WatchAfterUtc
            && !currentPlainKey.Equals(supState.PausedInstance);
        bool requireQuit = !startup.ColdForce;
        bool canQuit = eligibleCold && requireQuit && TakeoverPolicy.CanRequestQuit(instances[0], host.UtcNow());
        bool desktopReady = false;
        if (probeOk && hasPlainClient && !paused && !reopen) {
            if (loginPending && LoginEnabled && ResolveLogin) {
                try { isAtLogin = host.IsAtLogin(currentPlainKey.BornUtc.Ticks); } catch (Exception) { isAtLogin = false; }
            }
            if (canQuit && instances[0].HasVisibleWindow && string.IsNullOrEmpty(instances[0].WindowBlock)) {
                DateTime checkedAt = host.UtcNow();
                desktopReady = desktopStartup.Ready(currentPlainKey, checkedAt);
                if (desktopReady) {
                    if (!currentPlainKey.Equals(readyLogged)) {
                        readyLogged = currentPlainKey;
                        Trace("event=desktop-ready milestone=" + desktopStartup.Marker +
                            " ageMs=" + (long)(checkedAt - currentPlainKey.BornUtc).TotalMilliseconds);
                    }
                    instances[0].QuitTarget = ForegroundQuit.Capture(currentPlainKey.Pid, instances[0].MainWindow);
                }
            }
            if ((eligibleCold && (!requireQuit || instances[0].QuitTarget != null)) || (isAtLogin && ResolveLogin))
                sessionState = host.InspectSessionActivity();
        }

        var snap = new ProbeSnapshot {
            RequireQuit = requireQuit,
            DesktopReady = desktopReady,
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
        bool resident = TakeoverPolicy.IsResident(snap);
        // Reuse the PID-scoped show hint to wake the same renderer on restore.
        firstWindow.Watch(resident ? currentAttached : watchShow ? currentPlainKey : null);
        SyncVisibility(resident);
        if (shownAt != 0) Trace("event=first-show checkMs=" + (host.MonoNowMs() - shownAt) + " reason=" + decision.Reason);

        string dkey = decision.Category + ":" + decision.Reason;
        if (dkey != lastDecisionKey) {
            lastDecisionKey = dkey;
            Trace("event=decision cat=" + decision.Category + " reason=" + decision.Reason +
                " clients=" + instances.Count + " session=" + sessionState);
        }

        canSkipCurrent = hasPlainClient && !paused && !isPausedInstance && WatchNew;

        // Keep the sign-in conflict window only when explicitly requested.
        if (loginPending && instances.Count > 0 && (!hasPlainClient || isPausedInstance || (!ResolveLogin && !WatchNew))) {
            loginPending = false;
        }

        // Update tray status cleanly from current state.
        if (reopen && hasAnyClient) {
            Status("等待你按 Ctrl+Q 退出 Codex");
        } else if (resident) {
            Status("已连接后台实例");
        } else if (nodeAlive && (!probeOk || (instances.Count == 1 && instances[0].Key.Equals(currentAttached)))) {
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
            else if (decision.Reason == "quit-focus") Status("等待 Codex 处于前台");
            else if (decision.Reason == "waiting-desktop-ui") Status("等待 Codex 界面就绪");
            else if (decision.Reason == "quit-settle") Status("正在检查新窗口");
            else if (decision.Reason == "click-activation" && WatchNew) Status("需重新打开 Codex");
            else if (decision.Reason == "quit-unconfirmed" || decision.Reason == "quit-manual" ||
                     decision.Reason == "instance-retry-limit") Status("等待手动重开");
            else if (lstatus == "resident-kept" && hasPlainClient && !instances[0].HasVisibleWindow) Status("已保留后台进程");
            else if (hasPlainClient && lstatus=="session-busy" && decision.Reason=="watch-disabled") Status("等待 Codex 会话空闲");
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

        // Preserve the idle cadence. During first paint, check for foreground
        // readiness promptly and schedule the next full check at the end of
        // the stability interval. Any new input restarts that interval.
        bool needFast = decision.Action != TakeoverActionKind.None
            || (eligibleCold && !isPausedInstance && (!requireQuit || canQuit) &&
                decision.Reason != "instance-retry-limit" && decision.Reason != "quit-unconfirmed")
            || (instances.Count == 1 && instances[0].Kind == ClientKind.Enhanced && !nodeMounted)
            || reopen;
        int transitionMs = 500;
        if (canQuit && !paused && !reopen && (snap.UtcNow - currentPlainKey.BornUtc).TotalSeconds < 10) {
            long stable = supState.LastFocus == null ? 0 : snap.MonoNowMs - supState.FocusSinceMs;
            transitionMs = TakeoverPolicy.ForegroundProbeMs(decision.Reason, stable);
        }
        UpdateTimerCadence(needFast, transitionMs);

        if (decision.Action == TakeoverActionKind.Attach) {
            DispatchAttach(decision.Target, decision.Reason);
        } else if (decision.Action == TakeoverActionKind.Takeover) {
            if (decision.IsLoginConflict) loginPending = false;
            DispatchTakeover(decision.Target, decision.IsLoginConflict, false, decision.Reason);
        } else if (decision.Action == TakeoverActionKind.OpenStore) {
            if (decision.Reason == "reopen-after-exit") {
                ClearReopen();
                Trace("event=reopen-once state=consumed");
            }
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
                    int port; string browserPath;
                    if (Win32Native.ReadPortRecord(path, out port, out browserPath) &&
                        Win32Native.IsLoopbackPortOwnedByPid(port, ownerPid)) return true;
                } catch (Exception) { }
            }
        }
        return false;
    }

    protected override void ExitThreadCore() {
        Trace("event=tray-exit");
        ClearReopen();
        clicks.Dispose();
        firstWindow.Dispose();
        timer.Stop();
        timer.Dispose();
        if (menu != null) menu.Close();
        icon.Visible = false;
        icon.Dispose();
        image.Dispose();
        lock (stateLock) {
            if (nodeProcess != null) {
                if (attachedInstance != null) host.ClearStalePid(attachedInstance.Pid, null);
                try { nodeProcess.StandardInput.Close(); } catch (Exception) { }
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
                    preview.Refresh("PowerTools 已加载",false,true,true,false,true);
                    preview.Snapshot(Path.Combine(Environment.CurrentDirectory, dark ? "tray-dark.png" : "tray-light.png"));
                    preview.CheckMenu();
                    var english = new PanelUI.Flyout(delegate(string action) { commands.Add(action); },dark,true);
                    english.Refresh("PowerTools 已加载",false,true,true,false,true);
                    english.Snapshot(Path.Combine(Environment.CurrentDirectory,dark?"tray-en-dark.png":"tray-en-light.png"));
                    english.CheckMenu();
                    english.Close();
                    if (string.Join(",", commands) != "auto,settings,arm,cancel,open,auto,settings,arm,cancel,open")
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
        TestStartup();
        TestExitRecheck();
        TestCommandLineClassifier();
        TestEndpointChecks();
        TestPolicyDecisionMatrix();
        TestSignInAndResidence();
        TestDelayedDesktop();
        TestBoundReopen();
        TestQuit();
        TestSemanticSessionActivity();
        TestExecutorFlows();
    }

    static void TestStartup() {
        int shows=0, menus=0;
        using (var clicks = new TrayClicks(delegate { menus++; },delegate { shows++; })) {
            clicks.Click(MouseButtons.Left,false);
            clicks.Click(MouseButtons.Left,true);
            clicks.Flush();
            Assert(shows==1 && menus==0,"double-click shows only the window");
            clicks.Click(MouseButtons.Left,false);
            clicks.Flush();
            clicks.Click(MouseButtons.Right,false);
            Assert(shows==1 && menus==2,"single click and right click");
        }
        string id, action;
        foreach(var line in new[] {"PT1 0 login2","PT1 bad watch1","PT1 abcd12345678 watch2",
            "PT1 abcd12345678 login2 more","PT1 abcd12345678 exit","PT1 abcd12345678 coldForce1\n",""})
            Assert(!StartupSettings.Parse(line,out id,out action),"reject invalid tray message");
        Assert(StartupSettings.Parse("PT1 123456abcdef watch0",out id,out action)
            && action=="watch0" && id=="123456abcdef","setting request");

        string dir = Path.Combine(Path.GetTempPath(),"pt-startup-"+Guid.NewGuid().ToString("N"));
        string shortcuts = Path.Combine(dir,"shortcuts");
        Directory.CreateDirectory(dir);
        try {
            var prefs = new StartupSettings(dir,shortcuts);
            Func<string,bool> yes = delegate { return true; };
            Func<string,bool> no = delegate { return false; };
            File.WriteAllText(Path.Combine(dir,"login-conflict.enabled"),"1");
            File.WriteAllText(Path.Combine(dir,"launch-at-login.enabled"),"1");
            Assert(prefs.Apply("read",yes)=="ok" && prefs.State(false)=="00001","orphan flags");
            Assert(prefs.Apply("login2",no)=="cancel" && !Directory.Exists(shortcuts),"native consent");
            Assert(prefs.Apply("coldForce1",yes)=="cancel" && prefs.Apply("loginForce1",yes)=="cancel","parents required");
            Assert(prefs.Apply("login1",yes)=="ok" && prefs.State(false)=="10001","helper only");
            Assert(prefs.Apply("login2",yes)=="ok" && prefs.State(false)=="20001","legacy force off");
            Assert(prefs.Apply("watch1",no)=="cancel" && !prefs.Watch,"watch consent");
            Assert(prefs.Apply("watch1",yes)=="ok" && prefs.State(false)=="21001","both force options off");
            Assert(prefs.Apply("coldForce1",no)=="cancel" && prefs.Apply("loginForce1",no)=="cancel" &&
                prefs.State(false)=="21001","denied force");
            prefs.Apply("loginForce1",yes);
            Assert(prefs.State(false)=="21101","independent conflict option");
            prefs.Apply("coldForce1",yes);
            Assert(prefs.State(true)=="21110","pause keeps preferences");
            prefs.Apply("login1",yes);
            Assert(prefs.State(false)=="11011","helper only revokes login force");
            prefs.Apply("watch0",yes);
            Assert(prefs.State(false)=="10001" && !File.Exists(Path.Combine(dir,"new-window-force.enabled")),
                "watch off revokes force");
            prefs.Apply("watch1",yes);
            prefs.Apply("login2",yes);
            Assert(prefs.State(false)=="21001","re-enabling does not restore force");
            prefs.Apply("login0",yes);
            Assert(!prefs.AtLogin && !File.Exists(Path.Combine(shortcuts,TrayStartup.Shortcut)),"sign-in off");
        } finally { Directory.Delete(dir,true); }
    }

    static void TestEndpointChecks() {
        // Synthetic MIB_TCPROW_OWNER_PID / MIB_TCP6ROW_OWNER_PID. No live client.
        byte[] v4 = new byte[28], v6 = new byte[60];
        v4[0] = 1; v4[4] = 2; v4[8] = 127; v4[11] = 1;
        v4[12] = 0x12; v4[13] = 0x34; v4[24] = 42;
        Assert(Win32Native.AcceptListeners(v4, false, 0x1234,42), "IPv4 loopback");
        Assert(!Win32Native.AcceptListeners(v4, false, 0x1234,43), "wrong PID");
        Assert(!Win32Native.AcceptListeners(v4, false, 0x1235,42), "wrong port");
        v4[8] = 0; v4[11] = 0;
        Assert(!Win32Native.AcceptListeners(v4, false, 0x1234,42), "wildcard IPv4");
        v4[8] = 10; v4[11] = 1;
        Assert(!Win32Native.AcceptListeners(v4, false, 0x1234,42), "external IPv4");
        v6[0] = 1; v6[24] = 0x12; v6[25] = 0x34; v6[52] = 2; v6[56] = 42;
        Assert(!Win32Native.AcceptListeners(v6, true, 0x1234,42), "wildcard IPv6");
        v6[19] = 1;
        Assert(Win32Native.AcceptListeners(v6, true, 0x1234,42), "IPv6 loopback");
        Assert(!Win32Native.AcceptListeners(v6, true, 0x1234,12), "competing IPv6");
        Assert(!Win32Native.AcceptListeners(null, true, 0x1234,42), "unknown IPv6 table");
        v6[0] = 2;
        Assert(!Win32Native.AcceptListeners(v6, true, 0x1234,42), "truncated table");
        string path = "/devtools/browser/aaaaaaaa-1111-2222-3333-444444444444";
        string url = "\"ws://127.0.0.1:40000" + path + "\"";
        string json = "{\"webSocketDebuggerUrl\":" + url + "}";
        Assert(Win32Native.MatchesEndpoint(json,40000,path), "endpoint identity");
        Assert(!Win32Native.MatchesEndpoint(json,40001,path), "endpoint port");
        Assert(!Win32Native.MatchesEndpoint(json.Replace("webSocketDebuggerUrl","other"),40000,path), "unrelated JSON field");
        Assert(!Win32Native.MatchesEndpoint(json.Replace("127.0.0.1","localhost"),40000,path), "host alias");
        Assert(!Win32Native.MatchesEndpoint(json + new string(' ',16384),40000,path), "response limit");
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
        string click = "\"" + exe + "\" type=click&tag=12345678901234567890";
        Assert(CommandLineClassifier.Classify(exe, click, out mode) == ClientKind.Other && mode == "click-activation", "click launch retained");
        Assert(CommandLineClassifier.Classify(exe, click + "&extra=1", out mode) == ClientKind.Other &&
            mode == "unknown-arguments", "never strip extra activation parameters");
        var now = DateTime.UtcNow;
        var clicked = MakePlain(101, now);
        clicked.Kind = ClientKind.Other;
        clicked.Mode = "click-activation";
        Assert(TakeoverPolicy.Decide(BaseSnap(10000, now, clicked), new SupervisorState()).Reason == "click-activation"
            && !TakeoverPolicy.CanRequestQuit(clicked, now), "do not close a click activation");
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

        var signIn = new SupervisorState { WatchAfterUtc = t0, LoginStartUtc = t0 };
        var early = MakePlain(88, t0.AddSeconds(1));
        var login = BaseSnap(2500, t0.AddSeconds(2), early);
        login.LoginEnabled = login.LoginPending = login.IsAtLogin = true;
        Assert(TakeoverPolicy.Decide(login, signIn).Reason=="sign-in-existing", "login off overrides cold watch");
        Assert(TakeoverPolicy.Decide(BaseSnap(19000,t0.AddSeconds(19),early), signIn).Reason=="paused-for-instance",
            "login instance cannot fall through to reconnect after timeout");
        login.ResolveLogin = true;
        var optedIn = new SupervisorState { WatchAfterUtc = t0, LoginStartUtc = t0 };
        Assert(TakeoverPolicy.Decide(login, optedIn).IsLoginConflict, "explicit login consent uses login path");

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
        public Action<int> Wait;
        public int Waits;
        public bool WaitForExit(int ms) {
            Waits++;
            if (Alive && Wait != null) Wait(ms);
            return !Alive;
        }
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
        public int QuitRequests;
        public string QuitResult = "sent";
        public bool RequestedTerminateAccess;
        public Action<long> OnSleepTick;
        public Action OnSessionScan;
        public Func<bool> OnEnumerate;

        public long MonoNowMs() { return NowMs; }
        public DateTime UtcNow() { return NowUtc; }
        public int CurrentSessionId() { return 1; }
        public StoreAppInfo ResolveStoreApp() { return new StoreAppInfo { AppId = Win32Native.CodexAppId, ExePath = @"C:\WindowsApps\OpenAI.Codex_1__2p2nqsd0c76g0\app\ChatGPT.exe", ExeName = "ChatGPT", Version = "1" }; }
        public string ResolveNodeRuntime(StoreAppInfo app) { return "mock-node.exe"; }
        public bool TryEnumerateInstances(StoreAppInfo app, out List<ClientInstance> list) {
            bool ok = OnEnumerate == null || OnEnumerate();
            list = new List<ClientInstance>(LiveInstances);
            return ok;
        }
        public VerifiedEndpoint FindVerifiedCdpPort(StoreAppInfo app, InstanceKey key, out string st) { st = "verified"; return new VerifiedEndpoint(key, 43210, "mock"); }
        public string InspectSessionActivity() {
            if (OnSessionScan != null) OnSessionScan();
            return Session;
        }
        public bool IsAtLogin(long ticks) { return false; }
        public bool HasAnyVisibleAppWindow(int pid) { return Visible; }
        public IntPtr FindMainAppWindow(int pid) { return Visible ? new IntPtr(100) : IntPtr.Zero; }
        public string WindowBlockReason(int pid, IntPtr allowed) { return (allowed == IntPtr.Zero && Visible) ? "still-visible" : ""; }
        public string RequestQuit(ClientInstance target) { QuitRequests++; return QuitResult; }
        public IHeldProcess OpenVerifiedProcess(InstanceKey key, StoreAppInfo app, bool term) {
            RequestedTerminateAccess = term;
            if (Held != null) Held.Wait = Sleep;
            return Held;
        }
        public uint ActivateStoreApp(StoreAppInfo app) {
            Activations++;
            LiveInstances = new List<ClientInstance> {
                new ClientInstance { Key = new InstanceKey(9001, NowUtc.ToFileTimeUtc()), Kind = ClientKind.Enhanced, Mode = "managed" }
            };
            return 9001;
        }
        public Process StartNodeRenderer(string nodeExe, VerifiedEndpoint endpoint, string runId) { NodeStarts++; return Process.GetCurrentProcess(); }
        public bool IsEnabled() { return true; }
        public bool AllowColdForce = true, Paused, Watch = true;
        public bool IsPaused() { return Paused; }
        public bool IsWatchEnabled() { return Watch; }
        public bool IsColdForceEnabled() { return AllowColdForce; }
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

    static void TestDelayedDesktop() {
        // Reproduce a splash that owns keyboard focus for 36 s, outliving
        // the original 12 s quit timeout. No actual window or input needed.
        var born = DateTime.UtcNow.AddSeconds(-41);
        var plain = MakePlain(504, born);
        var st = new SupervisorState { WatchAfterUtc = born.AddSeconds(-1) };
        var snap = BaseSnap(2000, born.AddSeconds(2), plain);
        snap.RequireQuit = true;
        plain.QuitTarget = new QuitFocus(plain.MainWindow, plain.MainWindow, 42);
        string dir = Path.Combine(Path.GetTempPath(), "pt-ready-" + Guid.NewGuid().ToString("N"));
        string day = Path.Combine(dir, born.ToString("yyyy'/'MM'/'dd", CultureInfo.InvariantCulture));
        Directory.CreateDirectory(day);
        try {
            var gate = new DesktopStartup(dir);
            string file = Path.Combine(day, "codex-desktop-" + Guid.NewGuid() + "-504-t0-i1-123456-0.log");
            string milestone = born.AddSeconds(40).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture)
                + " info [electron-message-handler] client.performance.span durationMs=36478.3 name=home_composer_editable rendererWindowAppearance=primary";
            Assert(!gate.Ready(plain.Key, snap.UtcNow), "missing log protects unconfirmed desktop");
            File.WriteAllText(file, "window ready-to-show\n" + milestone.Replace("primary", "secondary") + "\n"
                + milestone.Replace("home_composer_editable", "desktop_startup_splash_v1") + "\n");
            File.WriteAllText(file.Replace("-504-", "-503-"), milestone + "\n");
            for (int n = 2; n <= 40; n++) {
                snap.UtcNow = born.AddSeconds(n);
                snap.MonoNowMs = n * 1000;
                snap.DesktopReady = gate.Ready(plain.Key, snap.UtcNow);
                var wait = TakeoverPolicy.Decide(snap, st);
                Assert(!snap.DesktopReady && wait.Action == TakeoverActionKind.None && st.LastFocus == null,
                    "no shortcut or focus credit while startup is blocked");
                if (n == 21) Assert(wait.Reason == "waiting-desktop-ui", "12:35:09 blocked");
            }
            File.AppendAllText(file, milestone);
            Assert(!gate.Ready(plain.Key, snap.UtcNow), "partial line");
            File.AppendAllText(file, "\r\n");
            snap.DesktopReady = gate.Ready(plain.Key, snap.UtcNow);
            Assert(snap.DesktopReady && gate.Marker == "composer", "primary ready");
            Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-settle", "fresh foreground after splash");
            snap.MonoNowMs += 401;
            snap.UtcNow = born.AddSeconds(40.401);
            Assert(TakeoverPolicy.Decide(snap, st).Action == TakeoverActionKind.Takeover, "eligible after startup");
            Assert(!gate.Ready(new InstanceKey(504, born.AddSeconds(40.1).ToFileTimeUtc()), snap.UtcNow),
                "reused PID cannot inherit readiness");
            snap.UtcNow = born.AddSeconds(46);
            Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-manual", "never close an old window");
        } finally { Directory.Delete(dir, true); }
    }

    static void TestBoundReopen() {
        var host = new MockHost { AllowColdForce = false };
        var plain = MakePlain(504, host.NowUtc.AddMinutes(-1));
        host.LiveInstances.Add(plain);
        host.Held = new MockHeld { Pid = 504, BirthFileTime = plain.Key.BirthFileTime };
        var app = host.ResolveStoreApp();
        var args = new[] { "--reopen-once", "504", plain.Key.BirthFileTime.ToString(CultureInfo.InvariantCulture) };
        Assert(PowerTools.BindReopen(new[] { "--login" }, host, app) == null, "no login replay");
        Assert(PowerTools.BindReopen(new[] { "--reopen-once", "504", "1" }, host, app) == null, "wrong process birth");
        host.LiveInstances.Add(MakePlain(505, host.NowUtc));
        Assert(PowerTools.BindReopen(args, host, app) == null, "ambiguous instance");
        host.LiveInstances.RemoveAt(1);
        using (var held = PowerTools.BindReopen(args, host, app)) {
            Assert(held != null && !host.RequestedTerminateAccess && !held.WaitForExit(0), "wait without termination rights");
            var snap = BaseSnap(host.NowMs, host.NowUtc, plain);
            var st = new SupervisorState();
            snap.ReopenArmed = true;
            Assert(TakeoverPolicy.Decide(snap, st).Reason == "waiting-manual-exit", "original still open");
            plain.HasVisibleWindow = false;
            Assert(TakeoverPolicy.Decide(snap, st).Reason == "waiting-manual-exit", "hidden is not exited");
            host.Held.Alive = false;
            snap.Instances.Clear();
            Assert(held.WaitForExit(0) && TakeoverPolicy.Decide(snap, st).Reason == "reopen-after-exit", "exit confirmed");
            snap.ReopenArmed = st.ReopenClientSeen = false;
            host.LiveInstances.Clear();
            var worker = new TakeoverExecutor(host);
            Assert(worker.OpenAndAttach("777777777777", "reopen-after-exit").Succeeded &&
                host.Activations == 1 && host.NodeStarts == 1, "one activation and one attach");
            host.LiveInstances.Clear();
            Assert(TakeoverPolicy.Decide(snap, st).Reason == "app-not-running", "one use only");
            Assert(host.QuitRequests == 0 && host.Held.CloseRequests == 0 && !host.Held.Terminated, "passive only");
        }
    }

    static void TestExitRecheck() {
        foreach (string scenario in new[] { "unknown", "hidden", "visible", "enhanced", "persistent", "unreadable", "pause", "disabled" }) {
            var host = new MockHost { AllowColdForce = false };
            var target = MakePlain(502, host.NowUtc.AddSeconds(-2));
            target.QuitTarget = new QuitFocus(target.MainWindow, target.MainWindow, 42);
            host.LiveInstances.Add(target);
            host.Held = new MockHeld { Pid = target.Key.Pid, BirthFileTime = target.Key.BirthFileTime };
            host.OnSleepTick = delegate(long ms) {
                if (host.QuitRequests == 1 && host.Held.Alive) {
                    host.Held.Alive = false;
                    host.LiveInstances.Clear();
                }
            };
            // The first snapshot after a normal quit is empty. The next one
            // may fail or still contain a short-lived background process.
            int probes = 0;
            host.OnEnumerate = delegate {
                if (host.Held.Alive || host.Activations > 0) return true;
                probes++;
                if (probes == 2) {
                    if (scenario == "pause") host.Paused = true;
                    if (scenario == "disabled") host.Watch = false;
                    if (scenario == "unknown") return false;
                    if (scenario == "hidden" || scenario == "visible" || scenario == "persistent" || scenario == "enhanced") {
                        var other = MakePlain(503, host.NowUtc);
                        if (scenario == "enhanced") other.Kind = ClientKind.Enhanced;
                        other.HasVisibleWindow = scenario == "visible";
                        if (!other.HasVisibleWindow) other.MainWindow = IntPtr.Zero;
                        host.LiveInstances.Add(other);
                    }
                }
                if (probes == 3 && scenario == "hidden") host.LiveInstances.Clear();
                return probes == 1 || scenario != "unreadable";
            };
            var worker = new TakeoverExecutor(host);
            var result = worker.ExecuteTakeover(target, false, false, "ccddeeffaabb");
            bool recover = scenario == "unknown" || scenario == "hidden";
            string expected = recover ? "attached" : scenario == "unreadable" ? "probe-unknown" :
                scenario == "pause" || scenario == "disabled" ? "cancelled" : "competing-client";
            Assert(result.Outcome == expected && result.Succeeded == recover, "exit recheck " + scenario + ": " + result.Outcome);
            Assert(host.Activations == (recover ? 1 : 0) && host.NodeStarts == host.Activations &&
                host.QuitRequests == 1 && !host.RequestedTerminateAccess && !host.Held.Terminated, "one quit only " + scenario);
            Assert(!recover || probes >= 4, "repeat both empty checks after " + scenario);
            if (scenario == "visible" || scenario == "enhanced")
                Assert(probes == 2, "preserve competing client immediately " + scenario);
            Assert(host.NowMs - 10000 < 2800, "bounded exit checks " + scenario);
        }
    }

    static void TestQuit() {
        var host = new MockHost { AllowColdForce = false };
        var now = host.NowUtc;
        var plain = MakePlain(504, now.AddSeconds(-2));
        host.LiveInstances.Add(plain);
        host.Held = new MockHeld { Pid = 504, BirthFileTime = plain.Key.BirthFileTime };
        var st = new SupervisorState { WatchAfterUtc = now.AddSeconds(-5) };
        var snap = BaseSnap(10000, now, plain);
        snap.RequireQuit = true;
        snap.DesktopReady = true;
        TakeoverPolicy.Decide(snap, st);
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-focus", "background window retained");
        plain.QuitTarget = new QuitFocus(plain.MainWindow, plain.MainWindow, 42);
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-settle", "foreground settling");
        Assert(TakeoverPolicy.ForegroundProbeMs("quit-focus", 0)==125 &&
            TakeoverPolicy.ForegroundProbeMs("session-busy", 0)==500, "fast checks limited to startup");
        snap.MonoNowMs += TakeoverPolicy.ForegroundProbeMs("quit-settle", 0) - 1;
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-settle", "guard is still at least 400ms");
        snap.MonoNowMs++;
        plain.QuitTarget = new QuitFocus(plain.MainWindow, plain.MainWindow, 43);
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-settle", "input invalidates sample");
        snap.MonoNowMs += 500;
        snap.SessionState = "active-turn";
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "session-busy", "active session protected");
        snap.SessionState = "quiet";
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-settle", "recheck after busy");
        snap.MonoNowMs += 500;
        Assert(TakeoverPolicy.Decide(snap, st).Action == TakeoverActionKind.Takeover, "fresh quiet foreground");
        Assert(!TakeoverPolicy.CanRequestQuit(plain, now.AddSeconds(46)), "no delayed shortcut");
        var exec = new TakeoverExecutor(host);
        int commits = 0;
        Func<TakeoverResult> attempt = delegate {
            return exec.ExecuteTakeover(plain, false, false, "qabbbbbbbbbb", delegate { commits++; });
        };
        host.Session = "active-turn";
        Assert(attempt().Outcome == "session-busy" && host.QuitRequests == 0, "session changed");
        host.Session = "quiet";
        host.OnSessionScan = delegate { host.LiveInstances.Add(MakePlain(505, now)); };
        Assert(attempt().Outcome == "quit-target-changed" && host.QuitRequests == 0, "competing instance");
        host.OnSessionScan = null;
        host.LiveInstances.RemoveAt(1);
        int scans = 0;
        host.OnSessionScan = delegate { if (++scans == 2) host.Session = "active-recent"; };
        Assert(attempt().Outcome == "session-busy" && host.QuitRequests == 0, "last moment writing");
        host.OnSessionScan = null;
        host.Session = "quiet";
        host.QuitResult = "focus-changed";
        Assert(attempt().Outcome == "quit-focus-changed" && commits == 0, "last moment foreground change");
        host.QuitResult = "rejected";
        Assert(attempt().Outcome == "quit-rejected" && commits == 0, "failed shortcut not counted as a restart");
        host.QuitResult = "sent";
        var refusal = attempt();
        Assert(refusal.Outcome == "quit-unconfirmed" && commits == 1 && host.Activations == 0, "ignored quit");
        TakeoverPolicy.RecordUnfinished(st, plain.Key, refusal, snap.MonoNowMs);
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "quit-unconfirmed" && st.PausedInstance == null, "do not repeat into a prompt");
        plain.HasVisibleWindow = false;
        TakeoverPolicy.Decide(snap, st);
        Assert(st.AwaitingHide == null, "hide releases visible-window guard");
        plain.HasVisibleWindow = true;
        host.OnSleepTick = delegate(long ms) { host.Visible = false; };
        var resident = attempt();
        Assert(resident.Outcome == "resident-kept" && host.Activations == 0, "wait for actual exit");
        st = new SupervisorState { WatchAfterUtc = now.AddSeconds(-5) };
        TakeoverPolicy.RecordUnfinished(st, plain.Key, resident, snap.MonoNowMs);
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "backoff" && st.PausedInstance == null, "retry distinct from skip");
        for(int i=0;i<31;i++) {
            snap.MonoNowMs += 500;
            snap.UtcNow = snap.UtcNow.AddMilliseconds(500);
            TakeoverPolicy.Decide(snap, st);
        }
        Assert(TakeoverPolicy.Decide(snap, st).Action == TakeoverActionKind.Takeover, "bounded retry after re-show");
        st.PausedInstance = plain.Key;
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "paused-for-instance", "explicit skip persists");
        host.Visible = true;
        long sentAt = host.NowMs;
        host.OnSleepTick = delegate(long ms) {
            host.Visible = false;
            if (ms - sentAt > 5100 && host.Held.Alive) { host.Held.Alive = false; host.LiveInstances.Clear(); }
        };
        Assert(attempt().Succeeded && host.Activations == 1 && host.NodeStarts == 1, "slow normal quit then attach");
        Assert(host.Held.Waits > 0, "normal quit must wait on the original process handle");
        Assert(!host.RequestedTerminateAccess && !host.Held.Terminated && host.Held.CloseRequests == 0, "no close or termination fallback");
        string tmp = Path.Combine(Path.GetTempPath(), "pt-pid-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tmp);
        try {
            var native = new NativeSupervisorHost(tmp, null, null, null, null);
            string pidFile = Path.Combine(tmp,"attached.pid");
            native.WriteAttachedPid(504);
            native.ClearStalePid(101, null);
            Assert(File.Exists(pidFile), "prior exit cannot clear a new pid");
            native.ClearStalePid(504, null);
            Assert(!File.Exists(pidFile), "pid cleared at renderer exit");
            native.WriteAttachedPid(505);
            native.ClearStalePid(0, new List<ClientInstance>{plain});
            Assert(!File.Exists(pidFile), "old pid cleared at startup");
        } finally { Directory.Delete(tmp, true); }
    }

    static void TestSignInAndResidence() {
        var host = new MockHost { AllowColdForce = false };
        var worker = new TakeoverExecutor(host);
        var st = new SupervisorState { LoginStartUtc = host.NowUtc, WatchAfterUtc = host.NowUtc };
        var snap = BaseSnap(host.NowMs, host.NowUtc, null);
        snap.LoginPending = snap.LoginEnabled = true;
        snap.WatchNew = false;
        snap.ProbeOk = false;
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "probe-unknown", "failed probe never starts app");
        snap.ProbeOk = true;
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "login-launch", "sign-in starts client once");
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "app-not-running", "no duplicate sign-in during activation");
        long beforeActivation = host.NowMs;
        Assert(worker.OpenAndAttach("0123456789ab", "login-launch").Succeeded, "sign-in activation");
        Assert(host.NowMs-beforeActivation == 100, "ready endpoint uses the first startup probe");
        var app = host.LiveInstances[0];
        snap.Instances = host.LiveInstances;
        snap.VerifiedCdpPort = 1;
        Assert(TakeoverPolicy.Decide(snap, st).Action == TakeoverActionKind.Attach, "helper can rejoin resident client");
        snap.NodeAttached = true;
        snap.AttachedInstance = app.Key;
        Assert(!TakeoverPolicy.IsResident(snap), "mount required before idle");
        snap.NodeMounted = true;
        for (int i = 0; i < 20; i++) {
            app.HasVisibleWindow = (i % 2) != 0;
            Assert(TakeoverPolicy.Decide(snap, st).Reason == (app.HasVisibleWindow ? "already-attached" : "resident"),
                "hide and restore reuse the same connection");
        }
        app.HasVisibleWindow = false;
        snap.AttachedInstance = new InstanceKey(app.Key.Pid, app.Key.BirthFileTime + 1);
        Assert(!TakeoverPolicy.IsResident(snap), "reused PID is not the connected app");
        snap.Instances.Clear();
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "app-not-running", "Ctrl+Q stays quit");
        var ordinary = MakePlain(723, host.NowUtc.AddSeconds(1));
        snap.Instances.Add(ordinary);
        snap.NodeMounted = snap.NodeAttached = snap.LoginPending = false;
        for (int i = 0; i < 8; i++) {
            snap.MonoNowMs += 1800;
            snap.UtcNow = snap.UtcNow.AddMilliseconds(1800);
            ordinary.HasVisibleWindow = i != 3;
            Assert(TakeoverPolicy.Decide(snap, st).Reason == "watch-disabled", "native taskbar launch stays open");
        }
        Assert(worker.OpenAndAttach("0123456789ab", "tray-double-click").Outcome == "competing-client",
            "concurrent taskbar start wins");
        var race = new SupervisorState { LoginStartUtc = host.NowUtc };
        snap.LoginPending = snap.WatchNew = true;
        Assert(TakeoverPolicy.Decide(snap, race).Reason == "sign-in-existing", "preserve ordinary app without login timing hints");
        snap.LoginPending = false;
        Assert(TakeoverPolicy.Decide(snap, race).Reason == "paused-for-instance", "no delayed cold takeover after sign-in");
        var concurrent = new SupervisorState { WatchAfterUtc = host.NowUtc };
        TakeoverPolicy.PreserveSignInClients(concurrent, snap.UtcNow);
        Assert(TakeoverPolicy.Decide(snap, concurrent).Reason == "existing-instance", "native activation during launch wins");
        snap.LoginPending = true;
        snap.Instances.Clear();
        Assert(TakeoverPolicy.Decide(snap, race).Reason == "app-not-running", "quick quit does not trigger delayed launch");
        Assert(host.Activations == 1 && host.NodeStarts == 1 && host.QuitRequests == 0 && !host.RequestedTerminateAccess,
            "one launch, one worker, no close or force");
        host.Paused = true;
        Assert(!worker.OpenAndAttach("0123456789ab", "tray-double-click").Succeeded, "honor pause");
        host.Paused = false;
        Assert(worker.OpenAndAttach("0123456789ab", "tray-double-click").Succeeded && host.Activations == 2,
            "explicit open after full quit");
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

        var user = new MockHost();
        user.LiveInstances.Add(plain);
        user.Held = new MockHeld { Pid = plain.Key.Pid, BirthFileTime = plain.Key.BirthFileTime,
            OnClose = delegate { user.Visible = false; } };
        var manual = new TakeoverExecutor(user);
        foreach (var busy in new[] {"active-turn","active-recent","unavailable"}) {
            user.Session = busy;
            var result = manual.ExecuteTakeover(plain,false,true,"aaaaaaaaaaaa");
            Assert(result.Outcome == "session-busy" && user.Held.CloseRequests == 0, "manual busy " + busy);
        }
        user.Session = "quiet";
        user.Paused = true;
        Assert(manual.ExecuteTakeover(plain,false,true,"aaaaaaaaaaaa").Outcome == "cancelled", "paused manual");
        user.Paused = false;
        Assert(manual.ExecuteTakeover(plain,false,true,"aaaaaaaaaaaa").Outcome == "quit-manual", "manual never forces");
        user.Visible = true;
        user.AllowColdForce = false;
        Assert(manual.ExecuteTakeover(plain,false,false,"aaaaaaaaaaaa").Outcome == "quit-manual" &&
            user.Held.CloseRequests == 0 && user.QuitRequests == 0, "missing foreground sample leaves window untouched");
        user.AllowColdForce = true;
        user.Visible = true;
        user.OnSleepTick = delegate(long ms) { user.AllowColdForce = false; };
        Assert(manual.ExecuteTakeover(plain,false,false,"aaaaaaaaaaaa").Outcome == "resident-kept", "consent withdrawn");
        Assert(!user.Held.Terminated && user.Activations == 0, "no force without current consent");
        var enhanced = new ClientInstance { Kind=ClientKind.Enhanced, Key=plain.Key };
        Assert(manual.AttachExisting(enhanced,"aaaaaaaaaaaa").Outcome == "client-changed", "stale attach classification");
        user.LiveInstances[0] = enhanced;
        user.Paused = true;
        Assert(!manual.AttachExisting(enhanced,"aaaaaaaaaaaa").Succeeded && user.NodeStarts == 0, "pause cancels attach");
        user.Paused = false;
        Assert(manual.AttachExisting(enhanced,"aaaaaaaaaaaa").Succeeded && user.NodeStarts == 1, "verified reattach");
    }
}
