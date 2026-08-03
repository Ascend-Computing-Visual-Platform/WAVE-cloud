from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PYTEST_BASE_TEMP = ROOT / "backend" / ".pytest-tmp-codex" / "ci-integration"


def _python_works(candidate: Path) -> bool:
    if not candidate.is_file():
        return False
    try:
        subprocess.run(
            [str(candidate), "--version"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return True


def _backend_python() -> str:
    configured = os.environ.get("WAVE_PYTHON")
    candidates = [
        Path(configured) if configured else None,
        ROOT / ".codex-test-venv" / "Scripts" / "python.exe",
        ROOT / ".codex-test-venv" / "bin" / "python",
        ROOT / "backend" / ".venv" / "Scripts" / "python.exe",
        ROOT / "backend" / ".venv" / "bin" / "python",
        ROOT / "backend" / ".venv" / "Scripts" / "python",
        Path(sys.executable),
    ]
    for candidate in candidates:
        if candidate is not None and _python_works(candidate):
            return str(candidate)
    raise SystemExit(
        "No working Python interpreter found. Run scripts/ensure-backend-venv.ps1 "
        "or set WAVE_PYTHON to a valid executable."
    )


def _run(args: list[str], cwd: Path | None = None) -> None:
    subprocess.check_call(args, cwd=str(cwd or ROOT))


def main() -> int:
    python_exe = _backend_python()
    run_npm = str(ROOT / "scripts" / "run_npm.py")

    print(f"[WAVE-CI] using Python: {python_exe}", flush=True)

    frontend = ROOT / "frontend"
    _run([python_exe, run_npm, "ci", "--ignore-scripts"], cwd=frontend)
    _run([python_exe, run_npm, "run", "test"], cwd=frontend)
    _run([python_exe, run_npm, "run", "build"], cwd=frontend)

    dist_index = frontend / "dist" / "index.html"
    if not dist_index.exists():
        raise SystemExit("frontend build missing dist/index.html")

    _run([python_exe, "-m", "pip", "install", "-r", "requirements-dev.txt", "-q"])
    PYTEST_BASE_TEMP.parent.mkdir(parents=True, exist_ok=True)
    _run(
        [
            python_exe,
            "-m",
            "pytest",
            "tests/",
            "-v",
            "--tb=short",
            f"--basetemp={PYTEST_BASE_TEMP}",
        ],
        cwd=ROOT / "backend",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
