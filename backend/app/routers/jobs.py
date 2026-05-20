from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import Project, TrainingJob, User
from app.dependencies import get_current_user, verify_job_agent
from app.services.permission_resolver import perm_at_least, resolve_project_permission
from app.services.resource_access import job_read_allowed, require_job_read, require_job_write
from app.realtime import emit_job_log, emit_job_metrics, metrics_payload
from app.services import jobs as jobs_service

router = APIRouter()


class JobCreate(BaseModel):
    name: str
    git_commit: str | None = None
    mode: str = "local"
    status: str = "queued"
    wave_project_id: int | None = None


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


def _get_owned_job(db: Session, user: User, job_id: str, write: bool = False) -> TrainingJob:
    job = db.get(TrainingJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="任务不存在")
    if write:
        return require_job_write(db, user, job)
    return require_job_read(db, user, job)


def _get_job_or_404(db: Session, job_id: str) -> TrainingJob:
    job = db.get(TrainingJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="任务不存在")
    return job


@router.get("/")
def list_jobs(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    rows = db.execute(
        select(TrainingJob).order_by(TrainingJob.updated_at.desc())
    ).scalars().all()
    visible = [j for j in rows if job_read_allowed(db, user, j)]
    return {"ok": True, "data": [jobs_service.job_to_dict(j) for j in visible]}


@router.post("/")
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
    if body.wave_project_id is not None:
        proj = db.get(Project, body.wave_project_id)
        if not proj:
            raise HTTPException(status_code=400, detail="项目不存在")
        perm = resolve_project_permission(db, user.id, proj.id)
        if not perm_at_least(perm, "write"):
            raise HTTPException(status_code=403, detail="权限不足")

    job = TrainingJob(
        owner_id=user.id,
        name=body.name.strip() or "未命名任务",
        mode=mode,
        status=status,
        git_commit=body.git_commit.strip() if body.git_commit else None,
        db_meta_version="meta-1",
        wave_project_id=body.wave_project_id,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.get("/{job_id}")
def get_job(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id)
    return {"ok": True, "data": jobs_service.job_to_dict(job)}


@router.patch("/{job_id}")
def patch_job(
    job_id: str,
    body: JobPatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id, write=True)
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
    job = _get_owned_job(db, user, job_id, write=True)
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


@router.post("/{job_id}/migrate")
def migrate(
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    job = _get_owned_job(db, user, job_id, write=True)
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
