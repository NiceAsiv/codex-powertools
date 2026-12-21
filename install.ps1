$ErrorActionPreference='Stop'
. "$PSScriptRoot\native-common.ps1"
$app=Get-PTApp
$runtime=Get-PTRuntime $app
$shortcut=Get-PTShortcut $ptLink $ptRoot
$files='main.mjs','stats.mjs','widget.js','package.json','LICENSE','README.md','CHANGELOG.md','install.cmd','install.ps1','uninstall.cmd','uninstall.ps1','native-common.ps1','start.ps1','start-isolated.ps1','update.ps1','ui\management.js','ui\panel.js','lib\tokenizer.mjs','lib\lmfpd.mjs'
foreach($file in $files){if(!(Test-Path -LiteralPath "$PSScriptRoot\$file")){throw "Missing $file"}}
if(Test-Path -LiteralPath $ptRoot){
 if(((Get-Item -LiteralPath $ptRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) -or (Get-Content -LiteralPath "$ptRoot\package.json" -Raw|ConvertFrom-Json).name -ne 'codex-powertools'){throw '安装目录已被占用'}
}
if($PSScriptRoot -ne $ptRoot){
 New-Item -ItemType Directory -Force -Path $ptRoot,"$ptRoot\ui","$ptRoot\lib"|Out-Null
 foreach($file in $files){Copy-Item -LiteralPath "$PSScriptRoot\$file" -Destination "$ptRoot\$file" -Force}
 Copy-Item "$PSScriptRoot\lib\*.mjs","$PSScriptRoot\lib\LICENSE*" "$ptRoot\lib" -Force
 Copy-Item "$PSScriptRoot\ui\LICENSE*" "$ptRoot\ui" -Force
 if(Test-Path "$PSScriptRoot\licenses"){Copy-Item "$PSScriptRoot\licenses" $ptRoot -Force -Recurse}
}
& $runtime --check "$ptRoot\main.mjs"
if($LASTEXITCODE){throw 'Check failed'}
Add-Type -AssemblyName System.Drawing
$icon=[Drawing.Icon]::ExtractAssociatedIcon($app.Exe)
$stream=[IO.File]::Create("$ptRoot\Codex.ico")
try{$icon.Save($stream)}finally{$stream.Dispose();$icon.Dispose()}
$shortcut.IconLocation="$ptRoot\Codex.ico,0"
$shortcut.Save()
Write-Output "已创建 $ptLink 。完全退出 Codex 后双击该快捷方式。"

