# 提交前手动跑完整本地 CI（pre-commit lint + 与 GitHub Actions 一致的 test/build/pytest）。
# 日常 git push 也可依赖：pre-commit install --hook-type pre-push
$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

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

& $PythonExe -m pip install --index-url $env:PIP_INDEX_URL --trusted-host $env:PIP_TRUSTED_HOST pre-commit
& $PythonExe -m pre_commit run --all-files

Set-Location (Join-Path $RepoRoot "frontend")
& $PythonExe (Join-Path $RepoRoot "scripts\run_npm.py") ci --ignore-scripts
& $PythonExe (Join-Path $RepoRoot "scripts\run_npm.py") run test
& $PythonExe (Join-Path $RepoRoot "scripts\run_npm.py") run build
if (-not (Test-Path (Join-Path $RepoRoot "frontend\dist\index.html"))) {
    throw "frontend build missing dist/index.html"
}

Set-Location $RepoRoot
& $PythonExe -m pip install --index-url $env:PIP_INDEX_URL --trusted-host $env:PIP_TRUSTED_HOST -r requirements-dev.txt -q
Set-Location (Join-Path $RepoRoot "backend")
& $PythonExe -m pytest tests/ -v --tb=short
