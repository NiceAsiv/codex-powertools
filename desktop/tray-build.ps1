# Shared by the installer, menu preview, and isolated smoke test.
param([Parameter(Mandatory=$true)][string]$OutputFile,[switch]$Library)
$ErrorActionPreference='Stop'
$fx=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$target=if($Library){'/target:library'}else{'/target:winexe'}
$refs=@('WindowsBase','PresentationCore','PresentationFramework','WindowsFormsIntegration')|ForEach-Object {"/reference:$fx\WPF\$_.dll"}
& "$fx\csc.exe" /nologo $target /optimize+ /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Xaml.dll /reference:System.Xml.dll /reference:System.Web.Extensions.dll @refs "/win32icon:$PSScriptRoot\tray.ico" "/out:$OutputFile" "$PSScriptRoot\activation.cs" "$PSScriptRoot\supervisor.cs" "$PSScriptRoot\tray.cs"
if($LASTEXITCODE){throw 'PowerTools tray build failed'}
