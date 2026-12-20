$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$dir=Join-Path $PSScriptRoot 'work\cdp'
New-Item -ItemType Directory -Force $dir | Out-Null
function Get-CodexDebugPort {
 $file=Join-Path $dir 'DevToolsActivePort'
 if(Test-Path $file){
 $lines=Get-Content $file
 try{$info=Invoke-RestMethod "http://127.0.0.1:$($lines[0])/json/version" -TimeoutSec 2
 if($lines[1] -and $info.webSocketDebuggerUrl.EndsWith($lines[1])){return $lines[0]}}catch{}
 }
}
$port=Get-CodexDebugPort
if(!$port){
 $exe=Join-Path (Get-AppxPackage OpenAI.Codex | Select-Object -First 1).InstallLocation 'app\ChatGPT.exe'
 Start-Process -FilePath $exe -ArgumentList ('--user-data-dir="'+$dir+'"'),'--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--no-first-run' -WindowStyle Normal
 for($i=0;$i -lt 60 -and !$port;$i++){Start-Sleep 1;$port=Get-CodexDebugPort}
}
if(!$port){throw 'CDP unavailable'}
node main.mjs $port
