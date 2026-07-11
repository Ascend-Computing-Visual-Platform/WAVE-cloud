from __future__ import annotations

import os
import shutil
import subprocess
import sys


def _npm_executable() -> str:
    candidates = ("npm.cmd", "npm") if os.name == "nt" else ("npm", "npm.cmd")
    for candidate in candidates:
        path = shutil.which(candidate)
        if path:
            return path
    raise SystemExit("npm executable not found")


def main() -> int:
    return subprocess.call([_npm_executable(), *sys.argv[1:]])


if __name__ == "__main__":
    raise SystemExit(main())
