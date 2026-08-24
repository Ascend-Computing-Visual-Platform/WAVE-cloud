"""Build execution plan steps."""

from __future__ import annotations

from typing import Any

from app.copilot.state import CopilotGraphState

DEFAULT_STEPS = [
    "dataset",
    "model_config",
    "compression",
    "train",
    "deploy",
]


def _build_plan_event(steps: list[str]) -> dict[str, Any] | None:
    if not steps:
        return None
    return {
        "type": "plan",
        "message": " → ".join(steps),
        "steps": steps,
    }


def planner_node(state: CopilotGraphState) -> dict[str, Any]:
    intent_type = state.get("intent_type") or "chat"

    if intent_type == "chat":
        return {
            "steps": [],
            "step_index": 0,
            "plan_summary": "",
            "events": [],
        }

    if intent_type == "workflow":
        steps = ["workflow"]
        summary = " → ".join(steps)
        return {
            "steps": steps,
            "step_index": 0,
            "plan_summary": summary,
            "events": [_build_plan_event(steps)] if _build_plan_event(steps) else [],
        }

    steps = list(DEFAULT_STEPS)
    if not state.get("wants_compression"):
        steps = [s for s in steps if s != "compression"]
    if not state.get("wants_cloud"):
        steps = [s for s in steps if s != "deploy"]

    summary = " → ".join(steps)
    return {
        "steps": steps,
        "step_index": 0,
        "plan_summary": summary,
        "events": [_build_plan_event(steps)] if _build_plan_event(steps) else [],
    }
