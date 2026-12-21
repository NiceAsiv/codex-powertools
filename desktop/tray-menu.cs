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
                if(command!="auto" && command!="login" && command!="conflict" && command!="watchNew")Hide();
                run(command);
            };
            items.Children.Add(b);
            return b;
        }
        void Rule() {
            items.Children.Add(new Border{Height=1,Background=line,Margin=new Thickness(10,6,10,6)});
        }
        public Flyout(Action<string> command, bool? isDark=null) {
            run=command;
            dark=isDark??(Convert.ToInt32(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize","AppsUseLightTheme",1))==0);
            bg=ColorOf(dark?"1C1D20":"FFFFFF");fg=ColorOf(dark?"F4F4F5":"151617");
            line=ColorOf(dark?"393B3E":"E6E7E9");tint=ColorOf(dark?"282A2D":"F6F7F8");
            hover=ColorOf(dark?"303235":"F0F1F3");green=ColorOf(dark?"85C7A4":"255E42");
            sub=ColorOf(dark?"B5B7BC":"606162");blue=ColorOf(dark?"83B4FA":"2865BE");
            Width=320;SizeToContent=SizeToContent.Height;Title="Codex PowerTools";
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
            Add(header,Text("v0.10.7",12,400,sub),11,true);items.Children.Add(header);
            card.Background=tint;card.CornerRadius=new CornerRadius(13);
            card.Margin=new Thickness(4,0,4,6);card.Padding=new Thickness(14,12,14,12);
            var content=new StackPanel();var headline=new Grid{Height=21};
            dot=new System.Windows.Shapes.Ellipse{Width=8,Height=8};Add(headline,dot,0);
            status=Text("",14,600,fg);Add(headline,status,16);
            content.Children.Add(headline);
            explanation=Text("",12,400,sub);explanation.Margin=new Thickness(0,5,0,0);
            explanation.TextWrapping=TextWrapping.Wrap;explanation.LineHeight=18;
            content.Children.Add(explanation);card.Child=content;items.Children.Add(card);
            main=Row("arrow-clockwise","打开 Codex","main",out label);
            TextBlock unused;
            takeoverNow=Row("plug","立即接管当前窗口","takeoverNow",out unused);
            skipInstance=Row("pause-circle","本次不接管","skipInstance",out unused);
            Rule();
            automatic=Toggle();
            auto=Row("lightning","自动连接已有窗口","auto",out unused,automatic);
            newWindows=Toggle();
            watchNew=Row("plug","冷启动自动接管","watchNew",out unused,newWindows);
            watchNew.ToolTip="从原图标打开。识别真实会话任务并在空闲时快速接管，忽略后台初始化，窗口重现时不强退并自动退避重试。";
            atLogin=Toggle();
            login=Row("desktop","登录时启动 ChatGPT","login",out unused,atLogin);
            login.ToolTip="登录 Windows 时启动一次商店版。完全退出后不会自行重开。暂停自动连接时不启动。";
            takeover=Toggle();
            conflict=Row("shield-check","登录冲突时允许强退","conflict",out unused,takeover);
            conflict.ToolTip="仅处理登录时启动的普通实例。关窗隐藏且会话空闲时才受保护结束一次。未保存的内容可能丢失。";
            arm=Row("arrow-clockwise","下次退出后重开一次","arm",out unused);
            Rule();
            Row("folder-open","打开安装目录","folder",out unused);
            Row("power","退出托盘助手","exit",out unused);
            Deactivated+=delegate{Hide();};
            PreviewKeyDown+=delegate(object o,KeyEventArgs e){
                if(e.Key==Key.Escape){Hide();e.Handled=true;}
                if(e.Key==Key.Down||e.Key==Key.Up){
                    MoveFocus(new TraversalRequest(e.Key==Key.Down?FocusNavigationDirection.Next:FocusNavigationDirection.Previous));e.Handled=true;
                }
            };
        }
        public void Refresh(string state,bool waiting,bool hasApp,bool attached,bool busy,bool watch,bool launchAtLogin,bool resolveLogin,bool cold,bool canTakeover=false,bool canSkipInstance=false) {
            enabled=watch;
            string detail;string title=state;
            if(waiting){title="等待你手动退出";detail="按 Ctrl+Q 完全退出后，商店版会重开一次。";}
            else if(attached){title="已连接 Codex";detail=cold&&enabled?"Ctrl+Q 完全退出后，仍可从原图标打开。":"侧栏已就绪，可以查看当前对话用量。";}
            else if(!enabled){title="已暂停自动连接";detail="当前窗口不受影响。";}
            else if(state=="输入框已连接"){detail="展开 Codex 左侧导航，查看 PowerTools 入口。";}
            else if(state=="正在处理登录启动冲突"){detail="正在等待普通实例退出。关闭下方的强退开关可取消兜底。";}
            else if(state=="等待 Codex 会话空闲"){detail="检测到进行中的 Codex 任务，空闲后将自动接管。";}
            else if(state=="等待退避重试"){detail="上次切换被中止，稍后空闲时自动重试，或手动立即接管。";}
            else if(state=="已跳过本次实例"){detail="当前窗口不自动接管。按 Ctrl+Q 退出重开后自动恢复。";}
            else if(state=="自动重启已达上限"){detail="近一小时重启次数已达上限，已停止自动重试以防循环。";}
            else if(state=="正在切换新开的窗口"){detail="窗口将短暂隐藏并重新打开。检测到活动或窗口重现会中止。";}
            else if(busy){detail="正在连接本机客户端，请稍候。";}
            else if(hasApp){detail=canTakeover?"可点击「立即接管当前窗口」，或按 Ctrl+Q 退出重开。":"可选择下方操作，再按 Ctrl+Q 手动退出。";}
            else{title="等待启动";detail=cold?"点击原来的 ChatGPT 图标即可。新窗口将自动切换。":launchAtLogin?"下次登录 Windows 时启动一次。也可在这里手动打开。":"从这里启动已安装的商店版并加载侧栏。";}
            status.Text=title;explanation.Text=detail;
            dot.Fill=attached?green:waiting||busy?blue:hasApp&&enabled?ColorOf(dark?"ECB86F":"AF711B"):sub;
            primaryAction=waiting?"cancel":attached?"show":hasApp?"arm":"open";
            var glyphs=(Grid)main.Content;
            glyphs.Children.RemoveAt(0);
            var icon=Glyph(waiting?"x":attached?"app-window":hasApp?"arrow-clockwise":"arrow-square-out",fg,20);
            icon.HorizontalAlignment=HorizontalAlignment.Left;icon.Margin=new Thickness(10,0,0,0);
            glyphs.Children.Insert(0,icon);
            label.Text=waiting?"取消本次重开":attached?"显示 Codex 窗口":hasApp?"下次退出后重开一次":"打开 Codex";
            main.IsEnabled=(!busy && (!hasApp || enabled))||attached||waiting;main.Opacity=main.IsEnabled?1:.48;
            AutomationProperties.SetName(main,label.Text);
            takeoverNow.Visibility=(canTakeover && !waiting && !attached && !busy)?Visibility.Visible:Visibility.Collapsed;
            skipInstance.Visibility=(canSkipInstance && !waiting && !attached && !busy)?Visibility.Visible:Visibility.Collapsed;
            SetToggle(automatic,enabled);
            SetToggle(newWindows,cold);
            watchNew.IsEnabled=enabled;
            watchNew.Opacity=enabled?1:.48;
            AutomationProperties.SetName(watchNew,"冷启动自动接管，"+(cold?"开":"关"));
            SetToggle(atLogin,launchAtLogin);
            login.IsEnabled=enabled;
            login.Opacity=enabled?1:.48;
            AutomationProperties.SetName(login,"登录时启动 ChatGPT，"+(launchAtLogin?"开":"关"));
            conflict.Visibility=launchAtLogin?Visibility.Visible:Visibility.Collapsed;
            conflict.IsEnabled=enabled;
            conflict.Opacity=enabled?1:.48;
            SetToggle(takeover,resolveLogin);
            AutomationProperties.SetName(conflict,"登录冲突时允许强退，"+(resolveLogin?"开":"关"));
            arm.Visibility=attached && enabled && !waiting ? Visibility.Visible : Visibility.Collapsed;
            AutomationProperties.SetName(auto,"自动连接，"+(enabled?"开":"关"));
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
            foreach(var b in new[]{auto,watchNew,login,conflict,arm,main,takeoverNow,skipInstance})if(b.Visibility==Visibility.Visible)b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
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
