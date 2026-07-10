from __future__ import annotations

import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PYTEST_BASE_TEMP = ROOT / "backend" / ".pytest-tmp-codex" / "ci-integration"


def _backend_python() -> str:
    candidates = (
        ROOT / "backend" / ".venv" / "Scripts" / "python.exe",
        ROOT / "backend" / ".venv" / "bin" / "python",
        ROOT / "backend" / ".venv" / "Scripts" / "python",
    )
    for candidate in candidates:
        if candidate.exists():
            return str(candidate)
    return sys.executable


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
