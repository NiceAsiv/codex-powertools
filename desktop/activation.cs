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
