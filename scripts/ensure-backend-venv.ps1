# 在 Windows 上创建 backend/.venv（供 pre-commit 的 bash/WSL 通过 Scripts/python.exe 调用）。
$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$VenvPy = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPy)) {
    python -m venv (Join-Path $RepoRoot "backend\.venv")
}
& $VenvPy -m pip install -r (Join-Path $RepoRoot "requirements-dev.txt")
Write-Host "OK: $VenvPy"
