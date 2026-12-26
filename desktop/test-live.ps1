# Probe ONLY the installed PowerTools client. Does not start/close Codex or change preferences.
param([switch]$Panel,[switch]$Probe,[switch]$History,[switch]$Prices,[switch]$Updates,[switch]$Settings,[switch]$Issues)
$ErrorActionPreference='Stop'
. "$PSScriptRoot\..\native-common.ps1"
$app=Get-PTApp
$active=@(Get-PTInstances $app)
if($active.Count -ne 1 -or $active[0].Kind -ne 'enhanced'){throw 'One enhanced Codex process is required'}
$port=Get-PTPort $app $active[0].Owner
if(!$port){throw 'No verified loopback endpoint for this instance'}
$mode=if($Probe){'probe'}elseif($Issues){'issues'}elseif($Settings){'settings'}elseif($History){'history'}elseif($Panel){'panel'}else{'check'}
$extra=if($Prices){'--refresh-prices'}elseif($Updates){'--check-updates'}else{''}
& (Get-PTRuntime $app) "$PSScriptRoot\test-live.mjs" $port $mode $extra
if($LASTEXITCODE){throw 'The live client has not passed all requested checks'}
