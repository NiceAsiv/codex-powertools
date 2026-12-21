param([switch]$Check, [long]$Born=0, [switch]$AutoOpen, [int]$ResumeOwner=0, [int]$LoginOwner=0,
      [int]$WatchOwner=0, [uint32]$InputTick=0,
      [ValidateSet('manual','resume','disabled','existing','age-limit','input-unavailable','fresh')][string]$Probe='manual')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
. "$PSScriptRoot\native-common.ps1"
$state=Join-Path $PSScriptRoot 'launcher.status'
$enabled=Join-Path $PSScriptRoot 'launcher.enabled'
$loginFlag=Join-Path $PSScriptRoot 'launch-at-login.enabled'
$conflictFlag=Join-Path $PSScriptRoot 'login-conflict.enabled'
$watchFlag=Join-Path $PSScriptRoot 'new-window.enabled'
$pauseFlag=Join-Path $PSScriptRoot 'paused'
$trace=Join-Path $PSScriptRoot 'launch.log'
function Write-PTTrace($message){
  # Bounded, local decisions only. No command lines, input samples or conversation data.
  try{
    if([IO.File]::Exists($trace) -and (Get-Item -LiteralPath $trace).Length -ge 65536){
      [IO.File]::WriteAllText($trace,'')
    }
    [IO.File]::AppendAllText($trace,("{0:O} pid={1} {2}`r`n" -f [datetime]::Now,$ResumeOwner,$message))
  }catch{}
}
function Write-PTState($value){
  Write-PTTrace "state=$value"
  Set-Content -LiteralPath $state -Value $value -Encoding ASCII
  if($value -notin 'idle','starting'){
    Set-Content -LiteralPath "$PSScriptRoot\last-launch.status" -Value ("{0:O} {1}" -f [datetime]::Now,$value) -Encoding ASCII
  }
}
function Test-PTTray($ownerId,$flag) {
  if(!$ownerId -or $AutoOpen -or !(Test-Path -LiteralPath $flag -PathType Leaf) -or
     (Test-Path -LiteralPath $pauseFlag) -or !(Test-Path -LiteralPath $enabled -PathType Leaf)){return $false}
  $owner=Get-Process -Id $ownerId -ErrorAction SilentlyContinue
  return ($owner -and !$owner.HasExited -and $owner.Path -eq "$PSScriptRoot\PowerTools.Tray.exe" -and
    $owner.SessionId -eq (Get-Process -Id $PID).SessionId)
}
function Test-PTLogin {
  return (!$WatchOwner -and !$ResumeOwner -and (Test-PTTray $LoginOwner $loginFlag))
}
function Test-PTWatch {
  return (!$LoginOwner -and $ResumeOwner -gt 0 -and $InputTick -gt 0 -and (Test-PTTray $WatchOwner $watchFlag))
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
function Test-PTNoActivity($id,$allowed,$born){
  if($WatchOwner){
    $reason=[LoginCheck]::BlockReason($id,$allowed,$InputTick)
    if($reason){return (Deny-PTCandidate $reason)}
    return $true
  }
  return [LoginCheck]::Untouched($id,$allowed,$born.Ticks)
}
function Deny-PTCandidate($reason){
  $script:blocked=$reason
  Write-PTTrace "blocked=$reason"
  return $false
}
function Test-PTSwitch {
  if($WatchOwner){return (Test-PTWatch)}
  return ((Test-PTLogin) -and (Test-Path -LiteralPath $conflictFlag -PathType Leaf))
}
function Test-PTCandidate($app,$p,$born,$trayBorn,$retry){
  $script:blocked=''
  if(!(Test-PTSwitch)){return (Deny-PTCandidate 'switch-off')}
  $tray=Get-Process -Id ($LoginOwner+$WatchOwner) -ErrorAction SilentlyContinue
  if(!$tray -or $tray.StartTime.ToUniversalTime() -ne $trayBorn){return (Deny-PTCandidate 'tray-changed')}
  $all=@(Get-PTInstances $app -IncludeOther)
  if($all.Count -ne 1 -or $all[0].Kind -ne 'plain' -or $all[0].Owner -ne $p.Id){return (Deny-PTCandidate 'client-changed')}
  $p.Refresh()
  if($p.HasExited -or $p.Path -ne $app.Exe -or $p.StartTime.ToUniversalTime() -ne $born -or
     $p.SessionId -ne $tray.SessionId){return (Deny-PTCandidate 'identity-changed')}
  if($WatchOwner){
    $age=([datetime]::UtcNow-$born).TotalSeconds
    if($p.Id -ne $ResumeOwner -or $born -le $trayBorn -or $age -lt 0 -or $age -gt 45 -or
       (!$retry -and $age -gt 36)){return (Deny-PTCandidate 'age-limit')}
    if(!$retry -and ($p.MainWindowHandle -eq [IntPtr]::Zero -or !$p.Responding)){return (Deny-PTCandidate 'window-pending')}
  }elseif(!(Test-PTFreshLogin $born $trayBorn ([datetime]::UtcNow) $retry)){return (Deny-PTCandidate 'login-window-expired')}
  # At timeout, even one visible window vetoes the fallback.
  $allowed=if($retry){[IntPtr]::Zero}else{$p.MainWindowHandle}
  if(Test-PTNoActivity $p.Id $allowed $born){return $true}
  if(!$script:blocked){return (Deny-PTCandidate 'activity-or-window')}
  return $false
}
function Resolve-PTConflict($app,$current){
  if($current.Kind -ne 'plain' -or !(Test-PTSwitch)){return $false}
  $p=Get-Process -Id $current.Owner -ErrorAction SilentlyContinue
  if(!$p){return $false}
  try{
    $null=$p.Handle
    $created=$p.StartTime.ToUniversalTime()
    if($WatchOwner -and $created.Ticks -ne $Born){return $false}
    $trayBorn=(Get-Process -Id ($LoginOwner+$WatchOwner)).StartTime.ToUniversalTime()
    # Two matching observations before WM_CLOSE. Retry only a transient startup
    # window, never advance the input baseline or retry an attempted close.
    if($WatchOwner){
      $ready=$false
      for($i=0;$i -lt 6;$i++){
        if(Test-PTCandidate $app $p $created $trayBorn $false){
          if($ready){break}
          $ready=$true
        }elseif($script:blocked -in 'window-pending','extra-window'){$ready=$false}
        else{return $false}
        Start-Sleep -Milliseconds 250
      }
      if($i -eq 6){return (Deny-PTCandidate 'window-unstable')}
    }elseif(!(Test-PTCandidate $app $p $created $trayBorn $false)){return $false}
    if($WatchOwner){Write-PTState 'cold-wait'}else{Write-PTState 'login-wait'}
    # A cold start must have accepted WM_CLOSE. Only a Windows startup
    # task can be windowless from the outset.
    $accepted=$p.CloseMainWindow()
    Write-PTTrace "close-request=$accepted"
    if($WatchOwner -and !$accepted){return (Deny-PTCandidate 'close-refused')}
    $grace=if($WatchOwner){7500}else{15000}
    if($p.WaitForExit($grace)){
      Write-PTTrace 'exit=normal'
      return ((Test-PTSwitch) -and (Test-PTNoActivity -1 ([IntPtr]::Zero) $created))
    }
    if(!(Test-PTCandidate $app $p $created $trayBorn $true)){return $false}
    $p.Kill()
    $exited=$p.WaitForExit(5000)
    Write-PTTrace "exit=timeout ended=$exited"
    return $exited
  }finally{$p.Dispose()}
}
function Start-PTStore($app) {
  if(!('StoreLaunch' -as [type])){Add-Type -Path "$PSScriptRoot\activation.cs"}
  # The user may have opened the app while Windows initialized COM.
  if(@(Get-PTInstances $app -IncludeOther).Count -ne 0){return}
  if(!(Test-Path -LiteralPath $enabled) -or ($AutoOpen -and (Test-Path -LiteralPath $pauseFlag))){return}
  if($LoginOwner -and !(Test-PTLogin)){return}
  if($WatchOwner -and !(Test-PTWatch)){return}
  Invoke-PTStoreActivation $app
}
function Get-PTLaunchApp {
  # A Store update may briefly expose the previous manifest or no package.
  # Resolve again before taking any action, never use a cached install path.
  for($i=0;$i -lt 5;$i++){
    try{
      $candidate=Get-PTApp
      if(!$WatchOwner){return $candidate}
      $p=Get-Process -Id $ResumeOwner -ErrorAction SilentlyContinue
      if(!$p -or $p.HasExited -or $p.StartTime.ToUniversalTime().Ticks -ne $Born -or
         $p.Path -eq $candidate.Exe -or $i -eq 4){return $candidate}
    }catch{if(!$WatchOwner -or $i -eq 4){throw}}
    Write-PTTrace 'wait=store-manifest'
    Start-Sleep -Milliseconds 450
  }
}
function Start-PTDesktop {
  if(!$Check){Write-PTTrace "probe=$Probe watch=$([bool]$WatchOwner) login=$([bool]$LoginOwner)"}
  if($LoginOwner -and !(Test-PTLogin)){Write-PTState 'cancelled';return}
  if($WatchOwner -and !(Test-PTWatch)){Write-PTState 'cancelled';return}
  $app=Get-PTLaunchApp
  if(($LoginOwner -or $WatchOwner) -and !('StoreLaunch' -as [type])){Add-Type -Path "$PSScriptRoot\activation.cs"}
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
    [pscustomobject]@{PowerTools=$version;Codex=$app.Version;Clients=($instances.Kind -join ',');Launcher=$status;Tray=$tray;Activation=$app.AppId;LaunchAtLogin=(Test-Path -LiteralPath $loginFlag);ResolveLoginConflict=(Test-Path -LiteralPath $conflictFlag);TakeOverNewWindows=(Test-Path -LiteralPath $watchFlag);Paused=(Test-Path -LiteralPath $pauseFlag);LastLaunch=$last}
    return
  }
  if($instances.Count -gt 1){Write-PTState 'multiple-clients';return}
  $current=$instances|Select-Object -First 1
  Write-PTTrace "store=$($app.Version) kind=$($current.Kind)"
  $runtime=$null
  if($ResumeOwner){
    # Pin the requested instance before considering either attach or takeover.
    if($current.Owner -ne $ResumeOwner){Write-PTState 'client-changed';return}
    $existing=Get-Process -Id $ResumeOwner -ErrorAction SilentlyContinue
    if(!$existing -or $existing.Path -ne $app.Exe -or $existing.StartTime.ToUniversalTime().Ticks -ne $Born){
      Write-PTState 'client-changed';return
    }
  }
  if($current -and $current.Kind -ne 'enhanced'){
    if($current.Kind -eq 'plain' -and (Test-PTSwitch)){
      try{$runtime=Get-PTRuntime $app}
      catch{Write-PTTrace 'blocked=runtime-unavailable';Write-PTState 'not-enhanced';return}
    }
    if(!(Resolve-PTConflict $app $current)){Write-PTState 'not-enhanced';return}
    $current=$null
    $latest=Get-PTApp
    if($latest.AppId -ne $app.AppId){Write-PTState 'client-changed';return}
    if($latest.Exe -ne $app.Exe){
      Write-PTTrace "store-updated=$($latest.Version)"
      $app=$latest
      $runtime=Get-PTRuntime $app
    }
  }
  if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
  Write-PTState 'starting'
  $activated=$null
  if(!$current){
    $activated=Start-PTStore $app
    if(!$activated){Write-PTState 'cancelled';return}
    Write-PTTrace "activated=$activated"
  }
  if(!$runtime){$runtime=Get-PTRuntime $app}
  $noClientDeadline=[datetime]::UtcNow.AddSeconds(12)
  $deadline=[datetime]::UtcNow.AddSeconds(60)
  do{
    Start-Sleep -Milliseconds 750
    if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
    $clients=@(Get-PTInstances $app -IncludeOther)
    if(!$activated -and $ResumeOwner -and ($existing.HasExited -or $clients.Count -ne 1 -or $clients[0].Owner -ne $ResumeOwner)){
      Write-PTState 'client-changed';return
    }
    if(!$clients.Count -and [datetime]::UtcNow -gt $noClientDeadline){Write-PTState 'early-exit';return}
    if($clients.Count -gt 1 -or ($clients.Count -eq 1 -and $clients[0].Kind -ne 'enhanced')){Write-PTState 'client-changed';return}
    if($activated -and $clients.Count -eq 1 -and $clients[0].Owner -ne $activated){Write-PTState 'client-changed';return}
    if($clients.Count -eq 1 -and $clients[0].Kind -eq 'enhanced'){$port=Get-PTPort $app $clients[0].Owner}
  }until($port -or [datetime]::UtcNow -gt $deadline)
  if(!$port){Write-PTState 'port-unavailable';return}
  Set-Content -LiteralPath "$PSScriptRoot\attached.pid" -Value $clients[0].Owner -Encoding ASCII
  Write-PTTrace "attached=$($clients[0].Owner)"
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
  if($locked){
    [IO.File]::Delete("$PSScriptRoot\attached.pid")
    Start-PTDesktop
  }else{Write-PTTrace 'blocked=worker-busy'}
}catch{
  Write-PTTrace "error=$($_.Exception.GetType().Name) line=$($_.InvocationInfo.ScriptLineNumber)"
  Write-PTState 'startup-error'
  throw
}finally{
  if($locked){$mutex.ReleaseMutex()}
  $mutex.Dispose()
}
