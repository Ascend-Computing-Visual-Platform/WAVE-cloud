from __future__ import annotations

import hashlib
import json
import re
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.exc import IntegrityError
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
    idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
) -> dict:
    require_local_compute_provider(body.compute.provider)
    normalized_key = _normalize_idempotency_key(idempotency_key)
    request_fingerprint = _task_spec_fingerprint(body)
    deterministic_job_id = (
        _idempotent_job_id(user.id, normalized_key) if normalized_key else None
    )
    if deterministic_job_id:
        existing = db.get(TrainingJob, deterministic_job_id)
        if existing:
            return _idempotent_replay(existing, body, request_fingerprint, user.id)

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

    config = {
        "source": "train_studio",
        "task_spec": body.model_dump(mode="json"),
        "pipeline_preview": preview.model_dump(mode="json"),
        "dry_run": command.model_dump(mode="json"),
        "submit_result": None,
        "warnings": warnings,
    }
    if normalized_key:
        config["idempotency"] = {
            "key_hash": hashlib.sha256(normalized_key.encode("utf-8")).hexdigest(),
            "request_fingerprint": request_fingerprint,
        }

    job = TrainingJob(
        id=deterministic_job_id,
        owner_id=user.id,
        name=job_name,
        mode=mode,
        status="queued",
        remote_job_id=None,
        accelerator=None,
        db_meta_version="meta-1",
        wave_project_id=wave_project_id,
        wave_version_id=wave_version_id,
        config_json=json.dumps(config, ensure_ascii=False),
    )
    db.add(job)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if not deterministic_job_id:
            raise
        existing = db.get(TrainingJob, deterministic_job_id)
        if not existing:
            raise
        return _idempotent_replay(existing, body, request_fingerprint, user.id)
    db.refresh(job)
    return _job_creation_response(
        job, preview.model_dump(), command.model_dump(), warnings, False
    )


def _job_creation_response(
    job: TrainingJob,
    pipeline: dict,
    dry_run: dict,
    warnings: list[str],
    idempotent_replay: bool,
) -> dict:
    return {
        "ok": True,
        "data": {
            "job": jobs_service.job_to_dict(job),
            "pipeline": pipeline,
            "dry_run": dry_run,
            "warnings": warnings,
            "remote_job_id": None,
            "accelerator": None,
            "idempotent_replay": idempotent_replay,
        },
    }


def _normalize_idempotency_key(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    if not re.fullmatch(r"[A-Za-z0-9._:-]{8,128}", normalized):
        raise HTTPException(
            status_code=422,
            detail="Idempotency-Key 必须为 8 至 128 位安全字符",
        )
    return normalized


def _task_spec_fingerprint(body: TaskSpec) -> str:
    canonical = json.dumps(
        body.model_dump(mode="json"),
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _idempotent_job_id(user_id: int, key: str) -> str:
    digest = hashlib.sha256(f"{user_id}:{key}".encode("utf-8")).hexdigest()
    return f"mobile-{digest[:48]}"


def _idempotent_replay(
    job: TrainingJob,
    body: TaskSpec,
    request_fingerprint: str,
    user_id: int,
) -> dict:
    if job.owner_id != user_id:
        raise HTTPException(status_code=404, detail="训练任务不存在")
    try:
        config = json.loads(job.config_json or "{}")
    except json.JSONDecodeError:
        config = {}
    stored_fingerprint = (config.get("idempotency") or {}).get("request_fingerprint")
    if stored_fingerprint != request_fingerprint:
        raise HTTPException(
            status_code=409,
            detail="同一 Idempotency-Key 已用于不同训练参数",
        )
    preview = (
        config.get("pipeline_preview") or build_pipeline_preview(body).model_dump()
    )
    command = config.get("dry_run") or build_dry_run_command(body).model_dump()
    warnings = config.get("warnings") or _pipeline_job_warnings(body)
    return _job_creation_response(job, preview, command, warnings, True)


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
