// Per-user installer. Only the embedded ZIP and precompiled tray are installed.
// No subprocess shells, system-wide registrations, or changes to Codex files.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

[assembly: AssemblyTitle("Codex PowerTools Setup")]
[assembly: AssemblyProduct("Codex PowerTools")]
[assembly: AssemblyInformationalVersion("__PT_VERSION__")]
[assembly: AssemblyFileVersion("__PT_CORE__.0")]

static class Setup {
    const string Version = "__PT_VERSION__";
    const string Tray = "PowerTools.Tray.exe";
    const string Shortcut = "Codex PowerTools.lnk";
    const string Description = "Codex PowerTools (codex-powertools-tray)";
    static bool Chinese = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";
    static string T(string zh, string en) { return Chinese ? zh : en; }

    static void Check(bool ok, string why) {
        if (!ok) throw new InvalidDataException(why);
    }
    static Stream Resource(string name, string digest) {
        var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        using (var sha = SHA256.Create()) {
            string actual = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "");
            Check(actual.Equals(digest, StringComparison.OrdinalIgnoreCase),
                T("安装包不完整，请重新下载。","The installer is damaged. Download it again."));
        }
        stream.Position = 0;
        return stream;
    }
    static string Package(string dir) {
        var json = File.ReadAllText(Path.Combine(dir, "package.json"));
        var pkg = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(json);
        Check((string)pkg["name"] == "codex-powertools" && (string)pkg["variant"] == "desktop",
            T("目标目录属于其他程序。","The destination belongs to a different application."));
        return (string)pkg["version"];
    }
    static void CheckPath(string path) {
        FileAttributes attr;
        try { attr = File.GetAttributes(path); }
        catch (FileNotFoundException) { return; }
        catch (DirectoryNotFoundException) { return; }
        Check((attr & FileAttributes.ReparsePoint) == 0,
            T("安装路径含链接，已停止。","A link was found in the installation path."));
    }
    static void CheckRoot(string root) {
        CheckPath(root);
        if (!Directory.Exists(root)) return;
        foreach (var name in new[]{"backend","licenses","package.json","cache"}) CheckPath(Path.Combine(root,name));
        Check(File.Exists(Path.Combine(root,"package.json")),T("已有同名目录，已保留。","An unrelated folder already exists."));
        var old = Package(root);
        var current = new System.Version(Version.Split('-')[0]);
        var previous = new System.Version(old.Split('-')[0]);
        Check(previous < current || (previous == current && (old.Contains("-") || !Version.Contains("-"))),
            T("已安装更新版本。","A newer version is installed."));
        var marker = Path.Combine(root,"cache","release.txt");
        CheckPath(marker);
        if (File.Exists(marker)) {
            var lines = File.ReadAllLines(marker);
            System.Version active;
            if (lines.Length == 3 && lines[0] == "v"+old && System.Version.TryParse(lines[1].TrimStart('v'),out active))
                Check(active <= current,T("正在使用更新的热更新版本。","An active hot update is newer than this installer."));
        }
    }
    static List<string> Extract(string stage, string app) {
        var files = new List<string>();
        using (var stream = Resource("package.zip","__PT_ZIP_HASH__"))
        using (var archive = new ZipArchive(stream,ZipArchiveMode.Read)) {
            foreach (var entry in archive.Entries) {
                var name = entry.FullName;
                Check(Regex.IsMatch(name,@"\A(?:(?:backend|licenses)/)?[A-Za-z0-9][A-Za-z0-9_.-]*\z") &&
                    entry.Length > 0 && entry.Length < 12000000, "Invalid package entry");
                // These two files belong to the portable ZIP's installation flow.
                if (name == "install.cmd" || name == "install.ps1") continue;
                var dest = Path.Combine(stage,name);
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                using (var input = entry.Open())
                using (var output = new FileStream(dest,FileMode.CreateNew,FileAccess.Write)) input.CopyTo(output);
                files.Add(name);
            }
        }
        Check(Package(stage) == Version && files.Contains("main.mjs") && files.Contains("renderer.js") &&
            files.Contains("backend/release.mjs"),"Invalid payload version or layout");
        using (var input = Resource("tray.exe","__PT_TRAY_HASH__"))
        using (var output = new FileStream(Path.Combine(stage,Tray),FileMode.CreateNew,FileAccess.Write)) input.CopyTo(output);
        File.WriteAllText(Path.Combine(stage,"app.name"),app,Encoding.ASCII);
        File.WriteAllText(Path.Combine(stage,"launcher.enabled"),Guid.NewGuid().ToString("N"),Encoding.ASCII);
        files.AddRange(new[]{Tray,"app.name","launcher.enabled"});
        return files;
    }

    static void Link(string file, string root, bool create) {
        var tray = Path.Combine(root,Tray);
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true));
        dynamic link = shell.CreateShortcut(file);
        try {
            if (create) {
                link.TargetPath = tray;
                link.Description = Description;
                link.Arguments = "--login";
                link.IconLocation = tray + ",0";
                link.WorkingDirectory = root;
                link.Save();
            } else {
                Check(string.Equals((string)link.TargetPath,tray,StringComparison.OrdinalIgnoreCase)
                    && (string)link.Description == Description && (string)link.Arguments == "--login",
                    T("已保留其他程序的同名启动项。","A different startup shortcut uses this name."));
            }
        } finally {
            Marshal.FinalReleaseComObject(link);
            Marshal.FinalReleaseComObject(shell);
        }
    }

    // Record only package-owned files. Cache, logs, preferences and other files
    // never enter the transaction. Keep backups if Windows blocks a rollback.
    static void Replace(string source,string dest,string backup,Stack<Action> undo) {
        CheckPath(dest);
        if (File.Exists(dest)) {
            File.Replace(source,dest,backup);
            undo.Push(delegate { File.Replace(backup,dest,null); });
        } else {
            File.Move(source,dest);
            undo.Push(delegate { File.Delete(dest); });
        }
    }
    static void Apply(string root,string startup,string app,bool autoStart) {
        CheckRoot(root);
        Check(app=="Codex" || app=="ChatGPT","Unknown application");
        string link = Path.Combine(startup,Shortcut);
        CheckPath(link);
        if (File.Exists(link)) Link(link,root,false);
        var stage = root + ".setup-" + Guid.NewGuid().ToString("N");
        bool keep = false;
        var undo = new Stack<Action>();
        Directory.CreateDirectory(stage);
        try {
            var files = Extract(stage,app);
            var backup = Directory.CreateDirectory(Path.Combine(stage,"backup")).FullName;
            if (!Directory.Exists(root)) {
                Directory.CreateDirectory(root);
                undo.Push(delegate { Directory.Delete(root); });
            }
            foreach (string dir in new[]{"backend","licenses"}) {
                var target = Path.Combine(root,dir);
                if (!Directory.Exists(target)) {
                    Directory.CreateDirectory(target);
                    undo.Push(delegate { Directory.Delete(target); });
                }
            }
            // Use the locked executable as the first write, before changing any scripts.
            files.Remove(Tray);
            files.Insert(0,Tray);
            int i = 0;
            foreach (var name in files) Replace(Path.Combine(stage,name),Path.Combine(root,name),
                Path.Combine(backup,(i++).ToString()),undo);
            if (autoStart && !File.Exists(link)) {
                Directory.CreateDirectory(startup);
                // Prepare the link outside Startup and never overwrite an unrelated shortcut.
                var stagedLink=Path.Combine(stage,Shortcut);
                Link(stagedLink,root,true);
                File.Copy(stagedLink,link,false);
                undo.Push(delegate { Link(link,root,false); File.Delete(link); });
                Link(link,root,false);
            } else if (!autoStart && File.Exists(link)) {
                Link(link,root,false);
                var copy = Path.Combine(backup,Shortcut);
                File.Copy(link,copy);
                File.Delete(link);
                undo.Push(delegate { File.Copy(copy,link); });
            }
        } catch {
            while (undo.Count > 0) {
                try { undo.Pop()(); } catch { keep=true; }
            }
            if (keep) throw new IOException(T("无法完全还原，备份保留在 ","Recovery files are in ")+stage);
            throw;
        } finally {
            if (!keep) { try { Directory.Delete(stage,true); } catch (IOException) { } }
        }
    }

    static StoreAppInfo Detect() {
        var app=Win32Native.ResolveStoreApp();
        Check(app!=null && (app.ExeName=="Codex" || app.ExeName=="ChatGPT"),
            T("请先安装 Microsoft Store 版 Codex。","Install Codex from the Microsoft Store first."));
        var host=new NativeSupervisorHost("",delegate {},delegate {return false;},delegate {return false;},delegate {return false;});
        Check(!string.IsNullOrEmpty(host.ResolveNodeRuntime(app)),
            T("请更新 Codex 或安装 Node.js 22.14 以上版本。","Update Codex or install Node.js 22.14 or later."));
        return app;
    }

    static SolidColorBrush Ink(string hex) {
        return new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));
    }
    static TextBlock Text(string value, double size, string color, bool bold) {
        return new TextBlock { Text=value, FontSize=size, Foreground=Ink(color), TextWrapping=TextWrapping.Wrap,
            FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal, VerticalAlignment=VerticalAlignment.Center };
    }
    static Button ButtonFor(string label,bool primary) {
        var button=new Button { Content=label, Height=36, MinWidth=96, Padding=new Thickness(18,0,18,0),
            BorderThickness=new Thickness(0), Background=Ink(primary?"#255E42":"#F0F1F2"),
            Foreground=Ink(primary?"#FFFFFF":"#151617"), FontSize=14, FontWeight=FontWeights.SemiBold,
            Cursor=System.Windows.Input.Cursors.Hand };
        var bg=new FrameworkElementFactory(typeof(Border));
        bg.SetValue(Border.CornerRadiusProperty,new CornerRadius(10));
        bg.SetValue(Border.BackgroundProperty,new TemplateBindingExtension(Control.BackgroundProperty));
        bg.SetValue(Border.PaddingProperty,new TemplateBindingExtension(Control.PaddingProperty));
        var title=new FrameworkElementFactory(typeof(ContentPresenter));
        title.SetValue(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Center);
        title.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Center);
        bg.AppendChild(title);
        button.Template=new ControlTemplate(typeof(Button)){VisualTree=bg};
        button.MouseEnter+=delegate {button.Opacity=.84;};
        button.MouseLeave+=delegate {button.Opacity=1;};
        return button;
    }

    static Window Installer(string root,string startup,bool existing,bool active) {
        var w=new Window { Title="Codex PowerTools", Width=500, SizeToContent=SizeToContent.Height,
            WindowStartupLocation=WindowStartupLocation.CenterScreen, ResizeMode=ResizeMode.NoResize,
            FontFamily=new FontFamily("Segoe UI, Microsoft YaHei UI"), FontSize=14, Background=Brushes.White,
            UseLayoutRounding=true };
        var box=new StackPanel{Margin=new Thickness(26,24,26,22)};
        w.Content=box;
        var header=new DockPanel{LastChildFill=true};
        var badge=Text("v"+Version,13,"#606162",false);
        DockPanel.SetDock(badge,Dock.Right);
        header.Children.Add(badge);
        header.Children.Add(Text(existing?T("更新 Codex PowerTools","Update Codex PowerTools"):
            T("安装 Codex PowerTools","Install Codex PowerTools"),21,"#151617",true));
        box.Children.Add(header);
        var intro=Text(T("在输入框旁查看上下文与正文速度，在侧栏查看本机用量。",
            "See context and reply speed in the composer and usage in the sidebar."),14,"#606162",false);
        intro.Margin=new Thickness(0,8,0,18);
        box.Children.Add(intro);
        var stack=new StackPanel();
        var login=new CheckBox{Content=T("登录 Windows 时启动 PowerTools 托盘助手","Start the PowerTools tray helper at sign-in"),
            FontWeight=FontWeights.Medium,IsChecked=active,VerticalContentAlignment=VerticalAlignment.Center};
        stack.Children.Add(login);
        var details=Text(T("仅为当前用户安装。保留 Codex 的图标、账号和会话。连接时通过本机调试端口访问 Codex。",
            "Installs for this user only. Keeps your Codex icon, account and chats. The helper connects through a local debugging port."),13,"#606162",false);
        details.Margin=new Thickness(0,9,0,13);
        stack.Children.Add(details);
        stack.Children.Add(Text(@"%LOCALAPPDATA%\CodexPowerTools",12,"#606162",false));
        box.Children.Add(new Border {Child=stack,Background=Ink("#F6F7F8"),CornerRadius=new CornerRadius(16),Padding=new Thickness(18)});
        var status=Text("",13,"#606162",false);
        status.Margin=new Thickness(0,15,0,0);
        status.Visibility=Visibility.Collapsed;
        box.Children.Add(status);
        var controls=new StackPanel {Orientation=Orientation.Horizontal, HorizontalAlignment=HorizontalAlignment.Right, Margin=new Thickness(0,22,0,0)};
        var close=ButtonFor(T("取消","Cancel"),false);
        close.IsCancel=true;
        close.Click+=delegate {w.Close();};
        var action=ButtonFor(existing?T("更新","Update"):T("安装","Install"),true);
        action.Margin=new Thickness(10,0,0,0);
        controls.Children.Add(close);
        controls.Children.Add(action);
        box.Children.Add(controls);
        bool done=false;
        action.Click+=delegate {
            if (done) {w.Close();return;}
            login.IsEnabled=action.IsEnabled=close.IsEnabled=false;
            status.Visibility=Visibility.Visible;
            status.Text=T("正在检查 Codex 和安装包…","Checking Codex and package contents…");
            status.Foreground=Ink("#606162");
            w.Dispatcher.BeginInvoke(DispatcherPriority.Background,new Action(delegate {
                if (!w.IsVisible) return;
                try {
                    var app=Detect();
                    // Never stop an active tray or client, including during upgrades.
                    Mutex tray;
                    if (Mutex.TryOpenExisting(@"Local\CodexPowerTools.Tray",out tray)) {
                        tray.Dispose();
                        throw new IOException(T("请先在托盘菜单退出 PowerTools，再点重试。Codex 可以保持打开。",
                            "Quit PowerTools from its tray menu and retry. Codex can stay open."));
                    }
                    Apply(root,startup,app.ExeName,login.IsChecked==true);
                    done=true;
                    close.Visibility=Visibility.Collapsed;
                    action.Content=T("完成","Done");
                    var psi=new ProcessStartInfo(Path.Combine(root,Tray)) {WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true};
                    using(var p=Process.Start(psi)) {
                        Check(p!=null && !p.WaitForExit(1000),"Unable to start the tray helper.");
                    }
                    status.Foreground=Ink("#255E42");
                    status.Text=T("安装完成。若侧栏还没有 PowerTools，请在托盘选择「下次退出后重开一次」，保存工作后按 Ctrl+Q。",
                        "Installed. If PowerTools is missing from the sidebar, choose Reopen once after quitting in the tray, save your work and press Ctrl+Q.");
                } catch (Exception e) {
                    status.Foreground=Ink("#A53B2A");
                    status.Text=done?T("安装已完成，请从安装目录打开 PowerTools.Tray.exe。","Installed. Open PowerTools.Tray.exe in the installation folder."):e.Message;
                    if (!done) action.Content=T("重试","Retry");
                } finally {
                    action.IsEnabled=close.IsEnabled=true;
                    login.IsEnabled=!done;
                }
            }));
        };
        return w;
    }

    static void SelfTest() {
        var dir=Directory.CreateDirectory(Path.Combine(Path.GetTempPath(),"PowerTools test "+Guid.NewGuid().ToString("N"))).FullName;
        var root=Path.Combine(dir,"app");
        var startup=Path.Combine(dir,"startup");
        try {
            Apply(root,startup,"Codex",true);
            var link=Path.Combine(startup,Shortcut);
            Link(link,root,false);
            Check(File.Exists(Path.Combine(root,Tray)) && Package(root)==Version,"Missing payload");
            var flag=Path.Combine(root,"new-window.enabled");
            File.WriteAllText(flag,"test");
            Apply(root,startup,"ChatGPT",false);
            Check(!File.Exists(link) && File.ReadAllText(flag)=="test" &&
                File.ReadAllText(Path.Combine(root,"app.name"))=="ChatGPT","Upgrade or preferences");
            var main=Path.Combine(root,"main.mjs");
            var marker=Path.Combine(root,"launcher.enabled");
            var before=File.ReadAllText(marker);
            File.WriteAllText(main,"existing");
            bool failed=false;
            using(var hold=File.Open(marker,FileMode.Open,FileAccess.Read,FileShare.None)){
                try {Apply(root,startup,"Codex",false);} catch(IOException) {failed=true;}
            }
            Check(failed && File.ReadAllText(marker)==before && File.ReadAllText(main)=="existing"
                && File.ReadAllText(Path.Combine(root,"app.name"))=="ChatGPT","Rollback");
            File.WriteAllText(link,"foreign");
            failed=false;
            try {Apply(root,startup,"Codex",true);} catch(Exception) {failed=true;}
            Check(failed && File.ReadAllText(link)=="foreign" && File.ReadAllText(main)=="existing","Shortcut protection");
            File.WriteAllText(Path.Combine(root,"package.json"),"{\"name\":\"unrelated\",\"variant\":\"desktop\"}");
            failed=false;
            try {CheckRoot(root);} catch(InvalidDataException) {failed=true;}
            Check(failed,"Installation identity");
        } finally { Directory.Delete(dir,true); }
    }

    static void Preview() {
        var w=Installer("","",false,true);
        var view=(FrameworkElement)w.Content;
        var canvas=new Border { Width=484, Child=null, Background=Brushes.White };
        w.Content=null;
        canvas.Child=view;
        canvas.Measure(new Size(484,double.PositiveInfinity));
        var h=(int)Math.Ceiling(canvas.DesiredSize.Height);
        canvas.Arrange(new Rect(0,0,484,h));
        canvas.UpdateLayout();
        var bitmap=new RenderTargetBitmap(968,h*2,192,192,PixelFormats.Pbgra32);
        bitmap.Render(canvas);
        var png=new PngBitmapEncoder();
        png.Frames.Add(BitmapFrame.Create(bitmap));
        using (var file=new FileStream(Chinese?"setup-zh.png":"setup-en.png",FileMode.CreateNew))
            png.Save(file);
        w.Close();
    }

    [STAThread] static int Main(string[] args) {
        bool test=args.Length==1 && args[0]=="--self-test";
        try {
            if (test) { SelfTest(); return 0; }
            if (args.Length==1 && args[0]=="--check") { Detect(); return 0; }
            if (args.Length==1 && args[0]=="--preview") {
                Chinese=true; Preview();
                Chinese=false; Preview();
                return 0;
            }
            if (args.Length!=0) return 2;
            var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"CodexPowerTools");
            var startup=Environment.GetFolderPath(Environment.SpecialFolder.Startup);
            Check(Path.IsPathRooted(startup) && Path.IsPathRooted(root),"Missing Windows profile folder");
            bool first;
            using (var gate=new Mutex(true,@"Local\CodexPowerTools.Setup",out first)) {
                if (!first) return 1;
                bool existing=Directory.Exists(root);
                var ui=Installer(root,startup,existing,!existing || File.Exists(Path.Combine(startup,Shortcut)));
                ui.ShowDialog();
            }
            return 0;
        } catch(Exception e) {
            if(args.Length!=0) File.WriteAllText("setup-test-error.txt",e.ToString());
            else MessageBox.Show(e.Message,"Codex PowerTools",MessageBoxButton.OK,MessageBoxImage.Error);
            return 1;
        }
    }
}
