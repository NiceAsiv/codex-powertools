param([switch]$Check)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
. "$PSScriptRoot\native-common.ps1"
$ws=New-Object -ComObject WScript.Shell
try{
 $app=Get-PTApp
 $runtime=Get-PTRuntime $app
 if($Check){
  & $runtime --check "$PSScriptRoot\main.mjs"
  if($LASTEXITCODE){throw 'main.mjs check failed'}
  $runtime
  Get-PTInstances $app
  return
 }
 $mutex=New-Object Threading.Mutex($false,'Local\CodexPowerTools.Native')
 try{$locked=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$locked=$true}
 if(!$locked){
  $running=Get-PTInstances $app|Where-Object Kind -eq enhanced|Select-Object -First 1
  if($running){[void]$ws.AppActivate([int]$running.Owner)}
  return
 }
 while($true){
  $instance=Get-PTInstances $app|Select-Object -First 1
  if($instance.Kind -ne 'plain'){break}
  if($ws.Popup('Codex 正在运行。请保存工作并完全退出 Codex，再点重试。取消会保留当前窗口。',0,'Codex PowerTools',53) -ne 4){return}
 }
 if(!$instance){Start-Process -FilePath $app.Exe -ArgumentList $ptFlags -WindowStyle Normal}
 $deadline=[datetime]::UtcNow.AddSeconds(60)
 do{
  Start-Sleep -Milliseconds 500
  $instance=Get-PTInstances $app|Where-Object Kind -eq enhanced|Select-Object -First 1
  if($instance){$port=Get-PTPort $app $instance.Owner}
 }until($port -or [datetime]::UtcNow -gt $deadline)
 if(!$port){throw '未找到匹配的 Codex 本机调试端口。请完全退出 Codex 后从增强快捷方式重试。'}
 & $runtime "$PSScriptRoot\main.mjs" $port
 if($LASTEXITCODE){throw "PowerTools 已退出 ($LASTEXITCODE)"}
}catch{
 if($Check){throw}
 [void]$ws.Popup($_.Exception.Message,0,'Codex PowerTools',16)
}finally{
 if($locked){$mutex.ReleaseMutex()}
 if($mutex){$mutex.Dispose()}
}

