"""Deploy / cloud migration step."""

from __future__ import annotations

from typing import Any

from langgraph.types import interrupt

from app.copilot.state import CopilotGraphState
from app.config import get_settings


def deploy_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    if not state.get("wants_cloud"):
        cfg = dict(state.get("pipeline_config") or {})
        cfg["deploy"] = {"target": "local"}
        return {
            "pipeline_config": cfg,
            "status": "completed",
            "step_index": int(state.get("step_index") or 0) + 1,
            "events": [
                {"type": "done", "target": "local", "message": "deploy target: local"}
            ],
        }

    job_id = state.get("job_id")
    summary = f"migrate_job: {job_id or 'pending'} -> cloud"
    arguments = {"job_id": job_id}

    settings = get_settings()
    if settings.copilot_require_approval and job_id:
        approval = interrupt(
            {
                "tool_name": "migrate_job",
                "arguments": arguments,
                "risk": "high",
                "summary": summary,
            }
        )
        if not approval or not approval.get("approved"):
            return {
                "status": "failed",
                "error": "user_rejected_deploy",
                "events": [{"type": "interrupt", "approved": False}],
            }

    cfg = dict(state.get("pipeline_config") or {})
    cfg["deploy"] = {"target": "cloud"}
    return {
        "pipeline_config": cfg,
        "status": "completed",
        "step_index": int(state.get("step_index") or 0) + 1,
        "events": [
            {"type": "done", "target": "cloud", "message": "deploy target: cloud"}
        ],
    }
