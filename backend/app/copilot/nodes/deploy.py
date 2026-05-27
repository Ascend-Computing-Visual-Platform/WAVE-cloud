"""Deploy / cloud migration step."""

from __future__ import annotations

from typing import Any

from langgraph.types import interrupt

from app.copilot.state import CopilotGraphState
from app.config import get_settings


def deploy_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    if not state.get("wants_cloud"):
        cfg = dict(state.get("pipeline_config") or {})
        cfg["deploy"] = {"target": "local", "notes": "未请求云端部署"}
        return {
            "pipeline_config": cfg,
            "status": "completed",
            "step_index": int(state.get("step_index") or 0) + 1,
            "events": [{"type": "done", "message": "流水线配置完成（本地）"}],
        }

    job_id = state.get("job_id")
    summary = (
        f"将任务 {job_id or '(待创建)'} 迁移到云端（mode=cloud, status=queued）。"
        "云训练 worker 尚未实现，仅更新控制面状态。"
    )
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
                "error": "用户拒绝云端迁移",
                "events": [{"type": "interrupt", "approved": False}],
            }

    cfg = dict(state.get("pipeline_config") or {})
    cfg["deploy"] = {
        "target": "cloud",
        "notes": "已请求迁移；云 worker 未接入",
    }
    return {
        "pipeline_config": cfg,
        "status": "completed",
        "step_index": int(state.get("step_index") or 0) + 1,
        "events": [
            {
                "type": "done",
                "message": "流水线已完成（含云端迁移请求）",
            }
        ],
    }
