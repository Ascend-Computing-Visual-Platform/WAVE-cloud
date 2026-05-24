"""Legacy workflow routes (GraphEditor / Copilot 画布).

职责边界：
- 路径无前缀，挂载于 /api/chat、/api/workflow/{id} 等旧端点。
- 使用强类型 Pydantic 模型（WorkflowDefinition）序列化工作流。
- 面向 Copilot 对话式编辑与画布保存，按 workflow UUID 寻址。

新功能请优先使用 workflows_api.py（/api/workflows/*，url_slug 寻址）。
"""

from __future__ import annotations

import json
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import SavedWorkflow, User
from app.dependencies import get_current_user

router = APIRouter()


class WorkflowInput(BaseModel):
    type: str
    name: str
    default_value: Any | None = None


class WorkflowStep(BaseModel):
    model_config = ConfigDict(extra="allow")

    type: str
    name: str


class WorkflowOutput(BaseModel):
    type: str = "JsonField"
    name: str
    selector: str
    coordinates_system: str | None = None


class WorkflowDefinition(BaseModel):
    version: str = "1.0"
    inputs: list[WorkflowInput] = Field(default_factory=list)
    steps: list[WorkflowStep] = Field(default_factory=list)
    outputs: list[WorkflowOutput] = Field(default_factory=list)


class ChatRequest(BaseModel):
    message: str
    currentWorkflow: WorkflowDefinition | None = None
    session_id: str | None = None


class ChatResponse(BaseModel):
    reply: str
    updatedWorkflow: WorkflowDefinition | None = None
    session_id: str | None = None


class SaveWorkflowRequest(BaseModel):
    workflow: WorkflowDefinition
    name: str | None = None
    project_id: int | None = None


DEFAULT_WORKFLOW = WorkflowDefinition(
    inputs=[
        WorkflowInput(type="WorkflowImage", name="image"),
    ],
    steps=[
        WorkflowStep(
            type="roboflow_core/object_detection@v1",
            name="detection",
            images="$inputs.image",
            model_id="yolov8n",
        ),
    ],
    outputs=[
        WorkflowOutput(
            name="predictions",
            selector="$steps.detection.predictions",
        ),
    ],
)


def _merge_workflow_from_message(
    message: str, current: WorkflowDefinition | None
) -> WorkflowDefinition | None:
    lower = message.lower()
    base = current or DEFAULT_WORKFLOW
    if "detect" in lower or "检测" in message:
        steps = list(base.steps)
        if not any(s.name == "detection" for s in steps):
            steps.append(
                WorkflowStep(
                    type="roboflow_core/object_detection@v1",
                    name="detection",
                    images="$inputs.image",
                )
            )
        outputs = list(base.outputs)
        if not any(o.name == "predictions" for o in outputs):
            outputs.append(
                WorkflowOutput(
                    name="predictions", selector="$steps.detection.predictions"
                )
            )
        return WorkflowDefinition(
            version=base.version,
            inputs=base.inputs or DEFAULT_WORKFLOW.inputs,
            steps=steps,
            outputs=outputs,
        )
    if "filter" in lower or "过滤" in message:
        steps = list(base.steps)
        steps.append(
            WorkflowStep(
                type="roboflow_core/filter@v1",
                name="filter",
                predictions="$steps.detection.predictions",
            )
        )
        return WorkflowDefinition(
            version=base.version, inputs=base.inputs, steps=steps, outputs=base.outputs
        )
    return None


@router.post("/chat")
def workflow_chat(
    body: ChatRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    updated = _merge_workflow_from_message(body.message, body.currentWorkflow)
    reply = (
        "已根据你的描述更新工作流。"
        if updated
        else "收到。你可以描述要添加的检测、过滤或输出节点，我会更新画布。"
    )
    return {
        "ok": True,
        "data": ChatResponse(
            reply=reply,
            updatedWorkflow=updated,
            session_id=body.session_id,
        ).model_dump(),
    }


@router.get("/workflow/{workflow_id}")
def get_workflow(
    workflow_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.get(SavedWorkflow, workflow_id)
    if not row or row.owner_id != user.id:
        if workflow_id == "custom-workflow":
            return {"ok": True, "data": {"workflow": DEFAULT_WORKFLOW.model_dump()}}
        raise HTTPException(status_code=404, detail="工作流不存在")
    wf = json.loads(row.definition_json)
    return {"ok": True, "data": {"workflow": wf, "id": row.id, "name": row.name}}


@router.post("/workflow/save")
def save_workflow(
    body: SaveWorkflowRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    wf_id = str(uuid.uuid4())
    row = SavedWorkflow(
        id=wf_id,
        owner_id=user.id,
        project_id=body.project_id,
        name=body.name or "Workflow",
        definition_json=json.dumps(body.workflow.model_dump()),
    )
    db.add(row)
    db.commit()
    return {"ok": True, "data": {"status": "success", "id": wf_id}}


@router.put("/workflow/{workflow_id}")
def update_workflow(
    workflow_id: str,
    body: SaveWorkflowRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.get(SavedWorkflow, workflow_id)
    if not row or row.owner_id != user.id:
        raise HTTPException(status_code=404, detail="工作流不存在")
    row.definition_json = json.dumps(body.workflow.model_dump())
    if body.name:
        row.name = body.name
    db.add(row)
    db.commit()
    return {"ok": True, "data": {"status": "success", "id": workflow_id}}
