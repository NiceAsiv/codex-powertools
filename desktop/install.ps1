# Installer for the standalone desktop variant, based on the upstream installer.
param([switch]$EnableTray,[switch]$LaunchAtLogin,[switch]$ResolveLoginConflict,[switch]$TakeOverNewWindows,
      [int]$ReopenOnceAfterPid=0)
if($TakeOverNewWindows){$EnableTray=$true}
if($ResolveLoginConflict){$LaunchAtLogin=$true}
if($LaunchAtLogin){$EnableTray=$true}
$ErrorActionPreference='Stop'
. "$PSScriptRoot\native-common.ps1"
$app=Get-PTApp
$runtime=Get-PTRuntime $app
# A one-time request is bound to the existing process. Never persist it in
# the Startup shortcut or replace normal quit behaviour on a future login.
if($ReopenOnceAfterPid){
  $current=@(Get-PTInstances $app -IncludeOther)
  if(!$EnableTray -or $current.Count -ne 1 -or $current[0].Kind -ne 'plain' -or $current[0].Owner -ne $ReopenOnceAfterPid){
    throw 'Expected one running plain desktop instance and an enabled tray.'
  }
  $onceBirth=(Get-Process -Id $ReopenOnceAfterPid -ErrorAction Stop).StartTime.ToFileTimeUtc()
}
$login=Join-Path ([Environment]::GetFolderPath('Startup')) 'Codex PowerTools.lnk'
$tray=Join-Path $ptRoot 'PowerTools.Tray.exe'
$trayDescription='Codex PowerTools (codex-powertools-tray)'
$entry=Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex PowerTools.lnk'
$entryDescription='Codex PowerTools (codex-powertools-start-menu)'
if($EnableTray -or (Test-Path -LiteralPath $login)){
  $shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($login)
  if((Test-Path -LiteralPath $login) -and ($shortcut.TargetPath -ne $tray -or $shortcut.Description -ne $trayDescription)){throw 'A different startup shortcut already exists.'}
  $EnableTray=$true
  $csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  if(!(Test-Path -LiteralPath $csc)){throw '.NET Framework 4 is required for the optional tray icon.'}
}
if(Test-Path -LiteralPath $ptRoot){
  $old=Get-Content -LiteralPath "$ptRoot\package.json" -Raw|ConvertFrom-Json
  if($old.name -ne 'codex-powertools' -or $old.variant -ne 'desktop'){throw 'A different installation exists. No changes made.'}
  foreach($dir in $ptRoot,"$ptRoot\licenses","$ptRoot\backend"){
    if ((Get-Item -LiteralPath $dir).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected install path'}
  }
}
$files='main.mjs','renderer.js','fonts.json','native-common.ps1','start.ps1','activation.cs','supervisor.cs','tray.cs','uninstall.ps1','uninstall.cmd','package.json','README.md','LICENSE','backend\main.mjs','backend\context.mjs','backend\session-lines.mjs','backend\classify.mjs','backend\tokenizer.mjs'
$files+=@('tray-inter.ttf','tray-build.ps1','backend\targets.mjs','backend\analytics.mjs','backend\pricing.mjs')
$files+=@('runtime.mjs','backend\updates.mjs','backend\release.mjs')
$files+=@('backend\detection.mjs','backend\dubias.mjs','backend\lmfpd.mjs')
foreach($file in $files){
  if(!(Test-Path -LiteralPath "$PSScriptRoot\$file" -PathType Leaf)){throw "Missing $file"}
  if($file -match '\.m?js$'){
    & $runtime --check "$PSScriptRoot\$file"
    if($LASTEXITCODE){throw "Invalid $file"}
  }
}
New-Item -ItemType Directory -Force -Path $ptRoot,"$ptRoot\backend","$ptRoot\licenses" | Out-Null
if($EnableTray){
  $staging=Join-Path $ptRoot ('PowerTools-'+[Guid]::NewGuid().ToString('N')+'.exe')
  & "$PSScriptRoot\tray-build.ps1" -OutputFile $staging
  $active=Get-Process -Name PowerTools.Tray -ErrorAction SilentlyContinue|Where-Object {$_.Path -eq $tray}
  if($active){
    Remove-Item -LiteralPath "$ptRoot\launcher.enabled" -ErrorAction SilentlyContinue
    foreach($helper in $active){if(!$helper.WaitForExit(6000)){throw 'Please exit PowerTools from its tray icon first.'}}
  }
  Move-Item -LiteralPath $staging -Destination $tray -Force
}
foreach($file in $files){Copy-Item -LiteralPath "$PSScriptRoot\$file" -Destination "$ptRoot\$file" -Force}
Get-ChildItem -LiteralPath "$PSScriptRoot\licenses" -File -Filter 'LICENSE*' | Copy-Item -Destination "$ptRoot\licenses" -Force
Set-Content -LiteralPath "$ptRoot\launcher.enabled" -Value ([guid]::NewGuid().ToString('N')) -Encoding ASCII
if($EnableTray){
  Set-Content -LiteralPath "$ptRoot\app.name" -Value $app.Name -Encoding ASCII
  $shortcut.TargetPath=$tray
  $shortcut.Description=$trayDescription
  # Only the login shortcut carries this argument. Installation, upgrades
  # and manual tray restarts must never open a new client.
  $shortcut.Arguments='--login'
  $shortcut.WorkingDirectory=$ptRoot
  $shortcut.IconLocation="$tray,0"
  $shortcut.Save()
  if($LaunchAtLogin){
    Set-Content -LiteralPath "$ptRoot\launch-at-login.enabled" -Value 1 -Encoding ASCII
  }
  if($ResolveLoginConflict){
    Set-Content -LiteralPath "$ptRoot\login-force.enabled" -Value 1 -Encoding ASCII
  }
  if($TakeOverNewWindows){
    Set-Content -LiteralPath "$ptRoot\new-window.enabled" -Value 1 -Encoding ASCII
  }
  if(Test-Path -LiteralPath $ptLink){
    $oldLink=(New-Object -ComObject WScript.Shell).CreateShortcut($ptLink)
    if($oldLink.Description -eq $ptDescription -and $oldLink.TargetPath -eq (Get-PTPowerShell) -and
      $oldLink.Arguments.EndsWith(('"' + (Join-Path $ptRoot 'start.ps1') + '"'))){Remove-Item -LiteralPath $ptLink}
  }
  $clients=@(Get-PTInstances $app)
  $trayArgs='0'
  if($clients.Count -eq 1){
    if($clients[0].Kind -eq 'enhanced'){$trayArgs="--resume $($clients[0].Owner)"}
    elseif($ReopenOnceAfterPid -and $clients[0].Owner -eq $ReopenOnceAfterPid){
      $trayArgs="--reopen-once $ReopenOnceAfterPid $onceBirth"
    }
  }
  $proc=Start-Process -FilePath $tray -ArgumentList $trayArgs -WindowStyle Hidden -PassThru
  if($proc.WaitForExit(2000)){throw 'Tray helper did not stay running'}
  Write-Output "Windows tray enabled. Launch mode: $trayArgs"
}else{
  Write-Output 'Run start.ps1 with the client closed to use PowerTools without a login helper.'
}
# Retire only our own pre-0.10 launch entry and force flag.
if(Test-Path -LiteralPath $entry -PathType Leaf){
  $startLink=(New-Object -ComObject WScript.Shell).CreateShortcut($entry)
  if($startLink.TargetPath -eq $tray -and $startLink.Description -eq $entryDescription -and $startLink.Arguments -ceq '--open'){
    Remove-Item -LiteralPath $entry
  }
}
$obsolete=Join-Path $ptRoot 'force-on-timeout.enabled'
if(Test-Path -LiteralPath $obsolete -PathType Leaf){Remove-Item -LiteralPath $obsolete}
$version=(Get-Content -LiteralPath "$ptRoot\package.json" -Raw | ConvertFrom-Json).version
Write-Output "Installed Codex PowerTools $version"
