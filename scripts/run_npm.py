from __future__ import annotations

import os
import shutil
import subprocess
import sys


def _npm_executable() -> str:
    candidates = ("npm.cmd", "npm") if os.name == "nt" else ("npm",)
    for candidate in candidates:
        path = shutil.which(candidate)
        if path:
            return path
    raise SystemExit("npm executable not found")


def main() -> int:
    npm_path = _npm_executable()
    return subprocess.run([npm_path, *sys.argv[1:]], check=False).returncode


if __name__ == "__main__":
    raise SystemExit(main())
