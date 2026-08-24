param(
  [Parameter(Mandatory = $false)]
  [string]$RepositoryPath = "",

  [Parameter(Mandatory = $false)]
  [string]$Ref = "HEAD",

  [Parameter(Mandatory = $false)]
  [string]$OutputDirectory = "",

  [Parameter(Mandatory = $false)]
  [string]$ArchiveName = "",

  [switch]$SkipSecretScan
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($RepositoryPath)) {
  $RepositoryPath = Join-Path $PSScriptRoot "../.."
}
if ([string]::IsNullOrWhiteSpace($OutputDirectory)) {
  $OutputDirectory = Join-Path (Resolve-Path $RepositoryPath) "release/competition"
}

function Fail([string]$Message) {
  Write-Error $Message
  exit 1
}

$repo = (Resolve-Path $RepositoryPath).Path
$repoName = Split-Path $repo -Leaf

& git -C $repo rev-parse --verify "$Ref^{commit}" *> $null
if ($LASTEXITCODE -ne 0) {
  Fail "Git ref not found: $Ref"
}

$commit = (& git -C $repo rev-parse $Ref).Trim()
if ([string]::IsNullOrWhiteSpace($ArchiveName)) {
  $ArchiveName = "$repoName-$($commit.Substring(0, 8))-source.zip"
}
if (-not $ArchiveName.EndsWith(".zip", [System.StringComparison]::OrdinalIgnoreCase)) {
  $ArchiveName += ".zip"
}

if (-not $SkipSecretScan) {
  $scanner = Join-Path $PSScriptRoot "scan-release-secrets.ps1"
  if (-not (Test-Path $scanner)) {
    Fail "Secret scanner not found: $scanner"
  }
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $scanner -RepositoryPath $repo -Ref $Ref
  if ($LASTEXITCODE -ne 0) {
    Fail "Secret scan failed; source archive was not created."
  }
}

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$output = Join-Path $OutputDirectory $ArchiveName
if (Test-Path $output) {
  Remove-Item -Force $output
}

# git archive exports only files tracked by the selected commit and never includes .git.
& git -C $repo archive --format=zip --output=$output --prefix="$repoName/" $Ref
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $output)) {
  Fail "git archive failed"
}

$archiveVerifier = Join-Path $PSScriptRoot "verify-competition-archive.ps1"
if (-not (Test-Path $archiveVerifier)) {
  Fail "Archive verifier not found: $archiveVerifier"
}
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $archiveVerifier -ArchivePath $output
if ($LASTEXITCODE -ne 0) {
  Remove-Item -Force $output -ErrorAction SilentlyContinue
  Fail "Competition archive verification failed; unsafe ZIP was removed."
}

$hash = (Get-FileHash -Algorithm SHA256 -Path $output).Hash
$size = (Get-Item $output).Length

Write-Host "COMPETITION_SOURCE_EXPORT=PASS"
Write-Host "Repository=$repo"
Write-Host "Ref=$Ref"
Write-Host "Commit=$commit"
Write-Host "Archive=$output"
Write-Host "SHA256=$hash"
Write-Host "SizeBytes=$size"
Write-Host "Note=Archive contains tracked source only; .git is not included."
