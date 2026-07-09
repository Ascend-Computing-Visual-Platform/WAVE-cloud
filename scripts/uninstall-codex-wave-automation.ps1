[CmdletBinding()]
param(
    [string]$AutomationId = "wave-4day-progress-report",
    [string]$CodexDb = "C:\Users\ASUS\.codex\sqlite\codex-dev.db"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $CodexDb)) {
    throw "Codex automation DB not found: $CodexDb"
}

$sqlite = (Get-Command sqlite3 -ErrorAction Stop).Source
& $sqlite $CodexDb "delete from automations where id = '$AutomationId';"
if ($LASTEXITCODE -ne 0) {
    throw "Failed to delete automation: $AutomationId"
}

Write-Host "Codex automation deleted if it existed: $AutomationId"
