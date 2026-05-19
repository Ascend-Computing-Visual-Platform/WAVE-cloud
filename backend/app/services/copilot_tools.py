"""Internal tools for Copilot — wraps ORM / editor logic without HTTP."""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db_models import CodeArtsBinding, Dataset, DatasetImage, TrainingJob, User
from app.services import jobs as jobs_service
from app.services.pipeline_config import DslDocument, PipelineConfig


def list_datasets(db: Session, user: User) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(Dataset)
            .where(Dataset.owner_id == user.id)
            .order_by(Dataset.updated_at.desc())
        )
        .scalars()
        .all()
    )
    out: list[dict[str, Any]] = []
    for d in rows:
        cnt = db.execute(
            select(func.count())
            .select_from(DatasetImage)
            .where(DatasetImage.dataset_id == d.id)
        ).scalar_one()
        out.append(
            {
                "id": d.id,
                "name": d.name,
                "image_count": int(cnt or 0),
                "updated_at": (
                    d.updated_at.isoformat()
                    if d.updated_at
                    else d.created_at.isoformat()
                ),
            }
        )
    return out


def create_dataset(db: Session, user: User, name: str) -> dict[str, Any]:
    d = Dataset(owner_id=user.id, name=name.strip() or "未命名")
    db.add(d)
    db.commit()
    db.refresh(d)
    return {"id": d.id, "name": d.name, "image_count": 0}


def list_jobs(db: Session, user: User) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(TrainingJob)
            .where(TrainingJob.owner_id == user.id)
            .order_by(TrainingJob.updated_at.desc())
        )
        .scalars()
        .all()
    )
    return [jobs_service.job_to_dict(j) for j in rows]


def list_train_repos(db: Session, user: User) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(CodeArtsBinding)
            .where(CodeArtsBinding.owner_id == user.id)
            .order_by(CodeArtsBinding.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": r.id,
            "name": r.name,
            "repo_url": r.repo_url,
            "default_branch": r.default_branch,
        }
        for r in rows
    ]


def create_job(
    db: Session,
    user: User,
    name: str,
    git_commit: str | None = None,
) -> dict[str, Any]:
    job = TrainingJob(
        owner_id=user.id,
        name=name.strip() or "Copilot 训练任务",
        mode="local",
        status="queued",
        git_commit=git_commit,
        db_meta_version="meta-1",
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return jobs_service.job_to_dict(job)


def start_job(db: Session, user: User, job_id: str) -> dict[str, Any]:
    job = db.get(TrainingJob, job_id)
    if not job or job.owner_id != user.id:
        raise ValueError("任务不存在")
    if job.mode != "local":
        raise ValueError("仅本地模式任务可本地运行")
    if job.status not in ("queued", "paused"):
        raise ValueError(f"当前状态 {job.status} 不可启动")
    job.status = "running"
    db.commit()
    db.refresh(job)
    return jobs_service.job_to_dict(job)


def migrate_job(db: Session, user: User, job_id: str) -> dict[str, Any]:
    job = db.get(TrainingJob, job_id)
    if not job or job.owner_id != user.id:
        raise ValueError("任务不存在")
    if job.mode == "cloud":
        raise ValueError("任务已在云端模式")
    job.mode = "cloud"
    job.status = "queued"
    job.db_meta_version = jobs_service.next_meta_version(job.db_meta_version)
    if not job.obs_checkpoint_key:
        job.obs_checkpoint_key = jobs_service.checkpoint_uri_for_job(job.id)
    db.commit()
    db.refresh(job)
    return jobs_service.job_to_dict(job)


def validate_workflow(dsl: DslDocument) -> dict[str, Any]:
    node_ids = {n.id for n in dsl.nodes}
    errors: list[str] = []
    for e in dsl.edges:
        if e.source not in node_ids or e.target not in node_ids:
            errors.append(f"edge {e.id} references missing node")
    return {"valid": len(errors) == 0, "errors": errors}


def translate_dsl(dsl: DslDocument) -> dict[str, Any]:
    body = dsl.model_dump()
    preview = (
        "# generated stub\nimport torch\nimport torch.nn as nn\n\n"
        f"# nodes={len(body.get('nodes', []))} edges={len(body.get('edges', []))}\n"
        "class Net(nn.Module):\n    def __init__(self):\n        super().__init__()\n"
        "        self.seq = nn.Sequential(nn.Conv2d(3, 16, 3, padding=1), nn.ReLU())\n"
        "    def forward(self, x):\n        return self.seq(x)\n"
    )
    return {"preview": preview, "commit_hint": "stub"}


def save_pipeline_config(db: Session, session_id: str, config: PipelineConfig) -> None:
    from app.db_models import CopilotSession

    sess = db.get(CopilotSession, session_id)
    if sess:
        sess.pipeline_config_json = config.to_json()
        db.commit()
