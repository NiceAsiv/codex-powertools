param([switch]$Check, [long]$Born=0, [switch]$AutoOpen, [int]$ResumeOwner=0, [int]$LoginOwner=0,
      [int]$WatchOwner=0,
      [ValidateSet('manual','resume','disabled','existing','age-limit','fresh')][string]$Probe='manual',
      [ValidatePattern('^[0-9a-f]{12}$')][string]$RunId=([guid]::NewGuid().ToString('N').Substring(0,12)))
$ErrorActionPreference='Stop'
$traceClock=[Diagnostics.Stopwatch]::StartNew()
Set-Location -LiteralPath $PSScriptRoot
. "$PSScriptRoot\native-common.ps1"
$state=Join-Path $PSScriptRoot 'launcher.status'
$enabled=Join-Path $PSScriptRoot 'launcher.enabled'
$loginFlag=Join-Path $PSScriptRoot 'launch-at-login.enabled'
$conflictFlag=Join-Path $PSScriptRoot 'login-force.enabled'
$watchFlag=Join-Path $PSScriptRoot 'new-window.enabled'
$coldForceFlag=Join-Path $PSScriptRoot 'new-window-force.enabled'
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
  return (!$LoginOwner -and $ResumeOwner -gt 0 -and (Test-PTTray $WatchOwner $watchFlag))
}
function Invoke-PTStoreActivation($app) {
  [StoreLaunch]::Activate($app.AppId,$ptFlags,$false)
}
function Test-PTFreshLogin($born,$trayBorn,$now){
  # Both starts must belong to this short login interval, never a later manual launch.
  return ($born -ge $trayBorn.AddSeconds(-25) -and $born -le $trayBorn.AddSeconds(2) -and
    $now -ge $born -and $now -ge $trayBorn -and ($now-$born).TotalSeconds -le 30 -and
    ($now-$trayBorn).TotalSeconds -le 12)
}
function Get-PTSessionActivity {
  $homeDir=if($env:CODEX_HOME){$env:CODEX_HOME}else{Join-Path $env:USERPROFILE '.codex'}
  # Match Codex++'s USER_ACTIVE_WINDOW. Slide on every poll, including after
  # WM_CLOSE. An old write must not keep a long-lived process busy forever.
  [LoginCheck]::CheckSessionWrites((Join-Path $homeDir 'sessions'),[datetime]::UtcNow.AddSeconds(-20).Ticks)
}
function Test-PTLoginTime($created){return [LoginCheck]::AtLogin($created.Ticks)}
function Get-PTWindowBlock($id,$allowed){return [LoginCheck]::BlockReason($id,$allowed)}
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
  if($WatchOwner -and !$retry -and ($p.MainWindowHandle -eq [IntPtr]::Zero -or !$p.Responding)){
    return (Deny-PTCandidate 'window-pending')
  }
  $allowed=if($retry){[IntPtr]::Zero}else{$p.MainWindowHandle}
  $reason=Get-PTWindowBlock $p.Id $allowed
  if($reason){return (Deny-PTCandidate $reason)}
  return $true
}
function Confirm-PTIdleCandidate($app,$p,$created,$trayBorn,$retry){
  $stable=0
  $transient=0
  $phase=if($retry){'timeout'}else{'before-close'}
  while($true){
    # Check the original process and visible windows again after every wait.
    if(!(Test-PTCandidate $app $p $created $trayBorn $retry)){
      if(!$retry -and $WatchOwner -and $script:blocked -in 'window-pending','extra-window' -and ++$transient -lt 6){
        $stable=0
        Start-Sleep -Milliseconds 250
        continue
      }
      return $false
    }
    $activity=Get-PTSessionActivity
    Write-PTTrace "event=session-check phase=$phase writes=$activity quietSeconds=20"
    if($activity -eq 'active'){
      $stable=0
      Write-PTState 'session-busy'
      Write-PTTrace "event=defer phase=$phase reason=session-writes pollMs=2000"
      $polls=0
      do {
        Start-Sleep -Milliseconds 2000
        $polls++
        if(!(Test-PTSwitch)){return (Deny-PTCandidate 'switch-off')}
        if($p.HasExited -or $p.StartTime.ToUniversalTime() -ne $created){return (Deny-PTCandidate 'client-exited-or-replaced')}
        $activity=Get-PTSessionActivity
        if($polls%15 -eq 0){Write-PTTrace "event=session-wait phase=$phase writes=$activity polls=$polls"}
      }while($activity -eq 'active')
      if($activity -ne 'quiet'){return (Deny-PTCandidate "sessions-$activity")}
      Write-PTTrace "event=resume phase=$phase reason=session-quiet polls=$polls"
      # Revalidate even if waiting exceeded the initial new-process age limit.
      continue
    }
    if($activity -ne 'quiet'){return (Deny-PTCandidate "sessions-$activity")}
    if(!$retry -and $WatchOwner -and $stable -eq 0){
      $stable=1
      Start-Sleep -Milliseconds 250
      continue
    }
    if(!(Test-PTSwitch) -or $p.HasExited){return (Deny-PTCandidate 'cancelled')}
    Write-PTTrace "event=guard-armed phase=$phase"
    return $true
  }
}
function Resolve-PTConflict($app,$current){
  if($current.Kind -ne 'plain' -or !(Test-PTSwitch)){return $false}
  $p=Get-Process -Id $current.Owner -ErrorAction SilentlyContinue
  if(!$p){return $false}
  try{
    # Hold the handle for this exact generation across a potentially long wait.
    $null=$p.Handle
    $created=$p.StartTime.ToUniversalTime()
    $trayBorn=(Get-Process -Id ($LoginOwner+$WatchOwner)).StartTime.ToUniversalTime()
    if($WatchOwner){
      $age=([datetime]::UtcNow-$created).TotalSeconds
      if($p.Id -ne $ResumeOwner -or $created.Ticks -ne $Born){return (Deny-PTCandidate 'birth-changed')}
      if($created -le $trayBorn -or $age -lt 0 -or $age -gt 36){return (Deny-PTCandidate 'age-limit')}
    }elseif(!(Test-PTFreshLogin $created $trayBorn ([datetime]::UtcNow)) -or !(Test-PTLoginTime $created)){
      return (Deny-PTCandidate 'login-window-expired')
    }
    if(!(Confirm-PTIdleCandidate $app $p $created $trayBorn $false)){return $false}
    if($WatchOwner){Write-PTState 'cold-wait'}else{Write-PTState 'login-wait'}
    $accepted=$p.CloseMainWindow()
    Write-PTTrace "close-request=$accepted"
    if($WatchOwner -and !$accepted){return (Deny-PTCandidate 'close-refused')}
    $grace=if($WatchOwner){7500}else{15000}
    Write-PTTrace "event=wait-for-exit graceMs=$grace"
    if($p.WaitForExit($grace)){
      Write-PTTrace 'exit=normal'
      return (Test-PTSwitch)
    }
    Write-PTTrace 'event=grace-expired'
    if(!(Confirm-PTIdleCandidate $app $p $created $trayBorn $true)){return $false}
    # Never force a visible client. A window can have returned during the scan.
    $reason=Get-PTWindowBlock $p.Id ([IntPtr]::Zero)
    if($reason){return (Deny-PTCandidate $reason)}
    if(!(Test-PTSwitch) -or ($WatchOwner -and !(Test-Path -LiteralPath $coldForceFlag -PathType Leaf))){
      return (Deny-PTCandidate 'force-not-authorized')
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
    & $runtime --check "$PSScriptRoot\runtime.mjs"
    if($LASTEXITCODE){throw 'runtime.mjs check failed'}
    $version=(Get-Content -LiteralPath "$PSScriptRoot\package.json" -Raw | ConvertFrom-Json).version
    $marker=Get-Content -LiteralPath "$PSScriptRoot\cache\release.txt" -ErrorAction SilentlyContinue
    if($marker -and $marker.Count -eq 3 -and $marker[0] -eq "v$version" -and $marker[1] -match '^v(\d+\.\d+\.\d+)$'){$version=$Matches[1]}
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
  $priorPath=$env:PT_BROWSER_PATH
  $priorProxy=$env:NODE_USE_ENV_PROXY
  try {
    $env:PT_BROWSER_PATH=$script:ptBrowserPath
    $env:NODE_USE_ENV_PROXY=$null
    & $runtime "$PSScriptRoot\main.mjs" $port --managed $RunId
  } finally {
    $env:PT_BROWSER_PATH=$priorPath
    $env:NODE_USE_ENV_PROXY=$priorProxy
  }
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
