"""Allowlisted Copilot script runner."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import yaml

_BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent.parent
_SCRIPTS_DIR = _BACKEND_ROOT / "scripts" / "copilot"
_MANIFEST = _SCRIPTS_DIR / "manifest.yaml"


def _load_manifest() -> dict[str, Any]:
    if not _MANIFEST.is_file():
        return {"scripts": []}
    with _MANIFEST.open(encoding="utf-8") as f:
        return yaml.safe_load(f) or {"scripts": []}


def list_script_names() -> list[str]:
    data = _load_manifest()
    return [s["name"] for s in data.get("scripts", []) if s.get("name")]


def run_script(name: str, args: dict[str, Any] | None = None) -> dict[str, Any]:
    data = _load_manifest()
    entry = next((s for s in data.get("scripts", []) if s.get("name") == name), None)
    if not entry:
        raise ValueError(f"脚本未在白名单: {name}")

    rel = entry.get("path", f"{name}.py")
    script_path = (_SCRIPTS_DIR / rel).resolve()
    if not script_path.is_file() or _SCRIPTS_DIR not in script_path.parents:
        raise ValueError(f"脚本路径无效: {rel}")

    args = args or {}
    cmd = [sys.executable, str(script_path)]
    if name == "echo_plan":
        cmd.extend(["--message", str(args.get("message", ""))])
        cmd.extend(["--config-json", json.dumps(args.get("config", {}))])
    else:
        for k, v in args.items():
            cmd.extend([f"--{k}", str(v)])

    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=30,
        cwd=str(_SCRIPTS_DIR),
    )
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr or proc.stdout or "script failed")
    try:
        return json.loads(proc.stdout.strip())
    except json.JSONDecodeError:
        return {"stdout": proc.stdout.strip()}
