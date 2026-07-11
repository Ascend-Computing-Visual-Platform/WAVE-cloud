[CmdletBinding()]
param(
    [string]$TaskName = "WAVE 4-Day Progress Report"
)

$ErrorActionPreference = "Stop"

& schtasks.exe /Query /TN $TaskName /V /FO LIST
if ($LASTEXITCODE -ne 0) {
    throw "Scheduled task not found: $TaskName"
}
