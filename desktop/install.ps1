# Installer for the standalone desktop variant, based on the upstream installer.
param([switch]$EnableTray, [switch]$ReopenAfterExit, [switch]$ForceOnTimeout)
$ErrorActionPreference='Stop'
. "$PSScriptRoot\native-common.ps1"
$app=Get-PTApp
$runtime=Get-PTRuntime $app
$login=Join-Path ([Environment]::GetFolderPath('Startup')) 'Codex PowerTools.lnk'
$tray=Join-Path $ptRoot 'PowerTools.Tray.exe'
$trayDescription='Codex PowerTools (codex-powertools-tray)'
if($ReopenAfterExit -and !$EnableTray){throw 'ReopenAfterExit requires EnableTray'}
if($ForceOnTimeout -and !$EnableTray){throw 'ForceOnTimeout requires EnableTray'}
if($EnableTray -or (Test-Path -LiteralPath $login)){
  $shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($login)
  if((Test-Path -LiteralPath $login) -and ($shortcut.TargetPath -ne $tray -or $shortcut.Description -ne $trayDescription)){throw 'A different startup shortcut already exists.'}
  $EnableTray=$true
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
  & $csc /nologo /target:winexe /optimize+ /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/win32icon:$PSScriptRoot\tray.ico" "/out:$staging" "$PSScriptRoot\tray.cs"
  if($LASTEXITCODE){throw 'Tray build failed'}
  $active=Get-Process -Name PowerTools.Tray -ErrorAction SilentlyContinue|Where-Object {$_.Path -eq $tray}
  if($active){
    Remove-Item -LiteralPath "$ptRoot\launcher.enabled" -ErrorAction SilentlyContinue
    foreach($helper in $active){if(!$helper.WaitForExit(6000)){throw 'Please exit PowerTools from its tray icon first.'}}
  }
  Move-Item -LiteralPath $staging -Destination $tray -Force
}
foreach($file in $files){Copy-Item -LiteralPath "$PSScriptRoot\$file" -Destination "$ptRoot\$file" -Force}
Get-ChildItem -LiteralPath "$PSScriptRoot\licenses" -File -Filter 'LICENSE*' | Copy-Item -Destination "$ptRoot\licenses" -Force
Set-Content -LiteralPath "$ptRoot\launcher.enabled" -Value '1' -Encoding ASCII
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
  if(Test-Path -LiteralPath $ptLink){
    $oldLink=(New-Object -ComObject WScript.Shell).CreateShortcut($ptLink)
    if($oldLink.Description -eq $ptDescription -and $oldLink.TargetPath -eq (Get-PTPowerShell) -and
      $oldLink.Arguments.EndsWith(('"' + (Join-Path $ptRoot 'start.ps1') + '"'))){Remove-Item -LiteralPath $ptLink}
  }
  $plain=@(Get-PTInstances $app)
  $waitFor=0
  if($ReopenAfterExit -and $plain.Count -eq 1 -and $plain[0].Kind -eq 'plain'){$waitFor=$plain[0].Owner}
  $proc=Start-Process -FilePath $tray -ArgumentList "$waitFor" -WindowStyle Hidden -PassThru
  if($proc.WaitForExit(2000)){throw 'Tray helper did not stay running'}
  Write-Output "Windows tray enabled. Waiting for user exit of: $waitFor"
}else{
  $shortcut.IconLocation="$($app.Exe),0"
  $shortcut.Save()
}
$version=(Get-Content -LiteralPath "$ptRoot\package.json" -Raw | ConvertFrom-Json).version
Write-Output "Installed Codex PowerTools $version"
