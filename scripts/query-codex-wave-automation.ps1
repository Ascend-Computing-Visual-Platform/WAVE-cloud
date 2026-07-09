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
& $sqlite -header -column $CodexDb "select id, name, status, datetime(next_run_at / 1000, 'unixepoch', 'localtime') as next_run_local, cwds, rrule, length(prompt) as prompt_chars from automations where id = '$AutomationId';"
if ($LASTEXITCODE -ne 0) {
    throw "Failed to query automation: $AutomationId"
}
