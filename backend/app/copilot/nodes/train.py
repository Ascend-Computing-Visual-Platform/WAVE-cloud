"""Training step — may interrupt for approval before create/start job."""

from __future__ import annotations

from typing import Any

from langgraph.types import interrupt

from app.copilot.state import CopilotGraphState
from app.copilot.tools.registry import needs_approval
from app.config import get_settings


def train_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    """Prepare high-risk train actions; interrupt if approval required."""
    cfg = dict(state.get("pipeline_config") or {})
    train_cfg = cfg.get("train") or {}
    job_name = train_cfg.get("name") or "Copilot 训练任务"
    epochs = train_cfg.get("epochs", 10)

    pending_tool = "create_and_start_job"
    arguments = {
        "name": job_name,
        "epochs": epochs,
        "git_commit": train_cfg.get("git_commit"),
    }
    summary = (
        f"将创建训练任务「{job_name}」（epochs={epochs}）并标记为本地运行。"
        "真实训练进程需由桌面 Agent 执行。"
    )

    settings = get_settings()
    if needs_approval(pending_tool, force=settings.copilot_require_approval):
        approval = interrupt(
            {
                "tool_name": pending_tool,
                "arguments": arguments,
                "risk": "high",
                "summary": summary,
            }
        )
        if not approval or not approval.get("approved"):
            return {
                "status": "failed",
                "error": approval.get("comment") if approval else "用户拒绝",
                "events": [
                    {"type": "interrupt", "approved": False, "summary": summary}
                ],
            }

    # After approval, runner executes tools externally and passes job_id back
    job_id = state.get("job_id")
    idx = int(state.get("step_index") or 0) + 1
    return {
        "step_index": idx,
        "pending_tool": None,
        "pending_arguments": None,
        "events": [
            {
                "type": "tool",
                "tool": "start_job",
                "message": "训练任务已就绪"
                + (f"（job_id={job_id}）" if job_id else ""),
                "job_id": job_id,
            }
        ],
    }
