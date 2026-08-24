param(
  [Parameter(Mandatory = $false)]
  [string]$RepositoryPath = "",

  [Parameter(Mandatory = $false)]
  [string]$Ref = "HEAD"
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($RepositoryPath)) {
  $RepositoryPath = Join-Path $PSScriptRoot "../.."
}

function Fail([string]$Message) {
  Write-Error $Message
  exit 1
}

$repo = (Resolve-Path $RepositoryPath).Path
& git -C $repo rev-parse --verify "$Ref^{commit}" *> $null
if ($LASTEXITCODE -ne 0) {
  Fail "Git ref not found: $Ref"
}

$tracked = @(& git -C $repo ls-tree -r --name-only $Ref)
if ($LASTEXITCODE -ne 0) {
  Fail "Unable to list tracked files for $Ref"
}

# Source submissions must not contain runtime state, credentials, signing material,
# databases, model binaries, or generated training artifacts. Example env files are allowed.
$pathRules = @(
  @{ Name = "environment secret"; Pattern = '(^|/)(\.env|\.env\.(?!example$|[^/]+\.example$)[^/]+)$' },
  @{ Name = "private/signing material"; Pattern = '(?i)\.(p12|p7b|key|pem|jks|keystore|profile|cer)$' },
  @{ Name = "database/runtime state"; Pattern = '(?i)(^|/)(backend/data|data|logs?|\.wave-client)(/|$)|\.(db|sqlite|sqlite3)$' },
  @{ Name = "model/runtime binary"; Pattern = '(?i)\.(pt|pth|onnx|om|engine|tar|tar\.gz)$' },
  @{ Name = "generated dependency/cache"; Pattern = '(?i)(^|/)(node_modules|\.venv|venv|coverage|htmlcov|\.pytest_cache|\.vite)(/|$)' }
)

$pathFindings = New-Object System.Collections.Generic.List[string]
foreach ($path in $tracked) {
  $normalized = $path -replace '\\', '/'
  if (
    $normalized -match '(^|/)\.env\.example$' -or
    $normalized -match '(^|/)\.env\.[^/]+\.example$' -or
    $normalized -match '(^|/)\.env\.development$'
  ) {
    continue
  }
  foreach ($rule in $pathRules) {
    if ($normalized -match $rule.Pattern) {
      $pathFindings.Add("$normalized [$($rule.Name)]")
    }
  }
}

$contentRules = @(
  @{ Name = "private key block"; Pattern = '-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----'; IgnoreCase = $false },
  @{ Name = "OpenAI-style secret"; Pattern = 'sk-[A-Za-z0-9_-]{20,}'; IgnoreCase = $false },
  @{ Name = "GitHub token"; Pattern = 'gh[pousr]_[A-Za-z0-9]{30,}'; IgnoreCase = $false },
  @{ Name = "AWS access key"; Pattern = 'AKIA[0-9A-Z]{16}'; IgnoreCase = $false },
  @{ Name = "Google API key"; Pattern = 'AIza[0-9A-Za-z_-]{30,}'; IgnoreCase = $false },
  @{ Name = "embedded signing password"; Pattern = '(storePassword|keyPassword)[[:space:]]*[:=][[:space:]]*"?[A-Za-z0-9+/=_-]{24,}"?'; IgnoreCase = $true; ConfigOnly = $true },
  @{ Name = "embedded named secret"; Pattern = '(api[_-]?key|client[_-]?secret|access[_-]?key[_-]?secret|jwt[_-]?secret)[[:space:]]*[:=][[:space:]]*"?[A-Za-z0-9+/=_-]{24,}"?'; IgnoreCase = $true; ConfigOnly = $true }
)

$contentFindings = New-Object System.Collections.Generic.List[string]
foreach ($rule in $contentRules) {
  $grepArgs = @('-C', $repo, 'grep', '-I', '-l', '-E')
  if ($rule.IgnoreCase) { $grepArgs += '-i' }
  $grepArgs += @('--', $rule.Pattern, $Ref)
  $matches = @(& git @grepArgs 2>$null)
  if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 1) {
    Fail "git grep failed while checking rule '$($rule.Name)'"
  }
  foreach ($entry in $matches) {
    # git grep with an explicit ref returns REF:path. Keep only the path in reports.
    $path = $entry
    if ($path.StartsWith("$Ref`:", [System.StringComparison]::Ordinal)) {
      $path = $path.Substring($Ref.Length + 1)
    }
    $normalized = $path -replace '\\', '/'
    if ($normalized -match '(^|/)(\.env\.example|\.env\.[^/]+\.example|signing-env\.example\.ps1)$') {
      continue
    }
    if ($rule.ConfigOnly) {
      if ($normalized -match '(^|/)(docs|tests?|backend/tests|frontend/tests)/') { continue }
      if ($normalized -notmatch '(?i)(\.env(\.[^/]*)?$|\.(json|json5|ya?ml|toml|ini|properties|ps1|sh|bat|cmd)$)') { continue }
      if ($normalized -match '(?i)(example|sample|template)') { continue }
    }
    $contentFindings.Add("$normalized [$($rule.Name)]")
  }
}

$allFindings = @($pathFindings + $contentFindings | Sort-Object -Unique)
if ($allFindings.Count -gt 0) {
  Write-Host "RELEASE_SECRET_SCAN=FAIL"
  foreach ($finding in $allFindings) {
    Write-Host " - $finding"
  }
  Write-Host "No secret values are printed; inspect the listed files locally."
  exit 2
}

Write-Host "RELEASE_SECRET_SCAN=PASS"
Write-Host "Repository=$repo"
Write-Host "Ref=$Ref"
Write-Host "TrackedFiles=$($tracked.Count)"
