"""数据集浏览 — 筛选维度聚合、过滤、排序与分页。"""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth_utils import create_media_token
from app.db_models import AnnotationTask, Dataset, DatasetImage
from app.services import obs as obs_service

VALID_SPLITS = ("train", "val", "test", "unlabeled")
VALID_SORTS = ("newest", "oldest", "name")


def _parse_json(value: str | None, default: Any) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return default


def _preview_url(
    img: DatasetImage, obs_client: obs_service.UserObsClient | None = None
) -> str:
    url = (
        obs_client.presign_get_url(img.storage_key, 3600)
        if obs_client
        else obs_service.presign_get_url(img.storage_key, 3600)
    )
    if url:
        return url
    token = create_media_token(img.storage_key, 3600)
    return f"/api/media/dataset-image?tk={token}"


def extract_classes_from_annotation(annotation: dict[str, Any] | None) -> list[str]:
    if not annotation:
        return []
    labels: set[str] = set()
    for item in annotation.get("result", []):
        if not isinstance(item, dict):
            continue
        value = item.get("value", {})
        if not isinstance(value, dict):
            continue
        raw = value.get("label") or value.get("labels")
        if isinstance(raw, str) and raw:
            labels.add(raw)
        elif isinstance(raw, list):
            labels.update(str(x) for x in raw if x)
    return sorted(labels)


def _dataset_label_classes(dataset: Dataset) -> list[str]:
    config = _parse_json(dataset.label_config_json, {})
    if not isinstance(config, dict):
        return []
    raw = config.get("labels", [])
    if not isinstance(raw, list):
        return []
    return sorted({str(x) for x in raw if x})


def _serialize_image(
    img: DatasetImage,
    *,
    annotated: bool,
    classes: list[str],
    obs_client: obs_service.UserObsClient | None = None,
) -> dict[str, Any]:
    return {
        "id": img.id,
        "filename": img.filename,
        "created_at": img.created_at.isoformat() if img.created_at else None,
        "annotated": annotated,
        "tags": _parse_json(img.tags_json, []),
        "metadata": _parse_json(img.meta_json, {}),
        "split": img.split,
        "is_empty": img.is_empty,
        "classes": classes,
        "preview_url": _preview_url(img, obs_client),
    }


def build_browse_facets(
    images: list[DatasetImage],
    image_classes: dict[str, list[str]],
    dataset: Dataset,
) -> dict[str, Any]:
    split_counts = {split: 0 for split in VALID_SPLITS}
    unassigned = 0
    tag_set: set[str] = set()
    class_set: set[str] = set(_dataset_label_classes(dataset))

    for img in images:
        split = (img.split or "").strip()
        if split in split_counts:
            split_counts[split] += 1
        else:
            unassigned += 1

        for tag in _parse_json(img.tags_json, []):
            if isinstance(tag, str) and tag:
                tag_set.add(tag)

        for cls in image_classes.get(img.id, []):
            class_set.add(cls)

    splits = [{"value": value, "count": split_counts[value]} for value in VALID_SPLITS]
    if unassigned:
        splits.append({"value": None, "count": unassigned})

    return {
        "splits": splits,
        "tags": sorted(tag_set),
        "classes": sorted(class_set),
        "total_images": len(images),
    }


def _matches_filters(
    img: DatasetImage,
    *,
    search_query: str,
    filename_filter: str,
    split_filter: str | None,
    tag_filter: str | None,
    class_filter: str | None,
    image_classes: dict[str, list[str]],
) -> bool:
    name = img.filename.lower()
    image_id = img.id.lower()

    if search_query:
        q = search_query.lower()
        if q not in name and q not in image_id:
            return False

    if filename_filter:
        needle = filename_filter.lower()
        if needle not in name:
            return False

    if split_filter:
        if split_filter == "unassigned":
            if img.split:
                return False
        elif (img.split or "") != split_filter:
            return False

    if tag_filter:
        tags = _parse_json(img.tags_json, [])
        if not isinstance(tags, list) or tag_filter not in tags:
            return False

    if class_filter:
        if class_filter not in image_classes.get(img.id, []):
            return False

    return True


def _sort_images(images: list[DatasetImage], sort_by: str) -> list[DatasetImage]:
    if sort_by == "name":
        return sorted(images, key=lambda x: x.filename.lower())
    if sort_by == "oldest":
        return sorted(
            images,
            key=lambda x: x.created_at.isoformat() if x.created_at else "",
        )
    # newest — DB 默认按 created_at 降序
    return sorted(
        images,
        key=lambda x: x.created_at.isoformat() if x.created_at else "",
        reverse=True,
    )


def browse_dataset_images(
    db: Session,
    dataset: Dataset,
    *,
    search_query: str = "",
    filename_filter: str = "",
    split_filter: str | None = None,
    tag_filter: str | None = None,
    class_filter: str | None = None,
    sort_by: str = "newest",
    page: int = 1,
    page_size: int = 50,
    obs_client: obs_service.UserObsClient | None = None,
) -> dict[str, Any]:
    if sort_by not in VALID_SORTS:
        sort_by = "newest"
    page = max(1, page)
    page_size = min(max(1, page_size), 100)

    imgs = (
        db.execute(
            select(DatasetImage)
            .where(DatasetImage.dataset_id == dataset.id)
            .order_by(DatasetImage.created_at.desc())
        )
        .scalars()
        .all()
    )

    tasks = (
        db.execute(
            select(AnnotationTask).where(AnnotationTask.dataset_id == dataset.id)
        )
        .scalars()
        .all()
    )
    task_by_image = {t.image_id: t for t in tasks}

    image_classes: dict[str, list[str]] = {}
    annotated_map: dict[str, bool] = {}
    for img in imgs:
        task = task_by_image.get(img.id)
        ann = None
        if task and task.annotation_json:
            ann = _parse_json(task.annotation_json, None)
        image_classes[img.id] = extract_classes_from_annotation(
            ann if isinstance(ann, dict) else None
        )
        annotated_map[img.id] = task is not None and task.status == "completed"

    facets = build_browse_facets(imgs, image_classes, dataset)

    filtered = [
        img
        for img in imgs
        if _matches_filters(
            img,
            search_query=search_query.strip(),
            filename_filter=filename_filter.strip(),
            split_filter=split_filter,
            tag_filter=tag_filter,
            class_filter=class_filter,
            image_classes=image_classes,
        )
    ]
    filtered = _sort_images(filtered, sort_by)

    total = len(filtered)
    total_pages = max(1, (total + page_size - 1) // page_size)
    safe_page = min(page, total_pages)
    start = (safe_page - 1) * page_size
    page_items = filtered[start : start + page_size]

    return {
        "facets": facets,
        "images": [
            _serialize_image(
                img,
                annotated=annotated_map.get(img.id, False),
                classes=image_classes.get(img.id, []),
                obs_client=obs_client,
            )
            for img in page_items
        ],
        "pagination": {
            "page": safe_page,
            "page_size": page_size,
            "total": total,
            "total_pages": total_pages,
        },
    }
