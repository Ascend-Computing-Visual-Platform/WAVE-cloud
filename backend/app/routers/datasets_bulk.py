from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User
from app.dependencies import get_current_user
from app.services.resource_access import require_dataset_write
from app.services.dataset_bulk import (
    bulk_delete_images as svc_bulk_delete,
    bulk_mark_empty as svc_bulk_mark_empty,
    bulk_update_metadata as svc_bulk_update_metadata,
    bulk_update_split as svc_bulk_update_split,
    bulk_update_tags as svc_bulk_update_tags,
)

from .datasets import _resolve_dataset

router = APIRouter()


# ============================================================
# 批量操作请求模型
# ============================================================


class BulkImageAction(BaseModel):
    image_ids: list[str]
    project_slug: str | None = None


class BulkTagAction(BaseModel):
    image_ids: list[str]
    tags: list[str]
    mode: str = "add"  # add | replace | remove
    project_slug: str | None = None


class BulkMetadataAction(BaseModel):
    image_ids: list[str]
    metadata: dict[str, Any]
    project_slug: str | None = None


class BulkSplitAction(BaseModel):
    image_ids: list[str]
    split: str  # train | val | test | unlabeled
    project_slug: str | None = None


class BulkEmptyAction(BaseModel):
    image_ids: list[str]
    is_empty: bool = True
    project_slug: str | None = None


# ============================================================
# 批量操作端点
# ============================================================


@router.post("/{dataset_id}/images/tags")
def bulk_update_tags(
    dataset_id: str,
    body: BulkTagAction,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批量添加/替换/移除图片标签。"""
    d = _resolve_dataset(
        db, dataset_id=dataset_id, project_slug=body.project_slug, user=user
    )
    require_dataset_write(db, user, d)
    updated = svc_bulk_update_tags(db, d, body.image_ids, body.tags, body.mode)
    if updated == 0:
        raise HTTPException(status_code=404, detail="未找到指定图片")
    return {"ok": True, "data": {"updated": updated}}


@router.post("/{dataset_id}/images/metadata")
def bulk_update_metadata(
    dataset_id: str,
    body: BulkMetadataAction,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批量更新图片元数据（合并到现有元数据）。"""
    d = _resolve_dataset(
        db, dataset_id=dataset_id, project_slug=body.project_slug, user=user
    )
    require_dataset_write(db, user, d)
    updated = svc_bulk_update_metadata(db, d, body.image_ids, body.metadata)
    if updated == 0:
        raise HTTPException(status_code=404, detail="未找到指定图片")
    return {"ok": True, "data": {"updated": updated}}


@router.post("/{dataset_id}/images/split")
def bulk_update_split(
    dataset_id: str,
    body: BulkSplitAction,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批量设置图片的数据集划分（train/val/test/unlabeled）。"""
    d = _resolve_dataset(
        db, dataset_id=dataset_id, project_slug=body.project_slug, user=user
    )
    require_dataset_write(db, user, d)
    try:
        updated, split = svc_bulk_update_split(db, d, body.image_ids, body.split)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if updated == 0:
        raise HTTPException(status_code=404, detail="未找到指定图片")
    return {"ok": True, "data": {"updated": updated, "split": split}}


@router.post("/{dataset_id}/images/empty")
def bulk_mark_empty(
    dataset_id: str,
    body: BulkEmptyAction,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批量标记图片为空图（无标注对象）。"""
    d = _resolve_dataset(
        db, dataset_id=dataset_id, project_slug=body.project_slug, user=user
    )
    require_dataset_write(db, user, d)
    updated, is_empty = svc_bulk_mark_empty(db, d, body.image_ids, body.is_empty)
    if updated == 0:
        raise HTTPException(status_code=404, detail="未找到指定图片")
    return {"ok": True, "data": {"updated": updated, "is_empty": is_empty}}


@router.delete("/{dataset_id}/images")
def bulk_delete_images(
    dataset_id: str,
    body: BulkImageAction,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批量删除图片（同时删除关联的标注任务和存储文件）。"""
    d = _resolve_dataset(
        db, dataset_id=dataset_id, project_slug=body.project_slug, user=user
    )
    require_dataset_write(db, user, d)
    deleted = svc_bulk_delete(db, d, body.image_ids)
    return {"ok": True, "data": {"deleted": deleted}}
