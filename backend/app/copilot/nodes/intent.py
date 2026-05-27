"""Parse user intent from message."""

from __future__ import annotations

import re
from typing import Any

from app.copilot.state import CopilotGraphState


def _parse_heuristic(text: str) -> dict[str, Any]:
    t = text.lower()
    wants_cloud = any(k in t for k in ("云端", "迁移", "cloud", "deploy", "部署"))
    wants_compression = any(
        k in t for k in ("蒸馏", "剪枝", "量化", "distill", "prune", "quant")
    )
    epochs = 10
    m = re.search(r"epoch[s\s]*[=:]?\s*(\d+)", t, re.I) or re.search(
        r"(\d+)\s*个?\s*epoch", t, re.I
    )
    if m:
        epochs = int(m.group(1))
    return {
        "goal": text.strip() or "完成训练流水线配置",
        "constraints": {"epochs": epochs},
        "wants_cloud": wants_cloud,
        "wants_compression": wants_compression,
    }


def intent_parser_node(state: CopilotGraphState) -> dict[str, Any]:
    msg = (state.get("user_message") or state.get("goal") or "").strip()
    parsed = _parse_heuristic(msg)
    event = {
        "type": "plan",
        "message": f"已理解目标：{parsed['goal'][:120]}",
    }
    return {
        "goal": parsed["goal"],
        "constraints": parsed.get("constraints", {}),
        "wants_cloud": parsed["wants_cloud"],
        "wants_compression": parsed["wants_compression"],
        "events": [event],
        "pipeline_config": {
            **(state.get("pipeline_config") or {}),
            "train": {
                **((state.get("pipeline_config") or {}).get("train") or {}),
                "epochs": parsed["constraints"].get("epochs", 10),
            },
        },
    }
