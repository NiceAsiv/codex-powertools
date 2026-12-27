# Offline regression tests. No client, real profile, filesystem writes or HTTP requests.
$ErrorActionPreference='Stop'
. "$PSScriptRoot\dist\native-common.ps1"
$app=[pscustomobject]@{Profiles=@('C:\PTTest\Store\Codex','C:\PTTest\Roaming\Codex')}
$legacy='C:\PTTest\Store\Codex\DevToolsActivePort'
$nested='C:\PTTest\Roaming\Codex\web\Codex\DevToolsActivePort'
$store='C:\PTTest\Store\Codex\web\Codex\DevToolsActivePort'
$endpoint='/devtools/browser/aaaaaaaa-1111-2222-3333-444444444444'
$files=@{}
function Test-Path($LiteralPath,$PathType){return $files.ContainsKey($LiteralPath)}
function Read-PTPortText($path){return $files[$path] -join [char]10}
$extra=@()
function Get-NetTCPConnection($State,$LocalPort,$ErrorAction){
  if($State -ne 'Listen'){throw 'invalid listener'}
  if($LocalPort -eq 43210){
    [pscustomobject]@{OwningProcess=45;LocalAddress='127.0.0.1'}
    $extra
  }
}
function Read-PTVersion($port){
  if($port -ne 43210){throw 'invalid probe'}
  $script:requests++
  "ws://127.0.0.1:43210$endpoint"
}
$script:requests=0
foreach($entry in $legacy,$nested,$store){
  $files.Clear();$files[$entry]=@('43210',$endpoint)
  if((Get-PTPort $app 45) -ne 43210){throw "Missing $entry"}
}
if($script:ptBrowserPath -cne $endpoint){throw 'Browser identity not carried to runtime'}
foreach($addr in @('0.0.0.0','::','192.0.2.2','127.0.0.1','::1')){
  $extra=@([pscustomobject]@{OwningProcess=if($addr -eq '::1'){46}else{45};LocalAddress=$addr})
  $before=$script:requests
  if((Get-PTPort $app 45) -or $script:ptBrowserPath -or $before -ne $script:requests){throw "Accepted a mixed listener $addr"}
}
$extra=@()
$files[$legacy]=@('43210',$endpoint)
$files[$store]=@('55555',$endpoint)
$files[$nested]=@('43210','/devtools/browser/ffffffff-1111-2222-3333-444444444444')
if((Get-PTPort $app 45) -ne 43210){throw 'Stale records blocked a valid entry'}
$files.Remove($legacy)
if(Get-PTPort $app 45){throw 'Accepted a stale browser endpoint'}
$before=$script:requests
if(Get-PTPort $app 46){throw 'Accepted wrong listener owner'}
if($before -ne $script:requests){throw 'Contacted an unrelated process'}
$files[$nested]=@('0',$endpoint)
$files[$legacy]=@('43210')
$files[$store]=@('65536',$endpoint)
if(Get-PTPort $app 45){throw 'Malformed endpoint accepted'}
Write-Output 'OK: nested Windows profiles, legacy paths, stale records, PID and browser identity, incomplete files'
