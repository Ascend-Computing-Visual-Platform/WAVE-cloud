# 在 Windows 上创建 backend/.venv（供 pre-commit 的 bash/WSL 通过 Scripts/python.exe 调用）。
$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$VenvRoot = Join-Path $RepoRoot "backend\.venv"
$VenvPy = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"

function Test-PythonExecutable([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    try {
        & $Path --version *> $null
        return $LASTEXITCODE -eq 0
    } catch {
        return $false
    }
}

if (-not (Test-PythonExecutable $VenvPy)) {
    if (Test-Path -LiteralPath $VenvRoot) {
        $ResolvedVenv = (Resolve-Path -LiteralPath $VenvRoot).Path
        $ExpectedVenv = [System.IO.Path]::GetFullPath($VenvRoot)
        if ($ResolvedVenv -ne $ExpectedVenv) {
            throw "Refusing to remove unexpected venv path: $ResolvedVenv"
        }
        Remove-Item -LiteralPath $ResolvedVenv -Recurse -Force
    }

    $BootstrapCandidates = @(
        (Join-Path $RepoRoot ".codex-test-venv\Scripts\python.exe"),
        (Join-Path $RepoRoot ".venv\Scripts\python.exe")
    )
    $BootstrapPython = $BootstrapCandidates | Where-Object { Test-PythonExecutable $_ } | Select-Object -First 1
    if (-not $BootstrapPython) {
        $PythonCommand = Get-Command python -ErrorAction SilentlyContinue
        if ($PythonCommand) { $BootstrapPython = $PythonCommand.Source }
    }
    if (-not $BootstrapPython) {
        $PyCommand = Get-Command py -ErrorAction SilentlyContinue
        if ($PyCommand) {
            & $PyCommand.Source -3 -m venv $VenvRoot
        } else {
            throw "No working Python found. Install Python 3.12 or set up .codex-test-venv first."
        }
    } else {
        & $BootstrapPython -m venv $VenvRoot
    }
}

if (-not (Test-PythonExecutable $VenvPy)) {
    throw "Failed to create a working backend virtual environment: $VenvPy"
}
& $VenvPy -m pip install -r (Join-Path $RepoRoot "requirements-dev.txt")
Write-Host "OK: $VenvPy"
