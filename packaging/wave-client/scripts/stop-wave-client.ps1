$ErrorActionPreference = "Stop"
$ClientRoot = Split-Path -Parent $PSScriptRoot
$ComposeFile = Join-Path $ClientRoot "docker-compose.client.yml"
$EnvFile = Join-Path $ClientRoot ".env"
$PidFile = Join-Path $ClientRoot ".wave-client\training-agent.pid"

if (Test-Path -LiteralPath $PidFile) {
    $agentPid = [int](Get-Content -LiteralPath $PidFile -Raw)
    $process = Get-Process -Id $agentPid -ErrorAction SilentlyContinue
    if ($process) {
        Stop-Process -Id $agentPid
        Wait-Process -Id $agentPid -Timeout 15 -ErrorAction SilentlyContinue
        Write-Host "已停止本机 Training Agent（PID $agentPid）。" -ForegroundColor Green
    }
    Remove-Item -LiteralPath $PidFile -Force
}

Push-Location $ClientRoot
try {
    docker compose -f $ComposeFile --env-file $EnvFile stop
    if ($LASTEXITCODE -ne 0) {
        throw "WAVE-client 容器停止失败"
    }
}
finally {
    Pop-Location
}
Write-Host "WAVE-client 已停止；本地数据和模型均已保留。" -ForegroundColor Green
