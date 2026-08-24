from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.db_models import User
from app.dependencies import get_current_user
from app.schemas.pipeline_spec import DatasetSplitCheck, DatasetStructureCheck
from app.schemas.task_spec import TaskSpec
from app.services.dataset_structure import validate_yolo_dataset
from app.services.imagefolder_dataset import validate_imagefolder_dataset
from app.services.local_only import require_local_compute_provider
from app.services.task_templates import get_task_template, list_task_templates

router = APIRouter()


class YoloDatasetValidateBody(BaseModel):
    local_path: str


class DatasetValidateBody(BaseModel):
    task_type: str
    format: str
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


@router.post("/task-specs/validate-dataset")
def validate_dataset_structure(
    body: DatasetValidateBody,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    if body.task_type == "classify" and body.format == "imagefolder":
        result = validate_imagefolder_dataset(body.local_path)
        return {"ok": True, "data": result.model_dump()}
    if body.task_type == "detect" and body.format == "yolo":
        yolo = validate_yolo_dataset(body.local_path)
        result = DatasetStructureCheck(
            valid=yolo.valid,
            task_type="detect",
            format="yolo",
            root=yolo.root,
            image_count=sum(split.image_count for split in yolo.splits),
            splits=[
                DatasetSplitCheck(
                    name=split.name,
                    image_dir=split.image_dir,
                    image_count=split.image_count,
                )
                for split in yolo.splits
            ],
            errors=yolo.errors,
            warnings=yolo.warnings,
        )
        return {"ok": True, "data": result.model_dump()}
    raise HTTPException(
        status_code=422,
        detail=f"Dataset validation is not implemented for {body.task_type}/{body.format}",
    )


def _task_spec_warnings(task_spec: TaskSpec) -> list[str]:
    warnings: list[str] = []
    if task_spec.dataset.format == "yolo" and not task_spec.dataset.local_path:
        warnings.append("YOLO 数据集建议提供本地路径以便结构校验")
    if task_spec.dataset.format == "imagefolder" and not task_spec.dataset.local_path:
        warnings.append("ImageFolder 分类任务需要提供后端可访问的数据集目录")
    if task_spec.compute.provider == "ssh_gpu":
        warnings.append("SSH GPU Provider 真实远程执行前必须二次审批")
    if task_spec.compute.provider == "local_gpu_agent":
        warnings.append("任务会由已认证且在线的本机 GPU Training Agent 领取并真实执行")
    return warnings
