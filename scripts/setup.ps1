# Build the click-to-install EXE from the desktop package. This script runs at
# build time only. Setup uses the Windows .NET Framework directly.
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$src=Join-Path $root 'desktop\dist'
$out=Join-Path $root 'dist'
$version=(Get-Content -LiteralPath "$src\package.json" -Raw | ConvertFrom-Json).version
if($version -cnotmatch '^\d+\.\d+\.\d+(-[A-Za-z0-9.-]+)?$'){throw 'Invalid setup version'}
$stem="Codex-PowerTools-v$version"
$zip=Join-Path $out "$stem-Windows.zip"
function Get-PackageDigest($path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
$zipHash=Get-PackageDigest $zip
if((Get-Content -LiteralPath "$zip.sha256" -Raw).Trim() -cne "$zipHash  $stem-Windows.zip"){throw 'Invalid ZIP checksum'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$package=[IO.Compression.ZipFile]::OpenRead($zip)
try {
  foreach($file in @('package.json','activation.cs','supervisor.cs','tray.cs','tray.ico','tray-build.ps1')){
    $stream=$package.GetEntry($file).Open()
    try { $actual=(Get-FileHash -InputStream $stream -Algorithm SHA256).Hash } finally { $stream.Dispose() }
    if($actual -ne (Get-PackageDigest "$src\$file")){throw "ZIP and build differ for $file"}
  }
} finally { $package.Dispose() }

$stage=Join-Path $src ('setup-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
$tray=Join-Path $stage 'PowerTools.Tray.exe'
& "$src\tray-build.ps1" -OutputFile $tray
if($LASTEXITCODE){throw 'Tray build failed'}
$name="$stem-Setup.exe"
$exe=Join-Path $stage $name
$template=[IO.File]::ReadAllText((Join-Path $root 'desktop\setup.cs'))
$template=$template.Replace('__PT_CORE__',$version.Split('-')[0])
$template=$template.Replace('__PT_VERSION__',$version).Replace('__PT_ZIP_HASH__',$zipHash).Replace('__PT_TRAY_HASH__',(Get-PackageDigest $tray))
[IO.File]::WriteAllText("$stage\Setup.cs",$template,[Text.UTF8Encoding]::new($true))
$fx=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$refs=@('WindowsBase','PresentationCore','PresentationFramework') | ForEach-Object {"/reference:$fx\WPF\$_.dll"}
& "$fx\csc.exe" /nologo /target:winexe /optimize+ /platform:x64 /reference:System.Xaml.dll /reference:System.Xml.dll /reference:Microsoft.CSharp.dll /reference:System.Web.Extensions.dll /reference:System.IO.Compression.dll @refs "/win32icon:$src\tray.ico" "/resource:$zip,package.zip" "/resource:$tray,tray.exe" "/out:$exe" "$src\activation.cs" "$src\supervisor.cs" "$stage\Setup.cs"
if($LASTEXITCODE){throw 'Setup compilation failed'}
foreach($program in @($tray,$exe)){
  $test=Start-Process -FilePath $program -ArgumentList '--self-test' -WorkingDirectory $stage -WindowStyle Hidden -PassThru -Wait
  if($test.ExitCode){
    Get-ChildItem -LiteralPath $stage -Filter '*test-error.txt' | ForEach-Object {Get-Content -LiteralPath $_.FullName -Encoding UTF8}
    throw "Self-test failed for $program"
  }
}
Copy-Item -LiteralPath $exe -Destination (Join-Path $out $name) -Force
$digest=Get-PackageDigest $exe
[IO.File]::WriteAllText((Join-Path $out "$name.sha256"),"$digest  $name"+[char]10,[Text.Encoding]::ASCII)
Write-Output "OK: native tray, new installation, upgrade, preferences, rollback and shortcut ownership"
Write-Output "$digest  $name"
