from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.config import get_settings
from app.db_models import ModelFile, TrainingJob, User
from app.dependencies import get_current_user, verify_job_agent
from app.realtime import emit_job_log, emit_job_metrics, metrics_payload
from app.services import jobs as jobs_service
from app.services.local_only import (
    require_cloud_operation_allowed,
    require_local_compute_provider,
)

router = APIRouter()

_agent_last_seen: datetime | None = None
_agent_runner_id: str | None = None
_agent_capabilities: dict[str, Any] | None = None
_AGENT_ONLINE_SECONDS = 30


class JobCreate(BaseModel):
    name: str
    experiment_id: str | None = Field(default=None, max_length=128)
    git_commit: str | None = None
    mode: str = "local"
    status: str = "queued"
    hyperparams: dict | None = None


class JobPatch(BaseModel):
    status: str | None = None
    git_commit: str | None = None
    obs_checkpoint_key: str | None = None


class JobControlRequest(BaseModel):
    action: Literal["pause", "resume", "retry", "cancel"]


class JobMetricsIngest(BaseModel):
    model_config = ConfigDict(extra="allow")

    loss: float | None = None
    lr: float | None = None
    epoch: float | None = None


class JobLogIngest(BaseModel):
    line: str | None = None
    lines: list[str] | None = None


class JobClaimRequest(BaseModel):
    mode: str = "local"
    runner_id: str | None = None
    provider: str | None = None


class JobHeartbeatRequest(BaseModel):
    runner_id: str | None = None
    provider: str | None = None
    capabilities: dict[str, Any] | None = None


class JobFinishRequest(BaseModel):
    status: str
    runner_id: str | None = None
    message: str | None = None
    error: str | None = None
    metrics: dict[str, Any] | None = None
    obs_checkpoint_key: str | None = None


class JobOutputSyncRequest(BaseModel):
    final_metrics: dict[str, Any] | None = None


def _get_owned_job(db: Session, user: User, job_id: str) -> TrainingJob:
    job = db.get(TrainingJob, job_id)
    if not job or job.owner_id != user.id:
        raise HTTPException(status_code=404, detail="任务不存在")
    return job


def _get_job_or_404(db: Session, job_id: str) -> TrainingJob:
    job = db.get(TrainingJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="任务不存在")
    return job


def _job_compute_provider(job: TrainingJob) -> str | None:
    try:
        config = json.loads(job.config_json or "{}")
    except (TypeError, json.JSONDecodeError):
        return None
    task_spec = config.get("task_spec")
    if not isinstance(task_spec, dict):
        return None
    compute = task_spec.get("compute")
    if not isinstance(compute, dict):
        return None
    provider = compute.get("provider")
    return provider if isinstance(provider, str) else None


def _record_agent_heartbeat(
    runner_id: str | None,
    capabilities: dict[str, Any] | None = None,
) -> None:
    global _agent_last_seen, _agent_runner_id, _agent_capabilities
    _agent_last_seen = datetime.now(timezone.utc)
    if runner_id:
        normalized_runner_id = runner_id.strip()
        if normalized_runner_id and normalized_runner_id != _agent_runner_id:
            _agent_capabilities = None
        _agent_runner_id = normalized_runner_id or _agent_runner_id
    if capabilities is not None:
        _agent_capabilities = capabilities


@router.get("")
def list_jobs(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project_id: int | None = None,
    version_id: str | None = None,
) -> dict:
    q = select(TrainingJob).where(TrainingJob.owner_id == user.id)
    if project_id is not None:
        q = q.where(TrainingJob.wave_project_id == project_id)
    if version_id is not None:
        q = q.where(TrainingJob.wave_version_id == version_id)
    q = q.order_by(TrainingJob.updated_at.desc())
    rows = db.execute(q).scalars().all()
    return {"ok": True, "data": [jobs_service.job_to_dict(j) for j in rows]}


