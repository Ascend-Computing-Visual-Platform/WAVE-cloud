param(
  [Parameter(Mandatory = $true)]
  [string]$ArchivePath
)

$ErrorActionPreference = "Stop"

function Fail([string]$Message) {
  Write-Error $Message
  exit 1
}

$resolved = (Resolve-Path $ArchivePath).Path
if (-not $resolved.EndsWith(".zip", [System.StringComparison]::OrdinalIgnoreCase)) {
  Fail "Competition source archive must be a ZIP file"
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($resolved)
$findings = New-Object System.Collections.Generic.List[string]
$fileCount = 0

$pathRules = @(
  @{ Name = "git metadata"; Pattern = '(^|/)\.git(/|$)' },
  @{ Name = "environment secret"; Pattern = '(^|/)(\.env|\.env\.(?!example$|[^/]+\.example$)[^/]+)$' },
  @{ Name = "private/signing material"; Pattern = '(?i)\.(p12|p7b|key|pem|jks|keystore|profile|cer)$' },
  @{ Name = "database/runtime state"; Pattern = '(?i)(^|/)(backend/data|data|logs?|\.wave-client)(/|$)|\.(db|sqlite|sqlite3)$' },
  @{ Name = "model/runtime binary"; Pattern = '(?i)\.(pt|pth|onnx|om|engine|tar|tar\.gz)$' },
  @{ Name = "generated dependency/cache"; Pattern = '(?i)(^|/)(node_modules|\.venv|venv|coverage|htmlcov|\.pytest_cache|\.vite)(/|$)' },
  @{ Name = "unsafe archive path"; Pattern = '(^|/)\.\.(/|$)|^[A-Za-z]:|^/' }
)

$contentRules = @(
  @{ Name = "private key block"; Pattern = '-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----'; IgnoreCase = $false },
  @{ Name = "OpenAI-style secret"; Pattern = 'sk-[A-Za-z0-9_-]{20,}'; IgnoreCase = $false },
  @{ Name = "GitHub token"; Pattern = 'gh[pousr]_[A-Za-z0-9]{30,}'; IgnoreCase = $false },
  @{ Name = "AWS access key"; Pattern = 'AKIA[0-9A-Z]{16}'; IgnoreCase = $false },
  @{ Name = "Google API key"; Pattern = 'AIza[0-9A-Za-z_-]{30,}'; IgnoreCase = $false },
  @{ Name = "embedded signing password"; Pattern = '(storePassword|keyPassword)\s*[:=]\s*"?[A-Za-z0-9+/=_-]{24,}"?'; IgnoreCase = $true; ConfigOnly = $true },
  @{ Name = "embedded named secret"; Pattern = '(api[_-]?key|client[_-]?secret|access[_-]?key[_-]?secret|jwt[_-]?secret)\s*[:=]\s*"?[A-Za-z0-9+/=_-]{24,}"?'; IgnoreCase = $true; ConfigOnly = $true }
)

$textExtensions = @(
  '.md', '.txt', '.py', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.ets',
  '.json', '.json5', '.yaml', '.yml', '.toml', '.ini', '.properties',
  '.ps1', '.sh', '.bat', '.cmd', '.html', '.css', '.xml'
)

try {
  foreach ($entry in $archive.Entries) {
    if ([string]::IsNullOrWhiteSpace($entry.Name)) { continue }
    $fileCount++
    $path = ($entry.FullName -replace '\\', '/').TrimStart('/')
    $relativePath = $path
    $firstSlash = $relativePath.IndexOf('/')
    if ($firstSlash -ge 0) {
      $relativePath = $relativePath.Substring($firstSlash + 1)
    }

    $isAllowedExampleEnv = (
      $relativePath -match '(^|/)\.env\.example$' -or
      $relativePath -match '(^|/)\.env\.[^/]+\.example$' -or
      $relativePath -match '(^|/)\.env\.development$'
    )

    foreach ($rule in $pathRules) {
      if ($rule.Name -eq 'environment secret' -and $isAllowedExampleEnv) { continue }
      if ($relativePath -match $rule.Pattern) {
        $findings.Add("$relativePath [$($rule.Name)]")
      }
    }

    $extension = [System.IO.Path]::GetExtension($relativePath).ToLowerInvariant()
    if ($entry.Length -le 0 -or $entry.Length -gt 5MB -or $extension -notin $textExtensions) {
      continue
    }

    $stream = $entry.Open()
    try {
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8, $true)
      try { $text = $reader.ReadToEnd() } finally { $reader.Dispose() }
    } finally {
      $stream.Dispose()
    }

    foreach ($rule in $contentRules) {
      if ($relativePath -match '(^|/)(\.env\.example|\.env\.[^/]+\.example|signing-env\.example\.ps1)$') {
        continue
      }
      if ($rule.ConfigOnly) {
        if ($relativePath -match '(^|/)(docs|tests?|backend/tests|frontend/tests)/') { continue }
        if ($relativePath -notmatch '(?i)(\.env(\.[^/]*)?$|\.(json|json5|ya?ml|toml|ini|properties|ps1|sh|bat|cmd)$)') { continue }
        if ($relativePath -match '(?i)(example|sample|template)') { continue }
      }
      $options = if ($rule.IgnoreCase) { [System.Text.RegularExpressions.RegexOptions]::IgnoreCase } else { [System.Text.RegularExpressions.RegexOptions]::None }
      if ([regex]::IsMatch($text, $rule.Pattern, $options)) {
        $findings.Add("$relativePath [$($rule.Name)]")
      }
    }
  }
} finally {
  $archive.Dispose()
}

if ($fileCount -lt 1) {
  Fail "Competition source archive is empty"
}

$unique = @($findings | Sort-Object -Unique)
if ($unique.Count -gt 0) {
  Write-Host "COMPETITION_ARCHIVE_VERIFY=FAIL"
  foreach ($finding in $unique) {
    Write-Host " - $finding"
  }
  Write-Host "No secret values are printed; inspect the listed archive entries locally."
  exit 2
}

Write-Host "COMPETITION_ARCHIVE_VERIFY=PASS"
Write-Host "Archive=$resolved"
Write-Host "Files=$fileCount"
