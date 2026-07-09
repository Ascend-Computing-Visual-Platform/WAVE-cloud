[CmdletBinding()]
param(
    [string]$TaskName = "WAVE 4-Day Progress Report"
)

$ErrorActionPreference = "Stop"

& schtasks.exe /Query /TN $TaskName | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Scheduled task not found: $TaskName"
    exit 0
}

& schtasks.exe /Delete /TN $TaskName /F
if ($LASTEXITCODE -ne 0) {
    throw "Failed to delete scheduled task: $TaskName"
}

Write-Host "Scheduled task deleted: $TaskName"
