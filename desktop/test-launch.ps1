# Isolated startup decisions. No real activation, window input or process termination.
$ErrorActionPreference='Stop'
$here=$PSScriptRoot
$oldLocation=Get-Location
try {
  . "$here\dist\start.ps1"
  $enabled="$here\dist\package.json"
  $coldForceFlag=$enabled
  $app=[pscustomobject]@{Exe='C:\WindowsApps\OpenAI.Codex\app\ChatGPT.exe';AppId='OpenAI.Codex_2p2nqsd0c76g0!App'}
  $plain=[pscustomobject]@{Kind='plain';Owner=170}
  $enhanced=[pscustomobject]@{Kind='enhanced';Owner=170}
  $bornAt=[datetime]::UtcNow
  $client=[pscustomobject]@{Path=$app.Exe;StartTime=$bornAt;HasExited=$false}
  $tray=[pscustomobject]@{Path="$here\dist\PowerTools.Tray.exe";HasExited=$false;SessionId=2}
  $self=[pscustomobject]@{SessionId=2}
  $missing="$here\dist\no-such-flag"
  $pauseFlag=$missing
  $conflictFlag=$missing
  $script:opens=0
  $script:decisions=@()
  function Write-PTTrace($message){$script:decisions+=$message}
  function Write-PTState($value){$script:result=$value}
  function Get-PTApp {
    if($staleManifest -and ++$script:manifestReads -eq 1){
      return [pscustomobject]@{Exe='C:\Old\Codex.exe';AppId=$app.AppId}
    }
    return $app
  }
  function Get-PTInstances {
    if($race -and ++$script:lookups -eq 2){return $plain}
    return $list
  }
  function Get-Process($Id){
    if($Id -eq $PID){return $self}
    if($Id -eq 50001){return $tray}
    return $client
  }
  function Invoke-PTStoreActivation {$script:opens++;return $null}
  function Get-PTRuntime {if($missingRuntime){throw 'Missing runtime'};return 'Must-Not-Run'}
  function Assert-State($want,$n=0){
    $script:result=''
    Start-PTDesktop
    if($result -ne $want -or $opens -ne $n){
      $tail=($decisions|Select-Object -Last 5) -join ', '
      throw "Expected $want ($n), got $result ($opens). Decisions: $tail"
    }
  }
  $cmd='"'+$app.Exe+'"'
  $update='--codex-update-attempt=01234567-89ab-4cde-8abc-0123456789ab'
  if((Get-PTLaunchKind $app "$cmd $update") -ne 'plain' -or
     (Get-PTLaunchKind $app "$cmd $update" -Describe) -ne 'store-update' -or
     (Get-PTLaunchKind $app "$cmd $ptFlags $update") -ne 'enhanced' -or
     (Get-PTLaunchKind $app "$cmd $update --profile") -ne 'ignore' -or
     (Get-PTLaunchKind $app "$cmd --codex-update-attempt=wrong") -ne 'ignore'){throw 'Update marker classification failed'}
  $click="$cmd type=click&tag=12345678901234567890"
  if((Get-PTLaunchKind $app $click) -ne 'ignore' -or
     (Get-PTLaunchKind $app $click -Describe) -ne 'click-activation' -or
     (Get-PTLaunchKind $app "$click&extra=1" -Describe) -ne 'unknown-arguments'){throw 'Click classification failed'}
  if((Get-PTLaunchKind $app $cmd) -ne 'plain' -or (Get-PTLaunchKind $app "$cmd $ptFlags") -ne 'enhanced' -or
    (Get-PTLaunchKind $app "$cmd --type=renderer") -ne 'ignore'){throw 'Classification failed'}
  $list=@($plain); $ResumeOwner=170; $Born=$bornAt.Ticks
  Assert-State 'not-enhanced'
  $Born--; Assert-State 'client-changed'
  $Born++; $ResumeOwner=171; $list=@($enhanced); Assert-State 'client-changed'
  $list=@(); Assert-State 'client-changed'
  $ResumeOwner=0; $list=@($plain,$enhanced); Assert-State 'multiple-clients'
  $list=@($plain); $AutoOpen=$true; Assert-State 'not-enhanced'
  $list=@([pscustomobject]@{Kind='other';Owner=172}); Assert-State 'not-enhanced'
  $list=@(); Assert-State 'cancelled' 1
  # Dot-sourced launcher, simulated tray and process table. No client launch.
  $AutoOpen=$false; $LoginOwner=50001
  $loginFlag=$missing; Assert-State 'cancelled' 1
  $loginFlag=$enabled; $pauseFlag=$enabled; Assert-State 'cancelled' 1
  $pauseFlag=$missing; $tray.HasExited=$true; Assert-State 'cancelled' 1
  $tray.HasExited=$false; $tray.SessionId=3; Assert-State 'cancelled' 1
  $tray.SessionId=2; $list=@($plain); Assert-State 'not-enhanced' 1
  $list=@($plain,$enhanced); Assert-State 'multiple-clients' 1
  $list=@(); $script:lookups=0; $race=$true; Assert-State 'cancelled' 1
  $race=$false; Assert-State 'cancelled' 2
  $conflictFlag=$enabled
  $tray | Add-Member NoteProperty StartTime ([datetime]::UtcNow)
  $client.StartTime=$tray.StartTime
  $client | Add-Member NoteProperty Id 170
  $client | Add-Member NoteProperty SessionId 2
  $client | Add-Member NoteProperty MainWindowHandle ([IntPtr]10)
  $client | Add-Member ScriptMethod Refresh {}
  $client | Add-Member ScriptMethod Dispose {}
  $client | Add-Member NoteProperty Responding $true
  $client | Add-Member ScriptMethod CloseMainWindow {$script:requested++;return ($outcome -ne 'refused')}
  $client | Add-Member ScriptMethod Kill {$script:forced++}
  $client | Add-Member ScriptMethod WaitForExit {
    param($ms)
    if($ms -eq 5000){$script:list=@();return $true}
    $expected=if($WatchOwner){7500}else{15000}
    if($ms -ne $expected){throw 'Missing grace period'}
    switch($outcome){
      'splash' {$script:list=@();return $true}
      'quit' {$script:list=@();return $true}
      'unknown' {$script:noRead=$true}
      'write-again' {$script:writes=4}
      'replacement' {$script:list=@($enhanced)}
      'cancel' {$script:conflictFlag=$missing;$script:watchFlag=$missing}
      'pause' {$script:pauseFlag=$enabled}
      'changed' {$this.StartTime=$this.StartTime.AddSeconds(1)}
      'manual-quit' {$this.HasExited=$true;$script:list=@()}
    }
    return $false
  }
  function Test-PTLoginTime($created){return $true}
  function Get-PTWindowBlock($id,$allowed){
    if($outcome -eq 'splash' -and ++$script:windowChecks -eq 1){return 'extra-window'}
    if($allowed -eq [IntPtr]::Zero -and $outcome -eq 'visible'){return 'still-visible'}
    return ''
  }
  function Get-PTSessionActivity {
    if($noRead){return 'unavailable'}
    if($script:writes -gt 0){$script:writes--;return 'active'}
    return 'quiet'
  }
  function Start-Sleep($Milliseconds){
    if($Milliseconds -ne 2000){return}
    if(++$script:polls -gt 100){throw 'Unexpected unbounded test wait'}
    if($requested -ne $expectedRequests -or $forced -ne $expectedForces){
      throw "Busy $outcome actions changed (requests $expectedRequests -> $requested, forced $expectedForces -> $forced)"
    }
    switch($interrupt){
      'pause' {$script:pauseFlag=$enabled}
      'exit' {$client.HasExited=$true;$script:list=@()}
      'competing' {$script:list=@($plain,$enhanced)}
      'replace' {$client.StartTime=$client.StartTime.AddSeconds(1)}
      'reopen' {$script:outcome='visible'}
    }
  }
  $script:requested=0; $script:forced=0
  $script:list=@($plain); $script:noRead=$true; Assert-State 'not-enhanced' 2
  $script:noRead=$false
  $client.StartTime=$tray.StartTime.AddMinutes(-1); Assert-State 'not-enhanced' 2
  $client.StartTime=$tray.StartTime.AddSeconds(3); Assert-State 'not-enhanced' 2
  $client.StartTime=$tray.StartTime
  if($requested){throw 'Touched an existing or active client'}
  foreach($outcome in 'unknown','visible','replacement','cancel'){
    $script:list=@($plain); $script:noRead=$false
    Assert-State 'not-enhanced' 2
    if($forced){throw "Unexpected fallback for $outcome"}
  }
  $conflictFlag=$enabled
  $outcome='quit'; Assert-State 'cancelled' 3
  if($forced){throw 'Fallback after clean exit'}
  $script:list=@($plain); $outcome='timeout'; Assert-State 'cancelled' 4
  if($forced -ne 1 -or $requested -ne 6){throw 'Expected exactly one fallback on timeout'}
  Write-Output 'OK: simulated graceful exit, quiet timeout, unreadable metadata, visible window, competing launch, cancel'
  $LoginOwner=0
  $script:list=@($plain); Assert-State 'not-enhanced' 4
  if($requested -ne 6){throw 'Takeover outside login'}
  # A real taskbar launch is newer than the tray and has a visible window.
  # Keep all objects synthetic, including the timeouts and activation.
  $tray.StartTime=[datetime]::UtcNow.AddHours(-5)
  $client.StartTime=[datetime]::UtcNow.AddSeconds(-1)
  $coldBorn=$client.StartTime
  $Born=$coldBorn.Ticks; $ResumeOwner=170
  $script:watchFlag=$enabled; $WatchOwner=50001
  $script:requested=0; $script:forced=0; $script:opens=0
  $script:list=@(); Assert-State 'client-changed'
  $script:list=@($plain,$enhanced); Assert-State 'multiple-clients'
  $script:list=@($plain); $Born--; Assert-State 'client-changed'; $Born++
  $WatchOwner=0; Assert-State 'not-enhanced'; $WatchOwner=50001
  $script:watchFlag=$missing; Assert-State 'cancelled'; $script:watchFlag=$enabled
  $script:noRead=$true; Assert-State 'not-enhanced'; $script:noRead=$false
  $missingRuntime=$true; Assert-State 'not-enhanced'; $missingRuntime=$false
  if($decisions -notcontains 'blocked=runtime-unavailable'){throw 'Expected preflight check'}
  $client.Responding=$false; Assert-State 'not-enhanced'; $client.Responding=$true
  $client.MainWindowHandle=[IntPtr]::Zero; Assert-State 'not-enhanced'; $client.MainWindowHandle=[IntPtr]10
  $client.StartTime=$coldBorn.AddSeconds(-60); $Born=$client.StartTime.Ticks; Assert-State 'not-enhanced'
  $client.StartTime=$coldBorn; $Born=$coldBorn.Ticks
  $tray.StartTime=$coldBorn.AddMilliseconds(100); Assert-State 'not-enhanced'
  $tray.StartTime=$coldBorn.AddHours(-5)
  if($requested -or $forced){throw 'Cold start accepted without fresh client, single window and checked session state'}
  foreach($outcome in 'refused','changed','unknown','replacement','manual-quit','visible','pause','cancel'){
    $script:list=@($plain); $script:noRead=$false; $script:pauseFlag=$missing
    $client.HasExited=$false; $client.StartTime=$coldBorn
    Assert-State 'not-enhanced'
    if($forced){throw "Cold fallback after $outcome"}
  }
  if($requested -ne 8){throw 'Skipped a guarded cold start test'}
  $script:watchFlag=$enabled; $outcome='quit'
  Assert-State 'cancelled' 1
  if($forced){throw 'Forced a normal cold exit'}
  $script:list=@($plain); $outcome='timeout'
  Assert-State 'cancelled' 2
  if($forced -ne 1 -or $requested -ne 10){throw 'Missing guarded fallback'}
  # Simulate the Store returning a DIFFERENT owner. No real port or file I/O.
  function Invoke-PTStoreActivation {
    $script:opens++
    $script:list=@([pscustomobject]@{Kind='enhanced';Owner=271})
    return 271
  }
  function Get-PTRuntime {return 'Invoke-TestWorker'}
  function Invoke-TestWorker {
    if($args[1] -ne 12345 -or $args[2] -ne '--managed'){throw 'Wrong worker arguments'}
    $script:attached++
    $script:LASTEXITCODE=0
  }
  function Get-PTPort($app,$owner){if($owner -ne $wantedId){throw 'Wrong port owner'};return 12345}
  function Set-Content($LiteralPath,$Value,$Encoding){
    if($LiteralPath -ne "$here\dist\attached.pid"){throw 'Unexpected file write'}
    $script:attachedId=$Value
  }
  $script:attached=0; $wantedId=271
  $script:manifestReads=0; $staleManifest=$true
  $script:list=@($plain); $outcome='quit'
  Assert-State 'idle' 3
  if($decisions -notcontains 'wait=store-manifest'){throw 'Did not retry the stale Store manifest'}
  $staleManifest=$false
  if($attachedId -ne 271 -or $attached -ne 1 -or $forced -ne 1){throw 'Did not attach to relaunched client'}
  $script:list=@($plain); $outcome='timeout'
  Assert-State 'idle' 4
  if($attachedId -ne 271 -or $attached -ne 2 -or $forced -ne 2){throw 'Did not attach after guarded timeout'}
  $script:list=@($enhanced); $wantedId=170
  Assert-State 'idle' 4
  if($attachedId -ne 170 -or $attached -ne 3 -or $requested -ne 12 -or $forced -ne 2){throw 'Already enhanced client relaunched'}
  $script:list=@($plain); $wantedId=271; $script:windowChecks=0; $outcome='splash'
  Assert-State 'idle' 5
  if($windowChecks -ne 3 -or $attached -ne 4 -or $requested -ne 13 -or $forced -ne 2){throw 'Wrong transient window decision'}
  # Wait beyond the previous 36-second lifetime. A fresh write restarts
  # the rolling idle interval, the same admitted process remains eligible.
  $script:list=@($plain); $outcome='quit'; $script:polls=0
  $expectedRequests=13; $expectedForces=2
  foreach($interrupt in 'pause','exit','replace','competing'){
    $script:writes=2; $script:list=@($plain); $script:pauseFlag=$missing
    $client.HasExited=$false; $client.StartTime=$coldBorn
    Assert-State 'not-enhanced' 5
    if($requested -ne 13 -or $forced -ne 2){throw "Touched a cancelled candidate after $interrupt"}
  }
  $interrupt=''; $script:list=@($plain); $script:polls=0
  $script:writes=25; Assert-State 'idle' 6
  if($script:polls -ne 25 -or $requested -ne 14 -or $attached -ne 5 -or $forced -ne 2){throw 'Did not resume a busy candidate exactly once'}
  if($decisions -notcontains 'event=resume phase=before-close reason=session-quiet polls=25'){throw 'Missing resume diagnostic'}
  # New writes after WM_CLOSE must postpone the fallback. A window returning
  # during this interval must stop it entirely.
  $script:list=@($plain); $outcome='write-again'; $interrupt='reopen'
  $expectedRequests=15; $script:polls=0
  Assert-State 'not-enhanced' 6
  if($forced -ne 2 -or !$polls){throw 'Missed reopened window guard'}
  $script:list=@($plain); $outcome='write-again'; $interrupt=''; $script:polls=0
  $expectedRequests=16
  Assert-State 'idle' 7
  if($polls -ne 4 -or $forced -ne 3 -or $requested -ne 16 -or $attached -ne 6){throw 'Wrong post-close resume count'}
  # Login uses the same session gate. No desktop-wide input activity veto.
  $WatchOwner=0; $ResumeOwner=0; $LoginOwner=50001
  $script:conflictFlag=$enabled; $script:loginFlag=$enabled
  $expectedRequests=16; $expectedForces=3
  $tray.StartTime=[datetime]::UtcNow; $client.StartTime=$tray.StartTime
  $script:list=@($plain); $outcome='quit'; $script:writes=12; $script:polls=0
  Assert-State 'idle' 8
  if($polls -ne 12 -or $requested -ne 17 -or $forced -ne 3){throw 'Login handoff did not wait for quiet'}
  $LoginOwner=0
  Write-Output 'OK: long session, activity during close, resume once, manual quit, pause, competing client, replacement, reopened window, login wait'
  Write-Output 'OK: taskbar detection, exit stays closed, stale PID, input, extra window, manual exit, normal and guarded fallback'
  $source=(Get-Content -Raw "$here\dist\tray.cs")+(Get-Content -Raw "$here\dist\start.ps1")+(Get-Content -Raw "$here\dist\supervisor.cs")
  if($source -match 'taskkill|Stop-Process|SetCurrentProcessExplicitAppUserModelID|Start-Process -FilePath \$app.Exe|Process.Start\(observed'){throw 'Unexpected client manipulation'}
  $checks=$source+(Get-Content -Raw "$here\dist\activation.cs")
  # Only the Ctrl+Q delivery guard may check the foreground and unchanged input.
  $guard=[regex]::Match($checks,'(?ms)^internal static class ForegroundQuit \{.*?^\}\r?$')
  if(!$guard.Success -or $guard.Value -notmatch 'GetForegroundWindow\(\) != target.Window' -or
     $guard.Value -notmatch 'target.Matches\(Capture' -or $guard.Value -match 'SetForegroundWindow|SetFocus\('){
    throw 'Quit requires unchanged foreground and must never grab focus'
  }
  if($checks.Remove($guard.Index,$guard.Length) -match 'SendInput|GetLastInputInfo|GetForegroundWindow|InputTick|desktop-busy|Get-PTInputSample'){
    throw 'Desktop input must not influence session or force decisions'
  }
  $install=Get-Content -Raw "$here\dist\install.ps1"
  $code=Get-Content -Raw "$here\dist\tray.cs"
  if($install -notmatch "Arguments='--login'" -or $install -match "trayArgs='--login'" -or
    $code -notmatch 'args\[0\]=="--login" && !paused && LoginEnabled' -or
    $code.Substring($code.IndexOf('void Tick()')) -match '-LoginOwner'){throw 'Login must be opt-in and one-shot'}
  Write-Output 'OK: login once, opt-out, pause, stale tray, session mismatch, competing start, no restart loop'
  if($install -match '\$startLink\.Save\(|Get-PTShortcut|User Pinned'){throw 'Unexpected launcher shortcut'}
  Write-Output 'OK: existing, mixed, replaced and competing clients, no launcher shortcut or pin changes'
} finally {Set-Location -LiteralPath $oldLocation}
