"""Project version CRUD service — mirrors Roboflow Generate version concept."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.db_models import Dataset, DatasetImage, ProjectVersion, User


def _next_version_num(db: Session, project_id: int) -> int:
    row = db.execute(
        select(func.max(ProjectVersion.version_num)).where(
            ProjectVersion.project_id == project_id
        )
    ).scalar()
    return (row or 0) + 1


def list_project_dataset_image_ids(db: Session, project_id: int) -> list[str]:
    """返回项目关联数据集中的全部图片 ID（按创建时间降序）。"""
    image_count = (
        select(func.count())
        .select_from(DatasetImage)
        .where(DatasetImage.dataset_id == Dataset.id)
        .correlate(Dataset)
        .scalar_subquery()
    )
    dataset = db.execute(
        select(Dataset)
        .where(Dataset.wave_project_id == project_id)
        .order_by(image_count.desc(), Dataset.updated_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if not dataset:
        return []
    return list(
        db.execute(
            select(DatasetImage.id)
            .where(DatasetImage.dataset_id == dataset.id)
            .order_by(DatasetImage.created_at.desc())
        )
        .scalars()
        .all()
    )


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


def _resolve_creator_name(db: Session, user_id: int | None) -> str | None:
    if user_id is None:
        return None
    user = db.get(User, user_id)
    if not user:
        return None
    return user.display_name or user.username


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


def rename_version(
    db: Session, version_id: str, new_name: str
) -> ProjectVersion | None:
    ver = db.get(ProjectVersion, version_id)
    if not ver:
        return None
    ver.name = new_name
    db.commit()
    db.refresh(ver)
    return ver


def delete_version(db: Session, version_id: str) -> bool:
    ver = db.get(ProjectVersion, version_id)
    if not ver:
        return False
    db.delete(ver)
    db.commit()
    return True


def get_version_images(
    db: Session, version_id: str, *, offset: int = 0, limit: int = 20
) -> list[dict[str, Any]]:
    """获取版本中包含的图片列表（分页）。"""
    ver = db.get(ProjectVersion, version_id)
    if not ver or not ver.image_ids_json:
        return []
    image_ids: list[str] = json.loads(ver.image_ids_json)
    page_ids = image_ids[offset : offset + limit]
    if not page_ids:
        return []
    images = (
        db.execute(select(DatasetImage).where(DatasetImage.id.in_(page_ids)))
        .scalars()
        .all()
    )
    img_map = {img.id: img for img in images}
    return [
        _image_dict(img_map.get(iid), include_preview=True)
        for iid in page_ids
        if iid in img_map
    ]


def _image_dict(
    img: DatasetImage | None, *, include_preview: bool = False
) -> dict[str, Any]:
    if img is None:
        return {}
    result: dict[str, Any] = {
        "id": img.id,
        "filename": img.filename,
        "storage_key": img.storage_key,
        "content_type": img.content_type,
        "split": img.split,
        "created_at": img.created_at.isoformat() if img.created_at else None,
    }
    if include_preview:
        from app.auth_utils import create_media_token
        from app.services import obs as obs_service

        url = obs_service.presign_get_url(img.storage_key, 3600)
        if url:
            result["preview_url"] = url
        else:
            token = create_media_token(img.storage_key, 3600)
            result["preview_url"] = f"/api/media/dataset-image?tk={token}"
    return result


def version_dict(v: ProjectVersion, *, db: Session | None = None) -> dict[str, Any]:
    result: dict[str, Any] = {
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
    if db is not None:
        result["created_by_name"] = _resolve_creator_name(db, v.created_by)
    return result
