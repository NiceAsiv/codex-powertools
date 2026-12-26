// Windows notification area flyout. WPF is loaded only on opening the menu.
namespace PanelUI {
    using System;
    using System.Windows;
    using System.Windows.Controls;
    using System.Windows.Media;
    using System.Windows.Media.Imaging;
    using System.Windows.Input;
    using System.Windows.Forms.Integration;
    using System.Windows.Automation;
    using System.Windows.Controls.Primitives;
    using System.IO;
    using Microsoft.Win32;
    using Shape = System.Windows.Shapes.Path;

    static class TrayLanguage {
        internal static bool English() {
            try {
                var s=File.ReadAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"ui-language.txt")).Trim();
                if(s=="zh" || s=="en")return s=="en";
            } catch (IOException) { } catch (UnauthorizedAccessException) { }
            return System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName!="zh";
        }
        internal static string Status(string state,bool english){
            switch(state){
                case "等待新窗口":return english?"Waiting for Codex":"等待 Codex 启动";
                case "当前窗口未加载":return english?"Not connected":"尚未连接";
                case "正在连接":return english?"Connecting":"正在连接";
                case "PowerTools 已加载":return english?"Connected to Codex":"已连接 Codex";
                case "已暂停":return english?"Auto-connect paused":"自动连接已暂停";
                case "等待你按 Ctrl+Q 退出 Codex":return english?"Waiting for Codex to quit":"等待 Codex 退出";
                case "已跳过本次实例":return english?"Window skipped":"已跳过此窗口";
                case "已保留原版窗口":return english?"Not connected":"尚未连接";
                case "已跳过无法确认的窗口":return english?"Cannot connect to this window":"无法连接此窗口";
                case "当前窗口状态已变化":return english?"Window changed":"窗口已切换";
                case "自动重启已达上限":return english?"Automatic retries paused":"自动重试已暂停";
                case "等待 Codex 侧栏":return english?"Connecting":"正在连接";
                case "正在处理登录启动冲突":return english?"Reconnecting":"正在重新连接";
                case "等待 Codex 会话空闲":return english?"Waiting for idle sessions":"等待会话空闲";
                case "正在切换新开的窗口":return english?"Reopening Codex":"正在重新打开 Codex";
                case "输入框已连接":return english?"Composer connected":"已连接输入框";
                case "等待退避重试":return english?"Waiting to retry":"等待重试";
                case "等待本机调试端口":return english?"Connecting":"正在连接";
                case "正在检查新窗口":return english?"Connecting":"正在连接";
                case "面板未打开，请再点一次":return english?"Cannot open menu":"无法打开菜单";
                case "操作未完成，请重试":return english?"Action failed":"操作未完成";
                default:return english?"Not connected":"尚未连接";
            }
        }
    }
    sealed class Flyout : Window {
        readonly bool dark;
        readonly Brush fg, sub, line, tint, bg, green, hover, blue;
        readonly StackPanel items=new StackPanel();
        readonly FontFamily textFace=new FontFamily(new Uri(AppDomain.CurrentDomain.BaseDirectory),
            "./tray-inter.ttf#Inter, Noto Sans SC, Microsoft YaHei UI, Segoe UI");
        readonly Action<string> run;
        readonly Border card=new Border();
        readonly TextBlock status, explanation;
        readonly System.Windows.Shapes.Ellipse dot;
        readonly Button main, auto, arm, takeoverNow, skipInstance, login, conflict, watchNew;
        readonly Button more,back,folder,quit;
        public readonly bool English;
        bool advanced,allowTakeover,allowSkip,allowConflict,allowArm;
        string L(string zh,string en){return English?en:zh;}
        readonly TextBlock label;
        readonly Grid automatic, atLogin, takeover, newWindows;
        bool enabled;
        string primaryAction;
        static Brush ColorOf(string hex) {
            var b=(Brush)new BrushConverter().ConvertFromString("#"+hex);
            b.Freeze();return b;
        }
        TextBlock Text(string value, double size, int weight, Brush color) {
            return new TextBlock {Text=value,FontSize=size,FontFamily=textFace,
                FontWeight=FontWeight.FromOpenTypeWeight(weight),Foreground=color,
                VerticalAlignment=VerticalAlignment.Center,TextTrimming=TextTrimming.CharacterEllipsis};
        }
        static void Add(Panel p, UIElement child, double left, bool right=false) {
            var e=(FrameworkElement)child;
            e.HorizontalAlignment=right?HorizontalAlignment.Right:HorizontalAlignment.Left;
            e.Margin=right?new Thickness(0,0,left,0):new Thickness(left,0,0,0);
            p.Children.Add(child);
        }
        static Shape Glyph(string name, Brush fill, double size) {
            var data=Geometry.Parse("F1 "+TrayGlyphs.Map[name]);
            var g=new GeometryGroup {FillRule=FillRule.Nonzero};
            g.Children.Add(data);
            var pixel=size/256;
            g.Transform=new ScaleTransform(pixel,pixel);
            return new Shape {Data=g,Width=size,Height=size,Fill=fill,Stretch=Stretch.None,VerticalAlignment=VerticalAlignment.Center};
        }
        Grid Toggle() {
            var p=new Grid {Width=32,Height=18,VerticalAlignment=VerticalAlignment.Center};
            p.Children.Add(new Border {CornerRadius=new CornerRadius(9)});
            p.Children.Add(new System.Windows.Shapes.Ellipse {Width=14,Height=14,Fill=Brushes.White,Margin=new Thickness(2)});
            return p;
        }
        void SetToggle(Grid p,bool on) {
            ((Border)p.Children[0]).Background=on?(dark?ColorOf("438765"):green):ColorOf(dark?"56585B":"CBCDD1");
            ((FrameworkElement)p.Children[1]).HorizontalAlignment=on?HorizontalAlignment.Right:HorizontalAlignment.Left;
        }
        Button Row(string glyph,string name,string id, out TextBlock text, Grid toggle=null) {
            var b=new Button { Height=39,HorizontalContentAlignment=HorizontalAlignment.Stretch,Background=Brushes.Transparent,
                Foreground=fg,Cursor=Cursors.Hand,BorderThickness=new Thickness(0),Padding=new Thickness(0) };
            var template=new ControlTemplate(typeof(Button));
            var border=new FrameworkElementFactory(typeof(Border));
            border.SetValue(Border.CornerRadiusProperty,new CornerRadius(10));
            border.SetValue(Border.BackgroundProperty,new TemplateBindingExtension(Button.BackgroundProperty));
            var inner=new FrameworkElementFactory(typeof(ContentPresenter));
            border.AppendChild(inner);template.VisualTree=border;b.Template=template;
            var grid=new Grid();
            Add(grid,Glyph(glyph,fg,20),10);
            text=Text(name,14,500,fg);Add(grid,text,41);
            if(toggle!=null)Add(grid,toggle,11,true);
            b.Content=grid;AutomationProperties.SetName(b,name);
            b.MouseEnter+=delegate{b.Background=hover;};
            b.MouseLeave+=delegate{b.Background=b.IsKeyboardFocused?hover:Brushes.Transparent;};
            b.GotKeyboardFocus+=delegate{b.Background=hover;};
            b.LostKeyboardFocus+=delegate{b.Background=b.IsMouseOver?hover:Brushes.Transparent;};
            b.Click+=delegate {
                var command=id=="main"?primaryAction:id;
                if(command=="more"||command=="back"){Page(command=="more");return;}
                if(command!="auto" && command!="login" && command!="conflict" && command!="watchNew")Hide();
                run(command);
            };
            items.Children.Add(b);
            return b;
        }
        void Rule() {
            items.Children.Add(new Border{Height=1,Background=line,Margin=new Thickness(10,6,10,6)});
        }
        public Flyout(Action<string> command, bool? isDark=null, bool? english=null) {
            English=english??TrayLanguage.English();
            run=command;
            dark=isDark??(Convert.ToInt32(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize","AppsUseLightTheme",1))==0);
            bg=ColorOf(dark?"1C1D20":"FFFFFF");fg=ColorOf(dark?"F4F4F5":"151617");
            line=ColorOf(dark?"393B3E":"E6E7E9");tint=ColorOf(dark?"282A2D":"F6F7F8");
            hover=ColorOf(dark?"303235":"F0F1F3");green=ColorOf(dark?"85C7A4":"255E42");
            sub=ColorOf(dark?"B5B7BC":"606162");blue=ColorOf(dark?"83B4FA":"2865BE");
            Width=English?344:312;SizeToContent=SizeToContent.Height;Title="Codex PowerTools";
            WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;AllowsTransparency=true;
            Background=Brushes.Transparent;ShowInTaskbar=false;Topmost=true;
            UseLayoutRounding=true;TextOptions.SetTextFormattingMode(this,TextFormattingMode.Ideal);
            TextOptions.SetTextRenderingMode(this,TextRenderingMode.Grayscale);
            var outer=new Border { CornerRadius=new CornerRadius(18),Background=bg,BorderBrush=line,
                BorderThickness=new Thickness(1),Padding=new Thickness(9,9,9,9),Child=items };
            Content=outer;
            var header=new Grid{Height=38,Margin=new Thickness(0,0,0,7)};
            var badge=new Border{Width=27,Height=27,Background=ColorOf(dark?"2F684C":"255E42"),
                CornerRadius=new CornerRadius(8),Child=Glyph("sliders-horizontal",Brushes.White,21)};
            badge.Child.SetValue(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Center);
            Add(header,badge,10);
            Add(header,Text("PowerTools",15,600,fg),46);
            string version = "v__PT_VERSION__";
            try {
                var info = File.ReadAllLines(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"cache","release.txt"));
                if (info.Length == 3 && info[0] == version && System.Text.RegularExpressions.Regex.IsMatch(info[1],@"^v\d+\.\d+\.\d+$")) version = info[1];
            } catch (Exception) { }
            Add(header,Text(version,12,400,sub),11,true);items.Children.Add(header);
            card.Background=tint;card.CornerRadius=new CornerRadius(13);
            card.Margin=new Thickness(4,0,4,6);card.Padding=new Thickness(14,12,14,12);
            var content=new StackPanel();var headline=new Grid{Height=21};
            dot=new System.Windows.Shapes.Ellipse{Width=8,Height=8};Add(headline,dot,0);
            status=Text("",14,600,fg);Add(headline,status,16);
            content.Children.Add(headline);
            explanation=Text("",12,400,sub);explanation.Margin=new Thickness(0,5,0,0);
            explanation.TextWrapping=TextWrapping.Wrap;explanation.LineHeight=18;
            content.Children.Add(explanation);card.Child=content;items.Children.Add(card);
            main=Row("arrow-clockwise",L("打开 Codex","Open Codex"),"main",out label);
            TextBlock unused;
            takeoverNow=Row("plug",L("重开并连接","Reopen and connect"),"takeoverNow",out unused);
            takeoverNow.ToolTip=L("将立即重新打开当前窗口。请先保存工作。","Save your work before reopening this window.");
            skipInstance=Row("pause-circle",L("跳过此窗口","Skip this window"),"skipInstance",out unused);
            automatic=Toggle();
            auto=Row("lightning",L("自动连接","Auto-connect"),"auto",out unused,automatic);
            auto.ToolTip=L("同时控制窗口重连和登录启动。暂停不影响已连接的窗口。","Controls automatic connections and sign-in launch. Pausing keeps the current window connected.");
            more=Row("gear-six",L("启动选项","Startup options"),"more",out unused);
            Add((Grid)more.Content,Glyph("arrow-line-right",sub,16),15,true);
            back=Row("arrow-counter-clockwise",L("返回主菜单","Back to main menu"),"back",out unused);
            newWindows=Toggle();
            watchNew=Row("plug",L("启动时自动重连","Reconnect on launch"),"watchNew",out unused,newWindows);
            watchNew.ToolTip=L("手动启动 Codex 时，必要时会在空闲后重开窗口。退出超时可能强制关闭已隐藏的进程，未保存的内容可能丢失。","When you start Codex, reopen the window if needed once sessions are idle. A hidden app may be forced to quit after a timeout. Unsaved work can be lost.");
            atLogin=Toggle();
            login=Row("desktop",L("登录时启动 ChatGPT","Launch ChatGPT at sign-in"),"login",out unused,atLogin);
            login.ToolTip=L("登录 Windows 时启动一次。完全退出后不会自行重开。","Launch once at Windows sign-in. Quitting will not relaunch the app.");
            takeover=Toggle();
            conflict=Row("shield-check",L("登录冲突时允许强制退出","Force quit on sign-in conflict"),"conflict",out unused,takeover);
            conflict.ToolTip=L("仅在登录冲突、窗口已隐藏且会话空闲时生效。未保存的内容可能丢失。","Only for a hidden, idle instance in a sign-in conflict. Unsaved work can be lost.");
            arm=Row("arrow-clockwise",L("下次退出后重开一次","Reopen once after quitting"),"arm",out unused);
            Rule();
            folder=Row("folder-open",L("打开安装目录","Open install folder"),"folder",out unused);
            quit=Row("power",L("退出托盘助手","Quit PowerTools"),"exit",out unused);
            Deactivated+=delegate{Hide();};
            PreviewKeyDown+=delegate(object o,KeyEventArgs e){
                if(e.Key==Key.Escape){if(advanced)Page(false);else Hide();e.Handled=true;}
                if(e.Key==Key.Down||e.Key==Key.Up){
                    MoveFocus(new TraversalRequest(e.Key==Key.Down?FocusNavigationDirection.Next:FocusNavigationDirection.Previous));e.Handled=true;
                }
            };
            ResetPage();
        }
        static void Visible(UIElement e,bool yes){e.Visibility=yes?Visibility.Visible:Visibility.Collapsed;}
        void LayoutRows(){
            foreach(var b in new[]{main,auto,more,quit})Visible(b,!advanced);
            Visible(takeoverNow,!advanced&&allowTakeover);
            Visible(skipInstance,!advanced&&allowSkip);
            foreach(var b in new[]{back,watchNew,login,folder})Visible(b,advanced);
            Visible(arm,advanced&&allowArm);
            Visible(conflict,advanced&&allowConflict);
        }
        public void ResetPage(){advanced=false;LayoutRows();}
        void Page(bool next){
            double bottom=Top+ActualHeight;
            advanced=next;
            LayoutRows();
            UpdateLayout();
            if(IsVisible){
                var area=System.Windows.Forms.Screen.FromHandle(new System.Windows.Interop.WindowInteropHelper(this).Handle).WorkingArea;
                var scale=PresentationSource.FromVisual(this).CompositionTarget.TransformFromDevice.M22;
                Top=Math.Max(area.Top*scale+8,Math.Min(bottom,area.Bottom*scale-8)-ActualHeight);
                (next?back:more).Focus();
            }
        }
        void ToggleName(Button b,string name,bool on){
            AutomationProperties.SetName(b,name+L("，",", ")+(on?L("开","on"):L("关","off")));
        }
        public void Refresh(string state,bool waiting,bool hasApp,bool attached,bool busy,bool watch,bool launchAtLogin,bool resolveLogin,bool cold,bool canTakeover=false,bool canSkipInstance=false) {
            enabled=watch;
            // Routine states fit on one line. Reserve secondary text for an action or a safety limit.
            string title=TrayLanguage.Status(state,English),detail=null;
            if(waiting){
                title=L("等待 Codex 退出","Waiting for Codex to quit");
                detail=L("保存工作后按 Ctrl+Q。","Save your work and press Ctrl+Q.");
            }
            else if(attached)title=L("已连接 Codex","Connected to Codex");
            else if(!enabled)title=L("自动连接已暂停","Auto-connect paused");
            else if(state=="自动重启已达上限")detail=L("本小时内不再自动重试。","No more retries this hour.");
            else if(!hasApp&&!busy)title=L("等待 Codex 启动","Waiting for Codex");
            status.Text=title;
            explanation.Text=detail??"";
            Visible(explanation,detail!=null);
            dot.Fill=attached?green:waiting||busy?blue:hasApp&&enabled?ColorOf(dark?"ECB86F":"AF711B"):sub;
            primaryAction=waiting?"cancel":attached?"show":hasApp?"arm":"open";
            var glyphs=(Grid)main.Content;
            glyphs.Children.RemoveAt(0);
            var icon=Glyph(waiting?"x":attached?"app-window":hasApp?"arrow-clockwise":"arrow-square-out",fg,20);
            icon.HorizontalAlignment=HorizontalAlignment.Left;icon.Margin=new Thickness(10,0,0,0);
            glyphs.Children.Insert(0,icon);
            label.Text=waiting?L("取消本次重开","Cancel reopen"):attached?L("显示 Codex 窗口","Show Codex"):hasApp?L("下次退出后重开一次","Reopen once after quitting"):L("打开 Codex","Open Codex");
            main.IsEnabled=(!busy && (!hasApp || enabled))||attached||waiting;main.Opacity=main.IsEnabled?1:.48;
            AutomationProperties.SetName(main,label.Text);
            allowTakeover=canTakeover && !waiting && !attached && !busy;
            allowSkip=canSkipInstance && !waiting && !attached && !busy;
            SetToggle(automatic,enabled);
            SetToggle(newWindows,cold);
            watchNew.IsEnabled=enabled;
            watchNew.Opacity=enabled?1:.48;
            ToggleName(watchNew,L("启动时自动重连","Reconnect on launch"),cold);
            SetToggle(atLogin,launchAtLogin);
            login.IsEnabled=enabled;
            login.Opacity=enabled?1:.48;
            ToggleName(login,L("登录时启动 ChatGPT","Launch ChatGPT at sign-in"),launchAtLogin);
            allowConflict=launchAtLogin;
            conflict.IsEnabled=enabled;
            conflict.Opacity=enabled?1:.48;
            SetToggle(takeover,resolveLogin);
            ToggleName(conflict,L("登录冲突时允许强制退出","Force quit on sign-in conflict"),resolveLogin);
            // One-shot reopen remains the main recovery action for an unconnected window.
            allowArm=attached && enabled && !waiting && !cold;
            ToggleName(auto,L("自动连接","Auto-connect"),enabled);
            LayoutRows();
        }
        public void Pop(bool preview=false) {
            if(preview){Opacity=0;ShowActivated=false;Topmost=false;}
            var pointer=System.Windows.Forms.Cursor.Position;
            var bounds=System.Windows.Forms.Screen.FromPoint(pointer).WorkingArea;
            WindowStartupLocation=WindowStartupLocation.Manual;
            var source=new System.Windows.Interop.WindowInteropHelper(this);
            source.EnsureHandle();
            if(!keyboard){ElementHost.EnableModelessKeyboardInterop(this);keyboard=true;}
            var host=System.Windows.Interop.HwndSource.FromHwnd(source.Handle);
            var matrix=(host!=null && host.CompositionTarget!=null)?
                host.CompositionTarget.TransformFromDevice:Matrix.Identity;
            var body=(FrameworkElement)Content;
            body.Measure(new Size(Width,Double.PositiveInfinity));
            var h=body.DesiredSize.Height;
            Left=Math.Max(bounds.Left*matrix.M11+8,Math.Min(pointer.X*matrix.M11-Width/2,bounds.Right*matrix.M11-Width-8));
            Top=Math.Max(bounds.Top*matrix.M22+8,Math.Min(pointer.Y*matrix.M22-h-10,bounds.Bottom*matrix.M22-h-8));
            Show();if(!preview)Activate();
        }
        bool keyboard;
        public void CheckMenu(){
            Pop(true);
            if((explanation.Visibility==Visibility.Visible)!=(primaryAction=="cancel"))
                throw new InvalidOperationException("Unexpected status detail");
            if(watchNew.Visibility==Visibility.Visible||auto.Visibility!=Visibility.Visible)throw new InvalidOperationException("Tray home");
            auto.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            more.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            if(auto.Visibility==Visibility.Visible||watchNew.Visibility!=Visibility.Visible)throw new InvalidOperationException("Startup options");
            if(arm.Visibility==Visibility.Visible)throw new InvalidOperationException("Redundant reopen action");
            foreach(var b in new[]{watchNew,login,conflict,arm})if(b.Visibility==Visibility.Visible)b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            back.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            main.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Hide();
        }
        public void CheckStartupOptions(string file) {
            Refresh("PowerTools 已加载",false,true,true,false,true,true,true,true);
            Page(true);
            if(arm.Visibility==Visibility.Visible||conflict.Visibility!=Visibility.Visible)
                throw new InvalidOperationException("Automatic startup actions");
            Snapshot(file);
            Refresh("PowerTools 已加载",false,true,true,false,true,false,false,false);
            if(arm.Visibility!=Visibility.Visible||conflict.Visibility==Visibility.Visible)
                throw new InvalidOperationException("Manual startup actions");
            Page(false);
            Refresh("当前窗口未加载",false,true,false,false,true,false,false,true);
            if(primaryAction!="arm"||explanation.Visibility==Visibility.Visible)
                throw new InvalidOperationException("Manual recovery");
            foreach(var s in new[]{"等待新窗口","等待退避重试","等待本机调试端口","正在检查新窗口","已跳过本次实例","等待 Codex 会话空闲"}) {
                Refresh(s,false,s!="等待新窗口",false,false,true,true,true,true);
                if(explanation.Visibility==Visibility.Visible)throw new InvalidOperationException("Unexpected guidance");
            }
        }
        public void Snapshot(string file) {
            var visual=(FrameworkElement)Content;
            visual.Measure(new Size(Width,Double.PositiveInfinity));
            var size=new Size(Width,visual.DesiredSize.Height);
            visual.Arrange(new Rect(size));visual.UpdateLayout();
            var render=new RenderTargetBitmap((int)Width*2,(int)Math.Ceiling(size.Height)*2,192,192,PixelFormats.Pbgra32);
            render.Render(visual);
            var encoder=new PngBitmapEncoder();encoder.Frames.Add(BitmapFrame.Create(render));
            using(var stream=File.Create(file))encoder.Save(stream);
        }
    }
}
