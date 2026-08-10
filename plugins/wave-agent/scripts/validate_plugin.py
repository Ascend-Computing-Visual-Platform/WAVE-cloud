"""Validate the local WAVE Agent plugin without contacting a marketplace."""

from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

import yaml


PLUGIN_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = PLUGIN_ROOT.parents[1]
EMBEDDED_SKILLS_ROOT = (
    REPO_ROOT / "backend" / "app" / "plugins" / "wave-agent" / "skills"
)
EXPECTED_SKILLS = {
    "wave-build-workflow",
    "wave-project-overview",
    "wave-dataset-audit",
    "wave-train-yolo",
    "wave-monitor-training",
    "wave-publish-onnx",
}


def _load_json(path: Path) -> dict:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"{path} must contain a JSON object")
    return value


def _frontmatter(path: Path) -> dict:
    raw = path.read_text(encoding="utf-8").splitlines()
    if not raw or raw[0].strip() != "---":
        raise ValueError(f"{path} is missing YAML frontmatter")
    try:
        end = raw.index("---", 1)
    except ValueError as exc:
        raise ValueError(f"{path} has unclosed YAML frontmatter") from exc
    value = yaml.safe_load("\n".join(raw[1:end]))
    if not isinstance(value, dict):
        raise ValueError(f"{path} frontmatter must be an object")
    return value


def _skill_files(root: Path) -> dict[str, bytes]:
    if not root.is_dir():
        raise ValueError(f"WAVE Skills directory does not exist: {root}")
    return {
        path.relative_to(root).as_posix(): path.read_bytes()
        for path in sorted(root.rglob("*"))
        if path.is_file()
    }


def validate() -> None:
    codex = _load_json(PLUGIN_ROOT / ".codex-plugin" / "plugin.json")
    claude = _load_json(PLUGIN_ROOT / ".claude-plugin" / "plugin.json")
    claude_mcp = _load_json(PLUGIN_ROOT / ".claude-plugin" / "mcp.json")
    mcp = _load_json(PLUGIN_ROOT / ".mcp.json")
    marketplace = _load_json(REPO_ROOT / ".agents" / "plugins" / "marketplace.json")

    required = {
        "name",
        "version",
        "description",
        "author",
        "repository",
        "license",
        "keywords",
        "skills",
        "mcpServers",
        "interface",
    }
    missing = required.difference(codex)
    if missing:
        raise ValueError(f"Codex manifest missing: {', '.join(sorted(missing))}")
    if codex["skills"] != "./skills/" or claude.get("skills") != "./skills/":
        raise ValueError("All plugin manifests must use the same ./skills/ source")
    if codex["mcpServers"] != "./.mcp.json":
        raise ValueError("Codex manifest must point to the official ./.mcp.json")
    if claude.get("mcpServers") != "./.claude-plugin/mcp.json":
        raise ValueError("Claude manifest must point to its client-specific MCP file")
    icon_path = (PLUGIN_ROOT / str(codex["interface"]["composerIcon"])).resolve()
    if not icon_path.is_file():
        raise ValueError("Codex composer icon does not exist")
    if icon_path.suffix.casefold() != ".png":
        raise ValueError("Codex composer icon must use the WAVE-app PNG asset")
    header = icon_path.read_bytes()[:24]
    if len(header) != 24 or header[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Codex composer icon is not a valid PNG")
    width, height = struct.unpack(">II", header[16:24])
    if width < 48 or height < 48:
        raise ValueError("Codex composer icon must be at least 48x48")

    if set(mcp) != {"wave"}:
        raise ValueError("Codex MCP config must be a direct one-server map")
    wave_server = mcp["wave"]
    if wave_server != {
        "url": "http://localhost:5000/api/v1/mcp/",
        "bearer_token_env_var": "WAVE_AGENT_TOKEN",
        "required": True,
    }:
        raise ValueError("Codex MCP config is not the supported Streamable HTTP format")
    serialized_mcp = json.dumps(mcp)
    if "Authorization" in serialized_mcp or "Bearer " in serialized_mcp:
        raise ValueError("Codex MCP config must not contain inline authorization")
    if set(claude_mcp.get("mcpServers", {})) != {"wave"}:
        raise ValueError("Claude MCP config must expose exactly one WAVE server")

    skill_names: set[str] = set()
    for skill_file in sorted((PLUGIN_ROOT / "skills").glob("*/SKILL.md")):
        metadata = _frontmatter(skill_file)
        name = metadata.get("name")
        description = metadata.get("description")
        if name != skill_file.parent.name:
            raise ValueError(f"Skill name/path mismatch: {skill_file}")
        if not isinstance(description, str) or not description.strip():
            raise ValueError(f"Skill description is empty: {skill_file}")
        skill_names.add(str(name))
    if skill_names != EXPECTED_SKILLS:
        raise ValueError(f"Unexpected Skill set: {sorted(skill_names)}")
    plugin_skills = _skill_files(PLUGIN_ROOT / "skills")
    embedded_skills = _skill_files(EMBEDDED_SKILLS_ROOT)
    if plugin_skills.keys() != embedded_skills.keys():
        missing = sorted(plugin_skills.keys() - embedded_skills.keys())
        extra = sorted(embedded_skills.keys() - plugin_skills.keys())
        raise ValueError(
            f"Embedded Skill file set drifted: missing={missing}, extra={extra}"
        )
    changed = [
        name for name in plugin_skills if plugin_skills[name] != embedded_skills[name]
    ]
    if changed:
        raise ValueError(f"Embedded Skill content drifted: {changed}")

    plugins = marketplace.get("plugins")
    if not isinstance(plugins, list) or len(plugins) != 1:
        raise ValueError("Local marketplace must expose exactly one plugin")
    source = plugins[0].get("source", {})
    source_path = source.get("path")
    if source.get("source") != "local" or not source_path:
        raise ValueError("Marketplace plugin source must be local")
    if not (REPO_ROOT / str(source_path)).resolve().is_dir():
        raise ValueError("Marketplace local plugin path does not exist from repo root")


if __name__ == "__main__":
    try:
        validate()
    except Exception as exc:
        print(f"WAVE plugin validation failed: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
    print("WAVE plugin validation passed: 6 Skills, client-specific MCP configs.")
