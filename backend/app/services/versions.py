"""Project version CRUD service — mirrors Roboflow Generate version concept."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.db_models import ProjectVersion


def _next_version_num(db: Session, project_id: int) -> int:
    row = db.execute(
        select(func.max(ProjectVersion.version_num)).where(
            ProjectVersion.project_id == project_id
        )
    ).scalar()
    return (row or 0) + 1


def list_versions(db: Session, project_id: int) -> list[ProjectVersion]:
    return (
        db.execute(
            select(ProjectVersion)
            .where(ProjectVersion.project_id == project_id)
            .order_by(ProjectVersion.version_num.desc())
        )
        .scalars()
        .all()
    )


def get_version(db: Session, version_id: str) -> ProjectVersion | None:
    return db.get(ProjectVersion, version_id)


def create_version(
    db: Session,
    *,
    project_id: int,
    user_id: int | None,
    name: str,
    notes: str | None = None,
    image_ids: list[str] | None = None,
    image_count: int = 0,
    class_count: int = 0,
    train_count: int = 0,
    valid_count: int = 0,
    test_count: int = 0,
    resize_strategy: str = "stretch_512x512",
    preprocessing: list[dict[str, Any]] | None = None,
    augmentation: list[dict[str, Any]] | None = None,
) -> ProjectVersion:
    ver = ProjectVersion(
        project_id=project_id,
        version_num=_next_version_num(db, project_id),
        name=name,
        notes=notes,
        status="ready",
        image_count=image_count,
        class_count=class_count,
        train_count=train_count,
        valid_count=valid_count,
        test_count=test_count,
        resize_strategy=resize_strategy,
        preprocessing_json=json.dumps(preprocessing) if preprocessing else None,
        augmentation_json=json.dumps(augmentation) if augmentation else None,
        image_ids_json=json.dumps(image_ids) if image_ids else None,
        created_by=user_id,
    )
    db.add(ver)
    db.commit()
    db.refresh(ver)
    return ver


def version_dict(v: ProjectVersion) -> dict[str, Any]:
    return {
        "id": v.id,
        "version_num": v.version_num,
        "name": v.name,
        "notes": v.notes,
        "status": v.status,
        "image_count": v.image_count,
        "class_count": v.class_count,
        "train_count": v.train_count,
        "valid_count": v.valid_count,
        "test_count": v.test_count,
        "resize_strategy": v.resize_strategy,
        "preprocessing": (
            json.loads(v.preprocessing_json) if v.preprocessing_json else []
        ),
        "augmentation": json.loads(v.augmentation_json) if v.augmentation_json else [],
        "created_by": v.created_by,
        "created_at": v.created_at.isoformat() if v.created_at else None,
    }
