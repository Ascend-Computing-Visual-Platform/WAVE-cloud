# 与 .github/workflows/ci.yml 中 frontend / backend-test job 对齐。
# Windows 本地 pre-push hook 使用本脚本；Linux/macOS 使用 ci-integration.sh。
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$CiTmpRoot = if ($env:WAVE_CI_TMP_ROOT) {
    $env:WAVE_CI_TMP_ROOT
} else {
    Join-Path $RepoRoot ".pytest-tmp-codex\ci-temp"
}
New-Item -ItemType Directory -Force -Path $CiTmpRoot | Out-Null
$env:TMPDIR = $CiTmpRoot
$env:TMP = $CiTmpRoot
$env:TEMP = $CiTmpRoot

$env:PIP_INDEX_URL = "https://mirrors.aliyun.com/pypi/simple/"
$env:PIP_TRUSTED_HOST = "mirrors.aliyun.com"
$env:NPM_CONFIG_REGISTRY = "https://registry.npmmirror.com"
$env:NPM_CONFIG_AUDIT = "false"
$env:NPM_CONFIG_DISTURL = "https://npmmirror.com/mirrors/node/"
$env:NPM_CONFIG_ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
$env:NPM_CONFIG_SASS_BINARY_SITE = "https://npmmirror.com/mirrors/node-sass/"

function Test-PythonExecutable([string]$Path) {
    if (-not $Path) { return $false }
    try {
        & $Path --version *> $null
        return $LASTEXITCODE -eq 0
    } catch {
        return $false
    }
}

$PythonCandidates = @(
    $env:WAVE_PYTHON,
    (Join-Path $RepoRoot ".codex-test-venv\Scripts\python.exe"),
    (Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"),
    "python"
)
$PythonExe = $PythonCandidates | Where-Object { Test-PythonExecutable $_ } | Select-Object -First 1
if (-not $PythonExe) {
    throw "No working Python found. Run scripts\ensure-backend-venv.ps1 or set WAVE_PYTHON."
}

Write-Host "✨ [WAVE-CI] 正在使用 Python 解释器: $(& $PythonExe --version)"

Set-Location (Join-Path $RepoRoot "frontend")
npm.cmd ci --ignore-scripts
npm.cmd run test
npm.cmd run build
if (-not (Test-Path (Join-Path $RepoRoot "frontend\dist\index.html"))) {
    throw "frontend build missing dist/index.html"
}

Set-Location $RepoRoot
& $PythonExe -m pip install --index-url $env:PIP_INDEX_URL --trusted-host $env:PIP_TRUSTED_HOST -r requirements-dev.txt -q
Set-Location (Join-Path $RepoRoot "backend")
& $PythonExe -m pytest tests/ -v --tb=short
