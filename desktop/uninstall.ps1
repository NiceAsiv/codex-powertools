$ErrorActionPreference='Stop'
. "$PSScriptRoot\native-common.ps1"
$login=Join-Path ([Environment]::GetFolderPath('Startup')) 'Codex PowerTools.lnk'
$ws=New-Object -ComObject WScript.Shell
$entry=Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex PowerTools.lnk'
if(Test-Path -LiteralPath $entry){
  $s=$ws.CreateShortcut($entry)
  if($s.Description -eq 'Codex PowerTools (codex-powertools-start-menu)' -and $s.TargetPath -eq "$ptRoot\PowerTools.Tray.exe"){Remove-Item -LiteralPath $entry}
}
if(Test-Path -LiteralPath $login){
  $s=$ws.CreateShortcut($login)
  if($s.Description -eq 'Codex PowerTools (codex-powertools-tray)' -and $s.TargetPath -eq "$ptRoot\PowerTools.Tray.exe"){
    Remove-Item -LiteralPath $login
  }
}
if(Test-Path -LiteralPath $ptLink){
  $s=$ws.CreateShortcut($ptLink)
  if($s.Description -eq $ptDescription -and $s.TargetPath -eq (Get-PTPowerShell) -and
    $s.Arguments.EndsWith(('"' + (Join-Path $ptRoot 'start.ps1') + '"'))){Remove-Item -LiteralPath $ptLink}
}
if(Test-Path -LiteralPath "$ptRoot\launcher.enabled"){Remove-Item -LiteralPath "$ptRoot\launcher.enabled"}
if(Test-Path -LiteralPath "$ptRoot\launch-at-login.enabled"){Remove-Item -LiteralPath "$ptRoot\launch-at-login.enabled"}
if(Test-Path -LiteralPath "$ptRoot\login-conflict.enabled"){Remove-Item -LiteralPath "$ptRoot\login-conflict.enabled"}
if(Test-Path -LiteralPath "$ptRoot\login-force.enabled"){Remove-Item -LiteralPath "$ptRoot\login-force.enabled"}
if(Test-Path -LiteralPath "$ptRoot\new-window.enabled"){Remove-Item -LiteralPath "$ptRoot\new-window.enabled"}
if(Test-Path -LiteralPath "$ptRoot\new-window-force.enabled"){Remove-Item -LiteralPath "$ptRoot\new-window-force.enabled"}
if(Test-Path -LiteralPath "$ptRoot\force-on-timeout.enabled"){Remove-Item -LiteralPath "$ptRoot\force-on-timeout.enabled"}
Write-Output "已关闭 PowerTools 的自动启动。完全退出 Codex 后，可删除 $ptRoot 。"
