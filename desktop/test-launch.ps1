# No live client, ports or tray entry. Emulate process handles and timeouts.
$ErrorActionPreference='Stop'
$oldLocation=Get-Location
try{
  . "$PSScriptRoot\dist\start.ps1"
  $app=[pscustomobject]@{Exe='C:\WindowsApps\OpenAI.Codex\app\ChatGPT.exe'}
  $enabled="$PSScriptRoot\dist\package.json"
  $forceEnabled="$PSScriptRoot\dist\no-such-file"
  function Write-PTState($value){$script:result=$value}
  $permitTray=$true
  function Test-PTTray($birth){return $permitTray}
  function Test-PTIdle($process,$window){return !$fixture.Active}
  $birth=[DateTime]::UtcNow.AddSeconds(-3)
  $fixture=[pscustomobject]@{Id=44;Path=$app.Exe;StartTime=$birth;HasExited=$false;MainWindowHandle=[IntPtr]123;Responding=$true;Attempts=0;Exit=$true;Forced=0;Active=$false;After=''}
  Add-Member -InputObject $fixture -MemberType ScriptMethod -Name Refresh -Value {}
  Add-Member -InputObject $fixture -MemberType ScriptMethod -Name CloseMainWindow -Value {$this.Attempts++;return $true}
  Add-Member -InputObject $fixture -MemberType ScriptMethod -Name WaitForExit -Value {
    param($ms)
    if($ms -gt 8000){throw 'excessive wait'}
    if($this.After -eq 'activity'){$this.Active=$true}
    if($this.After -eq 'replace'){$this.StartTime=$this.StartTime.AddMilliseconds(1)}
    if($this.After -eq 'multi'){$script:single=$false}
    return $this.Exit
  }
  Add-Member -InputObject $fixture -MemberType ScriptMethod -Name Kill -Value {$this.Forced++;$this.Exit=$true}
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
  if($fixture.Forced){throw 'default is opt-out'}
  $forceEnabled=$enabled
  $fixture.Exit=$false
  $permitTray=$false
  if(Request-PTClose $app $fixture $birth.Ticks){throw 'tray owner mismatch'}
  $permitTray=$true
  foreach($action in 'activity','replace','multi'){
    $fixture.After=$action
    if((Request-PTClose $app $fixture $birth.Ticks) -or $fixture.Forced){throw "escalation allowed: $action"}
    $fixture.Active=$false;$fixture.StartTime=$birth;$single=$true
  }
  $fixture.After=''
  if(!(Request-PTClose $app $fixture $birth.Ticks) -or $fixture.Forced -ne 1 -or $script:result -ne 'closed-after-timeout'){throw 'escalation guard'}
  Write-Output 'OK: opt-in only, PID reuse, new input, multi-instance, tray owner, opt-out, normal close, one timeout fallback'
}finally{Set-Location -LiteralPath $oldLocation.Path}
