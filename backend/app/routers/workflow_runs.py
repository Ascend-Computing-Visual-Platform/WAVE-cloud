"""Workflow execution API — 运行工作流、查询执行历史。

职责：
- POST /{url_slug}/run        执行完整工作流
- POST /{url_slug}/run/step   单步调试执行
- GET  /{url_slug}/runs       查询执行历史
- GET  /{url_slug}/runs/{run_id}  查询单次执行详情
"""

from __future__ import annotations

import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.db_models import SavedWorkflow, User
from app.dependencies import get_current_user
from app.services.workflow_engine import WorkflowRunResult, execute_workflow

router = APIRouter()


class RunWorkflowBody(BaseModel):
    """通过 JSON body 运行工作流（不上传文件时）。"""

    input_data: dict[str, Any] | None = None


class RunStepBody(BaseModel):
    """单步调试请求体。"""

    step_name: str
    input_data: dict[str, Any] | None = None


def _load_spec(row: SavedWorkflow) -> dict[str, Any]:
    try:
        return json.loads(row.definition_json)
    except json.JSONDecodeError:
        return {"version": "1.0", "inputs": [], "steps": [], "outputs": []}


def _result_to_dict(result: WorkflowRunResult) -> dict[str, Any]:
    return {
        "run_id": result.run_id,
        "workflow_name": result.workflow_name,
        "status": result.status,
        "steps": [
            {
                "step_name": s.step_name,
                "step_type": s.step_type,
                "status": s.status,
                "inputs": s.inputs,
                "outputs": s.outputs,
                "error": s.error,
                "duration_ms": s.duration_ms,
            }
            for s in result.steps
        ],
        "final_outputs": result.final_outputs,
        "total_duration_ms": result.total_duration_ms,
    }


def _get_owned_workflow(
    db: Session,
    user: User,
    url_slug: str,
) -> SavedWorkflow:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="工作流不存在")
    return row


@router.post("/{url_slug}/run")
async def run_workflow(
    url_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    file: UploadFile | None = File(None),
    body: RunWorkflowBody | None = None,
) -> dict:
    """执行完整工作流。

    支持两种输入方式：
    1. multipart/form-data 上传文件
    2. JSON body 传入 input_data
    """
    row = _get_owned_workflow(db, user, url_slug)
    spec = _load_spec(row)

    input_data: dict[str, Any] = {}

    if file:
        content = await file.read()
        input_data = {
            "_input_file": file.filename,
            "_input_size": len(content),
            "_input_content_type": file.content_type or "application/octet-stream",
            "_resolved_count": 1,
        }
    elif body and body.input_data:
        input_data = body.input_data

    input_data["_user_id"] = user.id
    # 工作流引擎是同步阻塞的。直接在事件循环里跑会冻结整个进程，导致步骤
    # 中回调本服务的请求（如 GPU 标注服务回取 /api/media/*）无法被处理而死锁。
    # 放到线程池执行，让事件循环继续服务这些回调。
    result = await run_in_threadpool(
        lambda: execute_workflow(spec, input_data, workflow_name=row.name, db=db)
    )
    return {"ok": True, "data": _result_to_dict(result)}


@router.post("/{url_slug}/run/step")
def run_workflow_step(
    url_slug: str,
    body: RunStepBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """单步调试执行工作流中的某个步骤。"""
    row = _get_owned_workflow(db, user, url_slug)
    spec = _load_spec(row)
    steps = spec.get("steps") or []

    target_step = None
    target_index = -1
    for i, s in enumerate(steps):
        if s.get("name") == body.step_name:
            target_step = s
            target_index = i
            break

    if target_step is None:
        raise HTTPException(status_code=404, detail=f"步骤 '{body.step_name}' 不存在")

    # 构建包含前序步骤输出的上下文
    from app.services.workflow_engine import (
        _resolve_inputs,
        _STEP_HANDLERS,
        _handle_unknown_step,
    )

    context: dict[str, Any] = {
        "inputs": {**(body.input_data or {}), "_user_id": user.id},
        "step_outputs": {},
    }

    # 执行前序步骤以获取它们的输出
    for i in range(target_index):
        prev = steps[i]
        prev_name = prev.get("name", f"step_{i}")
        prev_type = prev.get("type", "unknown")
        try:
            resolved = _resolve_inputs(prev, context)
            handler = _STEP_HANDLERS.get(prev_type, _handle_unknown_step)
            try:
                outputs = handler(prev, resolved, _db=db)
            except TypeError:
                outputs = handler(prev, resolved)
            context["step_outputs"][prev_name] = outputs
        except Exception:
            pass

    # 执行目标步骤
    try:
        resolved = _resolve_inputs(target_step, context)
        handler = _STEP_HANDLERS.get(target_step.get("type", ""), _handle_unknown_step)
        try:
            outputs = handler(target_step, resolved, _db=db)
        except TypeError:
            outputs = handler(target_step, resolved)
        return {
            "ok": True,
            "data": {
                "step_name": body.step_name,
                "step_type": target_step.get("type"),
                "status": "completed",
                "inputs": resolved,
                "outputs": outputs,
            },
        }
    except Exception as exc:
        return {
            "ok": True,
            "data": {
                "step_name": body.step_name,
                "step_type": target_step.get("type"),
                "status": "failed",
                "inputs": {},
                "outputs": {},
                "error": str(exc),
            },
        }


@router.post("/{url_slug}/validate")
def validate_workflow(
    url_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """验证工作流定义是否有效。"""
    row = _get_owned_workflow(db, user, url_slug)
    spec = _load_spec(row)

    errors: list[str] = []
    steps = spec.get("steps") or []

    # 检查步骤类型是否都已注册
    from app.services.workflow_engine import _STEP_HANDLERS

    for step in steps:
        step_type = step.get("type", "")
        step_name = step.get("name", "unnamed")
        if not step_type:
            errors.append(f"步骤 '{step_name}' 缺少 type 字段")
        elif step_type not in _STEP_HANDLERS:
            errors.append(f"步骤 '{step_name}' 类型 '{step_type}' 暂不支持执行")

    # 检查输入引用是否有效
    step_names = {s.get("name") for s in steps}
    for step in steps:
        inputs = step.get("inputs") or {}
        for key, val in inputs.items():
            if isinstance(val, str) and val.startswith("$steps."):
                parts = val.split(".")
                if len(parts) >= 2 and parts[1] not in step_names:
                    errors.append(
                        f"步骤 '{step.get('name')}' 的输入 '{key}' "
                        f"引用了不存在的步骤 '{parts[1]}'"
                    )

    return {
        "ok": True,
        "data": {
            "valid": len(errors) == 0,
            "errors": errors,
            "step_count": len(steps),
            "registered_handlers": list(_STEP_HANDLERS.keys()),
        },
    }
