$ErrorActionPreference='Stop'
. "$PSScriptRoot\..\native-common.ps1"
$app=[pscustomobject]@{Exe='C:\Program Files\Test\Codex.exe'}
$line='"'+$app.Exe+'"'
if((Get-PTLaunchKind $app $line) -ne 'plain' -or (Get-PTLaunchKind $app "$line $ptFlags") -ne 'enhanced' -or (Get-PTLaunchKind $app "$line --user-data-dir=test $ptFlags") -ne 'ignore'){throw 'Launch detection'}
$root=Join-Path $env:TEMP "PT test $([guid]::NewGuid())"
New-Item -ItemType Directory $root|Out-Null
$link=Join-Path $root 'test.lnk'
$s=Get-PTShortcut $link $root
$s.Save()
$s=Get-PTShortcut $link $root
if($s.TargetPath -ne (Get-PTPowerShell)){throw 'Shortcut'}
$s.Description='Other'
$s.Save()
$blocked=$false
try{$null=Get-PTShortcut $link $root}catch{$blocked=$true}
if(!$blocked){throw 'Shortcut collision'}
Remove-Item -LiteralPath $link
Remove-Item -LiteralPath $root
