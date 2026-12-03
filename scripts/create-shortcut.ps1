param(
  [switch]$Desktop
)

$ErrorActionPreference = 'Stop'
$rootDir = Split-Path -Parent $PSScriptRoot
$targetBat = Join-Path $rootDir 'run.bat'
$iconPath = Join-Path $rootDir 'build\icon.ico'

$shell = New-Object -ComObject WScript.Shell

function New-ManiMoraShortcut([string]$lnkPath) {
  $sc = $shell.CreateShortcut($lnkPath)
  $sc.TargetPath = $targetBat
  $sc.WorkingDirectory = $rootDir
  $sc.WindowStyle = 7
  if (Test-Path $iconPath) {
    $sc.IconLocation = "$iconPath, 0"
  }
  $sc.Description = 'Launch ManiMora (Hybrid NLE + Manim Studio)'
  $sc.Save()
  Write-Host "[OK] Created shortcut: $lnkPath"
}

New-ManiMoraShortcut (Join-Path $rootDir 'ManiMora.lnk')

if ($Desktop) {
  $deskDir = [Environment]::GetFolderPath('Desktop')
  if ($deskDir) {
    New-ManiMoraShortcut (Join-Path $deskDir 'ManiMora.lnk')
  }
}
