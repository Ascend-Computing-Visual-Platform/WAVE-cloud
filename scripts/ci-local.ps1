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

python -m pip install --index-url $env:PIP_INDEX_URL --trusted-host $env:PIP_TRUSTED_HOST pre-commit
python -m pre_commit run --all-files

Set-Location (Join-Path $RepoRoot "frontend")
python (Join-Path $RepoRoot "scripts\run_npm.py") ci --ignore-scripts
python (Join-Path $RepoRoot "scripts\run_npm.py") run test
python (Join-Path $RepoRoot "scripts\run_npm.py") run build
if (-not (Test-Path (Join-Path $RepoRoot "frontend\dist\index.html"))) {
    throw "frontend build missing dist/index.html"
}

Set-Location $RepoRoot
python -m pip install --index-url $env:PIP_INDEX_URL --trusted-host $env:PIP_TRUSTED_HOST -r requirements-dev.txt -q
Set-Location (Join-Path $RepoRoot "backend")
python -m pytest tests/ -v --tb=short
