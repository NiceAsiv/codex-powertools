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

// Windows only supplies the last input timestamp. Never inspect keys or mouse data.
public static class LaunchGuard {
    public static ProcessStartInfo DesktopStart(string path) {
        return new ProcessStartInfo(path,"--remote-debugging-port=0 --remote-debugging-address=127.0.0.1") {
            WorkingDirectory=Path.GetDirectoryName(path),UseShellExecute=false
        };
    }
    [StructLayout(LayoutKind.Sequential)]
    struct InputInfo { public uint size, time; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref InputInfo info);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    delegate bool Callback(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback cb, IntPtr data);
    public static uint InputStamp() {
        var input = new InputInfo { size = (uint)Marshal.SizeOf(typeof(InputInfo)) };
        return GetLastInputInfo(ref input) ? input.time : 0;
    }
    public static bool NoOtherWindow(int id, IntPtr original) {
        return EnumWindows(delegate(IntPtr window, IntPtr ignored) {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            return owner != id || !IsWindowVisible(window) ||
                (window == original && IsWindowEnabled(window));
        }, IntPtr.Zero);
    }
}

sealed class PowerTools : ApplicationContext {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly DateTime started = DateTime.UtcNow;
    readonly string name;
    readonly Icon image;
    readonly EventWaitHandle openRequest = new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\CodexPowerTools.Open");
    Process observed, launcher;
    DateTime nextScan;
    string reopenPath, state;
    bool launchedDirectly;
    PanelUI.Flyout menu;
    bool reopen, paused;
    string FileIn(string file) { return Path.Combine(root, file); }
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
        if(menu!=null)menu.Refresh(state,reopen,Active||Busy,state=="PowerTools 已加载",Busy,!paused,
                                    File.Exists(FileIn("force-on-timeout.enabled")));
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
            case "folder": Process.Start("explorer.exe","\""+root.TrimEnd('\\')+"\"");return;
            case "auto":
                paused=!paused;
                if(paused) {
                    File.WriteAllText(FileIn("paused"),"1");
                    if(reopen)CancelWait();
                }else File.Delete(FileIn("paused"));
                nextScan=DateTime.UtcNow;
                if(!Busy)Status(paused?"已暂停":Active?"当前窗口未加载":"等待新窗口");
                break;
            case "force":
                string flag=FileIn("force-on-timeout.enabled");
                if(File.Exists(flag)) File.Delete(flag);else File.WriteAllText(flag,"1");
                break;
            case "cancel": CancelWait();break;
            case "show": ShowCodex();break;
            case "open": case "arm":
                if(Busy) { ShowCodex();return; }
                if(Active) { ArmReopen(observed);ShowCodex(); }
                else Launch("");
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
        // Opening a second copy activates an existing tray-only Codex window.
        if(Active && IsCodex(observed))Process.Start(observed.MainModule.FileName).Dispose();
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
        if (args.Length == 1 && int.TryParse(args[0], out id) && id > 0) {
            try {
                var p = Process.GetProcessById(id);
                if (IsCodex(p) && p.StartTime.ToUniversalTime() <= started) {
                    observed = p;
                    ArmReopen(p);
                } else p.Dispose();
            } catch (ArgumentException) { /* already closed */ }
              catch (InvalidOperationException) { }
              catch (System.ComponentModel.Win32Exception) { }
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
        if (args.Length == 1 && args[0]=="--open")openRequest.Set();
        if (args.Length == 1 && args[0]!="--open")File.WriteAllText(FileIn("launcher.status"),reopen ? "waiting-for-user-exit" : "idle");
        timer.Interval = reopen ? 120 : 850;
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
    void ArmReopen(Process p,bool skipped=false) {
        reopenPath = p.MainModule.FileName;
        reopen = true;
        timer.Interval = 120;
        Status(skipped?"检测到新输入，等待主动退出":"等待你按 Ctrl+Q 退出 Codex");
    }
    void CancelWait() {
        reopen = false;
        timer.Interval = 850;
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
        launchedDirectly=flags=="-AttachOnly";
        launcher = Process.Start(new ProcessStartInfo(ps,args) {
            WorkingDirectory=root, UseShellExecute=false, CreateNoWindow=true, WindowStyle=ProcessWindowStyle.Hidden
        });
        Status("正在连接");
    }
    void Reopen() {
        // Start the same Store executable directly after a voluntary exit. Waiting
        // for PowerShell + package discovery first left a multi-second race.
        var path = reopenPath;
        CancelWait();
        if (File.Exists(path) && Path.GetFileName(path).Equals(name+".exe",StringComparison.OrdinalIgnoreCase)
            && path.StartsWith(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                                            "WindowsApps", "OpenAI.Codex_"),StringComparison.OrdinalIgnoreCase)) {
            try {
                using (var p = Process.Start(LaunchGuard.DesktopStart(path))) {
                    if (p != null) { Launch("-AttachOnly"); return; }
                }
            } catch (System.ComponentModel.Win32Exception) { /* Store update */ }
        }
        Launch("-AutoOpen");
    }
    void Tick() {
        if (!File.Exists(FileIn("launcher.enabled"))) { ExitThread(); return; }
        if(openRequest.WaitOne(0)){
            if(!Active && !Busy){
                foreach(var p in Process.GetProcessesByName(name)){
                    try{
                        if(!Active && p.MainWindowHandle!=IntPtr.Zero && IsCodex(p)){observed=p;continue;}
                    }finally{if(p!=observed)p.Dispose();}
                }
            }
            Command("open");
            if(reopen)ShowPanel();
            return;
        }
        if (launcher != null) {
            string result = File.Exists(FileIn("launcher.status")) ? File.ReadAllText(FileIn("launcher.status")).Trim() : "";
            if (!launcher.HasExited) {
                if (result == "connected" || result == "waiting-for-sidebar") Status("等待 Codex 侧栏");
                if (result == "composer-ready") Status("输入框已连接");
                if (result == "sidebar-ready") Status("PowerTools 已加载");
                if (result == "closing") Status("正在等待新窗口正常退出");
                if (result == "waiting-for-user-exit") Status("等待你按 Ctrl+Q 退出 Codex");
                return;
            }
            launcher.Dispose();
            launcher = null;
            if (result=="early-exit" && launchedDirectly && !paused){
                Launch("-AutoOpen");
                return;
            }
            if (result == "idle") Status("等待新窗口");
            else if (result == "input-changed" && !paused && Active) {
                // Never request another close. Keep this single voluntary exit armed.
                ArmReopen(observed,true);
                return;
            }
            else if (result == "not-enhanced") Status("已保留原版窗口");
            else if (result == "extra-window") Status("检测到多个窗口");
            else if (result == "client-changed") Status("启动期间窗口已更换");
            else if (result == "window-unavailable") Status("窗口尚未就绪");
            else if (result == "startup-error") Status("启动脚本运行失败");
            else if (result == "close-timeout") Status("关闭超时，已跳过");
            else if (result == "port-unavailable") Status("未发现本机调试端口");
            else if (result == "early-exit") Status("Codex 已在启动时退出");
            else Status("已跳过，保留原窗口");
        }
        if (observed != null) {
            if (!observed.HasExited) return;
            observed.Dispose();
            observed = null;
            if (reopen) {
                Reopen();
                return;
            }
            if(state=="PowerTools 已加载" || state=="等待 Codex 侧栏")Status("等待新窗口");
        }
        if (paused) { nextScan=DateTime.UtcNow; return; }
        foreach (var p in Process.GetProcessesByName(name)) {
            try {
                if (observed != null || p.MainWindowHandle == IntPtr.Zero || !IsCodex(p)) continue;
                var born = p.StartTime.ToUniversalTime();
                var age = DateTime.UtcNow - born;
                if (born <= started || born <= nextScan || age.TotalSeconds > 14) {
                    ResumeExisting(p);
                } else if (age.TotalSeconds >= 1) {
                    observed = p; // one request at most for this process
                    Launch("-OnLaunch " + p.Id + " -Born " + born.Ticks.ToString(CultureInfo.InvariantCulture)
                           + " -TrayOwner " + Process.GetCurrentProcess().Id
                           + " -InputStamp " + LaunchGuard.InputStamp());
                }
            } catch (InvalidOperationException) { }
              catch (System.ComponentModel.Win32Exception) { }
            finally { if (p != observed) p.Dispose(); }
        }
    }
    protected override void ExitThreadCore() {
        timer.Stop();
        timer.Dispose();
        if(menu!=null)menu.Close();
        openRequest.Dispose();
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
                preview.Refresh(dark?"PowerTools 已加载":"等待 Codex 退出",!dark,true,dark,dark,true,true);
                preview.Snapshot(Path.Combine(Environment.CurrentDirectory,dark?"tray-dark.png":"tray-light.png"));
                preview.CheckMenu();
                if(string.Join(",",commands)!=(dark?"auto,force,show":"auto,force,cancel"))throw new InvalidOperationException();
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
            if (!first) {
                if(args.Length==1 && args[0]=="--open"){
                    using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\CodexPowerTools.Open"))signal.Set();
                }
                return;
            }
            Application.EnableVisualStyles();
            Application.Run(new PowerTools(args));
            mutex.ReleaseMutex();
        }
    }
}
