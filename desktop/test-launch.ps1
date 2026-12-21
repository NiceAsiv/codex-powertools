# Isolated startup decisions. No real activation, window input or process termination.
$ErrorActionPreference='Stop'
$here=$PSScriptRoot
$oldLocation=Get-Location
try {
  . "$here\dist\start.ps1"
  $enabled="$here\dist\package.json"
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
  function Start-Sleep($Milliseconds){}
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
    if($result -ne $want -or $opens -ne $n){throw "Expected $want ($n), got $result ($opens)"}
  }
  $cmd='"'+$app.Exe+'"'
  $update='--codex-update-attempt=01234567-89ab-4cde-8abc-0123456789ab'
  if((Get-PTLaunchKind $app "$cmd $update") -ne 'plain' -or
     (Get-PTLaunchKind $app "$cmd $update" -Describe) -ne 'store-update' -or
     (Get-PTLaunchKind $app "$cmd $ptFlags $update") -ne 'enhanced' -or
     (Get-PTLaunchKind $app "$cmd $update --profile") -ne 'ignore' -or
     (Get-PTLaunchKind $app "$cmd --codex-update-attempt=wrong") -ne 'ignore'){throw 'Update marker classification failed'}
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
      'user' {$script:active=$true}
      'replacement' {$script:list=@($enhanced)}
      'cancel' {$script:conflictFlag=$missing;$script:watchFlag=$missing}
      'pause' {$script:pauseFlag=$enabled}
      'changed' {$this.StartTime=$this.StartTime.AddSeconds(1)}
      'manual-quit' {$script:active=$true;$script:list=@();return $true}
    }
    return $false
  }
  function Get-PTInputSample {
    if($sampleMode -eq 'busy'){return [pscustomobject]@{Stamp=789;Idle=50}}
    if($sampleMode -eq 'settled'){
      $script:polls++
      return [pscustomobject]@{Stamp=789;Idle=($script:polls*500)}
    }
    return [pscustomobject]@{Stamp=$InputTick;Idle=1000}
  }
  function Get-PTSessionActivity($created){if($writing){return 'active'};return 'quiet'}
  function Test-PTNoActivity($id,$allowed,$born){
    if($outcome -eq 'splash'){
      if($InputTick -ne 785){throw 'Input baseline moved'}
      if(++$script:windowChecks -eq 1){return (Deny-PTCandidate 'extra-window')}
    }
    return (!$active -and !($allowed -eq [IntPtr]::Zero -and $outcome -eq 'visible'))
  }
  $script:requested=0; $script:forced=0
  $script:list=@($plain); $script:active=$true; Assert-State 'not-enhanced' 2
  $script:active=$false
  $client.StartTime=$tray.StartTime.AddMinutes(-1); Assert-State 'not-enhanced' 2
  $client.StartTime=$tray.StartTime.AddSeconds(3); Assert-State 'not-enhanced' 2
  $client.StartTime=$tray.StartTime
  if($requested){throw 'Touched an existing or active client'}
  foreach($outcome in 'user','visible','replacement','cancel'){
    $script:list=@($plain); $script:active=$false
    Assert-State 'not-enhanced' 2
    if($forced){throw "Unexpected fallback for $outcome"}
  }
  $conflictFlag=$enabled
  $outcome='quit'; Assert-State 'cancelled' 3
  if($forced){throw 'Fallback after clean exit'}
  $script:list=@($plain); $outcome='timeout'; Assert-State 'cancelled' 4
  if($forced -ne 1 -or $requested -ne 6){throw 'Expected exactly one fallback on timeout'}
  Write-Output 'OK: simulated graceful exit, quiet timeout, user input, visible window, competing launch, cancel'
  $LoginOwner=0
  $script:list=@($plain); Assert-State 'not-enhanced' 4
  if($requested -ne 6){throw 'Takeover outside login'}
  # A real taskbar launch is newer than the tray and has a visible window.
  # Keep all objects synthetic, including the timeouts and activation.
  $tray.StartTime=[datetime]::UtcNow.AddHours(-5)
  $client.StartTime=[datetime]::UtcNow.AddSeconds(-1)
  $coldBorn=$client.StartTime
  $Born=$coldBorn.Ticks; $ResumeOwner=170
  $script:watchFlag=$enabled; $InputTick=785; $WatchOwner=50001
  $script:requested=0; $script:forced=0; $script:opens=0
  $script:list=@(); Assert-State 'client-changed'
  $script:list=@($plain,$enhanced); Assert-State 'multiple-clients'
  $script:list=@($plain); $Born--; Assert-State 'client-changed'; $Born++
  $InputTick=0; Assert-State 'cancelled'; $InputTick=785
  $script:watchFlag=$missing; Assert-State 'cancelled'; $script:watchFlag=$enabled
  $script:active=$true; Assert-State 'not-enhanced'; $script:active=$false
  $missingRuntime=$true; Assert-State 'not-enhanced'; $missingRuntime=$false
  if($decisions -notcontains 'blocked=runtime-unavailable'){throw 'Expected preflight check'}
  $client.Responding=$false; Assert-State 'not-enhanced'; $client.Responding=$true
  $client.MainWindowHandle=[IntPtr]::Zero; Assert-State 'not-enhanced'; $client.MainWindowHandle=[IntPtr]10
  $client.StartTime=$coldBorn.AddSeconds(-60); $Born=$client.StartTime.Ticks; Assert-State 'not-enhanced'
  $client.StartTime=$coldBorn; $Born=$coldBorn.Ticks
  $tray.StartTime=$coldBorn.AddMilliseconds(100); Assert-State 'not-enhanced'
  $tray.StartTime=$coldBorn.AddHours(-5)
  if($requested -or $forced){throw 'Cold start accepted without fresh client, single window and idle input'}
  foreach($outcome in 'refused','changed','user','replacement','manual-quit','visible','pause','cancel'){
    $script:list=@($plain); $script:active=$false; $script:pauseFlag=$missing
    $client.StartTime=$coldBorn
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
  if($windowChecks -ne 4 -or $attached -ne 4 -or $requested -ne 13 -or $forced -ne 2){throw 'Wrong transient window decision'}
  $script:list=@($plain); $outcome='quit'
  $sampleMode='busy'; Assert-State 'not-enhanced' 5
  $sampleMode='settled'; $script:polls=0; $writing=$true; Assert-State 'not-enhanced' 5
  if($requested -ne 13 -or $forced -ne 2){throw 'Touched active client'}
  $writing=$false; $script:polls=0; Assert-State 'idle' 6
  if($requested -ne 14 -or $attached -ne 5 -or $forced -ne 2 -or
     $decisions -notcontains 'event=session-check writes=quiet polls=3'){throw 'Preflight input did not settle'}
  $sampleMode=''; $script:list=@($plain); $outcome='timeout'; $writing=$true
  Assert-State 'not-enhanced' 6
  if($forced -ne 2 -or $decisions -notcontains 'event=timeout-session-check writes=active'){throw 'Forced while user session was active'}
  Write-Output 'OK: Store update UUID only, deferred preflight, no close on busy input, no forced exit during session activity'
  Write-Output 'OK: stale Store manifest, runtime preflight, transient extra window, two clean checks before close'
  $WatchOwner=0; $ResumeOwner=0; $InputTick=0
  Write-Output 'OK: taskbar detection, exit stays closed, stale PID, input, extra window, manual exit, normal and guarded fallback'
  $source=(Get-Content -Raw "$here\dist\tray.cs")+(Get-Content -Raw "$here\dist\start.ps1")
  if($source -match 'taskkill|Stop-Process|SetCurrentProcessExplicitAppUserModelID|Start-Process -FilePath \$app.Exe|Process.Start\(observed'){throw 'Unexpected client manipulation'}
  $install=Get-Content -Raw "$here\dist\install.ps1"
  $code=Get-Content -Raw "$here\dist\tray.cs"
  if($install -notmatch "Arguments='--login'" -or $install -match "trayArgs='--login'" -or
    $code -notmatch 'args\[0\]=="--login" && !paused && LoginEnabled' -or
    $code.Substring($code.IndexOf('void Tick()')) -match '-LoginOwner'){throw 'Login must be opt-in and one-shot'}
  Write-Output 'OK: login once, opt-out, pause, stale tray, session mismatch, competing start, no restart loop'
  if($install -match '\$startLink\.Save\(|Get-PTShortcut|User Pinned'){throw 'Unexpected launcher shortcut'}
  Write-Output 'OK: existing, mixed, replaced and competing clients, no launcher shortcut or pin changes'
} finally {Set-Location -LiteralPath $oldLocation}
