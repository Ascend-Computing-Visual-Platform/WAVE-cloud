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


def planner_node(state: CopilotGraphState) -> dict[str, Any]:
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
        "events": [
            {
                "type": "plan",
                "message": f"执行计划：{summary}",
                "steps": steps,
            }
        ],
    }
