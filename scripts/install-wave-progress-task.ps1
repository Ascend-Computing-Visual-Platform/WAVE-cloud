[CmdletBinding()]
param(
    [string]$RepoRoot = "",
    [string]$TaskName = "WAVE 4-Day Progress Report",
    [string]$StartDate = "07/09/2026",
    [string]$StartTime = "20:00"
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($RepoRoot)) {
    $scriptPath = $MyInvocation.MyCommand.Path
    $scriptRoot = if ($scriptPath) { Split-Path -Parent $scriptPath } else { (Get-Location).Path }
    $RepoRoot = (Resolve-Path (Join-Path $scriptRoot "..")).Path
}

$reportScript = Join-Path $RepoRoot "scripts\wave-progress-report.ps1"
if (-not (Test-Path -LiteralPath $reportScript)) {
    throw "Missing report script: $reportScript"
}

$taskAction = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$reportScript`""
$args = @(
    "/Create",
    "/TN", $TaskName,
    "/TR", $taskAction,
    "/SC", "DAILY",
    "/MO", "4",
    "/SD", $StartDate,
    "/ST", $StartTime,
    "/F"
)

& schtasks.exe @args
if ($LASTEXITCODE -ne 0) {
    throw "Failed to create scheduled task: $TaskName"
}

Write-Host "Scheduled task created: $TaskName"
& schtasks.exe /Query /TN $TaskName /V /FO LIST
