// Ask the Windows shell to launch the installed app with its package identity.
// No second executable, alternate profile, shortcut changes or direct fallback.
using System;
using System.Runtime.InteropServices;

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

// Only the age of the last input is needed. No keyboard or mouse hooks.
public static class LoginCheck {
    [StructLayout(LayoutKind.Sequential)]
    struct InputInfo { public uint size, tick; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref InputInfo input);
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
    delegate bool Callback(IntPtr window, IntPtr unused);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback cb, IntPtr data);

    public static bool Foreground(int id) {
        uint owner;
        return GetWindowThreadProcessId(GetForegroundWindow(),out owner)!=0 && owner==id;
    }
    public static uint InputStamp() {
        var sample=new InputInfo{size=(uint)Marshal.SizeOf(typeof(InputInfo))};
        return GetLastInputInfo(ref sample)?sample.tick:0;
    }
    public static uint IdleMs(uint stamp) {
        return unchecked((uint)Environment.TickCount-stamp);
    }
    // Similar to Codex++ user_seems_active, but only for a fresh candidate
    // whose original input sample changed during preflight. Never open a log.
    public static string CheckSessionWrites(string root,long fromTicks) {
        try {
            if(!System.IO.Directory.Exists(root))return "unavailable";
            var pending=new System.Collections.Generic.Stack<System.IO.DirectoryInfo>();
            pending.Push(new System.IO.DirectoryInfo(root));
            var watch=System.Diagnostics.Stopwatch.StartNew();
            while(pending.Count>0){
                var dir=pending.Pop();
                if((dir.Attributes & System.IO.FileAttributes.ReparsePoint)!=0)return "link";
                foreach(var entry in dir.EnumerateFileSystemInfos()){
                    if(watch.ElapsedMilliseconds>750)return "timeout";
                    var sub=entry as System.IO.DirectoryInfo;
                    if(sub!=null)pending.Push(sub);
                    else if(String.Equals(entry.Extension,".jsonl",StringComparison.OrdinalIgnoreCase) &&
                            entry.LastWriteTimeUtc.Ticks>=fromTicks)return "active";
                }
            }
            return "quiet";
        }catch(Exception){return "unavailable";}
    }
    static bool NoExtraWindows(int id, IntPtr allowed) {
        return EnumWindows(delegate(IntPtr w,IntPtr unused) {
            uint owner;
            GetWindowThreadProcessId(w,out owner);
            return owner!=id || !IsWindowVisible(w) || (w==allowed && IsWindowEnabled(w));
        },IntPtr.Zero);
    }
    public static string BlockReason(int id, IntPtr allowed, uint tick) {
        var sample=new InputInfo{size=(uint)Marshal.SizeOf(typeof(InputInfo))};
        if(tick==0 || !GetLastInputInfo(ref sample))return "input-unavailable";
        if(sample.tick!=tick)return "new-input";
        if(!NoExtraWindows(id,allowed))return allowed==IntPtr.Zero?"still-visible":"extra-window";
        if(!GetLastInputInfo(ref sample) || sample.tick!=tick)return "new-input";
        return "";
    }
    public static bool Untouched(int id, IntPtr allowed, long born) {
        uint shellId;
        if (GetWindowThreadProcessId(GetShellWindow(),out shellId)==0) return false;
        using(var shell=System.Diagnostics.Process.GetProcessById((int)shellId)){
            var since=(born-shell.StartTime.ToUniversalTime().Ticks)/TimeSpan.TicksPerMillisecond;
            if(shell.ProcessName!="explorer" || since < 0 || since > 90000) return false;
        }
        if (!NoExtraWindows(id,allowed))return false;
        var sample=new InputInfo{size=(uint)Marshal.SizeOf(typeof(InputInfo))};
        if (!GetLastInputInfo(ref sample))return false;
        long age=(DateTime.UtcNow.Ticks-born)/TimeSpan.TicksPerMillisecond;
        uint idle=unchecked((uint)Environment.TickCount-sample.tick);
        return age>=0 && idle<0x80000000 && idle>age+100;
    }
}
