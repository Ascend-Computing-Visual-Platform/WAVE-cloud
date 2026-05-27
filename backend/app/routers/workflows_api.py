"""RESTful workflow CRUD（工作流列表页 / 新版编辑器）。

职责边界：
- 挂载于 /api/workflows/*，按 url_slug 寻址。
- 使用 dict spec（DEFAULT_SPEC）存储与返回，含列表、创建、元数据 PATCH、删除。
- 与 workflows.py 并存：本模块为产品化 REST 面；workflows.py 保留 Copilot/GraphEditor 旧端点。

修改工作流行为时，请确认两个 router 是否都需要同步变更。
"""

from __future__ import annotations

import json
import secrets
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import SavedWorkflow, User
from app.dependencies import get_current_user

router = APIRouter()

DEFAULT_SPEC: dict[str, Any] = {
    "version": "1.0",
    "inputs": [{"type": "WorkflowImage", "name": "image"}],
    "steps": [],
    "outputs": [],
}


class ChatRequest(BaseModel):
    message: str
    workflow: dict[str, Any] | None = None


class WorkflowSave(BaseModel):
    spec: dict[str, Any]
    name: str | None = None


class CreateWorkflowRequest(BaseModel):
    name: str | None = None


class UpdateWorkflowMetaRequest(BaseModel):
    name: str | None = None
    url_slug: str | None = None


def _spec_counts(spec: dict[str, Any]) -> tuple[int, int]:
    inputs = spec.get("inputs") or []
    steps = spec.get("steps") or []
    return len(inputs) if isinstance(inputs, list) else 0, (
        len(steps) if isinstance(steps, list) else 0
    )


def _row_summary(row: SavedWorkflow) -> dict[str, Any]:
    try:
        spec = json.loads(row.definition_json)
    except json.JSONDecodeError:
        spec = DEFAULT_SPEC
    input_count, step_count = _spec_counts(spec)
    return {
        "id": row.id,
        "url_slug": row.url_slug,
        "name": row.name,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        "input_count": input_count,
        "step_count": step_count,
        "spec": spec,
    }


@router.get("/")
def list_workflows(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    workspace_id: str | None = Query(default=None),
) -> dict:
    stmt = select(SavedWorkflow).where(
        SavedWorkflow.owner_id == user.id,
        SavedWorkflow.deleted_at.is_(None),
    )
    rows = db.scalars(stmt.order_by(SavedWorkflow.updated_at.desc())).all()
    return {"ok": True, "data": [_row_summary(r) for r in rows]}


@router.post("/")
def create_workflow(
    body: CreateWorkflowRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    slug = secrets.token_urlsafe(9).replace("/", "-").replace("+", "-")
    name = (body.name or "Custom Workflow").strip() or "Custom Workflow"
    row = SavedWorkflow(
        url_slug=slug,
        owner_id=user.id,
        definition_json=json.dumps(DEFAULT_SPEC),
        name=name,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"ok": True, "data": _row_summary(row)}


@router.post("/chat")
def workflow_chat(
    body: ChatRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    wf = body.workflow or DEFAULT_SPEC
    msg = body.message.strip().lower()
    steps = list(wf.get("steps") or [])
    reply = "已收到你的描述，可在右侧画布继续编辑。"
    if "检测" in body.message or "detect" in msg:
        steps.append(
            {
                "type": "roboflow_core/object_detection@v1",
                "name": "detection",
                "inputs": {"image": "$inputs.image"},
            }
        )
        reply = "已添加目标检测步骤。"
    elif "过滤" in body.message or "filter" in msg:
        steps.append(
            {
                "type": "roboflow_core/filter@v1",
                "name": "filter",
                "inputs": {},
            }
        )
        reply = "已添加过滤步骤。"
    wf = {**wf, "steps": steps}
    return {"ok": True, "data": {"reply": reply, "updatedWorkflow": wf}}


@router.get("/{url_slug}")
def get_workflow(
    url_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        return {"ok": True, "data": DEFAULT_SPEC}
    try:
        spec = json.loads(row.definition_json)
    except json.JSONDecodeError:
        spec = DEFAULT_SPEC
    return {"ok": True, "data": spec}


@router.patch("/{url_slug}")
def update_workflow_meta(
    url_slug: str,
    body: UpdateWorkflowMetaRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="工作流不存在")

    new_slug = (body.url_slug or "").strip()
    if new_slug and new_slug != row.url_slug:
        conflict = db.scalar(
            select(SavedWorkflow).where(
                SavedWorkflow.url_slug == new_slug,
                SavedWorkflow.owner_id == user.id,
                SavedWorkflow.id != row.id,
                SavedWorkflow.deleted_at.is_(None),
            )
        )
        if conflict:
            raise HTTPException(status_code=409, detail="该 URL 已被占用")
        row.url_slug = new_slug

    if body.name is not None:
        name = body.name.strip()
        if name:
            row.name = name

    db.commit()
    db.refresh(row)
    return {"ok": True, "data": _row_summary(row)}


@router.post("/{url_slug}")
def save_workflow(
    url_slug: str,
    body: WorkflowSave,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    definition_json = json.dumps(body.spec)
    if row:
        row.definition_json = definition_json
        if body.name:
            row.name = body.name
    else:
        row = SavedWorkflow(
            url_slug=url_slug,
            owner_id=user.id,
            definition_json=definition_json,
            name=body.name or "Custom Workflow",
        )
        db.add(row)
    db.commit()
    return {"ok": True, "data": {"saved": True}}


@router.delete("/{url_slug}")
def delete_workflow(
    url_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="工作流不存在")
    row.deleted_at = datetime.now(UTC)
    db.commit()
    return {"ok": True, "data": {"deleted": True}}
