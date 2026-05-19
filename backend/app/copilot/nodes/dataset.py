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
        name = datasets[0]["name"]
        msg = f"已选择数据集「{name}」（{dataset_id}）"
    elif not datasets:
        msg = "未找到数据集，请先在「数据集」页上传数据"
    else:
        name = next((d["name"] for d in datasets if d["id"] == dataset_id), dataset_id)
        msg = f"使用数据集「{name}」"

    cfg["dataset_id"] = dataset_id
    idx = int(state.get("step_index") or 0) + 1
    return {
        "pipeline_config": cfg,
        "step_index": idx,
        "events": [{"type": "tool", "tool": "list_datasets", "message": msg}],
    }
