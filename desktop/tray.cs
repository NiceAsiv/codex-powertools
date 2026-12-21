// Native notification icon only. All UI in Codex is in the JS renderer.
// Built with Windows .NET Framework csc during opt-in installation.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Threading;
using System.Windows.Forms;

sealed class PowerTools : ApplicationContext {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly ToolStripMenuItem state = new ToolStripMenuItem();
    readonly ToolStripMenuItem cancel = new ToolStripMenuItem("取消这次重开");
    readonly ToolStripMenuItem pause = new ToolStripMenuItem("暂停自动加载");
    readonly DateTime started = DateTime.UtcNow;
    readonly string name;
    readonly Icon image;
    Process observed, launcher;
    DateTime nextScan;
    bool reopen;
    string FileIn(string file) { return Path.Combine(root, file); }
    void Status(string s) {
        if (state.Text == s) return;
        state.Text = s;
        icon.Text = "Codex PowerTools · " + s;
        try { File.WriteAllText(FileIn("tray.status"), s); } catch (IOException) {}
    }

    PowerTools(string[] args) {
        name = File.ReadAllText(FileIn("app.name")).Trim();
        if (name != "ChatGPT" && name != "Codex") throw new InvalidDataException();
        var menu = new ContextMenuStrip();
        menu.ShowImageMargin = true;
        state.Enabled = false;
        menu.Items.Add(state);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("打开 Codex PowerTools", null, delegate {
            if (observed != null && !observed.HasExited) {
                if (launcher != null && !launcher.HasExited) return;
                reopen = true;
                cancel.Visible = true;
                Status("等待你完全退出 Codex");
                return;
            }
            Launch("");
        });
        menu.Items.Add(cancel);
        cancel.Visible = false;
        cancel.Click += delegate { CancelWait(); };
        pause.CheckOnClick = true;
        pause.CheckedChanged += delegate {
            if (pause.Checked) CancelWait();
            nextScan = DateTime.UtcNow;
            Status(pause.Checked ? "已暂停" : "等待新窗口");
        };
        menu.Items.Add(pause);
        menu.Items.Add("打开安装目录", null, delegate { Process.Start("explorer.exe", "\"" + root.TrimEnd('\\') + "\""); });
        menu.Items.Add("退出托盘助手", null, delegate { ExitThread(); });
        image = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        icon.Icon = image;
        icon.ContextMenuStrip = menu;
        Status("等待新窗口");
        icon.Visible = true;
        int id;
        if (args.Length == 1 && int.TryParse(args[0], out id) && id > 0) {
            try {
                var p = Process.GetProcessById(id);
                if (IsCodex(p) && p.StartTime.ToUniversalTime() <= started) {
                    observed = p;
                    reopen = true;
                    cancel.Visible = true;
                    Status("等待你完全退出 Codex");
                } else p.Dispose();
            } catch (ArgumentException) { /* already closed */ }
              catch (InvalidOperationException) { }
              catch (System.ComponentModel.Win32Exception) { }
        }
        if (args.Length == 1) File.WriteAllText(FileIn("launcher.status"),reopen ? "waiting-for-user-exit" : "idle");
        timer.Interval = 1200;
        timer.Tick += delegate {
            try { Tick(); }
            catch (Exception) { Status("已跳过无法确认的窗口"); }
        };
        timer.Start();
    }
    void CancelWait() {
        reopen = false;
        cancel.Visible = false;
        Status("已跳过正在使用的窗口");
    }
    bool IsCodex(Process p) {
        if (p.HasExited || p.ProcessName != name) return false;
        var path = p.MainModule.FileName;
        var folder = Path.GetDirectoryName(path);
        if (folder == null || !Path.GetFileName(folder).Equals("app",StringComparison.OrdinalIgnoreCase)) return false;
        var package = Path.GetFileName(Path.GetDirectoryName(folder));
        return package.StartsWith("OpenAI.Codex_",StringComparison.OrdinalIgnoreCase)
            && package.EndsWith("__2p2nqsd0c76g0",StringComparison.OrdinalIgnoreCase);
    }
    void Launch(string flags) {
        if (launcher != null && !launcher.HasExited) return;
        if (launcher != null) launcher.Dispose();
        var ps = Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe");
        var args = "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File \"" +
            FileIn("start.ps1") + "\" " + flags;
        launcher = Process.Start(new ProcessStartInfo(ps,args) {
            WorkingDirectory=root, UseShellExecute=false, CreateNoWindow=true, WindowStyle=ProcessWindowStyle.Hidden
        });
        Status("正在连接");
    }
    void Tick() {
        if (!File.Exists(FileIn("launcher.enabled"))) { ExitThread(); return; }
        if (launcher != null) {
            string result = File.Exists(FileIn("launcher.status")) ? File.ReadAllText(FileIn("launcher.status")).Trim() : "";
            if (!launcher.HasExited) {
                if (result == "connected" || result == "waiting-for-sidebar") Status("等待 Codex 侧栏");
                if (result == "sidebar-ready") Status("PowerTools 已加载");
                if (result == "waiting-for-user-exit") Status("等待你完全退出 Codex");
                return;
            }
            launcher.Dispose();
            launcher = null;
            Status(result == "idle" ? "等待新窗口" : "已跳过，保留原窗口");
        }
        if (observed != null) {
            if (!observed.HasExited) return;
            observed.Dispose();
            observed = null;
            if (reopen) {
                CancelWait();
                Launch("-AutoOpen");
                return;
            }
            Status("等待新窗口");
        }
        if (pause.Checked) { nextScan=DateTime.UtcNow; return; }
        foreach (var p in Process.GetProcessesByName(name)) {
            try {
                if (observed != null || p.MainWindowHandle == IntPtr.Zero || !IsCodex(p)) continue;
                var born = p.StartTime.ToUniversalTime();
                var age = DateTime.UtcNow - born;
                if (born <= started || born <= nextScan || age.TotalSeconds > 14) {
                    observed = p;
                    Status("已跳过正在使用的窗口");
                } else if (age.TotalSeconds >= 1.5) {
                    observed = p; // one request at most for this process
                    Launch("-OnLaunch " + p.Id + " -Born " + born.Ticks.ToString(CultureInfo.InvariantCulture));
                }
            } catch (InvalidOperationException) { }
              catch (System.ComponentModel.Win32Exception) { }
            finally { if (p != observed) p.Dispose(); }
        }
    }
    protected override void ExitThreadCore() {
        timer.Stop();
        timer.Dispose();
        icon.Visible = false;
        icon.Dispose();
        image.Dispose();
        if (observed != null) observed.Dispose();
        if (launcher != null) launcher.Dispose();
        base.ExitThreadCore();
    }
    [STAThread] static void Main(string[] args) {
        bool first;
        using (var mutex = new Mutex(true,@"Local\CodexPowerTools.Tray",out first)) {
            if (!first) return;
            Application.EnableVisualStyles();
            Application.Run(new PowerTools(args));
            mutex.ReleaseMutex();
        }
    }
}
