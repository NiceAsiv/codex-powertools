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

// Start the input guard when we first see a visible window, not at process
// creation. The Store can spend several seconds starting before showing UI.
static class ColdStart {
    [StructLayout(LayoutKind.Sequential)]
    struct InputInfo { public uint size, tick; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref InputInfo info);
    public static uint Capture() {
        var info=new InputInfo{size=(uint)Marshal.SizeOf(typeof(InputInfo))};
        return GetLastInputInfo(ref info)?info.tick:0;
    }
    public static string Flags(int owner,DateTime born,DateTime after,DateTime now,
        bool discovered,bool enabled,int tray,uint input) {
        var age=(now-born).TotalSeconds;
        string reason=!discovered?"resume":!enabled?"disabled":born<=after?"existing":
            age<0||age>30?"age-limit":input==0?"input-unavailable":"fresh";
        string flags=String.Format(CultureInfo.InvariantCulture,
            "-ResumeOwner {0} -Born {1} -Probe {2}",owner,born.Ticks,reason);
        if(reason=="fresh")flags+=String.Format(CultureInfo.InvariantCulture,
            " -WatchOwner {0} -InputTick {1}",tray,input);
        return flags;
    }
}

sealed class PowerTools : ApplicationContext {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly DateTime started = DateTime.UtcNow;
    DateTime watchAfter;
    bool activationPending;
    readonly string name;
    readonly Icon image;
    Process observed, launcher;
    string runId=Guid.NewGuid().ToString("N").Substring(0,12);
    string lastError;
    void Trace(string message) {
        try {
            var file=FileIn("launch.log");
            if(File.Exists(file) && new FileInfo(file).Length>=524288)File.Copy(file,FileIn("launch.previous.log"),true);
            if(File.Exists(file) && new FileInfo(file).Length>=524288)File.WriteAllText(file,"");
            File.AppendAllText(file,DateTime.UtcNow.ToString("O")+" run="+runId+" src=tray "+message+Environment.NewLine);
        } catch(Exception) { /* Diagnostics must never interfere with the client. */ }
    }
    string state;
    PanelUI.Flyout menu;
    bool reopen, paused;
    string FileIn(string file) { return Path.Combine(root, file); }
    bool LoginEnabled { get {return File.Exists(FileIn("launch-at-login.enabled"));} }
    bool ResolveLogin { get {return File.Exists(FileIn("login-conflict.enabled"));} }
    bool WatchNew { get {return File.Exists(FileIn("new-window.enabled"));} }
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
        if(menu!=null)menu.Refresh(state,reopen,Active||Busy,state=="PowerTools 已加载",Busy,!paused,LoginEnabled,ResolveLogin,WatchNew);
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
            case "watchNew":
                if(paused)break;
                string watchFile=FileIn("new-window.enabled");
                if(WatchNew)File.Delete(watchFile);else File.WriteAllText(watchFile,"1");
                watchAfter=DateTime.UtcNow;
                break;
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
                watchAfter=DateTime.UtcNow;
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
    // The Store manifest can switch between these names across updates.
    // IsCodex and the launcher's live manifest check still pin the package.
    System.Collections.Generic.IEnumerable<Process> Candidates() {
        foreach(var n in new[]{name,name=="ChatGPT"?"Codex":"ChatGPT"})
            foreach(var p in Process.GetProcessesByName(n))yield return p;
    }
    void ShowCodex() {
        foreach (var p in Candidates()) using(p) {
            if (p.MainWindowHandle==IntPtr.Zero || !IsCodex(p)) continue;
            if(IsIconic(p.MainWindowHandle))ShowWindowAsync(p.MainWindowHandle,9);
            SetForegroundWindow(p.MainWindowHandle);return;
        }
    }
    PowerTools(string[] args) {
        watchAfter=started;
        name = File.ReadAllText(FileIn("app.name")).Trim();
        if (name != "ChatGPT" && name != "Codex") throw new InvalidDataException();
        paused=File.Exists(FileIn("paused"));
        Trace("event=start version=0.10.4 paused="+paused+" watch="+WatchNew+" login="+LoginEnabled+" loginConflict="+ResolveLogin);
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
            catch (Exception error) {
                var reason=error.GetType().Name;
                if(reason!=lastError)Trace("event=probe-error type="+reason);
                lastError=reason;
                Status("已跳过无法确认的窗口");
            }
        };
        timer.Start();
    }
    void ResumeExisting(Process p,bool discovered=false) {
        var input=discovered?ColdStart.Capture():0;
        var born=p.StartTime.ToUniversalTime();
        using(var self=Process.GetCurrentProcess()){
            var now=DateTime.UtcNow;
            Launch(ColdStart.Flags(p.Id,born,watchAfter,now,discovered,WatchNew,self.Id,input),
                "pid="+p.Id+" ageMs="+(long)(now-born).TotalMilliseconds+" discovered="+discovered+
                " afterMonitor="+(born>watchAfter)+" inputAvailable="+(input!=0));
        }
        observed=p;
    }
    void CancelWait() {
        reopen = false;
        Status(paused ? "已暂停" : Busy ? "正在连接" : "已保留原版窗口");
    }
    bool IsCodex(Process p) {
        if (p.HasExited || (p.ProcessName!="ChatGPT" && p.ProcessName!="Codex")) return false;
        var path = p.MainModule.FileName;
        var folder = Path.GetDirectoryName(path);
        if (folder == null || !Path.GetFileName(folder).Equals("app",StringComparison.OrdinalIgnoreCase)) return false;
        var package = Path.GetFileName(Path.GetDirectoryName(folder));
        return package.StartsWith("OpenAI.Codex_",StringComparison.OrdinalIgnoreCase)
            && package.EndsWith("__2p2nqsd0c76g0",StringComparison.OrdinalIgnoreCase);
    }
    void Launch(string flags,string detail="") {
        if (launcher != null && !launcher.HasExited) return;
        if (launcher != null) launcher.Dispose();
        runId=Guid.NewGuid().ToString("N").Substring(0,12);
        Trace("event=launch watch="+WatchNew+" paused="+paused+" candidate="+flags.Contains(" -WatchOwner ")+" "+detail);
        var ps = Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe");
        var args = "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File \"" +
            FileIn("start.ps1") + "\" -RunId "+runId+" " + flags;
        activationPending=!flags.StartsWith("-ResumeOwner ") || flags.Contains(" -WatchOwner ");
        File.WriteAllText(FileIn("launcher.status"),"checking");
        launcher = Process.Start(new ProcessStartInfo(ps,args) {
            WorkingDirectory=root, UseShellExecute=false, CreateNoWindow=true, WindowStyle=ProcessWindowStyle.Hidden
        });
        Trace("event=worker-started worker="+launcher.Id);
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
                if ((!Active || activationPending) && (result=="connected" || result=="waiting-for-sidebar" || result=="composer-ready" || result=="sidebar-ready") &&
                    File.Exists(FileIn("attached.pid"))) {
                    int id;
                    if (int.TryParse(File.ReadAllText(FileIn("attached.pid")).Trim(),out id)) {
                        try {
                            var p=Process.GetProcessById(id);
                            if (IsCodex(p)) {
                                if(observed!=null)observed.Dispose();
                                observed=p;
                                activationPending=false;
                                Trace("event=verified-owner pid="+p.Id);
                            } else p.Dispose();
                        } catch (ArgumentException) {}
                    }
                }
                if (result == "connected" || result == "waiting-for-sidebar") Status("等待 Codex 侧栏");
                if (result == "login-wait") Status("正在处理登录启动冲突");
                if (result == "cold-wait") Status("正在切换新开的窗口");
                if (result == "composer-ready") Status("输入框已连接");
                if (result == "sidebar-ready") Status("PowerTools 已加载");
                return;
            }
            Trace("event=worker-exit code="+launcher.ExitCode+" state="+
                (System.Text.RegularExpressions.Regex.IsMatch(result,@"^[a-z-]{1,40}$")?result:"unknown"));
            launcher.Dispose();
            launcher = null;
            // Never attempt a second restart on an unconfirmed Store activation.
            if(activationPending && result!="not-enhanced" && result!="cancelled" && result!="idle")
                watchAfter=DateTime.UtcNow.AddSeconds(10);
            activationPending=false;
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
            Trace("event=client-exit pid="+observed.Id+" reopen="+reopen);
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
        foreach (var p in Candidates()) {
            try {
                if (observed != null || p.MainWindowHandle == IntPtr.Zero || !IsCodex(p)) continue;
                ResumeExisting(p,true);
            } catch (InvalidOperationException) { }
              catch (System.ComponentModel.Win32Exception) { }
            finally { if (p != observed) p.Dispose(); }
        }
    }
    protected override void ExitThreadCore() {
        Trace("event=tray-exit");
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
            var now=DateTime.UtcNow;
            var born=now.AddMilliseconds(-5624);
            var after=now.AddHours(-1);
            if(!ColdStart.Flags(42,born,after,now,true,true,7,1000).EndsWith("-WatchOwner 7 -InputTick 1000") ||
               !ColdStart.Flags(42,born,after,now,true,true,7,0).EndsWith("input-unavailable") ||
               !ColdStart.Flags(42,born,now,now,true,true,7,1000).EndsWith("existing") ||
               !ColdStart.Flags(42,born,after,now.AddSeconds(30),true,true,7,1000).EndsWith("age-limit") ||
               !ColdStart.Flags(42,born,after,now,false,true,7,1000).EndsWith("resume") ||
               !ColdStart.Flags(42,born,after,now,true,false,7,1000).EndsWith("disabled"))
                throw new InvalidOperationException("Unexpected cold start decision");
            foreach(bool dark in new bool[]{false,true}){
                var commands=new System.Collections.Generic.List<string>();
                var preview=new PanelUI.Flyout(delegate(string action){commands.Add(action);},dark);
                preview.Refresh(dark?"PowerTools 已加载":"等待 Codex 退出",!dark,true,dark,dark,true,dark,dark,dark);
                preview.Snapshot(Path.Combine(Environment.CurrentDirectory,dark?"tray-dark.png":"tray-light.png"));
                preview.CheckMenu();
                if(string.Join(",",commands)!=(dark?"auto,watchNew,login,conflict,arm,show":"auto,watchNew,login,cancel"))throw new InvalidOperationException("Unexpected tray commands: "+string.Join(",",commands));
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
