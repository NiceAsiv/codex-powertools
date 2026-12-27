# Smoke-test only the isolated client started by this script. Never use a
# live browser profile, copy credentials, or stop an existing client.
$ErrorActionPreference='Stop'
. "$PSScriptRoot\dist\native-common.ps1"
$app=Get-PTApp
$runtime=Get-PTRuntime $app
$case=Join-Path $env:TEMP ('codex-powertools-test-'+[guid]::NewGuid().ToString('N'))
$profileRoot=Join-Path $case 'profile'
$profilePath=Join-Path $profileRoot 'web\Codex'
$testHome=Join-Path $case 'codex-home'
New-Item -ItemType Directory -Path $profilePath,$testHome | Out-Null
$originalHome=$env:CODEX_HOME
$originalData=$env:CODEX_ELECTRON_USER_DATA_PATH
try {
  $env:CODEX_HOME=$testHome
  $env:CODEX_ELECTRON_USER_DATA_PATH=$profilePath
  # Only provide the parent, exactly as Get-PTApp does on the Store build.
  # Passing the final user-data-dir here masked a missing web\Codex lookup.
  $app.Profiles=@($profileRoot)
  # An isolated test profile can only be supplied by the test harness.
  $launch=New-Object Diagnostics.ProcessStartInfo -ArgumentList $app.Exe,$ptFlags
  $launch.UseShellExecute=$false
  $launch.Arguments='--user-data-dir="'+$profilePath+'" --no-first-run '+$launch.Arguments
  $launch.WindowStyle=[Diagnostics.ProcessWindowStyle]::Hidden
  $child=[Diagnostics.Process]::Start($launch)
  $deadline=[DateTime]::UtcNow.AddSeconds(90)
  do {
    Start-Sleep -Milliseconds 650
    if ($child.HasExited){throw 'Isolated client exited before the test. Existing client unchanged.'}
    $port=Get-PTPort $app $child.Id
  } until ($port -or [DateTime]::UtcNow -gt $deadline)
  if(!$port){throw 'Isolated client has no verified port'}
  if(!(Test-Path -LiteralPath "$profilePath\DevToolsActivePort")){throw 'Test profile layout changed'}
  Write-Output 'PASS: discovered the nested web\Codex directory from its parent.'
  Start-Sleep -Seconds 3
  do {
    Start-Sleep -Milliseconds 1700
    $priorPath=$env:PT_BROWSER_PATH
    try {
      $env:PT_BROWSER_PATH=$script:ptBrowserPath
      $result=& $runtime "$PSScriptRoot\dist\main.mjs" $port --once --check-renderer
    } finally { $env:PT_BROWSER_PATH=$priorPath }
    $ready=$LASTEXITCODE -eq 0 -and $result
    if($result -and "$result" -ne $previous){
      $previous="$result"
      Write-Output "Isolated client: $previous"
    }
    if($ready){break}
    if($result -match '"signIn":true' -and !$ready){
      Write-Output 'PASS: isolated Store client, verified loopback and renderer. SKIP: signed-in navigation requires login.'
      return
    }
  } until ([DateTime]::UtcNow -gt $deadline)
  if(!$ready){throw "No ready PowerTools sidebar in the temporary profile: $result"}
  Write-Output "Codex $($app.Version) isolated smoke test: $result"
} finally {
  $env:CODEX_HOME=$originalHome
  $env:CODEX_ELECTRON_USER_DATA_PATH=$originalData
  if($child -and !$child.HasExited){
    $child.Refresh()
    $line=(Get-CimInstance Win32_Process -Filter "ProcessId=$($child.Id)").CommandLine
    if($line -and $line.Contains($profilePath) -and $child.Path -eq $app.Exe){
      if($port -and $port -eq (Get-PTPort $app $child.Id)){
        & $runtime "$PSScriptRoot\close-test.mjs" $case $port
      }else{[void]$child.CloseMainWindow()}
      if(!$child.WaitForExit(5000)){
        # Electron may keep a disposable profile in the tray after Browser.close.
        # Match the specific child handle and its freshly generated empty profile.
        $own=Get-CimInstance Win32_Process -Filter "ProcessId=$($child.Id)"
        if(!$child.HasExited -and $own.ExecutablePath -eq $app.Exe -and
            $own.CommandLine.Contains($profilePath) -and $own.CommandLine.Contains('--user-data-dir=') -and
            $own.CommandLine.Contains($ptFlags) -and $own.ParentProcessId -eq $PID){
          Stop-Process -InputObject $child
          [void]$child.WaitForExit(5000)
        }
      }
    }
    Write-Output "Isolated client exited: $($child.HasExited)"
  }
  if(!$child -or $child.HasExited){
    Start-Sleep -Milliseconds 1500
    $tempRoot=(Resolve-Path -LiteralPath $env:TEMP).Path
    $actual=(Resolve-Path -LiteralPath $case).Path
    if((Split-Path $actual) -eq $tempRoot -and (Split-Path $actual -Leaf) -match '^codex-powertools-test-[a-f0-9]{32}$' -and !(Get-Item -LiteralPath $actual).LinkType){
      for($attempt=0;$attempt -lt 3 -and (Test-Path -LiteralPath $actual);$attempt++){
        Remove-Item -LiteralPath $actual -Recurse -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1
      }
    }
  }
}
