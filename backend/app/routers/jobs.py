from __future__ import annotations

import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import TrainingJob, User
from app.dependencies import get_current_user, verify_job_agent
from app.realtime import emit_job_log, emit_job_metrics, metrics_payload
from app.services import jobs as jobs_service

router = APIRouter()


class JobCreate(BaseModel):
    name: str
    git_commit: str | None = None
    mode: str = "local"
    status: str = "queued"
    hyperparams: dict | None = None


class JobPatch(BaseModel):
    status: str | None = None
    git_commit: str | None = None
    obs_checkpoint_key: str | None = None


class JobMetricsIngest(BaseModel):
    loss: float
    lr: float | None = None
    epoch: float | None = None


class JobLogIngest(BaseModel):
    line: str | None = None
    lines: list[str] | None = None


class JobClaimRequest(BaseModel):
    mode: str = "local"
    runner_id: str | None = None


class JobFinishRequest(BaseModel):
    status: str
    runner_id: str | None = None
    message: str | None = None
    error: str | None = None
    metrics: dict[str, Any] | None = None
    obs_checkpoint_key: str | None = None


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

    job = TrainingJob(
        owner_id=user.id,
        name=body.name.strip() or "未命名任务",
        mode=mode,
        status=status,
        git_commit=body.git_commit.strip() if body.git_commit else None,
        db_meta_version="meta-1",
        config_json=json.dumps(body.hyperparams) if body.hyperparams else None,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.post("/agent/claim")
async def claim_next_job(
    body: JobClaimRequest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    """Agent 拉取下一条 queued 任务，并将其标记为 running。"""
    mode = body.mode.strip().lower()
    if mode not in jobs_service.JOB_MODES:
        raise HTTPException(status_code=400, detail=f"无效 mode: {body.mode}")

    job = (
        db.execute(
            select(TrainingJob)
            .where(TrainingJob.mode == mode, TrainingJob.status == "queued")
            .order_by(TrainingJob.created_at.asc())
            .limit(1)
        )
        .scalars()
        .first()
    )
    if not job:
        return {"ok": True, "data": {"claimed": False, "job": None}}

    runner_id = body.runner_id.strip() if body.runner_id else None
    job.status = "running"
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


@router.get("/{job_id}")
def get_job(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.get("/{job_id}/checkpoints")
def list_job_checkpoints(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id)
    return {"ok": True, "data": jobs_service.list_checkpoints_for_job(job)}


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


@router.post("/{job_id}/metrics")
async def ingest_metrics(
    job_id: str,
    body: JobMetricsIngest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(verify_job_agent)],
) -> dict:
    job = _get_job_or_404(db, job_id)
    payload = metrics_payload(
        loss=body.loss,
        lr=body.lr,
        epoch=body.epoch,
        job_id=job.id,
    )
    jobs_service.update_metrics_snapshot(
        job,
        {
            "agent_state": "running",
            "latest_metrics": payload,
            "epoch": payload["epoch"],
            "loss": payload["loss"],
            "lr": payload["lr"],
        },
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
    jobs_service.update_metrics_snapshot(
        job,
        {
            "agent_state": "running",
            "last_log": lines[-1],
            "log_count": log_count,
        },
    )
    db.commit()
    for line in lines:
        await emit_job_log(job.id, job.owner_id, line)
    return {
        "ok": True,
        "data": {"accepted": True, "job_id": job.id, "count": len(lines)},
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
    job = _get_owned_job(db, user, job_id)
    if job.mode != "cloud":
        raise HTTPException(status_code=409, detail="仅云端模式任务支持状态同步")

    if not job.remote_job_id:
        return {
            "ok": True,
            "data": {
                "job": jobs_service.job_to_dict(job),
                "synced": False,
                "warnings": ["任务尚未获得 remote_job_id，无法同步云状态。"],
            },
        }

    # 从 config_json 解析 provider
    config = jobs_service.load_json_object(job.config_json)
    task_spec = config.get("task_spec", {})
    provider = task_spec.get("compute", {}).get("provider", "huawei_modelarts")

    from app.services.compute_providers.provider_registry import query_job_status

    result = query_job_status(provider, job.remote_job_id)

    # 同步状态到 DB
    new_status = result.status
    if new_status and new_status != job.status:
        job.status = new_status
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
    job = _get_owned_job(db, user, job_id)
    if job.mode != "cloud":
        raise HTTPException(status_code=409, detail="仅云端模式任务支持远程停止")

    if not job.remote_job_id:
        raise HTTPException(
            status_code=409,
            detail="任务尚未获得 remote_job_id，无法发送停止指令。",
        )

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

    result = stop_job(provider, job.remote_job_id)

    # 同步状态到 DB
    if result.ok and result.status:
        job.status = result.status
        db.commit()
        db.refresh(job)

    return {
        "ok": True,
        "data": {
            "job": jobs_service.job_to_dict(job),
            "stopped": result.ok,
            "remote_status": result.status,
            "provider": provider,
            "mode": result.mode,
            "warnings": result.warnings,
            "errors": result.errors,
        },
    }
