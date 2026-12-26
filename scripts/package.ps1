# The Windows release ships only the standalone desktop variant.
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
node desktop/build.mjs
if($LASTEXITCODE){throw 'Desktop build failed'}
$version=(Get-Content -LiteralPath desktop/dist/package.json -Raw | ConvertFrom-Json).version
$tag="v$version"
if($env:GITHUB_REF_TYPE -eq 'tag' -and $env:GITHUB_REF_NAME -cne $tag){throw 'Version mismatch'}
$sections=(Get-Content -LiteralPath CHANGELOG.md -Raw -Encoding UTF8) -split '(?m)^## '
$notes=$sections | Where-Object { $_.Trim().Split()[0] -ceq $tag } | Select-Object -First 1
if($notes){$notes=$notes.Trim()}else{
  # No handwritten section for this tag. Let the publish job append GitHub release notes.
  $notes="Codex PowerTools $tag for Windows"
}

node desktop/test-log.mjs
if($LASTEXITCODE){throw 'Desktop usage tests failed'}
node desktop/test-history.mjs
if($LASTEXITCODE){throw 'Desktop history tests failed'}
node desktop/test-integrity.mjs
if($LASTEXITCODE){throw 'Desktop integrity tests failed'}
node desktop/test-detection.mjs
if($LASTEXITCODE){throw 'Desktop model detection tests failed'}
$source=(Resolve-Path -LiteralPath desktop/dist).Path
$pkg=Get-Content -LiteralPath "$source/package.json" -Raw | ConvertFrom-Json
if($pkg.variant -ne 'desktop' -or $pkg.version -cne $version){throw 'Unexpected desktop package'}

# Never include local caches, test captures, previous archives or launch logs.
$files=@(
  'LICENSE','README.md','package.json','install.cmd','install.ps1','uninstall.cmd','uninstall.ps1',
  'native-common.ps1','start.ps1','main.mjs','runtime.mjs','renderer.js','fonts.json',
  'backend/updates.mjs','backend/release.mjs',
  'backend/detection.mjs','backend/dubias.mjs','backend/lmfpd.mjs','licenses/LICENSE-lmfpd',
  'activation.cs','supervisor.cs','tray.cs','tray-build.ps1','tray-inter.ttf','tray.ico',
  'backend/analytics.mjs','backend/classify.mjs','backend/context.mjs','backend/main.mjs',
  'backend/pricing.mjs','backend/session-lines.mjs','backend/targets.mjs','backend/tokenizer.mjs',
  'licenses/LICENSE-agy','licenses/LICENSE-codex-powertools','licenses/LICENSE-inter',
  'licenses/LICENSE-noto','licenses/LICENSE-phosphor','licenses/LICENSE-tokenizer'
)
foreach($name in $files){
  $path=Join-Path $source $name
  $item=Get-Item -LiteralPath $path
  if($item.PSIsContainer -or !$item.Length -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){
    throw "Invalid package file: $name"
  }
  if($name -match '\.m?js$'){
    node --check $path
    if($LASTEXITCODE){throw "Invalid JavaScript: $name"}
  }
}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$out=New-Item -ItemType Directory -Path dist -Force
$filename="Codex-PowerTools-$tag-Windows.zip"
$zip=Join-Path $out.FullName $filename
$tmp=Join-Path $out.FullName ([guid]::NewGuid().ToString('N')+'.tmp')
$archive=[IO.Compression.ZipFile]::Open($tmp,[IO.Compression.ZipArchiveMode]::Create)
try{
  foreach($name in $files){
    $entry=$archive.CreateEntry($name,[IO.Compression.CompressionLevel]::Optimal)
    # Stable timestamps keep repeated builds on the same toolchain comparable.
    $entry.LastWriteTime=[DateTimeOffset]::new(2000,1,1,0,0,0,[TimeSpan]::Zero)
    $inputStream=[IO.File]::OpenRead((Join-Path $source $name))
    try{
      $outputStream=$entry.Open()
      try{$inputStream.CopyTo($outputStream)}finally{$outputStream.Dispose()}
    }finally{$inputStream.Dispose()}
  }
} finally {$archive.Dispose()}
if($version -match '^\d+\.\d+\.\d+$' -and $version -notmatch '\.0\.0$'){
  node desktop/test-updates.mjs $tmp
  if($LASTEXITCODE){throw 'Desktop update tests failed'}
}
Move-Item -LiteralPath $tmp -Destination $zip -Force
$hash=(Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$zip.sha256","$hash  $filename"+[char]10,[Text.Encoding]::ASCII)
[IO.File]::WriteAllText((Join-Path $out.FullName 'notes.md'),$notes,[Text.UTF8Encoding]::new($false))
Write-Output "$hash  $filename"

# Keep the original ZIP layout for installed updaters. The GUI installer is
# a separate release asset and embeds this exact archive.
& "$PSScriptRoot\setup.ps1"

