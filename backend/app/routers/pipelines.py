from __future__ import annotations

import json
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import Dataset, ProjectVersion, TrainingJob, User
from app.dependencies import get_current_user
from app.schemas.task_spec import TaskSpec
from app.services import jobs as jobs_service
from app.services.compute_providers import build_dry_run_command
from app.services.local_only import require_local_compute_provider
from app.services.pipeline_templates import build_pipeline_preview

router = APIRouter()

CLOUD_PROVIDERS = {"huawei_modelarts", "aliyun_pai"}


@router.post("/pipelines/preview")
def preview_pipeline(
    body: TaskSpec,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    require_local_compute_provider(body.compute.provider)
    preview = build_pipeline_preview(body)
    return {"ok": True, "data": preview.model_dump()}


@router.post("/pipelines/dry-run")
def dry_run_pipeline(
    body: TaskSpec,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    require_local_compute_provider(body.compute.provider)
    command = build_dry_run_command(body)
    return {"ok": True, "data": command.model_dump()}


@router.post("/pipelines/jobs")
def create_pipeline_job(
    body: TaskSpec,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    require_local_compute_provider(body.compute.provider)
    preview = build_pipeline_preview(body)
    command = build_dry_run_command(body)
    provider = body.compute.provider
    mode = "cloud" if provider in CLOUD_PROVIDERS else "local"

    warnings = _pipeline_job_warnings(body)
    job_name = _job_name(body)
    wave_project_id: int | None = None
    wave_version_id: str | None = None
    dataset = db.get(Dataset, body.dataset.id)
    if dataset:
        if dataset.owner_id != user.id:
            raise HTTPException(status_code=404, detail="数据集不存在或无权访问")
        wave_project_id = dataset.wave_project_id
    if body.dataset.version_id:
        wave_version_id = body.dataset.version_id
        version = db.get(ProjectVersion, body.dataset.version_id)
        if version and (
            wave_project_id is not None and version.project_id != wave_project_id
        ):
            raise HTTPException(status_code=422, detail="数据集版本与当前项目不匹配")
        if version:
            wave_project_id = wave_project_id or version.project_id

    job = TrainingJob(
        owner_id=user.id,
        name=job_name,
        mode=mode,
        status="queued",
        remote_job_id=None,
        accelerator=None,
        db_meta_version="meta-1",
        wave_project_id=wave_project_id,
        wave_version_id=wave_version_id,
        config_json=json.dumps(
            {
                "source": "train_studio",
                "task_spec": body.model_dump(mode="json"),
                "pipeline_preview": preview.model_dump(mode="json"),
                "dry_run": command.model_dump(mode="json"),
                "submit_result": None,
                "warnings": warnings,
            },
            ensure_ascii=False,
        ),
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return {
        "ok": True,
        "data": {
            "job": jobs_service.job_to_dict(job),
            "pipeline": preview.model_dump(),
            "dry_run": command.model_dump(),
            "warnings": warnings,
            "remote_job_id": None,
            "accelerator": None,
        },
    }


def _job_name(task_spec: TaskSpec) -> str:
    model = task_spec.model.name or task_spec.task_type
    version = task_spec.dataset.version_id or "local"
    return f"{model} {task_spec.task_type} training ({version})"


def _pipeline_job_warnings(task_spec: TaskSpec) -> list[str]:
    if task_spec.compute.provider == "local_gpu_agent":
        warnings = [
            "训练任务已入库为 queued；真实执行由已认证的本机 GPU Training Agent 唯一领取。",
        ]
    else:
        warnings = [
            "训练任务已入库为 queued；真实执行由关联的 ComputeSession 唯一提交。",
        ]
    if task_spec.compute.provider in CLOUD_PROVIDERS:
        warnings.append(
            "TrainingJob 阶段仅保存任务快照；云 API 由 ComputeSession 阶段调用，避免重复创建远程作业。"
        )
    if any(format_ != "onnx" for format_ in task_spec.export.formats):
        warnings.append(
            "runner 目前只对 ONNX/TorchScript 做 best-effort 导出；TensorRT/Ascend OM 需要目标工具链转换。"
        )
    if (
        task_spec.compression.distill.enabled
        or task_spec.compression.prune.enabled
        or task_spec.compression.quantize.enabled
    ):
        warnings.append(
            "蒸馏、剪枝、量化参数会被记录并透传，当前 runner 暂不执行压缩训练。"
        )
    return warnings
