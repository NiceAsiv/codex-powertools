# No live client, ports or tray entry. Emulate process handles and timeouts.
$ErrorActionPreference='Stop'
$oldLocation=Get-Location
try{
  . "$PSScriptRoot\dist\start.ps1"
  $app=[pscustomobject]@{Exe='C:\WindowsApps\OpenAI.Codex\app\ChatGPT.exe'}
  $enabled="$PSScriptRoot\dist\package.json"
  $birth=[DateTime]::UtcNow.AddSeconds(-3)
  $fixture=[pscustomobject]@{Id=44;Path=$app.Exe;StartTime=$birth;HasExited=$false;MainWindowHandle=123;Responding=$true;Attempts=0;Exit=$true}
  Add-Member -InputObject $fixture -MemberType ScriptMethod -Name Refresh -Value {}
  Add-Member -InputObject $fixture -MemberType ScriptMethod -Name CloseMainWindow -Value {$this.Attempts++;return $true}
  Add-Member -InputObject $fixture -MemberType ScriptMethod -Name WaitForExit -Value {param($ms) if($ms -gt 8000){throw 'excessive wait'};return $this.Exit}
  $single=$true
  function Test-PTSingleMain($app,$owner){return $single}
  if((Get-PTLaunchKind $app ('"'+$app.Exe+'"')) -ne 'plain'){throw 'ordinary app'}
  if((Get-PTLaunchKind $app ('"'+$app.Exe+'" '+$ptFlags)) -ne 'enhanced'){throw 'enhanced app'}
  foreach($flag in '--type=renderer','--user-data-dir=test','--remote-debugging-port=9222','codex://open'){
    if((Get-PTLaunchKind $app ('"'+$app.Exe+'" '+$flag)) -ne 'ignore'){throw $flag}
  }
  if(Request-PTClose $app $fixture ($birth.Ticks+1)){throw 'reused PID'}
  $single=$false
  if(Request-PTClose $app $fixture $birth.Ticks){throw 'multiple instances'}
  $single=$true
  $fixture.StartTime=$birth.AddMinutes(-1)
  if(Request-PTClose $app $fixture $fixture.StartTime.Ticks){throw 'existing process'}
  $fixture.StartTime=$birth
  $fixture.Responding=$false
  if(Request-PTClose $app $fixture $birth.Ticks){throw 'unresponsive process'}
  $fixture.Responding=$true
  if($fixture.Attempts -ne 0){throw 'unexpected close request'}
  $fixture.Exit=$false
  if((Request-PTClose $app $fixture $birth.Ticks) -or $fixture.Attempts -ne 1){throw 'did not skip close refusal'}
  $fixture.Exit=$true
  if(!(Request-PTClose $app $fixture $birth.Ticks) -or $fixture.Attempts -ne 2){throw 'normal close'}
  Write-Output 'OK: launch modes, existing process, PID reuse, multi-instance, unresponsive, refusal, normal exit'
}finally{Set-Location -LiteralPath $oldLocation.Path}
