"""Parse user intent from message."""

from __future__ import annotations

import re
from typing import Any, Literal

from app.copilot.annotation.contracts import AnnotationContextHint
from app.copilot.intent_keywords import is_pipeline_intent, is_workflow_intent
from app.copilot.state import CopilotGraphState

IntentType = Literal["chat", "pipeline", "workflow", "annotation"]

_ANNOTATION_CUES = ("标注", "标签", "框", "多边形", "annotation", "labeling", "安全帽")
_TRAINING_CUES = (
    "训练",
    "train",
    "epoch",
    "量化",
    "蒸馏",
    "剪枝",
    "压缩",
    "部署",
    "迁移",
    "云端",
    "cloud",
    "deploy",
    "微调",
    "fine-tune",
    "finetune",
)


def classify_intent(
    text: str, annotation_hint: AnnotationContextHint | None = None
) -> IntentType:
    """Classify user message: general chat vs training pipeline vs workflow ops."""
    msg = text.strip()
    if not msg:
        return "chat"
    if is_workflow_intent(msg):
        return "workflow"
    lowered = msg.lower()
    if any(cue in lowered for cue in _TRAINING_CUES):
        return "pipeline"
    route = (annotation_hint.current_route if annotation_hint else "") or ""
    if any(cue in lowered for cue in _ANNOTATION_CUES) or "annotate" in route:
        return "annotation"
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
    hint = state.get("annotation_hint")
    if isinstance(hint, dict):
        try:
            hint = AnnotationContextHint.model_validate(hint)
        except ValueError:
            hint = None
    intent_type = classify_intent(
        msg, hint if isinstance(hint, AnnotationContextHint) else None
    )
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
