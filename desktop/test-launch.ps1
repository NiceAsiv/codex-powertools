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
  function Write-PTState($value){$script:result=$value}
  function Get-PTApp {return $app}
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
  function Get-PTRuntime {throw 'Unexpected attach'}
  function Assert-State($want,$n=0){
    $script:result=''
    Start-PTDesktop
    if($result -ne $want -or $opens -ne $n){throw "Expected $want ($n), got $result ($opens)"}
  }
  $cmd='"'+$app.Exe+'"'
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
  $client | Add-Member ScriptMethod CloseMainWindow {$script:requested++;return $true}
  $client | Add-Member ScriptMethod Kill {$script:forced++}
  $client | Add-Member ScriptMethod WaitForExit {
    param($ms)
    if($ms -eq 5000){$script:list=@();return $true}
    if($ms -ne 15000){throw 'Missing grace period'}
    switch($outcome){
      'quit' {$script:list=@();return $true}
      'user' {$script:active=$true}
      'replacement' {$script:list=@($enhanced)}
      'cancel' {$script:conflictFlag=$missing}
    }
    return $false
  }
  function Test-PTNoActivity($id,$allowed,$born){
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
  $source=(Get-Content -Raw "$here\dist\tray.cs")+(Get-Content -Raw "$here\dist\start.ps1")
  if($source -match 'taskkill|Stop-Process|SetCurrentProcessExplicitAppUserModelID|Start-Process -FilePath \$app.Exe|Process.Start\(observed'){throw 'Unexpected client manipulation'}
  $install=Get-Content -Raw "$here\dist\install.ps1"
  $code=Get-Content -Raw "$here\dist\tray.cs"
  if($install -notmatch "Arguments='--login'" -or $install -match "trayArgs='--login'" -or
    $code -notmatch 'args\[0\]=="--login" && !paused && LoginEnabled' -or
    $code.Substring($code.IndexOf('void Tick()')) -match '-LoginOwner'){throw 'Login must be opt-in and one-shot'}
  Write-Output 'OK: login once, opt-out, pause, stale tray, session mismatch, competing start, no restart loop'
  if($install -match '\$startLink\.Save\(|Get-PTShortcut|User Pinned'){throw 'Unexpected launcher shortcut'}
  Write-Output 'OK: existing, mixed, replaced and competing clients, no extra launchers or takeover outside sign-in'
} finally {Set-Location -LiteralPath $oldLocation}
