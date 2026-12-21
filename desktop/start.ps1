param([switch]$Check, [long]$Born=0, [switch]$AutoOpen, [int]$ResumeOwner=0, [int]$LoginOwner=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
. "$PSScriptRoot\native-common.ps1"
$state=Join-Path $PSScriptRoot 'launcher.status'
$enabled=Join-Path $PSScriptRoot 'launcher.enabled'
$loginFlag=Join-Path $PSScriptRoot 'launch-at-login.enabled'
$conflictFlag=Join-Path $PSScriptRoot 'login-conflict.enabled'
$pauseFlag=Join-Path $PSScriptRoot 'paused'
function Write-PTState($value){
  Set-Content -LiteralPath $state -Value $value -Encoding ASCII
  if($value -notin 'idle','starting'){
    Set-Content -LiteralPath "$PSScriptRoot\last-launch.status" -Value ("{0:O} {1}" -f [datetime]::Now,$value) -Encoding ASCII
  }
}
function Test-PTLogin {
  if(!$LoginOwner -or $ResumeOwner -or $AutoOpen -or !(Test-Path -LiteralPath $loginFlag -PathType Leaf) -or
     (Test-Path -LiteralPath $pauseFlag) -or !(Test-Path -LiteralPath $enabled -PathType Leaf)){return $false}
  $owner=Get-Process -Id $LoginOwner -ErrorAction SilentlyContinue
  return ($owner -and !$owner.HasExited -and $owner.Path -eq "$PSScriptRoot\PowerTools.Tray.exe" -and
    $owner.SessionId -eq (Get-Process -Id $PID).SessionId)
}
function Invoke-PTStoreActivation($app) {
  [StoreLaunch]::Activate($app.AppId,$ptFlags,$false)
}
function Test-PTFreshLogin($born,$trayBorn,$now,$retry){
  $limit=if($retry){50000}else{30000}
  $trayLimit=if($retry){30}else{12}
  # Both starts must belong to this short login interval, never a later manual launch.
  return ($born -ge $trayBorn.AddSeconds(-25) -and $born -le $trayBorn.AddSeconds(2) -and
    $now -ge $born -and $now -ge $trayBorn -and ($now-$born).TotalMilliseconds -le $limit -and
    ($now-$trayBorn).TotalSeconds -le $trayLimit)
}
function Test-PTNoActivity($id,$allowed,$born){return [LoginCheck]::Untouched($id,$allowed,$born.Ticks)}
function Test-PTCandidate($app,$p,$born,$trayBorn,$retry){
  if(!(Test-PTLogin) -or !(Test-Path -LiteralPath $conflictFlag -PathType Leaf)){return $false}
  $tray=Get-Process -Id $LoginOwner -ErrorAction SilentlyContinue
  if(!$tray -or $tray.StartTime.ToUniversalTime() -ne $trayBorn){return $false}
  $all=@(Get-PTInstances $app -IncludeOther)
  if($all.Count -ne 1 -or $all[0].Kind -ne 'plain' -or $all[0].Owner -ne $p.Id){return $false}
  $p.Refresh()
  if($p.HasExited -or $p.Path -ne $app.Exe -or $p.StartTime.ToUniversalTime() -ne $born -or
     $p.SessionId -ne $tray.SessionId -or !(Test-PTFreshLogin $born $trayBorn ([datetime]::UtcNow) $retry)){return $false}
  # At timeout, even one visible window vetoes the fallback.
  $allowed=if($retry){[IntPtr]::Zero}else{$p.MainWindowHandle}
  return (Test-PTNoActivity $p.Id $allowed $born)
}
function Resolve-PTLoginConflict($app,$current){
  if(!$LoginOwner -or $current.Kind -ne 'plain' -or !(Test-Path -LiteralPath $conflictFlag -PathType Leaf)){return $false}
  $p=Get-Process -Id $current.Owner -ErrorAction SilentlyContinue
  if(!$p){return $false}
  try{
    $null=$p.Handle
    $born=$p.StartTime.ToUniversalTime()
    $trayBorn=(Get-Process -Id $LoginOwner).StartTime.ToUniversalTime()
    if(!(Test-PTCandidate $app $p $born $trayBorn $false)){return $false}
    Write-PTState 'login-wait'
    # WM_CLOSE can hide the Windows app instead of exiting. A background
    # startup task may have no main window at all. Always allow 15s to exit.
    $null=$p.CloseMainWindow()
    if($p.WaitForExit(15000)){return (Test-PTQuietExit $born)}
    if(!(Test-PTCandidate $app $p $born $trayBorn $true)){return $false}
    $p.Kill()
    return $p.WaitForExit(5000)
  }finally{$p.Dispose()}
}
function Test-PTQuietExit($born){
  return ((Test-PTLogin) -and (Test-Path -LiteralPath $conflictFlag -PathType Leaf) -and
    (Test-PTNoActivity -1 ([IntPtr]::Zero) $born))
}
function Start-PTStore($app) {
  if(!('StoreLaunch' -as [type])){Add-Type -Path "$PSScriptRoot\activation.cs"}
  # The user may have opened the app while Windows initialized COM.
  if(@(Get-PTInstances $app -IncludeOther).Count -ne 0){return}
  if(!(Test-Path -LiteralPath $enabled) -or ($AutoOpen -and (Test-Path -LiteralPath $pauseFlag))){return}
  if($LoginOwner -and !(Test-PTLogin)){return}
  Invoke-PTStoreActivation $app
}
function Start-PTDesktop {
  if($LoginOwner -and !(Test-PTLogin)){Write-PTState 'cancelled';return}
  $app=Get-PTApp
  if($LoginOwner -and !('StoreLaunch' -as [type])){Add-Type -Path "$PSScriptRoot\activation.cs"}
  $instances=@(Get-PTInstances $app -IncludeOther)
  if($Check){
    $runtime=Get-PTRuntime $app
    & $runtime --check "$PSScriptRoot\main.mjs"
    if($LASTEXITCODE){throw 'main.mjs check failed'}
    $version=(Get-Content -LiteralPath "$PSScriptRoot\package.json" -Raw | ConvertFrom-Json).version
    $status=if(Test-Path -LiteralPath $state){Get-Content -LiteralPath $state -First 1}else{'idle'}
    $tray=if(Get-Process -Name PowerTools.Tray -ErrorAction SilentlyContinue|Where-Object {$_.Path -eq "$ptRoot\PowerTools.Tray.exe"}){
      Get-Content -Encoding UTF8 -LiteralPath "$ptRoot\tray.status" -First 1 -ErrorAction SilentlyContinue
    }else{'off'}
    $last=Get-Content -LiteralPath "$PSScriptRoot\last-launch.status" -First 1 -ErrorAction SilentlyContinue
    [pscustomobject]@{PowerTools=$version;Codex=$app.Version;Clients=($instances.Kind -join ',');Launcher=$status;Tray=$tray;Activation=$app.AppId;LaunchAtLogin=(Test-Path -LiteralPath $loginFlag);ResolveLoginConflict=(Test-Path -LiteralPath $conflictFlag);Paused=(Test-Path -LiteralPath $pauseFlag);LastLaunch=$last}
    return
  }
  if($instances.Count -gt 1){Write-PTState 'multiple-clients';return}
  $current=$instances|Select-Object -First 1
  if($ResumeOwner){
    # An existing process can only be attached. Never close or launch anything here.
    if($current.Owner -ne $ResumeOwner){Write-PTState 'client-changed';return}
    $existing=Get-Process -Id $ResumeOwner -ErrorAction SilentlyContinue
    if(!$existing -or $existing.Path -ne $app.Exe -or $existing.StartTime.ToUniversalTime().Ticks -ne $Born){
      Write-PTState 'client-changed';return
    }
  }
  if($current -and $current.Kind -ne 'enhanced'){
    if(!(Resolve-PTLoginConflict $app $current)){Write-PTState 'not-enhanced';return}
    $current=$null
  }
  if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
  Write-PTState 'starting'
  $activated=$null
  if(!$current){
    $activated=Start-PTStore $app
    if(!$activated){Write-PTState 'cancelled';return}
  }
  $runtime=Get-PTRuntime $app
  $noClientDeadline=[datetime]::UtcNow.AddSeconds(12)
  $deadline=[datetime]::UtcNow.AddSeconds(60)
  do{
    Start-Sleep -Milliseconds 750
    if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
    $clients=@(Get-PTInstances $app -IncludeOther)
    if($ResumeOwner -and ($existing.HasExited -or $clients.Count -ne 1 -or $clients[0].Owner -ne $ResumeOwner)){
      Write-PTState 'client-changed';return
    }
    if(!$clients.Count -and [datetime]::UtcNow -gt $noClientDeadline){Write-PTState 'early-exit';return}
    if($clients.Count -gt 1 -or ($clients.Count -eq 1 -and $clients[0].Kind -ne 'enhanced')){Write-PTState 'client-changed';return}
    if($activated -and $clients.Count -eq 1 -and $clients[0].Owner -ne $activated){Write-PTState 'client-changed';return}
    if($clients.Count -eq 1 -and $clients[0].Kind -eq 'enhanced'){$port=Get-PTPort $app $clients[0].Owner}
  }until($port -or [datetime]::UtcNow -gt $deadline)
  if(!$port){Write-PTState 'port-unavailable';return}
  Set-Content -LiteralPath "$PSScriptRoot\attached.pid" -Value $clients[0].Owner -Encoding ASCII
  Write-PTState 'connected'
  & $runtime "$PSScriptRoot\main.mjs" $port --managed
  if($LASTEXITCODE){throw 'PowerTools runtime stopped'}
  Write-PTState 'idle'
}
if($MyInvocation.InvocationName -eq '.'){return}
if($Check){Start-PTDesktop;return}
$mutex=New-Object Threading.Mutex($false,'Local\CodexPowerTools.Native')
try{
  # On upgrade, allow the previous managed worker to see the new launcher generation.
  $waitMs=if($ResumeOwner){8000}else{0}
  try{$locked=$mutex.WaitOne($waitMs)}catch [Threading.AbandonedMutexException]{$locked=$true}
  if($locked){Start-PTDesktop}
}catch{
  Write-PTState 'startup-error'
  throw
}finally{
  if($locked){$mutex.ReleaseMutex()}
  $mutex.Dispose()
}
