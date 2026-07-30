from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.db_models import User
from app.dependencies import get_current_user
from app.schemas.task_spec import TaskSpec
from app.services.dataset_structure import validate_yolo_dataset
from app.services.local_only import require_local_compute_provider
from app.services.task_templates import get_task_template, list_task_templates

router = APIRouter()


class YoloDatasetValidateBody(BaseModel):
    local_path: str


@router.get("/task-templates")
def list_templates(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    return {"ok": True, "data": list_task_templates()}


@router.get("/task-templates/{task_type}")
def get_template(
    task_type: str,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    template = get_task_template(task_type)
    if template is None:
        raise HTTPException(status_code=404, detail="任务模板不存在")
    return {"ok": True, "data": template}


@router.post("/task-specs/validate")
def validate_task_spec(
    body: TaskSpec,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    require_local_compute_provider(body.compute.provider)
    return {
        "ok": True,
        "data": {
            "valid": True,
            "task_spec": body.model_dump(),
            "warnings": _task_spec_warnings(body),
        },
    }


@router.post("/task-specs/validate-yolo")
def validate_yolo_structure(
    body: YoloDatasetValidateBody,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    result = validate_yolo_dataset(body.local_path)
    return {"ok": True, "data": result.model_dump()}


def _task_spec_warnings(task_spec: TaskSpec) -> list[str]:
    warnings: list[str] = []
    if task_spec.dataset.format == "yolo" and not task_spec.dataset.local_path:
        warnings.append("YOLO 数据集建议提供本地路径以便结构校验")
    if task_spec.compute.provider == "huawei_modelarts":
        warnings.append("云 Provider 当前为 dry-run/stub，不会创建真实云资源")
    if task_spec.compute.provider == "ssh_gpu":
        warnings.append("SSH GPU Provider 真实远程执行前必须二次审批")
    if task_spec.compute.provider == "local_gpu_agent":
        warnings.append("任务会由已认证且在线的本机 GPU Training Agent 领取并真实执行")
    return warnings
