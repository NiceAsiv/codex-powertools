param([switch]$Check, [int]$OnLaunch=0, [long]$Born=0, [switch]$AutoOpen)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
. "$PSScriptRoot\native-common.ps1"
$state=Join-Path $PSScriptRoot 'launcher.status'
$enabled=Join-Path $PSScriptRoot 'launcher.enabled'
function Write-PTState($value){
  Set-Content -LiteralPath $state -Value $value -Encoding ASCII
}
function Test-PTSingleMain($app,$owner) {
  $session=(Get-Process -Id $PID).SessionId
  $main=@(Get-CimInstance Win32_Process -Filter "Name='$($app.Name).exe' AND SessionId=$session" |
    Where-Object {$_.ExecutablePath -eq $app.Exe -and $_.CommandLine -notmatch '(?:^|\s)--type='})
  return ($main.Count -eq 1 -and $main[0].ProcessId -eq $owner -and (Get-PTLaunchKind $app $main[0].CommandLine) -eq 'plain')
}
function Request-PTClose($app,$process,$birth) {
  if(!$process -or $process.HasExited -or $process.Path -ne $app.Exe -or
     $process.StartTime.ToUniversalTime().Ticks -ne $birth -or
     !(Test-PTSingleMain $app $process.Id)){return $false}
  $process.Refresh()
  $age=([datetime]::UtcNow-$process.StartTime.ToUniversalTime()).TotalSeconds
  if($process.HasExited -or $age -lt 1 -or $age -gt 15 -or !$process.MainWindowHandle -or
     !$process.Responding -or !(Test-Path -LiteralPath $enabled)){return $false}
  # One WM_CLOSE to the new main window only. No retry or forced exit.
  if(!$process.CloseMainWindow()){return $false}
  return $process.WaitForExit(7500)
}
function Start-PTDesktop {
  $app=Get-PTApp
  $runtime=Get-PTRuntime $app
  $instances=@(Get-PTInstances $app)
  if($Check){
    & $runtime --check "$PSScriptRoot\main.mjs"
    if($LASTEXITCODE){throw 'main.mjs check failed'}
    $version=(Get-Content -LiteralPath "$PSScriptRoot\package.json" -Raw | ConvertFrom-Json).version
    $status=if(Test-Path -LiteralPath $state){Get-Content -LiteralPath $state -First 1}else{'idle'}
    $tray=if(Get-Process -Name PowerTools.Tray -ErrorAction SilentlyContinue|Where-Object {$_.Path -eq "$ptRoot\PowerTools.Tray.exe"}){
      Get-Content -Encoding UTF8 -LiteralPath "$ptRoot\tray.status" -First 1 -ErrorAction SilentlyContinue
    }else{'off'}
    [pscustomobject]@{PowerTools=$version;Codex=$app.Version;Clients=($instances.Kind -join ',');Launcher=$status;Tray=$tray}
    return
  }
  if($instances.Count -gt 1){Write-PTState 'multiple-clients';return}
  $current=$instances|Select-Object -First 1
  if(($OnLaunch -and $current.Owner -ne $OnLaunch) -or ($AutoOpen -and $current.Kind -eq 'plain')){
    Write-PTState 'client-changed';return
  }
  if($current.Kind -eq 'plain'){
    $process=Get-Process -Id $current.Owner -ErrorAction SilentlyContinue
    if($process -and $process.Path -ne $app.Exe){Write-PTState 'client-changed';return}
    if($OnLaunch){
      if(!(Request-PTClose $app $process $Born)){Write-PTState 'skipped';return}
    }else{
      Write-PTState 'waiting-for-user-exit'
      while($process -and !$process.WaitForExit(2000)){
        if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
      }
    }
    # Re-resolve the Store path after updates. Do not close a newly opened client.
    Start-Sleep -Milliseconds 600
    $app=Get-PTApp
    $runtime=Get-PTRuntime $app
    $instances=@(Get-PTInstances $app)
    if($instances.Count -gt 1 -or $instances.Kind -contains 'plain'){Write-PTState 'client-changed';return}
    $current=$instances|Select-Object -First 1
  }
  if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
  Write-PTState 'starting'
  if(!$current){
    # The main Codex window is the user-facing application.
    Start-Process -FilePath $app.Exe -ArgumentList $ptFlags -WindowStyle Normal
  }
  $deadline=[datetime]::UtcNow.AddSeconds(60)
  do{
    Start-Sleep -Milliseconds 750
    if(!(Test-Path -LiteralPath $enabled)){Write-PTState 'cancelled';return}
    $clients=@(Get-PTInstances $app)
    if($clients.Count -gt 1 -or $clients.Kind -contains 'plain'){Write-PTState 'client-changed';return}
    if($clients.Count -eq 1 -and $clients[0].Kind -eq 'enhanced'){$port=Get-PTPort $app $clients[0].Owner}
  }until($port -or [datetime]::UtcNow -gt $deadline)
  if(!$port){Write-PTState 'port-unavailable';return}
  Write-PTState 'connected'
  & $runtime "$PSScriptRoot\main.mjs" $port
  if($LASTEXITCODE){throw 'PowerTools runtime stopped'}
  Write-PTState 'idle'
}
if($MyInvocation.InvocationName -eq '.'){return}
if($Check){Start-PTDesktop;return}
$mutex=New-Object Threading.Mutex($false,'Local\CodexPowerTools.Native')
try{
  try{$locked=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$locked=$true}
  if($locked){Start-PTDesktop}
}catch{
  Write-PTState 'startup-error'
  throw
}finally{
  if($locked){$mutex.ReleaseMutex()}
  $mutex.Dispose()
}
