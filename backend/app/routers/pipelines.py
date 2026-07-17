from __future__ import annotations

import json
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import TrainingJob, User
from app.dependencies import get_current_user
from app.schemas.task_spec import TaskSpec
from app.services import jobs as jobs_service
from app.services.compute_providers import build_dry_run_command, submit_job
from app.services.pipeline_templates import build_pipeline_preview

router = APIRouter()

CLOUD_PROVIDERS = {"huawei_modelarts"}


@router.post("/pipelines/preview")
def preview_pipeline(
    body: TaskSpec,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    preview = build_pipeline_preview(body)
    return {"ok": True, "data": preview.model_dump()}


@router.post("/pipelines/dry-run")
def dry_run_pipeline(
    body: TaskSpec,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    command = build_dry_run_command(body)
    return {"ok": True, "data": command.model_dump()}


@router.post("/pipelines/jobs")
def create_pipeline_job(
    body: TaskSpec,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    preview = build_pipeline_preview(body)
    command = build_dry_run_command(body)
    provider = body.compute.provider
    mode = "cloud" if provider in CLOUD_PROVIDERS else "local"

    # Phase 2: 云 Provider 真实提交
    remote_job_id: str | None = None
    accelerator: str | None = None
    submit_result: dict | None = None
    warnings = _pipeline_job_warnings(body)
    job_name = _job_name(body)

    if provider in CLOUD_PROVIDERS:
        # 构建云提交 payload
        from app.services.compute_providers.huawei_modelarts import (
            build_modelarts_payload,
        )

        job_spec = build_modelarts_payload(body, job_name=job_name)

        # 通过 registry 提交 (模拟模式/真实模式自动分发)
        result = submit_job(provider, job_spec)
        remote_job_id = result.remote_job_id
        accelerator = result.accelerator
        submit_result = result.data

        if not result.ok and result.errors:
            warnings.append(f"云提交受阻: {'; '.join(result.errors)}")
        if result.warnings:
            warnings.extend(result.warnings)
        if result.mode == "simulation":
            warnings.append(
                f"当前为模拟模式; 设置 WAVE_COMPUTE_PROVIDER_MODE=live 可启用真实 {provider} 提交。"
            )
        elif result.mode == "live_preflight":
            warnings.append(
                f"真实模式已启用，但 {provider} 凭证未完整配置; 作业已排队等待配置就绪。"
            )
        elif result.mode == "live" and result.ok:
            # 真实提交成功时移除此 warning
            warnings = [
                w
                for w in warnings
                if "尚未调用" not in w and "只保存提交 payload" not in w
            ]
            warnings.append(
                f"真实 {provider} 作业已提交: {remote_job_id}，后续将轮询同步状态。"
            )

    job = TrainingJob(
        owner_id=user.id,
        name=job_name,
        mode=mode,
        status="queued",
        remote_job_id=remote_job_id,
        accelerator=accelerator,
        db_meta_version="meta-1",
        config_json=json.dumps(
            {
                "source": "train_studio",
                "task_spec": body.model_dump(mode="json"),
                "pipeline_preview": preview.model_dump(mode="json"),
                "dry_run": command.model_dump(mode="json"),
                "submit_result": submit_result,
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
            "remote_job_id": remote_job_id,
            "accelerator": accelerator,
        },
    }


def _job_name(task_spec: TaskSpec) -> str:
    model = task_spec.model.name or task_spec.task_type
    version = task_spec.dataset.version_id or "local"
    return f"{model} {task_spec.task_type} training ({version})"


def _pipeline_job_warnings(task_spec: TaskSpec) -> list[str]:
    warnings = [
        "训练任务已入库为 queued；当前控制面不会自动拉起真实训练进程，需要使用 dry-run 命令或后续 Agent 执行。",
    ]
    if task_spec.compute.provider in CLOUD_PROVIDERS:
        warnings.append(
            "云端 provider 当前只保存提交 payload 与任务配置，尚未调用 ModelArts API。"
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
