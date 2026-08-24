"""Dataset selection step."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.copilot.state import CopilotGraphState
from app.db_models import User
from app.services import copilot_tools


def dataset_agent_node(
    state: CopilotGraphState,
    *,
    db: Session,
    user: User,
) -> dict[str, Any]:
    datasets = copilot_tools.list_datasets(db, user)
    cfg = dict(state.get("pipeline_config") or {})
    dataset_id = cfg.get("dataset_id")
    if not dataset_id and datasets:
        dataset_id = datasets[0]["id"]
    elif not datasets:
        dataset_id = None

    cfg["dataset_id"] = dataset_id
    idx = int(state.get("step_index") or 0) + 1
    msg = f"dataset: {dataset_id or 'none'}"
    return {
        "pipeline_config": cfg,
        "step_index": idx,
        "events": [
            {
                "type": "tool",
                "tool": "list_datasets",
                "dataset_id": dataset_id,
                "message": msg,
            }
        ],
    }
