$ErrorActionPreference='Stop'
. "$PSScriptRoot\native-common.ps1"
if(Test-Path -LiteralPath $ptLink){
 $null=Get-PTShortcut $ptLink $ptRoot
 Remove-Item -LiteralPath $ptLink
}
Write-Output "已移除增强入口。退出 Codex 后可手动删除 $ptRoot 。"