@router.post("")
def create_job(
    body: JobCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    mode = body.mode.strip().lower()
    status = body.status.strip().lower()
    if mode not in jobs_service.JOB_MODES:
        raise HTTPException(status_code=400, detail=f"无效 mode: {body.mode}")
    if status not in jobs_service.JOB_STATUSES:
        raise HTTPException(status_code=400, detail=f"无效 status: {body.status}")
    if get_settings().wave_local_only:
        if mode != "local":
            raise HTTPException(
                status_code=403, detail="WAVE-client 仅允许本地训练任务"
            )
        raw_spec = (body.hyperparams or {}).get("task_spec")
        if isinstance(raw_spec, dict):
            compute = raw_spec.get("compute")
            if isinstance(compute, dict):
                require_local_compute_provider(str(compute.get("provider") or ""))

    job = TrainingJob(
        owner_id=user.id,
        name=body.name.strip() or "未命名任务",
        mode=mode,
        status=status,
        git_commit=body.git_commit.strip() if body.git_commit else None,
        experiment_id=body.experiment_id.strip() if body.experiment_id else None,
        db_meta_version="meta-1",
        config_json=json.dumps(body.hyperparams) if body.hyperparams else None,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.get("/experiments/{experiment_id}/compare")
def compare_experiment(
    experiment_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project_id: int | None = None,
) -> dict:
    """Compare all runs in one A/B experiment, grouped by deployment release."""
    from app.services.experiment_stats import compare_runs

    q = select(TrainingJob).where(
        TrainingJob.owner_id == user.id,
        TrainingJob.experiment_id == experiment_id.strip(),
    )
    if project_id is not None:
        q = q.where(TrainingJob.wave_project_id == project_id)
    rows = db.execute(q.order_by(TrainingJob.created_at.asc())).scalars().all()
    return {
        "ok": True,
        "data": {
            **compare_runs(rows),
            "project_id": project_id,
            "storage": "project OBS prefix",
        },
    }


@router.get("/experiments/{experiment_id}/export", response_model=None)
def export_experiment(
    experiment_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project_id: int | None = None,
    format: Literal["json", "csv"] = "json",
) -> Response | dict:
    """Export raw per-job comparison rows for offline review."""
    q = select(TrainingJob).where(
        TrainingJob.owner_id == user.id,
        TrainingJob.experiment_id == experiment_id.strip(),
    )
    if project_id is not None:
        q = q.where(TrainingJob.wave_project_id == project_id)
    rows = db.execute(q.order_by(TrainingJob.created_at.asc())).scalars().all()
    from app.services.experiment_stats import run_payload

    payload = [run_payload(db, row) for row in rows]
    if format == "json":
        return {"ok": True, "data": payload}
    import csv
    import io

    output = io.StringIO()
    fields = [
        "job_id",
        "project_id",
        "experiment_id",
        "release_id",
        "status",
        "mode",
        "provider",
        "accelerator",
        "queued_at",
        "started_at",
        "finished_at",
        "queue_duration_ms",
        "training_duration_ms",
        "total_duration_ms",
        "stats_storage_key",
    ]
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for item in payload:
        writer.writerow({key: item.get(key) for key in fields})
    return Response(
        content=output.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="experiment-{experiment_id}.csv"'
        },
    )


@router.post("/agent/claim")
async def claim_next_job(
    body: JobClaimRequest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    """Agent 拉取下一条 queued 任务，并将其标记为 running。"""
    _record_agent_heartbeat(body.runner_id)
    mode = body.mode.strip().lower()
    if mode not in jobs_service.JOB_MODES:
        raise HTTPException(status_code=400, detail=f"无效 mode: {body.mode}")
    if mode != "local":
        raise HTTPException(
            status_code=400,
            detail="本机 Training Agent 只能领取 mode=local 的任务",
        )

    candidates = (
        db.execute(
            select(TrainingJob)
            .where(TrainingJob.mode == mode, TrainingJob.status == "queued")
            .order_by(TrainingJob.created_at.asc())
            .limit(100)
        )
        .scalars()
        .all()
    )
    requested_provider = body.provider.strip() if body.provider else None
    job = next(
        (
            candidate
            for candidate in candidates
            if requested_provider is None
            or _job_compute_provider(candidate) == requested_provider
        ),
        None,
    )
    if not job:
        return {"ok": True, "data": {"claimed": False, "job": None}}

    runner_id = body.runner_id.strip() if body.runner_id else None
    job.status = "running"
    from app.services.experiment_stats import mark_started

    mark_started(job)
    jobs_service.update_metrics_snapshot(
        job,
        {
            "agent_state": "claimed",
            "runner_id": runner_id,
        },
    )
    db.commit()
    db.refresh(job)

    await emit_job_log(
        job.id,
        job.owner_id,
        f"[agent] 任务「{job.name}」已被 {runner_id or 'agent'} 领取并开始运行",
    )
    return {"ok": True, "data": {"claimed": True, "job": jobs_service.job_to_dict(job)}}


@router.post("/agent/heartbeat")
def training_agent_heartbeat(
    body: JobHeartbeatRequest,
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    if body.provider and body.provider.strip() != "local_gpu_agent":
        raise HTTPException(status_code=400, detail="无效 Training Agent provider")
    _record_agent_heartbeat(body.runner_id, body.capabilities)
    return {"ok": True, "data": {"accepted": True}}


@router.get("/agent/status")
def get_training_agent_status(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    now = datetime.now(timezone.utc)
    age_seconds = (
        max(0.0, (now - _agent_last_seen).total_seconds())
        if _agent_last_seen is not None
        else None
    )
    return {
        "ok": True,
        "data": {
            "provider": "local_gpu_agent",
            "configured": bool(get_settings().job_agent_secret),
            "online": age_seconds is not None and age_seconds <= _AGENT_ONLINE_SECONDS,
            "runner_id": _agent_runner_id,
            "last_seen": (
                _agent_last_seen.isoformat() if _agent_last_seen is not None else None
            ),
            "age_seconds": round(age_seconds, 1) if age_seconds is not None else None,
            "capabilities": _agent_capabilities,
        },
    }


@router.get("/{job_id}")
def get_job(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.get("/{job_id}/result")
def get_job_result(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """返回测试页与部署页共用的训练结果和可部署模型契约。"""
    job = _get_owned_job(db, user, job_id)
    snapshot = jobs_service.load_json_object(job.metrics_snapshot_json)
    output_model_id = snapshot.get("output_model_id")
    if not output_model_id and isinstance(snapshot.get("final_metrics"), dict):
        output_model_id = snapshot["final_metrics"].get("output_model_id")
    model = db.get(ModelFile, str(output_model_id)) if output_model_id else None
    if model and model.owner_id != user.id:
        model = None
    return {
        "ok": True,
        "data": {
            "job": jobs_service.job_to_dict(job),
            "status": job.status,
            "test_results": snapshot.get("test_results")
            or snapshot.get("final_metrics")
            or {},
            "artifacts": snapshot.get("artifacts") or [],
            "output_model": (
                {
                    "id": model.id,
                    "filename": model.filename,
                    "size_bytes": model.size_bytes,
                    "wave_project_id": model.wave_project_id,
                    "created_at": (
                        model.created_at.isoformat() if model.created_at else None
                    ),
                }
                if model
                else None
            ),
            "deployment_ready": bool(
                job.status == "succeeded"
                and model
                and model.filename.casefold().endswith(".onnx")
            ),
            "deployment_blocker": snapshot.get("deployment_blocker"),
        },
    }


@router.get("/{job_id}/checkpoints")
def list_job_checkpoints(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id)
    return {"ok": True, "data": jobs_service.list_checkpoints_for_job(job)}


@router.get("/{job_id}/agent/dataset")
def download_agent_dataset(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
):
    """让无后端依赖的本机 Agent 通过回环 API 获取平台内训练数据。"""
    from fastapi.responses import FileResponse
    from starlette.background import BackgroundTask

    from app.schemas.task_spec import TaskSpec
    from app.services.autodl_project_training import prepare_autodl_yolo_dataset

    job = _get_job_or_404(db, job_id)
    config = jobs_service.load_json_object(job.config_json)
    raw_spec = config.get("task_spec")
    if not isinstance(raw_spec, dict):
        raise HTTPException(status_code=400, detail="任务缺少 task_spec")
    task_spec = TaskSpec.model_validate(raw_spec)
    require_local_compute_provider(task_spec.compute.provider)
    prepared = prepare_autodl_yolo_dataset(
        db,
        job.owner_id,
        task_spec,
        get_settings(),
        enforce_transfer_limits=False,
    )
    archive_path = Path(prepared.archive_path)
    return FileResponse(
        archive_path,
        media_type="application/zip",
        filename=f"wave-client-{job_id}-dataset.zip",
        background=BackgroundTask(archive_path.unlink, missing_ok=True),
    )


@router.post("/{job_id}/agent/sync-output")
def sync_agent_output(
    job_id: str,
    body: JobOutputSyncRequest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    """把共享本地目录中的训练产物登记为可测试、可部署模型。"""
    job = _get_job_or_404(db, job_id)
    if job.mode != "local":
        raise HTTPException(status_code=403, detail="仅允许同步本地训练产物")

    from pathlib import Path

    from app.services.training_artifacts import sync_local_training_output

    output_dir = Path(get_settings().data_dir).resolve() / "trainings" / job.id
    summary_path = output_dir / "train_summary.json"
    try:
        summary = (
            json.loads(summary_path.read_text(encoding="utf-8"))
            if summary_path.is_file()
            else None
        )
    except (OSError, json.JSONDecodeError):
        summary = None
    result = sync_local_training_output(
        job.id,
        output_dir,
        summary=summary if isinstance(summary, dict) else None,
        final_metrics=body.final_metrics,
    )
    return {"ok": True, "data": result}


@router.patch("/{job_id}")
def patch_job(
    job_id: str,
    body: JobPatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id)
    if body.status is not None:
        status = body.status.strip().lower()
        if status not in jobs_service.JOB_STATUSES:
            raise HTTPException(status_code=400, detail=f"无效 status: {body.status}")
        job.status = status
    if body.git_commit is not None:
        job.git_commit = body.git_commit.strip() or None
    if body.obs_checkpoint_key is not None:
        job.obs_checkpoint_key = body.obs_checkpoint_key.strip() or None
    db.commit()
    db.refresh(job)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.post("/{job_id}/control")
async def control_job(
    job_id: str,
    body: JobControlRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Apply a constrained control-plane transition for non-provider controls.

    This fixed-schema route keeps native clients away from the broad Job PATCH
    surface. It never claims to pause, resume, or retry a training process by
    itself.
    """
    job = _get_owned_job(db, user, job_id)
    transitions = {
        "pause": ({"running"}, "paused"),
        "resume": ({"paused"}, "queued"),
        "retry": ({"failed", "stopped"}, "queued"),
        "cancel": ({"queued"}, "stopped"),
    }
    allowed_from, target = transitions[body.action]
    if job.status not in allowed_from:
        raise HTTPException(
            status_code=409,
            detail=(
                f"任务状态 {job.status} 不允许执行 {body.action}; "
                f"仅允许从 {', '.join(sorted(allowed_from))} 迁移。"
            ),
        )
    previous = job.status
    job.status = target
    db.commit()
    db.refresh(job)
    await emit_job_log(
        job.id,
        job.owner_id,
        f"[control-plane] {body.action}: {previous} -> {target}; 未直接控制训练进程",
    )
    return {
        "ok": True,
        "data": {
            "job": jobs_service.job_to_dict(job),
            "action": body.action,
            "previous_status": previous,
            "control_plane_only": True,
        },
    }


@router.post("/{job_id}/metrics")
async def ingest_metrics(
    job_id: str,
    body: JobMetricsIngest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    job = _get_job_or_404(db, job_id)
    incoming = body.model_dump(exclude_none=True)
    snapshot = jobs_service.load_json_object(job.metrics_snapshot_json)
    payload = metrics_payload(
        loss=body.loss if body.loss is not None else float(snapshot.get("loss") or 0),
        lr=body.lr,
        epoch=body.epoch,
        job_id=job.id,
    )
    payload.update(incoming)
    metric_history = snapshot.get("metric_history")
    if not isinstance(metric_history, list):
        metric_history = []
    history = [point for point in metric_history if isinstance(point, dict)]
    history.append(payload)
    patch: dict[str, Any] = {
        "agent_state": "running",
        "latest_metrics": payload,
        "metric_history": history[-100:],
    }
    patch.update(incoming)
    jobs_service.update_metrics_snapshot(
        job,
        patch,
    )
    db.commit()
    await emit_job_metrics(job.id, job.owner_id, payload)
    return {"ok": True, "data": {"accepted": True, "job_id": job.id}}


@router.post("/{job_id}/logs")
async def ingest_logs(
    job_id: str,
    body: JobLogIngest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    job = _get_job_or_404(db, job_id)
    lines: list[str] = []
    if body.line and body.line.strip():
        lines.append(body.line.strip())
    if body.lines:
        lines.extend(ln.strip() for ln in body.lines if ln and ln.strip())
    if not lines:
        raise HTTPException(status_code=400, detail="line 或 lines 不能为空")
    snapshot = jobs_service.load_json_object(job.metrics_snapshot_json)
    log_count = int(snapshot.get("log_count") or 0) + len(lines)
    recent_logs = snapshot.get("recent_logs")
    if not isinstance(recent_logs, list):
        recent_logs = []
    recent_lines = [str(line) for line in recent_logs if isinstance(line, str)]
    recent_lines.extend(lines)
    recent_lines = recent_lines[-100:]
    jobs_service.update_metrics_snapshot(
        job,
        {
            "agent_state": "running",
            "last_log": lines[-1],
            "log_count": log_count,
            "recent_logs": recent_lines,
        },
    )
    db.commit()
    for line in lines:
        await emit_job_log(job.id, job.owner_id, line)
    return {
        "ok": True,
        "data": {"accepted": True, "job_id": job.id, "count": len(lines)},
    }


@router.get("/{job_id}/logs")
def read_recent_logs(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    limit: int = Query(default=50, ge=1, le=100),
) -> dict:
    """Return the persisted recent log tail for the owning user.

    Agent ingest keeps only the latest 100 lines in the metrics snapshot. This
    is intentionally a bounded mobile summary, not a full log archive.
    """
    job = _get_owned_job(db, user, job_id)
    snapshot = jobs_service.load_json_object(job.metrics_snapshot_json)
    recent_logs = snapshot.get("recent_logs")
    lines = (
        [str(line) for line in recent_logs if isinstance(line, str)]
        if isinstance(recent_logs, list)
        else []
    )
    if not lines and isinstance(snapshot.get("last_log"), str):
        lines = [str(snapshot["last_log"])]
    return {
        "ok": True,
        "data": {
            "lines": lines[-limit:],
            "log_count": int(snapshot.get("log_count") or len(lines)),
            "retained_count": len(lines),
            "truncated": int(snapshot.get("log_count") or 0) > len(lines),
            "summary_only": True,
        },
    }


@router.post("/{job_id}/start")
async def start_local(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """控制面：标记本地任务为 running，并推送一条日志；不启动真实训练进程。"""
    job = _get_owned_job(db, user, job_id)
    if job.mode != "local":
        raise HTTPException(status_code=409, detail="仅本地模式任务可本地运行")
    if job.status not in ("queued", "paused"):
        raise HTTPException(
            status_code=400,
            detail=f"当前状态 {job.status} 不可启动，需为 queued 或 paused",
        )
    job.status = "running"
    from app.services.experiment_stats import mark_started

    mark_started(job)
    db.commit()
    db.refresh(job)
    await emit_job_log(
        job.id,
        job.owner_id,
        f"[control] 任务「{job.name}」已标记为本地运行，等待 Agent 执行训练",
    )
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.post("/{job_id}/finish")
async def finish_job(
    job_id: str,
    body: JobFinishRequest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    """Agent 回写任务最终状态：succeeded 或 failed。"""
    job = _get_job_or_404(db, job_id)
    status = body.status.strip().lower()
    if status not in jobs_service.FINAL_JOB_STATUSES:
        raise HTTPException(status_code=400, detail="status 必须为 succeeded 或 failed")
    if job.status != "running":
        raise HTTPException(
            status_code=409,
            detail=f"当前状态 {job.status} 不可结束，需为 running",
        )

    job.status = status
    from app.services.experiment_stats import mark_finished, persist_run

    mark_finished(job)
    if body.obs_checkpoint_key is not None:
        job.obs_checkpoint_key = body.obs_checkpoint_key.strip() or None

    patch: dict[str, Any] = {
        "agent_state": status,
        "final_status": status,
    }
    if body.runner_id:
        patch["runner_id"] = body.runner_id.strip()
    if body.message:
        patch["finish_message"] = body.message.strip()
    if body.error:
        patch["error"] = body.error.strip()
    if body.metrics:
        patch["final_metrics"] = body.metrics
        for key in ("epoch", "loss", "lr"):
            if key in body.metrics:
                patch[key] = body.metrics[key]

    jobs_service.update_metrics_snapshot(job, patch)
    persist_run(db, job)
    db.commit()
    db.refresh(job)

    line = body.message or (
        f"[agent] 任务「{job.name}」已完成"
        if status == "succeeded"
        else f"[agent] 任务「{job.name}」执行失败"
    )
    await emit_job_log(job.id, job.owner_id, line)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.post("/{job_id}/migrate")
def migrate(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    require_cloud_operation_allowed()
    job = _get_owned_job(db, user, job_id)
    if job.mode == "cloud":
        raise HTTPException(status_code=409, detail="任务已在云端模式")

    job.mode = "cloud"
    job.status = "queued"
    job.db_meta_version = jobs_service.next_meta_version(job.db_meta_version)
    if not job.obs_checkpoint_key:
        job.obs_checkpoint_key = jobs_service.checkpoint_uri_for_job(job.id)

    db.commit()
    db.refresh(job)
    return {
        "ok": True,
        "data": {
            "accepted": True,
            "job_id": job.id,
            "job": jobs_service.job_to_dict(job),
        },
    }


@router.post("/{job_id}/refresh")
def refresh_job_status(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Phase 3: 轮询云 Provider 真实作业状态并同步到本地 DB。

    仅 cloud 模式任务可用; 本地任务返回 409。
    模拟模式返回模拟状态; live 模式调用真实 Provider API。
    """
    require_cloud_operation_allowed()
    job = _get_owned_job(db, user, job_id)
    if job.mode != "cloud":
        raise HTTPException(status_code=409, detail="仅云端模式任务支持状态同步")

    if not job.remote_job_id:
        return {
            "ok": True,
            "data": {
                "job": jobs_service.job_to_dict(job),
                "synced": False,
                "remote_status": None,
                "provider": None,
                "mode": None,
                "warnings": ["任务尚未获得 remote_job_id，无法同步云状态。"],
                "errors": [],
            },
        }

    # 从 config_json 解析 provider
    config = jobs_service.load_json_object(job.config_json)
    task_spec = config.get("task_spec", {})
    provider = task_spec.get("compute", {}).get("provider", "huawei_modelarts")

    from app.services.compute_providers.provider_registry import query_job_status

    from app.services.user_cloud_credentials import (
        settings_with_user_huawei_credentials,
    )

    settings = settings_with_user_huawei_credentials(db, user)
    result = query_job_status(provider, job.remote_job_id, settings=settings)

    # 同步状态到 DB
    new_status = result.status
    from app.services.experiment_stats import mark_finished, mark_started, persist_run

    changed = bool(new_status and new_status != job.status)
    if changed:
        job.status = new_status
    if job.status == "running" and job.started_at is None:
        mark_started(job)
        changed = True
    if job.status in jobs_service.FINAL_JOB_STATUSES and job.finished_at is None:
        mark_finished(job)
        persist_run(db, job)
        changed = True
    if changed:
        db.commit()
        db.refresh(job)

    return {
        "ok": True,
        "data": {
            "job": jobs_service.job_to_dict(job),
            "synced": result.ok,
            "remote_status": result.status,
            "provider": provider,
            "mode": result.mode,
            "warnings": result.warnings,
            "errors": result.errors,
        },
    }


@router.post("/{job_id}/stop")
def stop_cloud_job(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """停止云端训练作业。

    仅 cloud 模式任务可用; 本地任务返回 409。
    调用 provider_registry.stop_job() → 模拟/真实模式自动分发。
    成功后 job.status 更新为 stopped。
    """
    require_cloud_operation_allowed()
    job = _get_owned_job(db, user, job_id)
    if job.mode != "cloud":
        raise HTTPException(status_code=409, detail="仅云端模式任务支持远程停止")

    if not job.remote_job_id:
        raise HTTPException(
            status_code=409,
            detail="任务尚未获得 remote_job_id，无法发送停止指令。",
        )

    if job.status == "stopped":
        return {
            "ok": True,
            "data": {
                "job": jobs_service.job_to_dict(job),
                "stopped": True,
                "idempotent_replay": True,
                "remote_status": "stopped",
                "provider": _job_compute_provider(job) or "huawei_modelarts",
                "mode": "stored",
                "warnings": [],
                "errors": [],
            },
        }
    if job.status in jobs_service.FINAL_JOB_STATUSES:
        raise HTTPException(
            status_code=409,
            detail=f"任务已处于终态 {job.status}，无需停止。",
        )

    # 从 config_json 解析 provider
    config = jobs_service.load_json_object(job.config_json)
    task_spec = config.get("task_spec", {})
    provider = task_spec.get("compute", {}).get("provider", "huawei_modelarts")

    from app.services.compute_providers.provider_registry import stop_job

    from app.services.user_cloud_credentials import (
        settings_with_user_huawei_credentials,
    )

    settings = settings_with_user_huawei_credentials(db, user)
    result = stop_job(provider, job.remote_job_id, settings=settings)

    # 同步状态到 DB
    if result.ok and result.status:
        job.status = result.status
        from app.services.experiment_stats import mark_finished, persist_run

        if job.status in jobs_service.FINAL_JOB_STATUSES:
            mark_finished(job)
            persist_run(db, job)
        db.commit()
        db.refresh(job)

    return {
        "ok": True,
        "data": {
            "job": jobs_service.job_to_dict(job),
            "stopped": result.ok,
            "idempotent_replay": False,
            "remote_status": result.status,
            "provider": provider,
            "mode": result.mode,
            "warnings": result.warnings,
            "errors": result.errors,
        },
    }
