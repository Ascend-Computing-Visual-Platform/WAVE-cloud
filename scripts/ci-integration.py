"""Cross-platform launcher for the local CI parity check."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


def main() -> int:
    repo_root = Path(__file__).resolve().parents[1]
    if os.name == "nt":
        command = [
            "powershell.exe",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(repo_root / "scripts" / "ci-integration.ps1"),
        ]
    else:
        command = ["bash", str(repo_root / "scripts" / "ci-integration.sh")]
    return subprocess.call(command, cwd=repo_root)


if __name__ == "__main__":
    sys.exit(main())
