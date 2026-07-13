"""数据集批量操作服务 — 批量标签、元数据、拆分、空图标记、删除。"""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import Dataset, DatasetImage
from app.services.resource_files import delete_resource_files


def fetch_images_by_ids(
    db: Session,
    dataset: Dataset,
    image_ids: list[str],
) -> list[DatasetImage]:
    """在指定数据集内按 ID 批量获取图片。"""
    return list(
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == dataset.id,
                DatasetImage.id.in_(image_ids),
            )
        )
        .scalars()
        .all()
    )


def bulk_update_tags(
    db: Session,
    dataset: Dataset,
    image_ids: list[str],
    tags: list[str],
    mode: str = "add",
) -> int:
    """批量添加/替换/移除图片标签，返回更新数量。"""
    images = fetch_images_by_ids(db, dataset, image_ids)
    if not images:
        return 0

    updated = 0
    for img in images:
        existing_tags: list[str] = []
        if img.tags_json:
            try:
                existing_tags = json.loads(img.tags_json)
            except json.JSONDecodeError:
                existing_tags = []

        if mode == "replace":
            new_tags = tags
        elif mode == "remove":
            new_tags = [t for t in existing_tags if t not in tags]
        else:  # add
            new_tags = list(set(existing_tags + tags))

        img.tags_json = json.dumps(new_tags, ensure_ascii=False)
        updated += 1

    db.commit()
    return updated


def bulk_update_metadata(
    db: Session,
    dataset: Dataset,
    image_ids: list[str],
    metadata: dict[str, Any],
) -> int:
    """批量更新图片元数据（合并到现有元数据），返回更新数量。"""
    images = fetch_images_by_ids(db, dataset, image_ids)
    if not images:
        return 0

    updated = 0
    for img in images:
        existing_meta: dict[str, Any] = {}
        if img.meta_json:
            try:
                existing_meta = json.loads(img.meta_json)
            except json.JSONDecodeError:
                existing_meta = {}

        existing_meta.update(metadata)
        img.meta_json = json.dumps(existing_meta, ensure_ascii=False)
        updated += 1

    db.commit()
    return updated


VALID_SPLITS = {"train", "val", "test", "unlabeled"}


def bulk_update_split(
    db: Session,
    dataset: Dataset,
    image_ids: list[str],
    split: str,
) -> tuple[int, str]:
    """批量设置图片拆分标签，返回 (更新数, split)。"""
    if split not in VALID_SPLITS:
        raise ValueError(f"无效的划分类型，支持: {', '.join(sorted(VALID_SPLITS))}")

    images = fetch_images_by_ids(db, dataset, image_ids)
    if not images:
        return 0, split

    updated = 0
    for img in images:
        img.split = split
        updated += 1

    db.commit()
    return updated, split


def bulk_mark_empty(
    db: Session,
    dataset: Dataset,
    image_ids: list[str],
    is_empty: bool = True,
) -> tuple[int, bool]:
    """批量标记图片为空图，返回 (更新数, is_empty)。"""
    images = fetch_images_by_ids(db, dataset, image_ids)
    if not images:
        return 0, is_empty

    updated = 0
    for img in images:
        img.is_empty = is_empty
        updated += 1

    db.commit()
    return updated, is_empty


def bulk_delete_images(
    db: Session,
    dataset: Dataset,
    image_ids: list[str],
) -> int:
    """批量删除图片（含关联标注任务和存储文件），返回删除数量。"""
    images = fetch_images_by_ids(db, dataset, image_ids)
    if not images:
        return 0

    deleted = 0
    for img in images:
        if img.task:
            db.delete(img.task)
        owner = getattr(dataset, "owner", None)
        delete_resource_files(
            db,
            owner=owner,
            resource_type="dataset_image",
            resource_id=img.id,
        )

        db.delete(img)
        deleted += 1

    db.commit()
    return deleted
