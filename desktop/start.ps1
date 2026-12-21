param([switch]$Check, [int]$OnLaunch=0, [long]$Born=0, [switch]$AutoOpen,
      [switch]$AttachOnly, [int]$TrayOwner=0, [uint32]$InputStamp=0, [int]$ResumeOwner=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
. "$PSScriptRoot\native-common.ps1"
$state=Join-Path $PSScriptRoot 'launcher.status'
$enabled=Join-Path $PSScriptRoot 'launcher.enabled'
$forceEnabled=Join-Path $PSScriptRoot 'force-on-timeout.enabled'
function Write-PTState($value){
  Set-Content -LiteralPath $state -Value $value -Encoding ASCII
  if($value -notin 'idle','starting'){
    Set-Content -LiteralPath "$PSScriptRoot\last-launch.status" -Value ("{0:O} {1}" -f [datetime]::Now,$value) -Encoding ASCII
  }
}
function Test-PTSingleMain($app,$owner) {
  $session=(Get-Process -Id $PID).SessionId
  $main=@(Get-CimInstance Win32_Process -Filter "Name='$($app.Name).exe' AND SessionId=$session" |
    Where-Object {$_.ExecutablePath -eq $app.Exe -and $_.CommandLine -notmatch '(?:^|\s)--type='})
  return ($main.Count -eq 1 -and $main[0].ProcessId -eq $owner -and (Get-PTLaunchKind $app $main[0].CommandLine) -eq 'plain')
}
function Test-PTTray($birth){
  if(!$TrayOwner -or !(Test-Path -LiteralPath $enabled) -or (Test-Path -LiteralPath "$PSScriptRoot\paused")){return $false}
  $tray=Get-Process -Id $TrayOwner -ErrorAction SilentlyContinue
  return ($tray -and !$tray.HasExited -and $tray.Path -eq "$PSScriptRoot\PowerTools.Tray.exe" -and
    $tray.SessionId -eq (Get-Process -Id $PID).SessionId -and $tray.StartTime.ToUniversalTime().Ticks -lt $birth)
}
function Test-PTIdle($process,$window){
  if(![LaunchGuard]::NoOtherWindow($process.Id,$window)){
    Write-PTState 'extra-window';return $false
  }
  if(!$InputStamp -or [LaunchGuard]::InputStamp() -ne $InputStamp){
    Write-PTState 'input-changed';return $false
  }
  return $true
}
function Request-PTClose($app,$process,$birth) {
  if(!$process -or $process.HasExited -or $process.Path -ne $app.Exe -or
     $process.StartTime.ToUniversalTime().Ticks -ne $birth -or
     !(Test-PTSingleMain $app $process.Id) -or !(Test-PTTray $birth)){
    Write-PTState 'client-changed';return $false
  }
  $process.Refresh()
  $age=([datetime]::UtcNow-$process.StartTime.ToUniversalTime()).TotalSeconds
  $window=$process.MainWindowHandle
  if($process.HasExited -or $age -lt 1 -or $age -gt 15 -or $window -eq [IntPtr]::Zero -or
     !$process.Responding){Write-PTState 'window-unavailable';return $false}
  if(!(Test-PTIdle $process $window)){return $false}
  $allowForce=Test-Path -LiteralPath $forceEnabled -PathType Leaf
  Write-PTState 'closing'
  if(!$process.CloseMainWindow()){Write-PTState 'close-refused';return $false}
  if($process.WaitForExit(7500)){Write-PTState 'closed-normally';return $true}
  if(!$allowForce -or !(Test-Path -LiteralPath $forceEnabled -PathType Leaf)){
    Write-PTState 'close-timeout';return $false
  }
  # Revalidate the same process object, generation, app, tray and session.
  # A missed WM_CLOSE, extra window, user activity or changed PID cancels escalation.
  if($process.HasExited){return $true}
  if(!(Test-PTSingleMain $app $process.Id) -or !(Test-PTTray $birth)){
    Write-PTState 'client-changed';return $false
  }
  $process.Refresh()
  if($process.HasExited){return $true}
  if($process.Path -ne $app.Exe -or $process.StartTime.ToUniversalTime().Ticks -ne $birth -or
     ([datetime]::UtcNow-$process.StartTime.ToUniversalTime()).TotalSeconds -gt 28 -or
     !(Test-Path -LiteralPath $forceEnabled -PathType Leaf) -or !(Test-Path -LiteralPath $enabled)){
    Write-PTState 'client-changed';return $false
  }
  if(!(Test-PTIdle $process $window)){return $false}
  # One verified new main process only. Never kill a process tree or by name.
  $process.Kill()
  if(!$process.WaitForExit(5000)){Write-PTState 'still-running';return $false}
  Write-PTState 'closed-after-timeout'
  return $true
}
function Start-PTDesktop {
  $app=Get-PTApp
  if($OnLaunch){[void][Reflection.Assembly]::LoadFrom("$PSScriptRoot\PowerTools.Tray.exe")}
  $instances=@(Get-PTInstances $app)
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
    [pscustomobject]@{PowerTools=$version;Codex=$app.Version;Clients=($instances.Kind -join ',');Launcher=$status;Tray=$tray;ForceOnTimeout=(Test-Path -LiteralPath $forceEnabled);LastLaunch=$last}
    return
  }
  if($instances.Count -gt 1){Write-PTState 'multiple-clients';return}
  $current=$instances|Select-Object -First 1
  if($ResumeOwner){
    # An existing process can only be attached. Never close or launch anything here.
    if($current.Owner -ne $ResumeOwner -or $current.Kind -ne 'enhanced'){
      Write-PTState 'not-enhanced';return
    }
    $existing=Get-Process -Id $ResumeOwner -ErrorAction SilentlyContinue
    if(!$existing -or $existing.Path -ne $app.Exe -or $existing.StartTime.ToUniversalTime().Ticks -ne $Born){
      Write-PTState 'client-changed';return
    }
  }
  if(($OnLaunch -and $current.Owner -ne $OnLaunch) -or (($AutoOpen -or $AttachOnly) -and $current.Kind -eq 'plain')){
    Write-PTState 'client-changed';return
  }
  if($current.Kind -eq 'plain'){
    $process=Get-Process -Id $current.Owner -ErrorAction SilentlyContinue
    if($process -and $process.Path -ne $app.Exe){Write-PTState 'client-changed';return}
    if($OnLaunch){
      if(!(Request-PTClose $app $process $Born)){return}
    }else{
      Write-PTState 'waiting-for-user-exit'
      while($process -and !$process.WaitForExit(2000)){
        if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
      }
    }
    # Re-resolve the Store path after updates. Do not close a newly opened client.
    Start-Sleep -Milliseconds 600
    $app=Get-PTApp
    $instances=@(Get-PTInstances $app)
    if($instances.Count -gt 1 -or $instances.Kind -contains 'plain'){Write-PTState 'client-changed';return}
    $current=$instances|Select-Object -First 1
  }
  if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
  Write-PTState 'starting'
  if(!$current -and !$AttachOnly){
    # The main Codex window is the user-facing application.
    Start-Process -FilePath $app.Exe -ArgumentList $ptFlags -WindowStyle Normal
  }
  $runtime=Get-PTRuntime $app
  $noClientDeadline=[datetime]::UtcNow.AddSeconds(5)
  $deadline=[datetime]::UtcNow.AddSeconds(60)
  do{
    Start-Sleep -Milliseconds 750
    if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
    $clients=@(Get-PTInstances $app)
    if($ResumeOwner -and ($existing.HasExited -or $clients.Count -ne 1 -or $clients[0].Owner -ne $ResumeOwner)){
      Write-PTState 'client-changed';return
    }
    if(!$clients.Count -and [datetime]::UtcNow -gt $noClientDeadline){Write-PTState 'early-exit';return}
    if($clients.Count -gt 1 -or $clients.Kind -contains 'plain'){Write-PTState 'client-changed';return}
    if($clients.Count -eq 1 -and $clients[0].Kind -eq 'enhanced'){$port=Get-PTPort $app $clients[0].Owner}
  }until($port -or [datetime]::UtcNow -gt $deadline)
  if(!$port){Write-PTState 'port-unavailable';return}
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
