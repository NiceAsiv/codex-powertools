$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(Test-Path .git){throw 'Use git pull --ff-only, npm ci and npm run build for a source checkout.'}
$repo='citizenll/codex-powertools'
$release=Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest"
$tag=$release.tag_name
if($tag -cnotmatch '^v[0-9]+\.[0-9]+\.[0-9]+$'){throw 'Unexpected release tag'}
$current=(Get-Content package.json -Raw | ConvertFrom-Json).version
if([version]$current -ge [version]$tag.Substring(1)){Write-Output "Already current v$current";return}
$stage=Join-Path $PSScriptRoot "work\update-$([guid]::NewGuid())"
New-Item -Type Directory "$stage\backup" -Force|Out-Null
$url="https://github.com/$repo/releases/download/$tag/codex-powertools-windows.zip"
Invoke-WebRequest -UseBasicParsing $url -OutFile "$stage\bundle.zip"
Invoke-WebRequest -UseBasicParsing "$url.sha256" -OutFile "$stage\hash.txt"
$expected=(Get-Content "$stage\hash.txt" -Raw).Trim()
if((Get-FileHash "$stage\bundle.zip" -Algorithm SHA256).Hash -ne $expected){throw 'SHA256 mismatch'}
Expand-Archive "$stage\bundle.zip" "$stage\new"
if(('v'+(Get-Content "$stage\new\package.json" -Raw|ConvertFrom-Json).version) -cne $tag){throw 'Version mismatch'}
$files='ui','lib','licenses','README.md','CHANGELOG.md','LICENSE','stats.mjs','widget.js','main.mjs','install.cmd','install.ps1','uninstall.cmd','uninstall.ps1','native-common.ps1','start-isolated.ps1','start.ps1','update.ps1','package.json'
foreach($f in $files){
 if(!(Test-Path "$stage\new\$f")){throw "Missing $f"}
 if(Test-Path $f){Copy-Item -LiteralPath $f -Destination "$stage\backup" -Recurse}
}
try{
 foreach($f in $files){Copy-Item -LiteralPath "$stage\new\$f" -Destination $PSScriptRoot -Recurse -Force}
}catch{
 Copy-Item "$stage\backup\*" $PSScriptRoot -Recurse -Force
 throw
}
Write-Output "Updated to $tag. Restart Codex and start.ps1. Backup: $stage\backup"

