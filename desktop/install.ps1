# Installer for the standalone desktop variant, based on the upstream installer.
param([switch]$EnableTray, [switch]$ReopenAfterExit, [switch]$ForceOnTimeout)
$ErrorActionPreference='Stop'
. "$PSScriptRoot\native-common.ps1"
$app=Get-PTApp
$runtime=Get-PTRuntime $app
$login=Join-Path ([Environment]::GetFolderPath('Startup')) 'Codex PowerTools.lnk'
$tray=Join-Path $ptRoot 'PowerTools.Tray.exe'
$trayDescription='Codex PowerTools (codex-powertools-tray)'
$entry=Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex PowerTools.lnk'
$entryDescription='Codex PowerTools (codex-powertools-start-menu)'
if($ReopenAfterExit -and !$EnableTray){throw 'ReopenAfterExit requires EnableTray'}
if($ForceOnTimeout -and !$EnableTray){throw 'ForceOnTimeout requires EnableTray'}
if($EnableTray -or (Test-Path -LiteralPath $login)){
  $shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($login)
  if((Test-Path -LiteralPath $login) -and ($shortcut.TargetPath -ne $tray -or $shortcut.Description -ne $trayDescription)){throw 'A different startup shortcut already exists.'}
  $EnableTray=$true
  $startLink=(New-Object -ComObject WScript.Shell).CreateShortcut($entry)
  if((Test-Path -LiteralPath $entry) -and ($startLink.TargetPath -ne $tray -or $startLink.Description -ne $entryDescription)){throw 'A different Start menu entry already exists.'}
  $csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  if(!(Test-Path -LiteralPath $csc)){throw '.NET Framework 4 is required for the optional tray icon.'}
}else{
  $shortcut=Get-PTShortcut $ptLink $ptRoot
}
if(Test-Path -LiteralPath $ptRoot){
  $old=Get-Content -LiteralPath "$ptRoot\package.json" -Raw|ConvertFrom-Json
  if($old.name -ne 'codex-powertools' -or $old.variant -ne 'desktop'){throw 'A different installation exists. No changes made.'}
  foreach($dir in $ptRoot,"$ptRoot\licenses","$ptRoot\backend"){
    if ((Get-Item -LiteralPath $dir).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected install path'}
  }
}
$files='main.mjs','renderer.js','fonts.json','native-common.ps1','start.ps1','tray.cs','uninstall.ps1','uninstall.cmd','package.json','README.md','LICENSE','backend\main.mjs','backend\context.mjs','backend\session-lines.mjs','backend\classify.mjs','backend\tokenizer.mjs'
$files+=@('tray-inter.ttf','tray-build.ps1','backend\targets.mjs','backend\analytics.mjs','backend\pricing.mjs')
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
  if($ForceOnTimeout){
    Set-Content -LiteralPath "$ptRoot\force-on-timeout.enabled" -Value 1 -Encoding ASCII
  }
  $shortcut.TargetPath=$tray
  $shortcut.Description=$trayDescription
  $shortcut.Arguments=''
  $shortcut.WorkingDirectory=$ptRoot
  $shortcut.IconLocation="$tray,0"
  $shortcut.Save()
  $startLink.TargetPath=$tray
  $startLink.Arguments='--open'
  $startLink.WorkingDirectory=$ptRoot
  $startLink.Description=$entryDescription
  $startLink.IconLocation="$tray,0"
  $startLink.Save()
  if(Test-Path -LiteralPath $ptLink){
    $oldLink=(New-Object -ComObject WScript.Shell).CreateShortcut($ptLink)
    if($oldLink.Description -eq $ptDescription -and $oldLink.TargetPath -eq (Get-PTPowerShell) -and
      $oldLink.Arguments.EndsWith(('"' + (Join-Path $ptRoot 'start.ps1') + '"'))){Remove-Item -LiteralPath $ptLink}
  }
  $clients=@(Get-PTInstances $app)
  $trayArgs='0'
  if($clients.Count -eq 1){
    if($clients[0].Kind -eq 'enhanced'){$trayArgs="--resume $($clients[0].Owner)"}
    elseif($ReopenAfterExit -and $clients[0].Kind -eq 'plain'){$trayArgs="$($clients[0].Owner)"}
  }
  $proc=Start-Process -FilePath $tray -ArgumentList $trayArgs -WindowStyle Hidden -PassThru
  if($proc.WaitForExit(2000)){throw 'Tray helper did not stay running'}
  Write-Output "Windows tray enabled. Launch mode: $trayArgs"
}else{
  $shortcut.IconLocation="$($app.Exe),0"
  $shortcut.Save()
}
$version=(Get-Content -LiteralPath "$ptRoot\package.json" -Raw | ConvertFrom-Json).version
Write-Output "Installed Codex PowerTools $version"
