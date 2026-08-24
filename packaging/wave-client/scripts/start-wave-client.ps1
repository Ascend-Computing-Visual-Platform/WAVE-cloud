param(
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$ClientRoot = Split-Path -Parent $PSScriptRoot
$RepoRoot = (Resolve-Path (Join-Path $ClientRoot "..\..")).Path
$ComposeFile = Join-Path $ClientRoot "docker-compose.client.yml"
$EnvFile = Join-Path $ClientRoot ".env"
$EnvTemplate = Join-Path $ClientRoot ".env.client.example"
$ReleaseTar = Join-Path $ClientRoot "release\wave-client-images.tar"
$ChecksumFile = "$ReleaseTar.sha256"
$RuntimeDir = Join-Path $ClientRoot ".wave-client"
$PidFile = Join-Path $RuntimeDir "training-agent.pid"
$AgentOut = Join-Path $RuntimeDir "training-agent.out.log"
$AgentErr = Join-Path $RuntimeDir "training-agent.err.log"

function New-RandomSecret {
    $bytes = New-Object byte[] 32
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $generator.GetBytes($bytes)
    }
    finally {
        $generator.Dispose()
    }
    return ([BitConverter]::ToString($bytes)).Replace("-", "").ToLowerInvariant()
}

function Get-EnvValue([string]$Name) {
    $line = Get-Content -LiteralPath $EnvFile |
        Where-Object { $_ -match ("^{0}=(.*)$" -f [Regex]::Escape($Name)) } |
        Select-Object -Last 1
    if (-not $line) {
        return $null
    }
    return $line.Substring($line.IndexOf("=") + 1).Trim()
}

function Test-LocalImage([string]$Name) {
    docker image inspect $Name *> $null
    return $LASTEXITCODE -eq 0
}

function Initialize-ClientEnv {
    if (Test-Path -LiteralPath $EnvFile) {
        return
    }
    if (-not (Test-Path -LiteralPath $EnvTemplate)) {
        throw "缺少环境模板：$EnvTemplate"
    }
    $content = Get-Content -LiteralPath $EnvTemplate -Raw
    $content = $content.Replace("__GENERATE_JWT_SECRET__", (New-RandomSecret))
    $content = $content.Replace("__GENERATE_AGENT_SECRET__", (New-RandomSecret))
    $encoding = New-Object Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($EnvFile, $content, $encoding)
    Write-Host "已生成仅本机使用的 .env 密钥。" -ForegroundColor Green
}

function Import-OfflineImages {
    if ((Test-LocalImage "wave-client-api:latest") -and
        (Test-LocalImage "wave-client-web:latest")) {
        return
    }
    if (-not (Test-Path -LiteralPath $ReleaseTar)) {
        throw "本机没有 WAVE-client 镜像，且缺少离线包：$ReleaseTar"
    }
    if (Test-Path -LiteralPath $ChecksumFile) {
        $expected = (Get-Content -LiteralPath $ChecksumFile -Raw).Trim().Split()[0]
        $actual = (Get-FileHash -LiteralPath $ReleaseTar -Algorithm SHA256).Hash
        if ($expected -and $expected -ne $actual) {
            throw "离线镜像包 SHA-256 校验失败"
        }
    }
    Write-Host "正在载入离线镜像包……" -ForegroundColor Cyan
    docker load --input $ReleaseTar
    if ($LASTEXITCODE -ne 0) {
        throw "Docker 离线镜像载入失败"
    }
}

function Find-TrainingPython {
    $candidates = @(
        (Join-Path $ClientRoot ".venv-training\Scripts\python.exe"),
        "D:\Anaconda3\envs\yolo26\python.exe"
    )
    $systemPython = Get-Command python -ErrorAction SilentlyContinue
    if ($systemPython) {
        $candidates += $systemPython.Source
    }
    foreach ($candidate in $candidates | Select-Object -Unique) {
        if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
            continue
        }
        & $candidate -c "import torch, ultralytics, onnx" 2> $null
        if ($LASTEXITCODE -eq 0) {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }
    throw "未找到包含 torch、ultralytics、onnx 的本机训练 Python。"
}

