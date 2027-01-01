# Real-window integration tests for the native C# Supervisor & TakeoverExecutor.
# Uses an isolated temporary WinForms WindowFixture.exe (no real ChatGPT/Codex touched).
# Tests:
#   1. Normal exit on WM_CLOSE -> fast activation, zero terminate.
#   2. Electron hide-to-tray resident -> fast ~1.8s hidden settle -> guarded TerminateProcess(handle) -> activate.
#   3. A guardian bootstrap written after WM_CLOSE does not block a hidden fixture.
#   4. Window reappears while hidden -> NEVER force-kills -> backoff -> retries once idle & succeeds!
#   5. Real task_started written while hidden -> aborts without kill -> waits for task_complete -> retries & succeeds!
#   6. First show of a pending fixture wakes a fresh policy check without waiting for the poll.
#   7. Hide and restore a connected fixture without reopening the app or restarting the worker.
#   8. Fail the second process scan after a normal quit and verify a single handoff.
$ErrorActionPreference='Stop'
$dist=Join-Path $PSScriptRoot 'dist'
$dir=Join-Path ([IO.Path]::GetTempPath()) ('pt-sup-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -ItemType Directory -Path $dir
try {
  $fx=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
  $trayExe=Join-Path $dir 'PowerTools.Tray.exe'
  & "$dist\tray-build.ps1" -OutputFile $trayExe
  if($LASTEXITCODE){throw 'Failed to compile PowerTools.Tray.exe'}

  # 1. Run built-in --self-test (pure policy, CLI/guardian/45s-turn session semantics, mock executor flows)
  $selfProc=Start-Process -FilePath $trayExe -ArgumentList '--self-test' -WorkingDirectory $dir -Wait -PassThru -WindowStyle Hidden
  if($selfProc.ExitCode -ne 0){
    $err=if(Test-Path "$dir\self-test-error.txt"){Get-Content "$dir\self-test-error.txt" -Raw}else{'exit '+$selfProc.ExitCode}
    throw "Self-test failed: $err"
  }
  Write-Output 'OK: PowerTools.Tray.exe --self-test (slow renderer, one-shot reopen, policy, semantic sessions, guardian, 45s open turn, CLI isolation, mock executor)'

  # 2. Run built-in --preview (tray menu light/dark render + command wiring)
  Copy-Item -LiteralPath "$dist\tray-inter.ttf" -Destination "$dir\tray-inter.ttf"
  $prevProc=Start-Process -FilePath $trayExe -ArgumentList '--preview' -WorkingDirectory $dir -Wait -PassThru -WindowStyle Hidden
  if($prevProc.ExitCode -ne 0){
    $err=if(Test-Path "$dir\menu-test-error.txt"){Get-Content "$dir\menu-test-error.txt" -Raw}else{'exit '+$prevProc.ExitCode}
    throw "Preview failed: $err"
  }
  Write-Output 'OK: PowerTools.Tray.exe --preview (dark/light flyout snapshot & menu commands)'

  # 3. Compile real WinForms WindowFixture + Supervisor harness linking activation.cs & supervisor.cs directly.
  $harnessCs=@'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

sealed class ResidentFixtureForm : Form {
    readonly string mode;
    readonly string dir;
    bool reopenedOnce;
    System.Windows.Forms.Timer poll;

    public ResidentFixtureForm(string mode, string dir) {
        this.mode = mode;
        this.dir = dir;
        Text = "CodexFixture";
        Opacity = 0;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Location = new Point(-5000, -5000);
        Size = new Size(40, 40);
        poll = new System.Windows.Forms.Timer { Interval = 100 };
        var end = DateTime.UtcNow.AddSeconds(40);
        poll.Tick += delegate {
            if (mode == "quit-command" && File.Exists(Path.Combine(dir, "quit-request"))) {
                var msg = Message.Create(Handle, 0x100, (IntPtr)Keys.Q, IntPtr.Zero);
                ProcessCmdKey(ref msg, Keys.Control | Keys.Q);
                return;
            }
            if (DateTime.UtcNow > end || File.Exists(Path.Combine(dir, "stop"))) {
                poll.Stop();
                Environment.Exit(0);
            }
            if ((mode == "reopen-once" || mode == "real-turn-on-close") && !Visible && !reopenedOnce && File.Exists(Path.Combine(dir, "reopen-now"))) {
                reopenedOnce = true;
                File.WriteAllText(Path.Combine(dir, "did-reopen"), "1");
                Show();
            }
        };
        poll.Start();
    }

    protected override bool ShowWithoutActivation { get { return true; } }

    protected override bool ProcessCmdKey(ref Message msg, Keys keys) {
        if (mode != "quit-command" || keys != (Keys.Control | Keys.Q)) return base.ProcessCmdKey(ref msg, keys);
        File.WriteAllText(Path.Combine(dir, "quit-handled"), "1");
        poll.Stop();
        Application.ExitThread();
        return true;
    }

    protected override void OnVisibleChanged(EventArgs e) {
        if (mode == "first-show" && Visible)
            File.WriteAllText(Path.Combine(dir, "visible"), Stopwatch.GetTimestamp().ToString());
        base.OnVisibleChanged(e);
    }

    protected override void OnFormClosing(FormClosingEventArgs e) {
        if (mode == "first-show")
            File.WriteAllText(Path.Combine(dir, "closing"), Stopwatch.GetTimestamp().ToString());
        if (mode != "exit-normal" && mode != "first-show") {
            // Simulate Electron hide-to-tray on WM_CLOSE!
            e.Cancel = true;
            Hide();
            if (mode == "guardian-on-close") {
                WriteGuardianBootstrap(dir);
            } else if (mode == "real-turn-on-close" && !reopenedOnce) {
                WriteActiveTurn(dir, false);
            } else if (mode == "reopen-once" && !reopenedOnce) {
                // Schedule window reopen 450ms after hiding.
                var t = new Thread(new ThreadStart(delegate {
                    Thread.Sleep(450);
                    File.WriteAllText(Path.Combine(dir, "reopen-now"), "1");
                }));
                t.IsBackground = true;
                t.Start();
            }
            return;
        }
        base.OnFormClosing(e);
    }

    static void WriteGuardianBootstrap(string dir) {
        DateTime now = DateTime.UtcNow;
        string dayDir = Path.Combine(dir, Path.Combine("sessions",
            Path.Combine(now.Year.ToString("0000"), Path.Combine(now.Month.ToString("00"), now.Day.ToString("00")))));
        Directory.CreateDirectory(dayDir);
        string big = new string('G', 110000);
        File.WriteAllText(Path.Combine(dayDir, "rollout-guardian.jsonl"),
            "{\"timestamp\":\"2026-12-21T14:36:29.731Z\",\"ordinal\":0,\"type\":\"session_meta\",\"payload\":{\"originator\":\"Codex Desktop\",\"source\":{\"subagent\":{\"other\":\"guardian\"}}}}\n" +
            "{\"timestamp\":\"2026-12-21T14:36:29.732Z\",\"ordinal\":1,\"type\":\"response_item\",\"payload\":{\"type\":\"compaction\",\"encrypted_content\":\"" + big + "\"}}\n" +
            "{\"timestamp\":\"2026-12-21T14:36:29.747Z\",\"ordinal\":2,\"type\":\"event_msg\",\"payload\":{\"type\":\"thread_settings_applied\"}}\n");
    }

    static void WriteActiveTurn(string dir, bool complete) {
        DateTime now = DateTime.UtcNow;
        string dayDir = Path.Combine(dir, Path.Combine("sessions",
            Path.Combine(now.Year.ToString("0000"), Path.Combine(now.Month.ToString("00"), now.Day.ToString("00")))));
        Directory.CreateDirectory(dayDir);
        string path = Path.Combine(dayDir, "rollout-user-turn.jsonl");
        if (!complete) {
            File.WriteAllText(path,
                "{\"timestamp\":\"2026-12-21T14:36:29.000Z\",\"type\":\"session_meta\",\"payload\":{\"originator\":\"Codex Desktop\",\"source\":\"vscode\"}}\n" +
                "{\"timestamp\":\"2026-12-21T14:36:29.100Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\"}}\n");
        } else {
            File.AppendAllText(path,
                "{\"timestamp\":\"2026-12-21T14:36:35.000Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_complete\"}}\n");
        }
    }
}

sealed class RealWindowTestHost : ISupervisorHost {
    readonly string dir;
    readonly string fixtureExe;
    readonly int sessionId;
    public int Activations;
    public int NodeStarts;
    public bool ForceAllowed = true;
    public bool FailSecondExitProbe;
    public int ExitProbes;
    public int QuitRequests;
    public string RequestQuit(ClientInstance target) {
        // Simulate only delivery inside the test form. Never send desktop keys.
        if (ForceAllowed || target.ExePath != fixtureExe || target.QuitTarget == null)
            throw new InvalidOperationException("Unexpected quit request");
        QuitRequests++;
        File.WriteAllText(Path.Combine(dir, "quit-request"), "1");
        return "sent";
    }
    public bool SimulatedEnhancedRunning;
    public readonly List<string> Logs = new List<string>();

    public RealWindowTestHost(string dir, string fixtureExe) {
        this.dir = dir;
        this.fixtureExe = fixtureExe;
        using (var self = Process.GetCurrentProcess()) { sessionId = self.SessionId; }
    }

    public long MonoNowMs() { return (long)(Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency); }
    public DateTime UtcNow() { return DateTime.UtcNow; }
    public int CurrentSessionId() { return sessionId; }
    public StoreAppInfo ResolveStoreApp() {
        return new StoreAppInfo {
            AppId = Win32Native.CodexAppId,
            ExePath = fixtureExe,
            ExeName = Path.GetFileNameWithoutExtension(fixtureExe),
            Version = "fixture",
            Profiles = new string[] { dir }
        };
    }
    public string ResolveNodeRuntime(StoreAppInfo app) { return "mock-node.exe"; }
    public bool TryEnumerateInstances(StoreAppInfo app, out List<ClientInstance> instances) {
        if (SimulatedEnhancedRunning) {
            instances = new List<ClientInstance> {
                new ClientInstance {
                    Key = new InstanceKey(999901, DateTime.UtcNow.ToFileTimeUtc()),
                    Kind = ClientKind.Enhanced,
                    Mode = "managed",
                    ExePath = fixtureExe
                }
            };
            return true;
        }
        // Use real Win32Native process enumeration + real PEB command-line read,
        // scoped strictly to our temporary fixture executable so any real ChatGPT/Codex is untouched.
        List<ClientInstance> all;
        if (!Win32Native.TryEnumerateCodexInstances(app, sessionId, out all)) {
            instances = new List<ClientInstance>();
            return false;
        }
        instances = new List<ClientInstance>();
        for (int i = 0; i < all.Count; i++) {
            if (string.Equals(all[i].ExePath, fixtureExe, StringComparison.OrdinalIgnoreCase)) {
                instances.Add(all[i]);
            }
        }
        if (FailSecondExitProbe && instances.Count == 0 && Logs.Contains("exit=normal") && ++ExitProbes == 2)
            return false;
        return true;
    }
    public VerifiedEndpoint FindVerifiedCdpPort(StoreAppInfo app, InstanceKey key, out string portStatus) {
        portStatus = key.Pid == 999901 ? "verified" : "no-port-file";
        return key.Pid == 999901 ? new VerifiedEndpoint(key, 44321, "mock") : null;
    }
    public string InspectSessionActivity() {
        DateTime now = DateTime.UtcNow;
        return LoginCheck.InspectSessionActivity(
            Path.Combine(dir, "sessions"),
            now.AddSeconds(-15).Ticks,
            now.AddSeconds(-1).Ticks,
            now.AddMinutes(-15).Ticks);
    }
    public bool IsAtLogin(long ticks) { return false; }
    public bool HasAnyVisibleAppWindow(int pid) { return LoginCheck.HasAnyVisibleAppWindow(pid); }
    public IntPtr FindMainAppWindow(int pid) { return LoginCheck.FindMainAppWindow(pid); }
    public string WindowBlockReason(int pid, IntPtr allowed) { return LoginCheck.BlockReason(pid, allowed); }
    public IHeldProcess OpenVerifiedProcess(InstanceKey key, StoreAppInfo app, bool forTerminate) {
        return Win32Native.OpenVerifiedProcess(key, app, sessionId, forTerminate);
    }
    public uint ActivateStoreApp(StoreAppInfo app) {
        Activations++;
        SimulatedEnhancedRunning = true;
        return 999901;
    }
    public Process StartNodeRenderer(string nodeExe, VerifiedEndpoint endpoint, string runId) {
        NodeStarts++;
        return Process.GetCurrentProcess();
    }
    public bool IsEnabled() { return true; }
    public bool IsPaused() { return false; }
    public bool IsWatchEnabled() { return true; }
    public bool IsColdForceEnabled() { return ForceAllowed; }
    public bool IsLoginConflictEnabled() { return false; }
    public void Sleep(int ms) { Thread.Sleep(ms); }
    public void Trace(string runId, string src, string msg) { Logs.Add(msg); }
    public void ReportStatus(string s) { }
    public void WriteAttachedPid(int pid) { }
    public void ClearAttachedPid() { }
}

static class SupervisorHarness {
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window,int command);
    static void Assert(bool cond, string msg) {
        if (!cond) throw new InvalidOperationException("Harness assertion failed: " + msg);
    }

    static ClientInstance WaitForPlainFixture(RealWindowTestHost host, int expectedPid, bool visible = true) {
        var app = host.ResolveStoreApp();
        var deadline = DateTime.UtcNow.AddSeconds(10);
        while (DateTime.UtcNow < deadline) {
            List<ClientInstance> list;
            if (host.TryEnumerateInstances(app, out list) && list.Count == 1 &&
                list[0].Key.Pid == expectedPid && list[0].HasVisibleWindow == visible) {
                return list[0];
            }
            Thread.Sleep(80);
        }
        throw new InvalidOperationException("Fixture visibility mismatch for pid " + expectedPid);
    }

    static void CheckFirstShow(RealWindowTestHost host, int pid, string dir, bool useSignal) {
        var pending = WaitForPlainFixture(host, pid, false);
        var st = new SupervisorState { WatchAfterUtc = pending.Key.BornUtc.AddSeconds(-1) };
        var snap = new ProbeSnapshot {
            ProbeOk = true, Enabled = true, WatchNew = true, SessionState = "quiet",
            UtcNow = host.UtcNow(), MonoNowMs = host.MonoNowMs(),
            Instances = new List<ClientInstance> { pending }
        };
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "window-pending", "premature takeover");
        bool tick = false;
        int wakes = 0;
        using (var timer = new System.Windows.Forms.Timer { Interval = 500 })
        using (var signal = new FirstWindowSignal(delegate { wakes++; timer.Interval = 1; })) {
            timer.Tick += delegate {
                if (!host.HasAnyVisibleAppWindow(pid)) return;
                tick = true;
                timer.Stop();
            };
            if (useSignal) {
                signal.Watch(pending.Key);
                signal.Watch(pending.Key);
            }
            timer.Start();
            File.WriteAllText(Path.Combine(dir, "show"), "1");
            var until = DateTime.UtcNow.AddSeconds(5);
            while (!tick && DateTime.UtcNow < until) {
                Application.DoEvents();
                Thread.Sleep(1);
            }
            Assert(tick && wakes == (useSignal ? 1 : 0) && host.Activations == 0, "first show must only wake one check");
            signal.Watch(null);
        }
        var current = WaitForPlainFixture(host, pid);
        Assert(current.Key.Equals(pending.Key), "fixture replaced");
        snap.Instances[0] = current;
        snap.UtcNow = host.UtcNow();
        snap.MonoNowMs = host.MonoNowMs();
        snap.SessionState = "active-turn";
        Assert(TakeoverPolicy.Decide(snap, st).Reason == "session-busy", "signal bypassed busy guard");
        snap.SessionState = host.InspectSessionActivity();
        var d = TakeoverPolicy.Decide(snap, st);
        Assert(d.Action == TakeoverActionKind.Takeover, "expected idle takeover");
        var res = new TakeoverExecutor(host).ExecuteTakeover(d.Target, false, false, "666666666666");
        Assert(res.Succeeded && host.Activations == 1 && host.Logs.Contains("exit=normal"), "first-show handoff");
        long shown = long.Parse(File.ReadAllText(Path.Combine(dir, "visible")));
        long closing = long.Parse(File.ReadAllText(Path.Combine(dir, "closing")));
        Console.WriteLine("Measured fixture visible-to-close ({0}): {1:F0} ms",
            useSignal ? "signal" : "poll", (closing - shown) * 1000.0 / Stopwatch.Frequency);
    }

    static void CheckResidence(RealWindowTestHost host, ClientInstance app) {
        int pid = app.Key.Pid;
        var st = new SupervisorState();
        var snap = new ProbeSnapshot {
            ProbeOk = true, Enabled = true, NodeAttached = true, NodeMounted = true,
            AttachedInstance = app.Key, Instances = new List<ClientInstance> { app }
        };
        // The fixture has the ordinary command line. Supply an already verified
        // connection for the policy while exercising real HWND and PID changes.
        int wakes = 0;
        var elapsed = Stopwatch.StartNew();
        using (var signal = new FirstWindowSignal(delegate { wakes++; })) {
            for (int i = 0; i < 3; i++) {
                ShowWindowAsync(app.MainWindow, 0); // SW_HIDE, fixture only
                var hidden = WaitForPlainFixture(host, pid, false);
                hidden.Kind = ClientKind.Enhanced;
                snap.Instances[0] = hidden;
                snap.UtcNow = host.UtcNow();
                snap.MonoNowMs = host.MonoNowMs();
                Assert(TakeoverPolicy.Decide(snap, st).Reason == "resident", "idle while hidden");
                signal.Watch(hidden.Key);
                ShowWindowAsync(app.MainWindow, 4); // SW_SHOWNOACTIVATE
                var until = DateTime.UtcNow.AddSeconds(4);
                while (wakes == i && DateTime.UtcNow < until) {
                    Application.DoEvents();
                    Thread.Sleep(2);
                }
                Assert(wakes == i + 1, "one wake per restore");
                signal.Watch(null);
                var shown = WaitForPlainFixture(host, pid);
                shown.Kind = ClientKind.Enhanced;
                snap.Instances[0] = shown;
                snap.UtcNow = host.UtcNow();
                snap.MonoNowMs = host.MonoNowMs();
                Assert(shown.Key.Equals(app.Key) && TakeoverPolicy.Decide(snap, st).Reason == "already-attached",
                    "same client after restore");
            }
        }
        Assert(host.Activations == 0 && host.NodeStarts == 0, "no new process on restore");
        Console.WriteLine("OK: three resident hide/restore cycles, same PID, {0} wakes, {1} ms total", wakes, elapsed.ElapsedMilliseconds);
    }

    static void RunScenario(string name, string mode, string fixtureExe) {
        string caseDir = Path.Combine(Path.GetTempPath(), "pt-case-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(caseDir, "sessions"));
        LoginCheck.ClearSessionCache();
        Process proc = null;
        try {
            // Pass NO extra args to fixture (like native ChatGPT.exe); pass mode/dir via env vars!
            var psi = new ProcessStartInfo(fixtureExe, "") {
                WorkingDirectory = caseDir,
                UseShellExecute = false
            };
            psi.EnvironmentVariables["PT_FIXTURE_MODE"] = mode;
            psi.EnvironmentVariables["PT_FIXTURE_DIR"] = caseDir;
            proc = Process.Start(psi);

            var host = new RealWindowTestHost(caseDir, fixtureExe);
            if (mode == "first-show") {
                CheckFirstShow(host, proc.Id, caseDir, name == "first-show-signal");
                Console.WriteLine("OK: real-window scenario " + name);
                return;
            }
            ClientInstance inst = WaitForPlainFixture(host, proc.Id);
            Assert(inst.Kind == ClientKind.Plain && inst.Mode == "no-args", name + ": expected plain no-args");
            if (mode == "stay-connected") {
                CheckResidence(host, inst);
                return;
            }

            var exec = new TakeoverExecutor(host);
            exec.HiddenSettleWatchMs = 900; // fast deterministic test settle

            if (mode == "quit-command") {
                host.ForceAllowed = false;
                host.FailSecondExitProbe = name == "foreground-quit-transient-probe";
                var blocked = exec.ExecuteTakeover(inst, false, false, "777777777770");
                Assert(blocked.Outcome == "quit-manual" && !proc.HasExited && host.HasAnyVisibleAppWindow(proc.Id),
                    "no foreground evidence must preserve normal window");
                inst.QuitTarget = new QuitFocus(inst.MainWindow, inst.MainWindow, 10);
                var handoff = Stopwatch.StartNew();
                var res = exec.ExecuteTakeover(inst, false, false, "777777777771");
                Console.WriteLine("Measured fixture normal quit through simulated reattach: {0} ms", handoff.ElapsedMilliseconds);
                if (host.FailSecondExitProbe) {
                    Assert(host.ExitProbes >= 4 && host.Logs.Exists(delegate(string line) {
                        return line.StartsWith("event=activation-check state=unknown");
                    }), "unknown probe must be logged and followed by two clean scans");
                }
                Assert(res.Succeeded && proc.HasExited && host.QuitRequests == 1 && host.Activations == 1 && host.NodeStarts == 1 &&
                    File.Exists(Path.Combine(caseDir,"quit-handled")) && host.Logs.Contains("exit=normal") &&
                    !host.Logs.Exists(delegate(string line){return line.Contains("resident-terminated") || line.Contains("event=close-request");}),
                    "quit-command normal handoff " + res.Outcome);
            } else if (mode == "exit-normal") {
                IntPtr window = inst.MainWindow;
                Assert(window != IntPtr.Zero, "fixture main window");
                ShowWindowAsync(window,7);
                Assert(SpinWait.SpinUntil(delegate { return IsIconic(window); },3000),"fixture minimized");
                Assert(!LoginCheck.RestoreMainWindow(0,window) && IsIconic(window),"wrong owner rejected");
                Assert(LoginCheck.RestoreMainWindow(proc.Id,window) &&
                    SpinWait.SpinUntil(delegate { return !IsIconic(window); },3000),"restore same window");
                Assert(host.Activations == 0 && !proc.HasExited,"restore without restart");
                Console.WriteLine("OK: minimized window restored, wrong PID rejected, no new client");
                var res = exec.ExecuteTakeover(inst, false, false, "111111111111");
                Assert(res.Succeeded && host.Activations == 1 && host.NodeStarts == 1, name + ": failed " + res.Outcome);
                Assert(host.Logs.Exists(delegate(string s) { return s == "exit=normal"; }), name + ": expected normal exit");
            } else if (mode == "resident") {
                var sw = Stopwatch.StartNew();
                var res = exec.ExecuteTakeover(inst, false, false, "222222222222");
                sw.Stop();
                Assert(res.Succeeded && host.Activations == 1 && proc.HasExited, name + ": failed " + res.Outcome);
                Assert(host.Logs.Exists(delegate(string s) { return s.StartsWith("exit=resident-terminated ended=True"); }), name + ": expected resident terminate");
                Assert(sw.ElapsedMilliseconds < 4000, name + ": took too long (" + sw.ElapsedMilliseconds + "ms)");
            } else if (mode == "guardian-on-close") {
                // A three-record guardian bootstrap is initialization, not a user turn.
                var sw = Stopwatch.StartNew();
                var res = exec.ExecuteTakeover(inst, false, false, "333333333333");
                sw.Stop();
                Assert(res.Succeeded && host.Activations == 1 && proc.HasExited, name + ": guardian blocked takeover! outcome=" + res.Outcome);
                Assert(!host.Logs.Exists(delegate(string s) { return s.Contains("session-became-busy"); }), name + ": false busy on guardian");
                Assert(sw.ElapsedMilliseconds < 4000, name + ": guardian caused delay (" + sw.ElapsedMilliseconds + "ms)");
            } else if (mode == "reopen-once") {
                // Attempt 1: window hides, then reappears at 450ms -> MUST abort without killing!
                var res1 = exec.ExecuteTakeover(inst, false, false, "444444444441");
                Assert(!res1.Succeeded && res1.Outcome == "window-reopened", name + ": attempt 1 should abort as window-reopened, got " + res1.Outcome);
                Assert(!proc.HasExited && host.Activations == 0, name + ": attempt 1 MUST NOT kill reopened window");
                // Attempt 2 on SAME live process: now it stays hidden -> succeeds!
                var inst2 = WaitForPlainFixture(host, proc.Id);
                Assert(inst2.Key.Equals(inst.Key), name + ": same live process identity");
                var res2 = exec.ExecuteTakeover(inst2, false, false, "444444444442");
                Assert(res2.Succeeded && host.Activations == 1 && proc.HasExited, name + ": attempt 2 retry failed: " + res2.Outcome);
            } else if (mode == "real-turn-on-close") {
                // Attempt 1: window hides, real task_started written -> MUST abort without killing!
                var res1 = exec.ExecuteTakeover(inst, false, false, "555555555551");
                Assert(!res1.Succeeded && res1.Outcome == "session-became-busy", name + ": must abort on active task, got " + res1.Outcome);
                Assert(!proc.HasExited && host.Activations == 0, name + ": must not kill active task");
                // Complete the turn and age it past 1s post-complete cooldown.
                DateTime now = DateTime.UtcNow;
                string dayDir = Path.Combine(caseDir, Path.Combine("sessions",
                    Path.Combine(now.Year.ToString("0000"), Path.Combine(now.Month.ToString("00"), now.Day.ToString("00")))));
                string turnFile = Path.Combine(dayDir, "rollout-user-turn.jsonl");
                File.AppendAllText(turnFile,
                    "{\"timestamp\":\"2026-12-21T14:36:35.000Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_complete\"}}\n");
                File.SetLastWriteTimeUtc(turnFile, DateTime.UtcNow.AddSeconds(-3));
                LoginCheck.ClearSessionCache();
                Assert(host.InspectSessionActivity() == "quiet", name + ": should be quiet after task_complete");
                // Reopen window (user sees app again after task finishes) and verify automatic retry succeeds!
                File.WriteAllText(Path.Combine(caseDir, "reopen-now"), "1");
                var inst2 = WaitForPlainFixture(host, proc.Id);
                var res2 = exec.ExecuteTakeover(inst2, false, false, "555555555552");
                Assert(res2.Succeeded && host.Activations == 1 && proc.HasExited, name + ": post-task retry failed: " + res2.Outcome);
            }
            Console.WriteLine("OK: real-window scenario " + name);
        } finally {
            try { File.WriteAllText(Path.Combine(caseDir, "stop"), "1"); } catch { }
            if (proc != null) {
                try {
                    if (!proc.HasExited && !proc.WaitForExit(2000)) proc.Kill();
                } catch { }
                proc.Dispose();
            }
            try { Directory.Delete(caseDir, true); } catch { }
        }
    }

    [STAThread]
    static int Main(string[] args) {
        string mode = Environment.GetEnvironmentVariable("PT_FIXTURE_MODE");
        string dir = Environment.GetEnvironmentVariable("PT_FIXTURE_DIR");
        if (!string.IsNullOrEmpty(mode) && !string.IsNullOrEmpty(dir)) {
            if (mode == "first-show") {
                var deadline = DateTime.UtcNow.AddSeconds(12);
                while (!File.Exists(Path.Combine(dir, "show")) && DateTime.UtcNow < deadline) Thread.Sleep(15);
            }
            Application.Run(new ResidentFixtureForm(mode, dir));
            return 0;
        }
        try {
            string fixtureExe = args.Length > 0 ? args[0] : Process.GetCurrentProcess().MainModule.FileName;
            RunScenario("first-show-poll", "first-show", fixtureExe);
            RunScenario("first-show-signal", "first-show", fixtureExe);
            RunScenario("stay-connected", "stay-connected", fixtureExe);
            RunScenario("normal-exit", "exit-normal", fixtureExe);
            RunScenario("foreground-quit-no-force", "quit-command", fixtureExe);
            RunScenario("foreground-quit-transient-probe", "quit-command", fixtureExe);
            RunScenario("hide-to-tray-resident", "resident", fixtureExe);
            RunScenario("22-36-guardian-bootstrap", "guardian-on-close", fixtureExe);
            RunScenario("window-reopened-then-retry", "reopen-once", fixtureExe);
            RunScenario("real-task-protected-then-retry", "real-turn-on-close", fixtureExe);
            return 0;
        } catch (Exception ex) {
            Console.Error.WriteLine(ex.ToString());
            return 1;
        }
    }
}
'@
  $harnessFile=Join-Path $dir 'harness.cs'
  Set-Content -LiteralPath $harnessFile -Value $harnessCs -Encoding UTF8
  $runnerExe=Join-Path $dir 'SupervisorRunner.exe'
  $fixtureExe=Join-Path $dir 'WindowFixture.exe'
  & "$fx\csc.exe" /nologo /target:exe /optimize+ /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Xml.dll /reference:System.Web.Extensions.dll "/out:$runnerExe" "$dist\activation.cs" "$dist\supervisor.cs" "$harnessFile"
  if($LASTEXITCODE){throw 'Failed to compile Supervisor real-window test harness'}
  Copy-Item -LiteralPath $runnerExe -Destination $fixtureExe -Force
  & $runnerExe $fixtureExe
  if($LASTEXITCODE){throw 'Supervisor real-window integration tests failed'}
} finally {
  $path=(Resolve-Path -LiteralPath $dir).Path
  if((Split-Path $path) -eq (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path.TrimEnd('\') -and
     (Split-Path $path -Leaf) -match '^pt-sup-[0-9a-f]{32}$' -and !(Get-Item -LiteralPath $path).LinkType){
    Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction SilentlyContinue
  }
}
