# 提交前手动跑完整本地 CI（含 pre-commit + 与 GitHub Actions 一致的测试/构建）。
$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot
python -m pre_commit run --all-files
Set-Location (Join-Path $RepoRoot "frontend")
npm ci
npm run test
npm run build
if (-not (Test-Path (Join-Path $RepoRoot "frontend\dist\index.html"))) {
    throw "frontend build missing dist/index.html"
}
Set-Location $RepoRoot
python -m pip install -r requirements-dev.txt -q
Set-Location (Join-Path $RepoRoot "backend")
python -m pytest tests/ -v --tb=short
