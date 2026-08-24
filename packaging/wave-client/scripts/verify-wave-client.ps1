$ErrorActionPreference = "Stop"
$ClientRoot = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $ClientRoot ".wave-client\training-agent.pid"

function Get-HttpStatus([string]$Uri) {
    try {
        return (Invoke-WebRequest -UseBasicParsing -Uri $Uri -TimeoutSec 10).StatusCode
    }
    catch {
        if ($_.Exception.Response) {
            return [int]$_.Exception.Response.StatusCode
        }
        throw
    }
}

$health = Invoke-RestMethod -Uri "http://127.0.0.1:5273/health" -TimeoutSec 10
if (-not $health.ok -or $health.edition -ne "client" -or -not $health.local_only) {
    throw "API 未运行在 WAVE-client 本地专用模式"
}
if ($health.checks.database -ne "ok" -or $health.checks.obs.configured) {
    throw "本地数据库或 OBS 边界检查失败"
}
if ((Get-HttpStatus "http://127.0.0.1:5273") -ne 200) {
    throw "前端未就绪"
}

$blocked = @(
    "http://127.0.0.1:5273/api/compute/skus",
    "http://127.0.0.1:5273/api/deploy/cloud/status",
    "http://127.0.0.1:5273/api/auth/github/authorize",
    "http://127.0.0.1:5273/api/workflows/chat"
)
foreach ($uri in $blocked) {
    if ((Get-HttpStatus $uri) -ne 403) {
        throw "云端/远程入口未被拦截：$uri"
    }
}

$network = docker network inspect wave-client-local | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $network[0].Internal) {
    throw "Docker 网络未设置为 internal"
}
$apiNetworks = docker inspect wave-client-api-1 --format "{{json .NetworkSettings.Networks}}" |
    ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $apiNetworks.PSObject.Properties.Name.Count -ne 1 -or
    -not $apiNetworks.'wave-client-local') {
    throw "数据 API 连接了非隔离网络"
}
if (-not (Test-Path -LiteralPath $PidFile)) {
    throw "Training Agent PID 文件不存在"
}
$agentPid = [int](Get-Content -LiteralPath $PidFile -Raw)
if (-not (Get-Process -Id $agentPid -ErrorAction SilentlyContinue)) {
    throw "Training Agent 未运行"
}

Write-Host "WAVE-client 自检通过：" -ForegroundColor Green
Write-Host "  WEB：仅 127.0.0.1；API：仅 Docker internal 网络" -ForegroundColor Green
Write-Host "  Edition：client / local_only=true" -ForegroundColor Green
Write-Host "  数据库：本地 SQLite" -ForegroundColor Green
Write-Host "  OBS/云算力/远程部署/OAuth：已禁用" -ForegroundColor Green
Write-Host "  数据 API 外网：internal 网络已隔离" -ForegroundColor Green
Write-Host "  Training Agent：本机进程 PID $agentPid" -ForegroundColor Green
