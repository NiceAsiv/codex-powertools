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
  $script:opens=0
  function Write-PTState($value){$script:result=$value}
  function Get-PTApp {return $app}
  function Get-PTInstances {return $list}
  function Get-Process {return $client}
  function Start-PTStore {$script:opens++;return $null}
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
  $source=(Get-Content -Raw "$here\dist\tray.cs")+(Get-Content -Raw "$here\dist\start.ps1")
  if($source -match 'Kill\(|CloseMainWindow|GetLastInputInfo|SetCurrentProcessExplicitAppUserModelID|Start-Process -FilePath \$app.Exe|Process.Start\(observed'){throw 'Unexpected client manipulation'}
  $install=Get-Content -Raw "$here\dist\install.ps1"
  if($install -match '\$startLink\.Save\(|Get-PTShortcut|User Pinned'){throw 'Unexpected launcher shortcut'}
  Write-Output 'OK: existing, mixed, replaced and competing clients, one explicit activation, no forced close or extra launchers'
} finally {Set-Location -LiteralPath $oldLocation}
