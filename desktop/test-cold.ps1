# Windows integration test. The only client is our temporary, empty WinForms
# window. Test real tray arguments, -File binding, rolling session guard and WM_CLOSE.
# Store activation and the renderer are replaced with in-memory test doubles.
param([switch]$StayResident,[switch]$Busy,[switch]$WriteOnClose)
$ErrorActionPreference='Stop'
$dist=Join-Path $PSScriptRoot 'dist'
$dir=Join-Path ([IO.Path]::GetTempPath()) ('pt-window-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -ItemType Directory -Path $dir
$helper=$null
try {
  $source=Get-Content -LiteralPath "$dist\tray.cs" -Raw
  # Only the legacy argument builder belongs in the fixture, not the tray or its settings.
  $cold=[regex]::Match($source,'(?ms)\A.*?^static class ColdStart \{.*?^\}\r?\n')
  if(!$cold.Success){throw 'Missing ColdStart argument builder'}
  $source=$cold.Value
  $source+=@'
class SampleWindow : Form {
    protected override bool ShowWithoutActivation { get {return true;} }
    protected override CreateParams CreateParams {
        get {
            var p=base.CreateParams;
            p.ExStyle=(p.ExStyle & ~0x40000)|0x08000080;
            return p;
        }
    }
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int mode);
    protected override void OnShown(EventArgs args) {
        base.OnShown(args);
        ShowWindow(Handle,4);
    }
    [STAThread] static int Main(string[] args) {
        var cwd=AppDomain.CurrentDomain.BaseDirectory;
        if(args.Length==1 && args[0]=="--client") {
            Thread.Sleep(5350);
            var w=new SampleWindow {Opacity=0,StartPosition=FormStartPosition.Manual,
                Location=new Point(-5000,-5000),Size=new Size(2,2)};
            var timer=new System.Windows.Forms.Timer{Interval=250};
            var end=DateTime.UtcNow.AddSeconds(100);
            timer.Tick+=delegate{if(DateTime.UtcNow>end || File.Exists(cwd+"stop"))w.Close();};
            timer.Start();
            Application.Run(w);
            if(File.Exists(cwd+"write-on-close"))
                File.AppendAllText(cwd+@"sessions\on-close.jsonl","{}\n");
            // Reproduce a client which keeps running in the notification area
            // after a normal window close. Bound the lifetime even on failure.
            while(File.Exists(cwd+"resident") && !File.Exists(cwd+"stop") && DateTime.UtcNow<end)
                Thread.Sleep(50);
            return 0;
        }
        using(var self=Process.GetCurrentProcess())
        using(var p=Process.Start(new ProcessStartInfo(cwd+"WindowFixture.exe","--client"){
            WorkingDirectory=cwd,UseShellExecute=false,WindowStyle=ProcessWindowStyle.Hidden
        })) {
            var after=self.StartTime.ToUniversalTime();
            while(!p.HasExited && DateTime.UtcNow<after.AddSeconds(16)) {
                p.Refresh();
                if(p.MainWindowHandle!=IntPtr.Zero) {
                    var born=p.StartTime.ToUniversalTime();
                    File.WriteAllText(cwd+"probe",ColdStart.Flags(p.Id,born,after,DateTime.UtcNow,true,true,self.Id));
                    bool wroteAgain=false;
                    while(!File.Exists(cwd+"stop") && DateTime.UtcNow<after.AddSeconds(100)){
                        if(!wroteAgain && DateTime.UtcNow>born.AddSeconds(19) && File.Exists(cwd+"busy")){
                            File.AppendAllText(cwd+@"sessions\old\test.jsonl","{}\n");
                            wroteAgain=true;
                        }
                        Thread.Sleep(50);
                    }
                    break;
                }
                Thread.Sleep(80);
            }
            return p.WaitForExit(5000)?0:1;
        }
    }
}
'@
  $exe=Join-Path $dir 'PowerTools.Tray.exe'
  Add-Type -TypeDefinition $source -OutputAssembly $exe -OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms,System.Drawing
  Copy-Item -LiteralPath $exe -Destination "$dir\WindowFixture.exe"
  foreach($file in 'start.ps1','native-common.ps1','activation.cs'){Copy-Item -LiteralPath "$dist\$file" -Destination $dir}
  foreach($flag in 'new-window.enabled','new-window-force.enabled','launcher.enabled'){Set-Content -LiteralPath "$dir\$flag" -Value 1}
  $wrapper=@'
param([int]$ResumeOwner,[long]$Born,[string]$Probe,[int]$WatchOwner)
$ErrorActionPreference='Stop'
. "$PSScriptRoot\start.ps1" @PSBoundParameters
$env:CODEX_HOME=$PSScriptRoot
$null=New-Item -ItemType Directory -Path "$PSScriptRoot\sessions\old" -Force
if(Test-Path "$PSScriptRoot\busy"){Set-Content "$PSScriptRoot\sessions\old\test.jsonl" '{}'}
Set-Content "$PSScriptRoot\sessions\ignored.txt" 'test'
$script:fixture=[pscustomobject]@{Exe="$PSScriptRoot\WindowFixture.exe";AppId='test.invalid';Version='fixture'}
$window=Get-Process -Id $ResumeOwner
if($window.Path -ne $fixture.Exe -or $window.StartTime.ToUniversalTime().Ticks -ne $Born){throw 'Unexpected window'}
if($window.StartTime -gt [datetime]::Now.AddSeconds(-5)){throw 'Missing startup delay'}
function Get-PTApp {return $script:fixture}
function Get-PTInstances {
  if(!$window.HasExited){return [pscustomobject]@{Kind='plain';Owner=$ResumeOwner}}
  if($script:opened){return [pscustomobject]@{Kind='enhanced';Owner=999991}}
}
function Invoke-PTStoreActivation {
  if(!$window.HasExited -or $script:opened){throw 'Wrong activation order'}
  $script:opened=$true
  return 999991
}
function Get-PTRuntime {return 'Invoke-Fixture'}
function Get-PTPort($app,$owner){if($owner -ne 999991){throw 'Wrong owner'};return 12345}
function Invoke-Fixture {$script:LASTEXITCODE=0}
Start-PTDesktop
if(!(Test-Path -LiteralPath "$PSScriptRoot\attached.pid") -or
  (Get-Content "$PSScriptRoot\attached.pid") -ne '999991'){throw 'Missing simulated attachment'}
'@
  Set-Content -LiteralPath "$dir\run.ps1" -Value $wrapper -Encoding UTF8
  if($StayResident){Set-Content -LiteralPath "$dir\resident" -Value 1}
  if($Busy){Set-Content -LiteralPath "$dir\busy" -Value 1}
  if($WriteOnClose){Set-Content -LiteralPath "$dir\write-on-close" -Value 1}
  $helper=Start-Process -FilePath $exe -WindowStyle Hidden -WorkingDirectory $dir -PassThru
  $deadline=[datetime]::Now.AddSeconds(17)
  while(!(Test-Path -LiteralPath "$dir\probe") -and !$helper.HasExited -and [datetime]::Now -lt $deadline){Start-Sleep -Milliseconds 80}
  $flags=Get-Content -LiteralPath "$dir\probe" -Raw
  if($flags -notmatch '^-ResumeOwner \d+ -Born \d+ -Probe fresh -WatchOwner \d+$'){throw 'Lost cold start flag'}
  $params=$flags.Split(' ')
  & powershell.exe -NoProfile -NonInteractive -File "$dir\run.ps1" @params
  $rc=$LASTEXITCODE
  $trace=Get-Content "$dir\launch.log" -Raw
  if($trace -notmatch 'run=[0-9a-f]{12} src=launcher ms=\d+' -or
     $trace -notmatch 'event=guard-armed' -or $trace -notmatch 'event=session-check' -or
     $trace -match 'InputTick|input-check|user-data-dir|--remote|[A-Z]:\\|[a-z]+://|\.jsonl'){throw 'Launch trace missing or includes private data'}
  if($WriteOnClose -and !(Test-Path -LiteralPath "$dir\sessions\on-close.jsonl")){
    throw 'Expected fixture to write on close'
  }
  if(!$StayResident -and $trace -match 'exit=timeout|event=resume phase=timeout'){
    throw 'A normally exited fixture must never reach forced fallback'
  }
  foreach($phase in 'before-close','timeout'){
    if(($phase -eq 'before-close' -and $Busy) -or ($phase -eq 'timeout' -and $WriteOnClose -and $StayResident)){
      $file=if($phase -eq 'before-close'){"$dir\sessions\old\test.jsonl"}else{"$dir\sessions\on-close.jsonl"}
      $resume=[regex]::Match($trace,"(?m)^(\S+) .*event=resume phase=$phase ")
      if(!$resume.Success){throw "No resume event: $trace"}
      $age=([DateTimeOffset]::Parse($resume.Groups[1].Value).UtcDateTime-(Get-Item -LiteralPath $file).LastWriteTimeUtc).TotalSeconds
      if($age -lt 20){throw 'Attempted takeover before 20 quiet seconds'}
      "OK: $phase resumed $([math]::Round($age,2)) seconds after the final write"
    }
  }
  $expected=if($StayResident){'exit=timeout ended=True'}else{'exit=normal'}
  if($rc -or $trace -notmatch $expected -or $trace -notmatch 'attached=999991' -or
     ([regex]::Matches($trace,'close-request=True')).Count -ne 1 -or
     ([regex]::Matches($trace,'activated=999991')).Count -ne 1){throw "Window fixture failed: $trace"}
  "OK: delayed window, C# flags, PowerShell -File, session checks, WM_CLOSE, $expected, one simulated Store reattach"
} finally {
  Set-Content -LiteralPath "$dir\stop" -Value 1
  if($helper){$null=$helper.WaitForExit(6500)}
  $path=(Resolve-Path -LiteralPath $dir).Path
  if((Split-Path $path) -eq (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path.TrimEnd('\') -and
     (Split-Path $path -Leaf) -match '^pt-window-[0-9a-f]{32}$' -and !(Get-Item -LiteralPath $path).LinkType){
    Remove-Item -LiteralPath $path -Recurse -Force
  }
}
