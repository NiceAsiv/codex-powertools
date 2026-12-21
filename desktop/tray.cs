// Native notification icon only. All UI in Codex is in the JS renderer.
// Built with Windows .NET Framework csc during opt-in installation.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using System.Runtime.InteropServices;

sealed class PowerTools : ApplicationContext {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly DateTime started = DateTime.UtcNow;
    readonly string name;
    readonly Icon image;
    Process observed, launcher;
    string state;
    PanelUI.Flyout menu;
    bool reopen, paused;
    string FileIn(string file) { return Path.Combine(root, file); }
    bool LoginEnabled { get {return File.Exists(FileIn("launch-at-login.enabled"));} }
    bool ResolveLogin { get {return File.Exists(FileIn("login-conflict.enabled"));} }
    bool Active {get {return observed!=null && !observed.HasExited;}}
    bool Busy {get {return launcher!=null && !launcher.HasExited;}}
    void Status(string s) {
        if (state == s) return;
        state = s;
        icon.Text = "Codex PowerTools · " + s;
        try { File.WriteAllText(FileIn("tray.status"), s); } catch (IOException) {}
        SyncPanel();
    }
    void SyncPanel() {
        if(menu!=null)menu.Refresh(state,reopen,Active||Busy,state=="PowerTools 已加载",Busy,!paused,LoginEnabled,ResolveLogin);
    }
    void ShowPanel() {
        try {
            if(menu==null) menu=new PanelUI.Flyout(Command);
            SyncPanel();
            menu.Pop();
        } catch(Exception) {
            menu=null;
            Status("面板未打开，请再点一次");
        }
    }
    void Command(string action) {
        try {
            switch(action) {
            case "exit": ExitThread();return;
            case "login":
                string flag=FileIn("launch-at-login.enabled");
                if(LoginEnabled){
                    File.Delete(flag);
                    File.Delete(FileIn("login-conflict.enabled"));
                }else File.WriteAllText(flag,"1");
                break;
            case "conflict":
                if(!LoginEnabled || paused)break;
                string conflict=FileIn("login-conflict.enabled");
                if(ResolveLogin)File.Delete(conflict);else File.WriteAllText(conflict,"1");
                break;
            case "folder": Process.Start("explorer.exe","\""+root.TrimEnd('\\')+"\"");return;
            case "auto":
                paused=!paused;
                if(paused) {
                    File.WriteAllText(FileIn("paused"),"1");
                    if(reopen)CancelWait();
                }else File.Delete(FileIn("paused"));
                if(!Busy)Status(paused?"已暂停":Active?"当前窗口未加载":"等待新窗口");
                break;
            case "cancel": CancelWait();break;
            case "show": ShowCodex();break;
            case "arm":
                if (!paused && Active && IsCodex(observed)) {
                    reopen = true;
                    Status("等待你按 Ctrl+Q 退出 Codex");
                    ShowCodex();
                }
                break;
            case "open":
                if (!Active && !Busy) Launch("");
                break;
            }
            SyncPanel();
        }catch(Exception){Status("操作未完成，请重试");}
    }
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd,int mode);
    void ShowCodex() {
        foreach (var p in Process.GetProcessesByName(name)) using(p) {
            if (p.MainWindowHandle==IntPtr.Zero || !IsCodex(p)) continue;
            if(IsIconic(p.MainWindowHandle))ShowWindowAsync(p.MainWindowHandle,9);
            SetForegroundWindow(p.MainWindowHandle);return;
        }
    }
    PowerTools(string[] args) {
        name = File.ReadAllText(FileIn("app.name")).Trim();
        if (name != "ChatGPT" && name != "Codex") throw new InvalidDataException();
        paused=File.Exists(FileIn("paused"));
        image = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        icon.Icon = image;
        icon.MouseUp+=delegate(object sender,MouseEventArgs e){
            if(e.Button==MouseButtons.Left||e.Button==MouseButtons.Right)ShowPanel();
        };
        Status("等待新窗口");
        icon.Visible = true;
        int id;
        // Only the per-user Windows Startup shortcut supplies --login.
        // Never schedule a login launch in Tick, including after Ctrl+Q.
        if (args.Length==1 && args[0]=="--login" && !paused && LoginEnabled) {
            using(var self=Process.GetCurrentProcess())Launch("-LoginOwner "+self.Id);
        }
        if (args.Length==2 && args[0]=="--resume" && int.TryParse(args[1],out id) && id>0 && !paused) {
            try {
                var p=Process.GetProcessById(id);
                if(IsCodex(p) && p.StartTime.ToUniversalTime()<=started)ResumeExisting(p);
                else p.Dispose();
            } catch(ArgumentException) { }
              catch(InvalidOperationException) { }
              catch(System.ComponentModel.Win32Exception) { Status("无法确认原窗口"); }
        }
        timer.Interval = 950;
        timer.Tick += delegate {
            try { Tick(); }
            catch (Exception) { Status("已跳过无法确认的窗口"); }
        };
        timer.Start();
    }
    void ResumeExisting(Process p) {
        observed=p;
        Launch("-ResumeOwner "+p.Id+" -Born "+p.StartTime.ToUniversalTime().Ticks.ToString(CultureInfo.InvariantCulture));
    }
    void CancelWait() {
        reopen = false;
        Status(paused ? "已暂停" : Busy ? "正在连接" : "已保留原版窗口");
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
                if (reopen) return;
                // An explicit Store launch has no observed process until the
                // worker verifies both the endpoint and its actual owner.
                if (observed==null && (result=="connected" || result=="composer-ready" || result=="sidebar-ready") &&
                    File.Exists(FileIn("attached.pid"))) {
                    int id;
                    if (int.TryParse(File.ReadAllText(FileIn("attached.pid")).Trim(),out id)) {
                        try {
                            var p=Process.GetProcessById(id);
                            if (IsCodex(p)) observed=p; else p.Dispose();
                        } catch (ArgumentException) {}
                    }
                }
                if (result == "connected" || result == "waiting-for-sidebar") Status("等待 Codex 侧栏");
                if (result == "login-wait") Status("正在处理登录启动冲突");
                if (result == "composer-ready") Status("输入框已连接");
                if (result == "sidebar-ready") Status("PowerTools 已加载");
                return;
            }
            launcher.Dispose();
            launcher = null;
            if (reopen && Active) return;
            if (result == "idle") Status("等待新窗口");
            else if (result == "not-enhanced") Status("已保留原版窗口");
            else if (result == "client-changed") Status("启动期间窗口已更换");
            else if (result == "startup-error") Status("启动脚本运行失败");
            else if (result == "port-unavailable") Status("未发现本机调试端口");
            else if (result == "early-exit") Status("Codex 已在启动时退出");
            else Status("已跳过，保留原窗口");
        }
        if (observed != null) {
            if (!observed.HasExited) return;
            observed.Dispose();
            observed = null;
            if (reopen) {
                reopen = false;
                if (!paused) Launch("-AutoOpen");
                return;
            }
            if(state=="PowerTools 已加载" || state=="等待 Codex 侧栏")Status("等待新窗口");
        }
        if (paused) return;
        foreach (var p in Process.GetProcessesByName(name)) {
            try {
                if (observed != null || p.MainWindowHandle == IntPtr.Zero || !IsCodex(p)) continue;
                ResumeExisting(p);
            } catch (InvalidOperationException) { }
              catch (System.ComponentModel.Win32Exception) { }
            finally { if (p != observed) p.Dispose(); }
        }
    }
    protected override void ExitThreadCore() {
        timer.Stop();
        timer.Dispose();
        if(menu!=null)menu.Close();
        icon.Visible = false;
        icon.Dispose();
        image.Dispose();
        if (observed != null) observed.Dispose();
        if (launcher != null) launcher.Dispose();
        base.ExitThreadCore();
    }
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [STAThread] static void Main(string[] args) {
        SetProcessDPIAware();
        if(args.Length==1 && args[0]=="--preview"){
            try{
            foreach(bool dark in new bool[]{false,true}){
                var commands=new System.Collections.Generic.List<string>();
                var preview=new PanelUI.Flyout(delegate(string action){commands.Add(action);},dark);
                preview.Refresh(dark?"PowerTools 已加载":"等待 Codex 退出",!dark,true,dark,dark,true,dark,dark);
                preview.Snapshot(Path.Combine(Environment.CurrentDirectory,dark?"tray-dark.png":"tray-light.png"));
                preview.CheckMenu();
                if(string.Join(",",commands)!=(dark?"auto,login,conflict,arm,show":"auto,login,cancel"))throw new InvalidOperationException("Unexpected tray commands: "+string.Join(",",commands));
                preview.Close();
            }
            }catch(Exception failure){
                File.WriteAllText(Path.Combine(Environment.CurrentDirectory,"menu-test-error.txt"),failure.ToString());
                Environment.ExitCode=1;
            }
            return;
        }
        bool first;
        using (var mutex = new Mutex(true,@"Local\CodexPowerTools.Tray",out first)) {
            if (!first) return;
            Application.EnableVisualStyles();
            Application.Run(new PowerTools(args));
            mutex.ReleaseMutex();
        }
    }
}
