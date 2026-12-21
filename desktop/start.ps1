param([switch]$Check, [long]$Born=0, [switch]$AutoOpen, [int]$ResumeOwner=0)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
. "$PSScriptRoot\native-common.ps1"
$state=Join-Path $PSScriptRoot 'launcher.status'
$enabled=Join-Path $PSScriptRoot 'launcher.enabled'
function Write-PTState($value){
  Set-Content -LiteralPath $state -Value $value -Encoding ASCII
  if($value -notin 'idle','starting'){
    Set-Content -LiteralPath "$PSScriptRoot\last-launch.status" -Value ("{0:O} {1}" -f [datetime]::Now,$value) -Encoding ASCII
  }
}
function Start-PTStore($app) {
  if(!('StoreLaunch' -as [type])){Add-Type -Path "$PSScriptRoot\activation.cs"}
  if(!(Test-Path -LiteralPath $enabled) -or ($AutoOpen -and (Test-Path -LiteralPath "$PSScriptRoot\paused"))){return}
  # The user may have opened the app while Windows initialized COM.
  if(@(Get-PTInstances $app -IncludeOther).Count -ne 0){return}
  [StoreLaunch]::Activate($app.AppId,$ptFlags,$false)
}
function Start-PTDesktop {
  $app=Get-PTApp
  $instances=@(Get-PTInstances $app -IncludeOther)
  if($Check){
    $runtime=Get-PTRuntime $app
    & $runtime --check "$PSScriptRoot\main.mjs"
    if($LASTEXITCODE){throw 'main.mjs check failed'}
    $version=(Get-Content -LiteralPath "$PSScriptRoot\package.json" -Raw | ConvertFrom-Json).version
    $status=if(Test-Path -LiteralPath $state){Get-Content -LiteralPath $state -First 1}else{'idle'}
    $tray=if(Get-Process -Name PowerTools.Tray -ErrorAction SilentlyContinue|Where-Object {$_.Path -eq "$ptRoot\PowerTools.Tray.exe"}){
      Get-Content -Encoding UTF8 -LiteralPath "$ptRoot\tray.status" -First 1 -ErrorAction SilentlyContinue
    }else{'off'}
    $last=Get-Content -LiteralPath "$PSScriptRoot\last-launch.status" -First 1 -ErrorAction SilentlyContinue
    [pscustomobject]@{PowerTools=$version;Codex=$app.Version;Clients=($instances.Kind -join ',');Launcher=$status;Tray=$tray;Activation=$app.AppId;LastLaunch=$last}
    return
  }
  if($instances.Count -gt 1){Write-PTState 'multiple-clients';return}
  $current=$instances|Select-Object -First 1
  if($ResumeOwner){
    # An existing process can only be attached. Never close or launch anything here.
    if($current.Owner -ne $ResumeOwner){Write-PTState 'client-changed';return}
    $existing=Get-Process -Id $ResumeOwner -ErrorAction SilentlyContinue
    if(!$existing -or $existing.Path -ne $app.Exe -or $existing.StartTime.ToUniversalTime().Ticks -ne $Born){
      Write-PTState 'client-changed';return
    }
  }
  if($current -and $current.Kind -ne 'enhanced'){Write-PTState 'not-enhanced';return}
  if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
  Write-PTState 'starting'
  $activated=$null
  if(!$current){
    $activated=Start-PTStore $app
    if(!$activated){Write-PTState 'cancelled';return}
  }
  $runtime=Get-PTRuntime $app
  $noClientDeadline=[datetime]::UtcNow.AddSeconds(12)
  $deadline=[datetime]::UtcNow.AddSeconds(60)
  do{
    Start-Sleep -Milliseconds 750
    if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
    $clients=@(Get-PTInstances $app -IncludeOther)
    if($ResumeOwner -and ($existing.HasExited -or $clients.Count -ne 1 -or $clients[0].Owner -ne $ResumeOwner)){
      Write-PTState 'client-changed';return
    }
    if(!$clients.Count -and [datetime]::UtcNow -gt $noClientDeadline){Write-PTState 'early-exit';return}
    if($clients.Count -gt 1 -or ($clients.Count -eq 1 -and $clients[0].Kind -ne 'enhanced')){Write-PTState 'client-changed';return}
    if($activated -and $clients.Count -eq 1 -and $clients[0].Owner -ne $activated){Write-PTState 'client-changed';return}
    if($clients.Count -eq 1 -and $clients[0].Kind -eq 'enhanced'){$port=Get-PTPort $app $clients[0].Owner}
  }until($port -or [datetime]::UtcNow -gt $deadline)
  if(!$port){Write-PTState 'port-unavailable';return}
  Set-Content -LiteralPath "$PSScriptRoot\attached.pid" -Value $clients[0].Owner -Encoding ASCII
  Write-PTState 'connected'
  & $runtime "$PSScriptRoot\main.mjs" $port --managed
  if($LASTEXITCODE){throw 'PowerTools runtime stopped'}
  Write-PTState 'idle'
}
if($MyInvocation.InvocationName -eq '.'){return}
if($Check){Start-PTDesktop;return}
$mutex=New-Object Threading.Mutex($false,'Local\CodexPowerTools.Native')
try{
  # On upgrade, allow the previous managed worker to see the new launcher generation.
  $waitMs=if($ResumeOwner){8000}else{0}
  try{$locked=$mutex.WaitOne($waitMs)}catch [Threading.AbandonedMutexException]{$locked=$true}
  if($locked){Start-PTDesktop}
}catch{
  Write-PTState 'startup-error'
  throw
}finally{
  if($locked){$mutex.ReleaseMutex()}
  $mutex.Dispose()
}
