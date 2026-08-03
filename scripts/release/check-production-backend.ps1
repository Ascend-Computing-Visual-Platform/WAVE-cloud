param(
  [string]$BaseUrl = $env:WAVE_PRODUCTION_BASE_URL,
  [int]$TimeoutSeconds = 15
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($BaseUrl)) { Write-Error 'BLOCKED: WAVE_PRODUCTION_BASE_URL is not configured'; exit 2 }
try { $uri = [System.Uri]::new($BaseUrl.TrimEnd('/')) } catch { Write-Error 'Production base URL is invalid'; exit 2 }
if ($uri.Scheme -ne 'https') { Write-Error 'Production backend must use HTTPS'; exit 2 }
$hostName = $uri.DnsSafeHost.ToLowerInvariant()
if ($hostName -in @('localhost', '127.0.0.1', '::1') -or
  $hostName -match '^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)') {
  Write-Error 'Production backend cannot use localhost or a private address'; exit 2
}

$healthUrl = "$($uri.AbsoluteUri.TrimEnd('/'))/health"
$response = Invoke-WebRequest -Uri $healthUrl -Method Get -TimeoutSec $TimeoutSeconds -UseBasicParsing
if ($response.StatusCode -ne 200) { Write-Error "Health check returned HTTP $($response.StatusCode)"; exit 3 }
$apiUrl = "$($uri.AbsoluteUri.TrimEnd('/'))/api/v1/auth/me"
try {
  Invoke-WebRequest -Uri $apiUrl -Method Get -TimeoutSec $TimeoutSeconds -UseBasicParsing | Out-Null
  Write-Warning 'Unauthenticated /auth/me unexpectedly succeeded; verify authentication middleware.'
} catch {
  if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -notin @(401, 403)) { throw }
}
Write-Host "PRODUCTION_BACKEND_CHECK=PASS"
Write-Host "HOST=$hostName"
Write-Host "HEALTH_STATUS=$($response.StatusCode)"
