#!/usr/bin/env python3
"""Fail if any tracked markdown file links to a repo-relative path that does not exist.

Offline by design: only `[text](relative/path)` targets are resolved on disk.
External http(s) links, in-page anchors and mailto: are ignored, so this job
does not depend on the network or on the availability of third-party sites.

Usage: python3 scripts/check_md_links.py [--quiet]
Exit code 1 (with a list) when at least one link is broken.
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

LINK = re.compile(r"\]\(([^)\s]+)\)")
SKIP_PREFIXES = ("http://", "https://", "mailto:", "#", "tel:")


def repo_root() -> Path:
    out = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True, check=True
    )
    return Path(out.stdout.strip())


def tracked_markdown(root: Path) -> list[str]:
    out = subprocess.run(
        ["git", "ls-files", "*.md", "*.markdown"], cwd=root, capture_output=True, text=True, check=True
    )
    return [line for line in out.stdout.splitlines() if line.strip()]


def main() -> int:
    quiet = "--quiet" in sys.argv
    root = repo_root()
    broken: list[tuple[str, str]] = []
    checked = 0

    for rel in tracked_markdown(root):
        path = root / rel
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as exc:  # pragma: no cover
            print(f"warning: cannot read {rel}: {exc}", file=sys.stderr)
            continue
        for match in LINK.finditer(text):
            target = match.group(1)
            if target.startswith(SKIP_PREFIXES):
                continue
            candidate = target.split("#", 1)[0]
            if not candidate:
                continue
            checked += 1
            if not (path.parent / candidate).resolve().exists():
                broken.append((rel, target))

    if broken:
        print(f"broken relative links: {len(broken)} (checked {checked})")
        for rel, target in broken:
            print(f"  {rel} -> {target}")
        return 1
    if not quiet:
        print(f"ok: {checked} relative links resolve across {len(tracked_markdown(root))} markdown files")
    return 0


if __name__ == "__main__":
    sys.exit(main())
