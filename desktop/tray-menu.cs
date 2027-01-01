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
                case "已连接后台实例":return english?"Connected in background":"已连接 · 后台运行";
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
                case "等待本机调试端口":return english?"Verifying local endpoint":"正在核对本机端口";
                case "已保留后台进程":return english?"Codex is still running":"Codex 仍在后台运行";
                case "等待 Codex 处于前台":return english?"Waiting for Codex to be active":"等待 Codex 处于前台";
                case "等待 Codex 界面就绪":return english?"Waiting for Codex to finish loading":"等待 Codex 界面就绪";
                case "等待手动重开":return english?"Reopen Codex to connect":"重开 Codex 后连接";
                case "需重新打开 Codex":return english?"Reopen Codex to connect":"重新打开 Codex 以连接";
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
        readonly Button main, auto, settings, skipInstance;
        readonly Grid automatic;
        readonly TextBlock label;
        public readonly bool English;
        string L(string zh,string en){return English?en:zh;}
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
            if(toggle!=null){text.Margin=new Thickness(41,0,52,0);Add(grid,toggle,11,true);}
            b.Content=grid;AutomationProperties.SetName(b,name);
            b.MouseEnter+=delegate{b.Background=hover;};
            b.MouseLeave+=delegate{b.Background=b.IsKeyboardFocused?hover:Brushes.Transparent;};
            b.GotKeyboardFocus+=delegate{b.Background=hover;};
            b.LostKeyboardFocus+=delegate{b.Background=b.IsMouseOver?hover:Brushes.Transparent;};
            b.Click+=delegate {
                var command=id=="main"?primaryAction:id;
                if(command=="accept"||command=="decline"){DialogResult=command=="accept";return;}
                if(command!="auto")Hide();
                run(command);
            };
            items.Children.Add(b);
            return b;
        }
        void Rule() {
            items.Children.Add(new Border{Height=1,Background=line,Margin=new Thickness(10,6,10,6)});
        }
        internal static string Prompt(string choice,bool en) {
            switch(choice){
                case "login0":return en?"Stop starting PowerTools at Windows sign-in?":"关闭 PowerTools 的 Windows 登录自启？";
                case "login1":return en?"Start only the PowerTools helper at Windows sign-in?":"登录 Windows 时仅启动 PowerTools 助手？";
                case "login2":return en?"Start PowerTools and open Codex at Windows sign-in?":"登录 Windows 时启动 PowerTools 并打开 Codex？";
                case "watch1":return en?"Allow PowerTools to send Ctrl+Q to a newly opened, idle Codex window in the foreground and reopen it? Save drafts before restarting.":"允许 PowerTools 在新开的 Codex 窗口位于前台且会话空闲时发送 Ctrl+Q 并重开吗？请先保存草稿。";
                case "coldForce1":case "loginForce1":
                    string reason=choice=="coldForce1"?(en?"on reconnect":"重连时"):(en?"on a sign-in conflict":"登录启动冲突时");
                    return en?"Allow force quit "+reason+"? This only applies to hidden, idle Codex processes. Unsaved work may be lost.":
                        "允许在"+reason+"强制退出 Codex？仅适用于已隐藏且空闲的进程。未保存的内容可能丢失。";
                default:throw new ArgumentException("Unknown setting");
            }
        }
        internal static bool Confirm(string choice) {
            bool en=TrayLanguage.English();
            return new Flyout(null,null,en,Prompt(choice,en)).ShowDialog()==true;
        }
        public Flyout(Action<string> command, bool? isDark=null, bool? english=null, string prompt=null) {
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
            Content=new ScrollViewer{Content=outer,HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,
                VerticalScrollBarVisibility=ScrollBarVisibility.Auto};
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
            TextBlock unused;
            if(prompt!=null){
                WindowStartupLocation=WindowStartupLocation.CenterScreen;
                var detail=Text(prompt,14,400,fg);
                detail.TextWrapping=TextWrapping.Wrap;detail.LineHeight=21;
                items.Children.Add(new Border{Padding=new Thickness(14),Margin=new Thickness(4,0,4,6),
                    Background=tint,CornerRadius=new CornerRadius(13),Child=detail});
                var cancel=Row("x",L("取消","Cancel"),"decline",out unused);
                cancel.IsCancel=true;
                Row("check-circle",L("确认更改","Confirm change"),"accept",out unused);
                Loaded+=delegate{cancel.Focus();};
                return;
            }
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
            skipInstance=Row("pause-circle",L("跳过此窗口","Skip this window"),"skipInstance",out unused);
            automatic=Toggle();
            auto=Row("lightning",L("自动连接","Auto-connect"),"auto",out unused,automatic);
            auto.ToolTip=L("同时控制窗口重连和登录启动。暂停不影响已连接的窗口。","Controls automatic connections and sign-in launch. Pausing keeps the current window connected.");
            settings=Row("gear-six",L("打开 PowerTools 设置","PowerTools settings"),"settings",out unused);
            Rule();
            var quit=Row("power",L("退出助手","Quit PowerTools"),"exit",out unused);
            quit.ToolTip=L("完全退出 Codex 才会关闭本机调试端口。","Quit Codex fully to close the local debugging port.");
            Deactivated+=delegate{Hide();};
            PreviewKeyDown+=delegate(object o,KeyEventArgs e){
                if(e.Key==Key.Escape){Hide();e.Handled=true;}
                if(e.Key==Key.Down||e.Key==Key.Up){
                    MoveFocus(new TraversalRequest(e.Key==Key.Down?FocusNavigationDirection.Next:FocusNavigationDirection.Previous));e.Handled=true;
                }
            };
        }
        static void Visible(UIElement e,bool yes){e.Visibility=yes?Visibility.Visible:Visibility.Collapsed;}
        void ToggleName(Button b,string name,bool on){
            AutomationProperties.SetName(b,name+L("，",", ")+(on?L("开","on"):L("关","off")));
        }
        public void Refresh(string state,bool waiting,bool hasApp,bool attached,bool busy,bool enabled,bool canSkip=false) {
            // Routine states fit on one line. Reserve secondary text for an action or a safety limit.
            string title=TrayLanguage.Status(state,English),detail=null;
            if(waiting){
                title=L("等待 Codex 退出","Waiting for Codex to quit");
                detail=L("保存工作后按 Ctrl+Q。","Save your work and press Ctrl+Q.");
            }
            else if(attached){
                if(state!="已连接后台实例")title=L("已连接 Codex","Connected to Codex");
                if(!enabled)detail=L("已暂停新连接，当前窗口仍已连接。","New connections paused. This window stays connected.");
            }
            else if(enabled&&(state=="已保留后台进程"||state=="等待手动重开"))detail=L("选择重开后，保存工作并按 Ctrl+Q。","Choose reopen, save your work and press Ctrl+Q.");
            else if(enabled&&state=="需重新打开 Codex")detail=L("保存后按 Ctrl+Q，再从任务栏打开。","Save, quit with Ctrl+Q, then open from the taskbar.");
            else if(!enabled)title=L("自动连接已暂停","Auto-connect paused");
            else if(state=="自动重启已达上限")detail=L("本小时内不再自动重试。","No more retries this hour.");
            else if(!hasApp&&!busy)title=L("等待 Codex 启动","Waiting for Codex");
            status.Text=title;
            explanation.Text=detail??"";
            Visible(explanation,detail!=null);
            dot.Fill=attached?green:waiting||busy?blue:hasApp&&enabled?ColorOf(dark?"ECB86F":"AF711B"):sub;
            primaryAction=waiting?"cancel":hasApp?"arm":"open";
            Visible(main,waiting||(!attached&&!busy&&enabled));
            Visible(settings,attached);
            Visible(skipInstance,canSkip&&!attached&&!waiting&&!busy&&enabled);
            var glyphs=(Grid)main.Content;
            glyphs.Children.RemoveAt(0);
            var icon=Glyph(waiting?"x":hasApp?"arrow-clockwise":"arrow-square-out",fg,20);
            icon.HorizontalAlignment=HorizontalAlignment.Left;icon.Margin=new Thickness(10,0,0,0);
            glyphs.Children.Insert(0,icon);
            label.Text=waiting?L("取消本次重开","Cancel reopen"):hasApp?L("下次退出后重开一次","Reopen once after quitting"):L("打开 Codex","Open Codex");
            AutomationProperties.SetName(main,label.Text);
            SetToggle(automatic,enabled);
            ToggleName(auto,L("自动连接","Auto-connect"),enabled);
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
            MaxHeight=Math.Max(120,bounds.Height*matrix.M22-16);
            body.Measure(new Size(Width,MaxHeight));
            var h=body.DesiredSize.Height;
            Left=Math.Max(bounds.Left*matrix.M11+8,Math.Min(pointer.X*matrix.M11-Width/2,bounds.Right*matrix.M11-Width-8));
            Top=Math.Max(bounds.Top*matrix.M22+8,Math.Min(pointer.Y*matrix.M22-h-10,bounds.Bottom*matrix.M22-h-8));
            Show();if(!preview)Activate();
        }
        bool keyboard;
        public void CheckMenu(){
            Pop(true);
            if(explanation.Visibility==Visibility.Visible||main.Visibility==Visibility.Visible||
                settings.Visibility!=Visibility.Visible||skipInstance.Visibility==Visibility.Visible)
                throw new InvalidOperationException("Expected compact connected menu");
            auto.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            settings.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Refresh("已连接后台实例",false,true,true,false,true);
            if(status.Text!=TrayLanguage.Status("已连接后台实例",English)||main.Visibility==Visibility.Visible||
                settings.Visibility!=Visibility.Visible)throw new InvalidOperationException("Resident menu");
            Refresh("当前窗口未加载",false,true,false,false,true,true);
            if(primaryAction!="arm"||main.Visibility!=Visibility.Visible||
                settings.Visibility==Visibility.Visible||skipInstance.Visibility!=Visibility.Visible)
                throw new InvalidOperationException("Manual recovery");
            main.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Refresh("等待 Codex 退出",true,true,false,false,true);
            main.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Refresh("等待新窗口",false,false,false,false,true);
            main.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Refresh("已暂停",false,false,false,false,false);
            if(main.Visibility==Visibility.Visible||settings.Visibility==Visibility.Visible)
                throw new InvalidOperationException("Paused connection");
            Refresh("PowerTools 已加载",false,true,true,false,false);
            if(settings.Visibility!=Visibility.Visible)throw new InvalidOperationException("Settings while paused");
            Hide();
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
