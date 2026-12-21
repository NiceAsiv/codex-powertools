# Installer for the standalone desktop variant, based on the upstream installer.
$ErrorActionPreference='Stop'
. "$PSScriptRoot\native-common.ps1"
$app=Get-PTApp
$runtime=Get-PTRuntime $app
$shortcut=Get-PTShortcut $ptLink $ptRoot
if(Test-Path -LiteralPath $ptRoot){
  $old=Get-Content -LiteralPath "$ptRoot\package.json" -Raw|ConvertFrom-Json
  if($old.name -ne 'codex-powertools' -or $old.variant -ne 'desktop'){throw 'A different installation exists. No changes made.'}
  foreach($dir in $ptRoot,"$ptRoot\licenses","$ptRoot\backend"){
    if ((Get-Item -LiteralPath $dir).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected install path'}
  }
}
$files='main.mjs','renderer.js','fonts.json','native-common.ps1','start.ps1','uninstall.ps1','uninstall.cmd','package.json','README.md','LICENSE','backend\main.mjs','backend\context.mjs','backend\session-lines.mjs','backend\classify.mjs','backend\tokenizer.mjs'
foreach($file in $files){
  if(!(Test-Path -LiteralPath "$PSScriptRoot\$file" -PathType Leaf)){throw "Missing $file"}
  if($file -match '\.m?js$'){
    & $runtime --check "$PSScriptRoot\$file"
    if($LASTEXITCODE){throw "Invalid $file"}
  }
}
New-Item -ItemType Directory -Force -Path $ptRoot,"$ptRoot\backend","$ptRoot\licenses" | Out-Null
foreach($file in $files){Copy-Item -LiteralPath "$PSScriptRoot\$file" -Destination "$ptRoot\$file" -Force}
Get-ChildItem -LiteralPath "$PSScriptRoot\licenses" -File -Filter 'LICENSE*' | Copy-Item -Destination "$ptRoot\licenses" -Force
$shortcut.IconLocation="$($app.Exe),0"
$shortcut.Save()
Write-Output "Installed codex-powertools 0.7.0: $ptLink"
