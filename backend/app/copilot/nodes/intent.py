"""Parse user intent from message."""

from __future__ import annotations

import re
from typing import Any, Literal

from app.copilot.intent_keywords import is_pipeline_intent, is_workflow_intent
from app.copilot.state import CopilotGraphState

IntentType = Literal["chat", "pipeline", "workflow"]


def classify_intent(text: str) -> IntentType:
    """Classify user message: general chat vs training pipeline vs workflow ops."""
    msg = text.strip()
    if not msg:
        return "chat"
    if is_workflow_intent(msg):
        return "workflow"
    if is_pipeline_intent(msg):
        return "pipeline"
    return "chat"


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
    intent_type = classify_intent(msg)
    parsed = _parse_heuristic(msg)

    if intent_type == "chat":
        event = {"type": "plan", "message": "进入对话模式"}
    else:
        event = {
            "type": "plan",
            "message": f"已理解目标：{parsed['goal'][:120]}",
        }

    result: dict[str, Any] = {
        "goal": parsed["goal"],
        "constraints": parsed.get("constraints", {}),
        "wants_cloud": parsed["wants_cloud"],
        "wants_compression": parsed["wants_compression"],
        "intent_type": intent_type,
        "events": [event],
    }

    if intent_type == "pipeline":
        result["pipeline_config"] = {
            **(state.get("pipeline_config") or {}),
            "train": {
                **((state.get("pipeline_config") or {}).get("train") or {}),
                "epochs": parsed["constraints"].get("epochs", 10),
            },
        }

    return result
