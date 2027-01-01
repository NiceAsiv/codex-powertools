# Runtime selection and .lnk handling adapted from agy-powertools install.ps1
# and lib/launcher.mjs (MIT, see lib/LICENSE-agy).
$ptFlags='--remote-debugging-port=0 --remote-debugging-address=127.0.0.1'
function Get-PTApp {
 $pkg=Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
 if(!$pkg){throw '请先安装商店版 Codex。'}
 $rel=(($pkg|Get-AppxPackageManifest).Package.Applications.Application|Where-Object Id -eq 'App'|Select-Object -First 1).Executable
 if(!$rel){throw '找不到 Codex 应用入口。'}
 $exe=Join-Path $pkg.InstallLocation $rel
 if(!(Test-Path -LiteralPath $exe -PathType Leaf)){throw '找不到 Codex 可执行文件。'}
 $dirs=@("$env:LOCALAPPDATA\Packages\$($pkg.PackageFamilyName)\LocalCache\Roaming\Codex","$env:APPDATA\Codex")
 [pscustomobject]@{Exe=$exe;AppId=($pkg.PackageFamilyName+'!App');Name=[IO.Path]::GetFileNameWithoutExtension($exe);Profiles=$dirs;Version=$pkg.Version}
}
function Get-PTRuntime($app){
 $candidates=@((Join-Path (Split-Path $app.Exe) 'resources\cua_node\bin\node.exe'))
 $cmd=Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue|Select-Object -First 1
 if($cmd){$candidates+=$cmd.Source}
 foreach($candidate in $candidates){
  if(!(Test-Path -LiteralPath $candidate -PathType Leaf)){continue}
  $version=& $candidate --version 2>$null
  if($LASTEXITCODE -eq 0 -and "$version".Trim() -match '^v(\d+)\.(\d+)\.\d+'){
   if([int]$Matches[1] -gt 22 -or ([int]$Matches[1] -eq 22 -and [int]$Matches[2] -ge 14)){return $candidate}
  }
 }
 throw '未发现兼容运行时。请先更新 Codex 客户端。'
}
function Get-PTLaunchKind($app,$line,[switch]$Describe){
 if(!$line){return 'ignore'}
 $pattern='^\s*(?:"'+[regex]::Escape($app.Exe)+'"|'+[regex]::Escape($app.Exe)+')(?=\s|$)'
 if($line -notmatch $pattern){return 'ignore'}
 $tail=($line -replace $pattern,'').Trim()
 # The Windows Store updater consumes this one UUID at startup. Never strip
 # arbitrary switches, paths, alternate profiles or protocol arguments.
 $update='--codex-update-attempt=[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}'
 if($tail -match "^$update`$"){if($Describe){return 'store-update'};return 'plain'}
 if($tail -match ("^"+[regex]::Escape($ptFlags)+"\s+"+$update+'$')){
   if($Describe){return 'enhanced-update'}
   return 'enhanced'
 }
 if($Describe){
   if(!$tail){return 'no-args'}
   if($tail -eq $ptFlags){return 'managed'}
   if($tail -cmatch '\Atype=click&tag=[0-9]{1,20}\z'){return 'click-activation'}
   if($tail -match '(?:^|\s)--user-data-dir(?:=|\s)'){return 'custom-profile'}
   if($tail -match '(?:^|\s)--remote-debugging-'){return 'other-debug'}
   if($tail -match '(?:^|\s)--codex-update-attempt'){return 'other-update'}
   if($tail -match '://'){return 'protocol'}
   return 'unknown-arguments'
 }
 if(!$tail){return 'plain'}
 if($tail -eq $ptFlags){return 'enhanced'}
 return 'ignore'
}
function Get-PTPortFiles($app){
 # Current Windows builds keep the Electron profile in Codex\web\Codex.
 # Explicit --user-data-dir (including isolated tests) still uses the root.
 foreach($suffix in 'web\Codex\DevToolsActivePort','DevToolsActivePort'){
  foreach($dir in $app.Profiles){Join-Path $dir $suffix}
 }
}
function Read-PTPortText($path){
  $item=Get-Item -LiteralPath $path -ErrorAction Stop
  if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){return}
  $file=[IO.File]::Open($path,'Open','Read',([IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete))
  try{
    if($file.Length -gt 512){return}
    $reader=[IO.StreamReader]::new($file)
    $chars=New-Object char[] 513
    $count=$reader.ReadBlock($chars,0,$chars.Length)
    if($count -le 512){return [string]::new($chars,0,$count)}
  }finally{$file.Dispose()}
}
function Test-PTListener($port,$owner){
  $listeners=@(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction Stop)
  $count=0
  foreach($item in $listeners){
    if($item.OwningProcess -ne $owner -or $item.LocalAddress -notin '127.0.0.1','::1'){return $false}
    if($item.LocalAddress -eq '127.0.0.1'){$count++}
  }
  return ($count -eq 1 -and $listeners.Count -le 2)
}
function Read-PTVersion($port){
  $request=[Net.HttpWebRequest]::Create("http://127.0.0.1:$port/json/version")
  $request.Proxy=$null
  $request.AllowAutoRedirect=$false
  $request.KeepAlive=$false
  $request.Timeout=2000
  $request.ReadWriteTimeout=2000
  $response=$request.GetResponse()
  try{
    if([int]$response.StatusCode -ne 200 -or $response.ContentLength -gt 16384){return}
    $reader=[IO.StreamReader]::new($response.GetResponseStream())
    $chars=New-Object char[] 16385
    $count=$reader.ReadBlock($chars,0,$chars.Length)
    if($count -gt 16384){return}
    $info=ConvertFrom-Json -InputObject ([string]::new($chars,0,$count)) -ErrorAction Stop
    if($info -is [PSCustomObject] -and $info.PSObject.Properties.Name -ccontains 'webSocketDebuggerUrl' -and $info.webSocketDebuggerUrl -is [string]){
      return $info.webSocketDebuggerUrl
    }
  }finally{$response.Dispose()}
}
function Get-PTPort($app,$owner){
 $script:ptPortStatus='no-port-file'
 $script:ptBrowserPath=$null
 if($owner -le 0){return}
 foreach($path in (Get-PTPortFiles $app)){
  if(!(Test-Path -LiteralPath $path -PathType Leaf)){continue}
  try{
   $script:ptPortStatus='invalid-record'
   $text=Read-PTPortText $path
   if(!$text -or $text -cnotmatch '\A([1-9][0-9]{0,4})\r?\n(/devtools/browser/[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12})(?:\r?\n)?\z'){continue}
   $port=[int]$Matches[1]
   $browserPath=$Matches[2]
   if($port -gt 65535){continue}
   $script:ptPortStatus='no-matching-listener'
   if(!(Test-PTListener $port $owner)){continue}
   $script:ptPortStatus='endpoint-unavailable'
   $actual=Read-PTVersion $port
   $script:ptPortStatus='identity-mismatch'
   if($actual -ceq "ws://127.0.0.1:$port$browserPath" -and (Test-PTListener $port $owner)){
     $script:ptBrowserPath=$browserPath
     $script:ptPortStatus='verified'
     return $port
   }
  }catch{}
 }
}
function Get-PTPowerShell { Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe' }


$ptLink=Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Codex PowerTools.lnk'
$ptRoot=Join-Path $env:LOCALAPPDATA 'CodexPowerTools'
$ptDescription='Codex PowerTools (codex-powertools-direct-launcher)'
function Get-PTShortcut($lnkPath,$root){
 $ws=New-Object -ComObject WScript.Shell
 $s=$ws.CreateShortcut($lnkPath)
 $arguments='-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "'+(Join-Path $root 'start.ps1')+'"'
 if((Test-Path -LiteralPath $lnkPath) -and ($s.Description -ne $ptDescription -or $s.Arguments -ne $arguments)){throw '已有同名快捷方式，已保留。'}
 $s.TargetPath=Get-PTPowerShell
 $s.Arguments=$arguments
 $s.WorkingDirectory=$root
 $s.WindowStyle=7
 $s.Description=$ptDescription
 return $s
}
function Get-PTInstances($app,[switch]$IncludeOther){
 $session=(Get-Process -Id $PID).SessionId
 Get-CimInstance Win32_Process -Filter "Name='$($app.Name).exe' AND SessionId=$session" | ForEach-Object {
  if($_.ExecutablePath -eq $app.Exe){
   $kind=Get-PTLaunchKind $app $_.CommandLine
   if($IncludeOther -and $kind -eq 'ignore' -and $_.CommandLine -notmatch '(?:^|\s)--type='){$kind='other'}
   if($kind -ne 'ignore'){[pscustomobject]@{Kind=$kind;Owner=$_.ProcessId;Mode=(Get-PTLaunchKind $app $_.CommandLine -Describe)}}
  }
 }
}

