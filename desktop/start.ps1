param([switch]$Check, [long]$Born=0, [switch]$AutoOpen, [int]$ResumeOwner=0, [int]$LoginOwner=0,
      [int]$WatchOwner=0, [uint32]$InputTick=0,
      [ValidateSet('manual','resume','disabled','existing','age-limit','input-unavailable','fresh')][string]$Probe='manual',
      [ValidatePattern('^[0-9a-f]{12}$')][string]$RunId=([guid]::NewGuid().ToString('N').Substring(0,12)))
$ErrorActionPreference='Stop'
$traceClock=[Diagnostics.Stopwatch]::StartNew()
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
    if([IO.File]::Exists($trace) -and (Get-Item -LiteralPath $trace).Length -ge 524288){
      [IO.File]::Copy($trace,"$PSScriptRoot\launch.previous.log",$true)
      [IO.File]::WriteAllText($trace,'')
    }
    [IO.File]::AppendAllText($trace,("{0:O} run={1} src=launcher ms={2} pid={3} {4}`r`n" -f [datetime]::UtcNow,$RunId,$traceClock.ElapsedMilliseconds,$ResumeOwner,$message))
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
function Get-PTInputSample {
  $stamp=[LoginCheck]::InputStamp()
  [pscustomobject]@{Stamp=$stamp;Idle=[LoginCheck]::IdleMs($stamp);Foreground=[LoginCheck]::Foreground($ResumeOwner)}
}
function Get-PTSessionActivity($created) {
  $homeDir=if($env:CODEX_HOME){$env:CODEX_HOME}else{Join-Path $env:USERPROFILE '.codex'}
  [LoginCheck]::CheckSessionWrites((Join-Path $homeDir 'sessions'),$created.Ticks)
}
function Get-PTReadyStamp($created){
  # Preflight includes Store resolution, PowerShell startup and a Node version check.
  # A changed desktop input timestamp here is not proof of a live Codex session.
  $sample=Get-PTInputSample
  if(!$sample.Stamp){Write-PTTrace 'blocked=input-unavailable';return 0}
  Write-PTTrace "event=preflight-input changed=$($sample.Stamp -ne $InputTick) foreground=$($sample.Foreground) idleMs=$([math]::Min([double]$sample.Idle,10000.0))"
  if($sample.Stamp -eq $InputTick){return $InputTick}
  Write-PTTrace 'event=defer reason=preflight-input maxMs=5000'
  for($j=0;$j -le 20;$j++){
    if(!$sample.Stamp -or $sample.Idle -ge 2147483648){Write-PTTrace 'blocked=input-unavailable';return 0}
    if($sample.Idle -ge 2000){
      $activity=Get-PTSessionActivity $created
      Write-PTTrace "event=session-check writes=$activity polls=$j"
      if($activity -ne 'quiet'){Write-PTTrace 'blocked=session-activity-or-unknown';return 0}
      return $sample.Stamp
    }
    if($j -eq 20){break}
    Start-Sleep -Milliseconds 250
    $sample=Get-PTInputSample
  }
  Write-PTTrace 'blocked=desktop-busy'
  return 0
}
function Test-PTNoActivity($id,$allowed,$born){
  if($WatchOwner){
    $reason=[LoginCheck]::BlockReason($id,$allowed,$InputTick)
    $sample=Get-PTInputSample
    Write-PTTrace "event=input-check changed=$($sample.Stamp -ne $InputTick) foreground=$($sample.Foreground) idleMs=$([math]::Min([double]$sample.Idle,10000.0))"
    if(!$reason -and $sample.Stamp -ne $InputTick){$reason='new-input'}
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
  Write-PTTrace "event=check retry=$retry count=$($all.Count) kind=$($all.Kind -join ',')"
  if($all.Count -ne 1 -or $all[0].Kind -ne 'plain' -or $all[0].Owner -ne $p.Id){return (Deny-PTCandidate 'client-changed')}
  $p.Refresh()
  if($p.HasExited -or $p.Path -ne $app.Exe -or $p.StartTime.ToUniversalTime() -ne $born -or
     $p.SessionId -ne $tray.SessionId){return (Deny-PTCandidate 'identity-changed')}
  if($WatchOwner){
    $age=([datetime]::UtcNow-$born).TotalSeconds
    Write-PTTrace "event=window ageMs=$([long]($age*1000)) visible=$($p.MainWindowHandle -ne [IntPtr]::Zero) sameSession=True"
    if($p.Id -ne $ResumeOwner -or $born -le $trayBorn -or $age -lt 0 -or $age -gt 45 -or
       (!$retry -and $age -gt 36)){return (Deny-PTCandidate 'age-limit')}
    if(!$retry -and ($p.MainWindowHandle -eq [IntPtr]::Zero -or !$p.Responding)){return (Deny-PTCandidate 'window-pending')}
  }elseif(!(Test-PTFreshLogin $born $trayBorn ([datetime]::UtcNow) $retry)){return (Deny-PTCandidate 'login-window-expired')}
  # At timeout, even one visible window vetoes the fallback.
  $allowed=if($retry){[IntPtr]::Zero}else{$p.MainWindowHandle}
  if(Test-PTNoActivity $p.Id $allowed $born){Write-PTTrace "event=guard-ok retry=$retry";return $true}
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
    if($WatchOwner -and $created.Ticks -ne $Born){return (Deny-PTCandidate 'birth-changed')}
    $trayBorn=(Get-Process -Id ($LoginOwner+$WatchOwner)).StartTime.ToUniversalTime()
    # Freeze the post-preflight sample across both checks, WM_CLOSE and the
    # entire timeout. No resampling or second close after this boundary.
    if($WatchOwner){
      $InputTick=Get-PTReadyStamp $created
      if(!$InputTick){return $false}
      Write-PTTrace 'event=guard-armed'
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
    if($WatchOwner -and (Get-PTInputSample).Stamp -ne $InputTick){return (Deny-PTCandidate 'new-input')}
    # A cold start must have accepted WM_CLOSE. Only a Windows startup
    # task can be windowless from the outset.
    $accepted=$p.CloseMainWindow()
    Write-PTTrace "close-request=$accepted"
    if($WatchOwner -and !$accepted){return (Deny-PTCandidate 'close-refused')}
    $grace=if($WatchOwner){7500}else{15000}
    Write-PTTrace "event=wait-for-exit graceMs=$grace"
    if($p.WaitForExit($grace)){
      Write-PTTrace 'exit=normal'
      return ((Test-PTSwitch) -and (Test-PTNoActivity -1 ([IntPtr]::Zero) $created))
    }
    Write-PTTrace 'event=grace-expired'
    if(!(Test-PTCandidate $app $p $created $trayBorn $true)){return $false}
    if($WatchOwner){
      $activity=Get-PTSessionActivity $created
      Write-PTTrace "event=timeout-session-check writes=$activity"
      if($activity -ne 'quiet'){return (Deny-PTCandidate 'session-activity-or-unknown')}
      if(!(Test-PTSwitch) -or !(Test-PTNoActivity $p.Id ([IntPtr]::Zero) $created)){return $false}
    }
    $p.Kill()
    $exited=$p.WaitForExit(5000)
    Write-PTTrace "exit=timeout ended=$exited"
    return $exited
  }finally{$p.Dispose()}
}
function Start-PTStore($app) {
  if(!('StoreLaunch' -as [type])){Add-Type -Path "$PSScriptRoot\activation.cs"}
  # The user may have opened the app while Windows initialized COM.
  if(@(Get-PTInstances $app -IncludeOther).Count -ne 0){Write-PTTrace 'blocked=competing-client';return}
  if(!(Test-Path -LiteralPath $enabled) -or ($AutoOpen -and (Test-Path -LiteralPath $pauseFlag))){Write-PTTrace 'blocked=disabled';return}
  if($LoginOwner -and !(Test-PTLogin)){Write-PTTrace 'blocked=login-cancelled';return}
  if($WatchOwner -and !(Test-PTWatch)){Write-PTTrace 'blocked=watch-cancelled';return}
  Write-PTTrace 'event=activate-store'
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
  if(!$Check){Write-PTTrace "event=manifest store=$($app.Version) app=$($app.Name)"}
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
  Write-PTTrace "event=processes count=$($instances.Count) pids=$($instances.Owner -join ',') modes=$($instances.Mode -join ',')"
  if($instances.Count -gt 1){Write-PTState 'multiple-clients';return}
  $current=$instances|Select-Object -First 1
  Write-PTTrace "store=$($app.Version) kind=$($current.Kind)"
  $runtime=$null
  if($ResumeOwner){
    # Pin the requested instance before considering either attach or takeover.
    if($current.Owner -ne $ResumeOwner){Write-PTTrace 'blocked=pid-mismatch';Write-PTState 'client-changed';return}
    $existing=Get-Process -Id $ResumeOwner -ErrorAction SilentlyContinue
    if(!$existing -or $existing.Path -ne $app.Exe -or $existing.StartTime.ToUniversalTime().Ticks -ne $Born){
      Write-PTTrace 'blocked=identity-mismatch';Write-PTState 'client-changed';return
    }
  }
  if($current -and $current.Kind -ne 'enhanced'){
    if($current.Kind -ne 'plain'){Write-PTTrace 'blocked=unrecognized-launch'}
    elseif(!(Test-PTSwitch)){Write-PTTrace "blocked=passive probe=$Probe"}
    if($current.Kind -eq 'plain' -and (Test-PTSwitch)){
      Write-PTTrace 'event=runtime-check'
      try{$runtime=Get-PTRuntime $app}
      catch{Write-PTTrace 'blocked=runtime-unavailable';Write-PTState 'not-enhanced';return}
      Write-PTTrace 'event=runtime-ok'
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
  $previousPortState=''
  $port=$null
  $round=0
  do{
    $round++
    Start-Sleep -Milliseconds 750
    if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
    $clients=@(Get-PTInstances $app -IncludeOther)
    if($round -eq 1 -or $round%5 -eq 0){Write-PTTrace "event=discover round=$round clients=$($clients.Count) pids=$($clients.Owner -join ',') kind=$($clients.Kind -join ',')"}
    if(!$activated -and $ResumeOwner -and ($existing.HasExited -or $clients.Count -ne 1 -or $clients[0].Owner -ne $ResumeOwner)){
      Write-PTState 'client-changed';return
    }
    if(!$clients.Count -and [datetime]::UtcNow -gt $noClientDeadline){Write-PTState 'early-exit';return}
    if($clients.Count -gt 1 -or ($clients.Count -eq 1 -and $clients[0].Kind -ne 'enhanced')){Write-PTState 'client-changed';return}
    if($activated -and $clients.Count -eq 1 -and $clients[0].Owner -ne $activated){Write-PTState 'client-changed';return}
    if($clients.Count -eq 1 -and $clients[0].Kind -eq 'enhanced'){
      $port=Get-PTPort $app $clients[0].Owner
      if($previousPortState -ne $script:ptPortStatus -or $round%5 -eq 0){
        Write-PTTrace "event=port round=$round result=$script:ptPortStatus"
        $previousPortState=$script:ptPortStatus
      }
    }
  }until($port -or [datetime]::UtcNow -gt $deadline)
  if(!$port){Write-PTState 'port-unavailable';return}
  Set-Content -LiteralPath "$PSScriptRoot\attached.pid" -Value $clients[0].Owner -Encoding ASCII
  Write-PTTrace "attached=$($clients[0].Owner)"
  Write-PTState 'connected'
  & $runtime "$PSScriptRoot\main.mjs" $port --managed $RunId
  Write-PTTrace "event=runtime-exit code=$LASTEXITCODE"
  if($LASTEXITCODE){throw 'PowerTools runtime stopped'}
  Write-PTState 'idle'
}
if($MyInvocation.InvocationName -eq '.'){return}
if($Check){Start-PTDesktop;return}
$mutex=New-Object Threading.Mutex($false,'Local\CodexPowerTools.Native')
try{
  # On upgrade, allow the previous managed worker to see the new launcher generation.
  $waitMs=if($ResumeOwner){8000}else{0}
  Write-PTTrace "event=worker-start worker=$PID lockBudgetMs=$waitMs"
  try{$locked=$mutex.WaitOne($waitMs)}catch [Threading.AbandonedMutexException]{$locked=$true}
  if($locked){
    Write-PTTrace 'event=lock-acquired'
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
