"""用户级资源与 wave_project_id 的访问校验。"""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db_models import Dataset, TrainingJob, User
from app.services.permission_resolver import perm_at_least, resolve_project_permission


def dataset_read_allowed(db: Session, user: User, dataset: Dataset) -> bool:
    if dataset.owner_id == user.id:
        return True
    if dataset.wave_project_id:
        perm = resolve_project_permission(db, user.id, dataset.wave_project_id)
        return perm_at_least(perm, "read")
    return False


def dataset_write_allowed(db: Session, user: User, dataset: Dataset) -> bool:
    if dataset.owner_id == user.id and not dataset.wave_project_id:
        return True
    if dataset.wave_project_id:
        perm = resolve_project_permission(db, user.id, dataset.wave_project_id)
        return perm_at_least(perm, "write")
    return dataset.owner_id == user.id


def require_dataset_read(db: Session, user: User, dataset: Dataset) -> Dataset:
    if not dataset_read_allowed(db, user, dataset):
        raise HTTPException(status_code=403, detail="权限不足")
    return dataset


def require_dataset_write(db: Session, user: User, dataset: Dataset) -> Dataset:
    if not dataset_write_allowed(db, user, dataset):
        raise HTTPException(status_code=403, detail="权限不足")
    return dataset


def job_read_allowed(db: Session, user: User, job: TrainingJob) -> bool:
    if job.owner_id == user.id:
        return True
    if job.wave_project_id:
        perm = resolve_project_permission(db, user.id, job.wave_project_id)
        return perm_at_least(perm, "read")
    return False


def job_write_allowed(db: Session, user: User, job: TrainingJob) -> bool:
    if job.owner_id == user.id and not job.wave_project_id:
        return True
    if job.wave_project_id:
        perm = resolve_project_permission(db, user.id, job.wave_project_id)
        return perm_at_least(perm, "write")
    return job.owner_id == user.id


def require_job_read(db: Session, user: User, job: TrainingJob) -> TrainingJob:
    if not job_read_allowed(db, user, job):
        raise HTTPException(status_code=403, detail="权限不足")
    return job


def require_job_write(db: Session, user: User, job: TrainingJob) -> TrainingJob:
    if not job_write_allowed(db, user, job):
        raise HTTPException(status_code=403, detail="权限不足")
    return job
