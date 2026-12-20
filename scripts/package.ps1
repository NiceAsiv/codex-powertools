$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$tag='v'+(Get-Content package.json -Raw|ConvertFrom-Json).version
if ($env:GITHUB_REF_TYPE -eq 'tag' -and $env:GITHUB_REF_NAME -cne $tag) {throw 'Version mismatch'}
$sections=(Get-Content CHANGELOG.md -Raw -Encoding UTF8) -split '(?m)^## '
if ($sections[1].Trim().Split()[0] -cne $tag) {throw 'Missing changelog'}
$stage="dist/stage-$([guid]::NewGuid())"
New-Item -Type Directory "$stage/ui","$stage/licenses" -Force|Out-Null
Copy-Item LICENSE,README.md,CHANGELOG.md,package.json,main.mjs,stats.mjs,widget.js,install.cmd,install.ps1,uninstall.cmd,uninstall.ps1,native-common.ps1,start-isolated.ps1,start.ps1,update.ps1 $stage
Copy-Item lib $stage -Recurse
Copy-Item ui/management.js,ui/panel.js,ui/LICENSE-* "$stage/ui"
foreach($dep in 'react','react-dom','scheduler'){Copy-Item "node_modules/$dep/LICENSE" "$stage/licenses/$dep.txt"}
$zip='dist/codex-powertools-windows.zip'
Compress-Archive "$stage/*" $zip -Force
(Get-FileHash $zip -Algorithm SHA256).Hash|Set-Content "$zip.sha256" -Encoding ascii
$sections[1].Trim()|Set-Content dist/notes.md -Encoding utf8
node --check "$stage/main.mjs"
if($LASTEXITCODE){throw 'Syntax error'}