function Start-LocalTrainingAgent {
    if (Test-Path -LiteralPath $PidFile) {
        $existingPid = [int](Get-Content -LiteralPath $PidFile -Raw)
        if (Get-Process -Id $existingPid -ErrorAction SilentlyContinue) {
            Write-Host "本机 Training Agent 已在运行（PID $existingPid）。" -ForegroundColor Green
            return
        }
    }
    $trainingPython = Find-TrainingPython
    $device = (& $trainingPython -c "import torch; print('0' if torch.cuda.is_available() else 'cpu')" |
        Select-Object -Last 1).Trim()
    if (-not $device) {
        $device = "cpu"
    }
    $agentScript = Join-Path $RepoRoot "backend\scripts\run_client_training_agent.py"
    $agentSecret = Get-EnvValue "JOB_AGENT_SECRET"
    if (-not $agentSecret) {
        throw "JOB_AGENT_SECRET 未配置"
    }
    New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $RuntimeDir "yolo-config") -Force | Out-Null

    $arguments = (
        '"{0}" --api-base http://127.0.0.1:5273 --poll-seconds 2 --runner-id wave-client-local --training-python "{1}" --device "{2}"' -f
        $agentScript, $trainingPython, $device
    )
    $env:JOB_AGENT_SECRET = $agentSecret
    $env:HF_HUB_OFFLINE = "1"
    $env:TRANSFORMERS_OFFLINE = "1"
    $env:WANDB_DISABLED = "true"
    $env:ULTRALYTICS_OFFLINE = "true"
    $env:YOLO_CONFIG_DIR = Join-Path $RuntimeDir "yolo-config"
    $process = Start-Process `
        -FilePath $trainingPython `
        -ArgumentList $arguments `
        -WorkingDirectory $RepoRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $AgentOut `
        -RedirectStandardError $AgentErr `
        -PassThru
    if (-not $process) {
        throw "Training Agent 启动失败"
    }
    Start-Sleep -Seconds 2
    $process.Refresh()
    if ($process.HasExited) {
        $agentError = Get-Content -LiteralPath $AgentErr -Raw -ErrorAction SilentlyContinue
        throw "Training Agent 启动后退出：$agentError"
    }
    [IO.File]::WriteAllText($PidFile, [string]$process.Id)
    Write-Host "本机 Training Agent 已启动：device=$device，PID=$($process.Id)。" -ForegroundColor Green
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "未找到 Docker，请先启动 Docker Desktop。"
}
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Docker Desktop 尚未就绪。"
}

New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
Initialize-ClientEnv
Import-OfflineImages

Push-Location $ClientRoot
try {
    docker compose -f $ComposeFile --env-file $EnvFile up -d --no-build
    if ($LASTEXITCODE -ne 0) {
        throw "WAVE-client 容器启动失败"
    }
}
finally {
    Pop-Location
}

$health = $null
for ($attempt = 0; $attempt -lt 40; $attempt++) {
    try {
        $health = Invoke-RestMethod -Uri "http://127.0.0.1:5273/health" -TimeoutSec 3
        if ($health.ok -and $health.edition -eq "client" -and $health.local_only) {
            break
        }
    }
    catch {
        Start-Sleep -Seconds 2
    }
}
if (-not $health -or -not $health.ok -or $health.edition -ne "client" -or
    -not $health.local_only) {
    throw "WAVE-client 健康检查未通过"
}

Start-LocalTrainingAgent
Write-Host "WAVE-client 已就绪：http://127.0.0.1:5273" -ForegroundColor Green
Write-Host "数据 API 位于 internal 网络，唯一网页入口仅绑定 127.0.0.1。" -ForegroundColor Cyan
if (-not $NoBrowser) {
    Start-Process "http://127.0.0.1:5273"
}
