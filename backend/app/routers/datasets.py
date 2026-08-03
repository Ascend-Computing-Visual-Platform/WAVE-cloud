from __future__ import annotations

import io
import json
import re
import zipfile
from pathlib import Path
from typing import Annotated, Any, Literal
from xml.etree import ElementTree

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth_utils import create_media_token
from app.database import get_db
from app.db_models import (
    AnnotationTask,
    Dataset,
    DatasetImage,
    Project,
    ResourceFile,
    User,
)
from app.dependencies import get_current_user
from app.services.resource_access import (
    dataset_read_allowed,
    require_dataset_read,
    require_dataset_write,
)
from app.services.resource_files import (
    delete_resource_files,
    delete_storage_key,
    read_storage_key,
    record_resource_file,
    storage_backend,
)
from app.services.permission_resolver import perm_at_least, resolve_project_permission
from app.services import obs as obs_service
from app.services.user_cloud_credentials import get_user_obs_credentials
from app.services.annotation_detection import detect_annotations_batch
from app.services.dataset_browse import browse_dataset_images
from app.services.dataset_bulk import fetch_images_by_ids
from app.storage_local import new_storage_key, storage_path_segment, write_local_file

router = APIRouter()


def _dataset_for_project(db: Session, project_id: int) -> Dataset | None:
    image_count = (
        select(func.count())
        .select_from(DatasetImage)
        .where(DatasetImage.dataset_id == Dataset.id)
        .correlate(Dataset)
        .scalar_subquery()
    )
    return db.execute(
        select(Dataset)
        .where(Dataset.wave_project_id == project_id)
        .order_by(image_count.desc(), Dataset.updated_at.desc())
        .limit(1)
    ).scalar_one_or_none()


def _resolve_dataset(
    db: Session,
    dataset_id: str | None = None,
    project_slug: str | None = None,
    user: User | None = None,
) -> Dataset:
    """通过 dataset_id 或 project_slug 查找数据集（不存在则自动创建）。"""
    if dataset_id:
        d = db.get(Dataset, dataset_id)
        if d:
            return d

    project = None
    if project_slug:
        project = db.execute(
            select(Project).where(Project.slug == project_slug)
        ).scalar_one_or_none()
    elif dataset_id:
        # dataset_id 可能就是 project_slug
        project = db.execute(
            select(Project).where(Project.slug == dataset_id)
        ).scalar_one_or_none()

    if project:
        d = _dataset_for_project(db, project.id)
        if d:
            return d
        # 自动创建数据集
        owner_id = (user.id if user else None) or project.created_by or 1
        d = Dataset(
            owner_id=owner_id,
            name=project.name,
            wave_project_id=project.id,
        )
        db.add(d)
        db.commit()
        db.refresh(d)
        return d

    raise HTTPException(status_code=404, detail="数据集不存在")


class DatasetCreate(BaseModel):
    name: str
    label_config: dict[str, Any] | None = None  # e.g. {"labels": ["cat","dog"]}
    wave_project_id: int | None = None


class DatasetPatch(BaseModel):
    name: str | None = None
    label_config: dict[str, Any] | None = None


class AnnotationPayload(BaseModel):
    image_id: str
    width: int
    height: int
    boxes: list[dict[str, Any]] = []
    polygons: list[dict[str, Any]] = []


class AnnotationStatusPayload(BaseModel):
    image_ids: list[str]


class ImageAnnotationsQuery(BaseModel):
    image_ids: list[str]
    project_slug: str | None = None


class TaskPatch(BaseModel):
    status: str | None = None


# ============================================================
# 数据集 CRUD 端点
# ============================================================


@router.get("")
def list_datasets(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    rows = (
        db.execute(select(Dataset).order_by(Dataset.updated_at.desc())).scalars().all()
    )
    out = []
    for d in rows:
        if not dataset_read_allowed(db, user, d):
            continue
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
                "wave_project_id": d.wave_project_id,
            }
        )
    return {"ok": True, "data": out}


@router.get("/{dataset_id}")
def get_dataset(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_read(db, user, d)
    cnt = db.execute(
        select(func.count())
        .select_from(DatasetImage)
        .where(DatasetImage.dataset_id == d.id)
    ).scalar_one()
    label_config = None
    if d.label_config_json:
        try:
            label_config = json.loads(d.label_config_json)
        except json.JSONDecodeError:
            label_config = None
    return {
        "ok": True,
        "data": {
            "id": d.id,
            "name": d.name,
            "image_count": int(cnt or 0),
            "updated_at": (
                d.updated_at.isoformat() if d.updated_at else d.created_at.isoformat()
            ),
            "wave_project_id": d.wave_project_id,
            "label_config": label_config,
        },
    }


@router.post("")
def create_dataset(
    body: DatasetCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    if body.wave_project_id is not None:
        proj = db.get(Project, body.wave_project_id)
        if not proj:
            raise HTTPException(status_code=400, detail="项目不存在")
        perm = resolve_project_permission(db, user.id, proj.id)
        if not perm_at_least(perm, "write"):
            raise HTTPException(status_code=403, detail="权限不足")
        existing = _dataset_for_project(db, proj.id)
        if existing:
            lc_existing = (
                json.loads(existing.label_config_json)
                if existing.label_config_json
                else None
            )
            return {
                "ok": True,
                "data": {
                    "id": existing.id,
                    "name": existing.name,
                    "image_count": db.execute(
                        select(func.count())
                        .select_from(DatasetImage)
                        .where(DatasetImage.dataset_id == existing.id)
                    ).scalar_one()
                    or 0,
                    "updated_at": (
                        existing.updated_at.isoformat()
                        if existing.updated_at
                        else existing.created_at.isoformat()
                    ),
                    "wave_project_id": existing.wave_project_id,
                    "label_config": lc_existing,
                },
            }
    lc = json.dumps(body.label_config) if body.label_config is not None else None
    d = Dataset(
        owner_id=user.id,
        name=body.name.strip() or "未命名",
        label_config_json=lc,
        wave_project_id=body.wave_project_id,
    )
    db.add(d)
    db.commit()
    db.refresh(d)
    return {
        "ok": True,
        "data": {
            "id": d.id,
            "name": d.name,
            "image_count": 0,
            "updated_at": (
                d.updated_at.isoformat() if d.updated_at else d.created_at.isoformat()
            ),
        },
    }


# ============================================================
# 数据集浏览端点
# ============================================================


@router.patch("/{dataset_id}")
def update_dataset(
    dataset_id: str,
    body: DatasetPatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_write(db, user, d)
    if body.name is not None:
        d.name = body.name.strip() or "Untitled dataset"
    if body.label_config is not None:
        d.label_config_json = json.dumps(body.label_config, ensure_ascii=False)
    db.commit()
    db.refresh(d)

    label_config = None
    if d.label_config_json:
        try:
            label_config = json.loads(d.label_config_json)
        except json.JSONDecodeError:
            label_config = None
    cnt = db.execute(
        select(func.count())
        .select_from(DatasetImage)
        .where(DatasetImage.dataset_id == d.id)
    ).scalar_one()
    return {
        "ok": True,
        "data": {
            "id": d.id,
            "name": d.name,
            "image_count": int(cnt or 0),
            "updated_at": (
                d.updated_at.isoformat() if d.updated_at else d.created_at.isoformat()
            ),
            "wave_project_id": d.wave_project_id,
            "label_config": label_config,
        },
    }


@router.get("/{dataset_id}/browse")
def browse_dataset(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project_slug: str | None = Query(None),
    q: str = Query(""),
    filename: str = Query(""),
    split: str | None = Query(None),
    tag: str | None = Query(None),
    class_name: str | None = Query(None, alias="class"),
    sort: str = Query("newest"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
) -> dict:
    """数据集浏览 — 返回筛选维度、过滤后的图片列表与分页信息。"""
    d = _resolve_dataset(
        db,
        dataset_id=dataset_id,
        project_slug=project_slug,
        user=user,
    )
    require_dataset_read(db, user, d)
    obs_client = obs_service.UserObsClient(get_user_obs_credentials(db, user))
    data = browse_dataset_images(
        db,
        d,
        obs_client=obs_client,
        search_query=q,
        filename_filter=filename,
        split_filter=split,
        tag_filter=tag,
        class_filter=class_name,
        sort_by=sort,
        page=page,
        page_size=page_size,
    )
    return {"ok": True, "data": data}


# ============================================================
# 图片管理端点
# ============================================================


@router.get("/{dataset_id}/images")
def list_images(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_read(db, user, d)
    imgs = (
        db.execute(select(DatasetImage).where(DatasetImage.dataset_id == d.id))
        .scalars()
        .all()
    )

    # 批量检测外部标注文件（YOLO txt / VOC XML / COCO JSON / CSV / JSONL）
    storage_keys = [x.storage_key for x in imgs]
    file_annotations = detect_annotations_batch(storage_keys, d.id)

    return {
        "ok": True,
        "data": [
            {
                "id": x.id,
                "filename": x.filename,
                "created_at": x.created_at.isoformat() if x.created_at else None,
                # 数据库标注任务已完成，或存储中存在外部标注文件
                "annotated": (
                    (x.task is not None and x.task.status == "completed")
                    or file_annotations.get(x.storage_key, (False, "none"))[0]
                ),
                "tags": json.loads(x.tags_json) if x.tags_json else [],
                "metadata": json.loads(x.meta_json) if x.meta_json else {},
                "split": x.split,
                "is_empty": x.is_empty,
            }
            for x in imgs
        ],
    }


@router.post("/{dataset_id}/images")
async def upload_image(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    file: UploadFile = File(...),
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_write(db, user, d)
    raw = await file.read()
    if not raw:
        return {"ok": False, "error": "空文件"}
    fname = file.filename or "image.bin"
    project_name = None
    if d.wave_project_id is not None:
        project_name = db.scalar(
            select(Project.name).where(Project.id == d.wave_project_id)
        )
    project_segment = storage_path_segment(project_name or d.name)
    key = new_storage_key(f"datasets/{project_segment}", fname)
    content_type = file.content_type
    obs_client = obs_service.UserObsClient(get_user_obs_credentials(db, user))
    if obs_client.configured():
        backend = "obs"
        put_object = obs_client.put_object_bytes
    elif obs_service.obs_configured():
        backend = "obs"
        put_object = obs_service.put_object_bytes
    else:
        backend = "local"
        put_object = write_local_file

    stored = False
    try:
        put_object(key, raw, content_type)
        stored = True

        img = DatasetImage(
            dataset_id=dataset_id,
            filename=fname,
            storage_key=key,
            content_type=content_type,
        )
        db.add(img)
        db.flush()
        record_resource_file(
            db,
            owner=user,
            resource_type="dataset_image",
            resource_id=img.id,
            storage_key=key,
            filename=fname,
            content_type=content_type,
            size_bytes=len(raw),
            storage_backend_override=backend,
        )
        task = AnnotationTask(dataset_id=dataset_id, image_id=img.id, status="pending")
        db.add(task)
        db.commit()
    except Exception:
        db.rollback()
        if stored:
            delete_storage_key(db, user, key, backend)
        raise
    return {"ok": True, "data": {"image_id": img.id, "task_id": task.id}}


@router.delete("/{dataset_id}")
def delete_dataset(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_write(db, user, d)
    images = (
        db.execute(select(DatasetImage).where(DatasetImage.dataset_id == d.id))
        .scalars()
        .all()
    )
    deleted_files = 0
    for img in images:
        deleted_files += delete_resource_files(
            db,
            owner=user,
            resource_type="dataset_image",
            resource_id=img.id,
        )
    db.delete(d)
    db.commit()
    return {
        "ok": True,
        "data": {
            "id": dataset_id,
            "deleted": True,
            "images_deleted": len(images),
            "files_deleted": deleted_files,
        },
    }


@router.delete("/{dataset_id}/images/{image_id}")
def delete_image(
    dataset_id: str,
    image_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_write(db, user, d)
    img = db.get(DatasetImage, image_id)
    if not img or img.dataset_id != d.id:
        raise HTTPException(status_code=404, detail="image not found")
    deleted_files = delete_resource_files(
        db,
        owner=user,
        resource_type="dataset_image",
        resource_id=img.id,
    )
    task = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == img.id)
    ).scalar_one_or_none()
    if task:
        db.delete(task)
    db.delete(img)
    db.commit()
    return {
        "ok": True,
        "data": {
            "id": image_id,
            "dataset_id": dataset_id,
            "deleted": True,
            "files_deleted": deleted_files,
        },
    }


@router.get("/{dataset_id}/images/{image_id}/presign")
def presign_image(
    dataset_id: str,
    image_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_read(db, user, d)
    img = db.get(DatasetImage, image_id)
    if not img or img.dataset_id != d.id:
        raise HTTPException(status_code=404, detail="图片不存在")
    obs_client = obs_service.UserObsClient(get_user_obs_credentials(db, user))
    url = obs_client.presign_get_url(img.storage_key, 3600)
    exp = obs_service.expires_at_iso(3600)
    if url:
        return {"ok": True, "data": {"url": url, "expires_at": exp}}
    tk = create_media_token(img.storage_key, 3600)
    return {
        "ok": True,
        "data": {"url": f"/api/media/dataset-image?tk={tk}", "expires_at": exp},
    }


# ============================================================
# 导出端点
# ============================================================


def _annotation_label(value: dict[str, Any]) -> str:
    for key in ("label", "class", "category"):
        raw = value.get(key)
        if isinstance(raw, str) and raw.strip():
            return raw.strip()
    for key in ("rectanglelabels", "polygonlabels", "labels"):
        raw = value.get(key)
        if isinstance(raw, list) and raw:
            return str(raw[0]).strip() or "object"
        if isinstance(raw, str) and raw.strip():
            return raw.strip()
    return "object"


def _bbox_from_value(value: dict[str, Any]) -> list[float] | None:
    try:
        x = float(value.get("x", 0))
        y = float(value.get("y", 0))
        width = float(value.get("width", 0))
        height = float(value.get("height", 0))
    except (TypeError, ValueError):
        return None
    if width <= 0 or height <= 0:
        return None
    return [round(x, 4), round(y, 4), round(width, 4), round(height, 4)]


def _polygon_from_value(value: dict[str, Any]) -> list[float] | None:
    points = value.get("points")
    if not isinstance(points, list) or len(points) < 3:
        return None
    flattened: list[float] = []
    for point in points:
        if not isinstance(point, list | tuple) or len(point) < 2:
            return None
        try:
            flattened.extend([float(point[0]), float(point[1])])
        except (TypeError, ValueError):
            return None
    return [round(value, 4) for value in flattened]


def _bbox_from_polygon(segmentation: list[float]) -> list[float] | None:
    xs = segmentation[0::2]
    ys = segmentation[1::2]
    if not xs or not ys:
        return None
    x_min, x_max = min(xs), max(xs)
    y_min, y_max = min(ys), max(ys)
    width = x_max - x_min
    height = y_max - y_min
    if width <= 0 or height <= 0:
        return None
    return [round(x_min, 4), round(y_min, 4), round(width, 4), round(height, 4)]


def _category_id(categories: dict[str, int], label: str) -> int:
    if label not in categories:
        categories[label] = len(categories) + 1
    return categories[label]


def _coco_export(dataset: Dataset, items: list[dict[str, Any]]) -> dict[str, Any]:
    categories: dict[str, int] = {}
    images: list[dict[str, Any]] = []
    annotations: list[dict[str, Any]] = []
    annotation_id = 1

    for image_id, item in enumerate(items, start=1):
        ann = item.get("annotations") or {}
        image = {
            "id": image_id,
            "file_name": item.get("filename") or item["image_id"],
            "width": int(ann.get("width") or 0),
            "height": int(ann.get("height") or 0),
        }
        images.append(image)
        for result in ann.get("result") or []:
            if not isinstance(result, dict):
                continue
            value = result.get("value") or {}
            if not isinstance(value, dict):
                continue
            label = _annotation_label(value)
            category_id = _category_id(categories, label)
            segmentation: list[list[float]] = []
            bbox = _bbox_from_value(value)
            if result.get("type") == "polygonlabels":
                polygon = _polygon_from_value(value)
                if polygon:
                    segmentation = [polygon]
                    bbox = _bbox_from_polygon(polygon)
            if not bbox:
                continue
            area = round(bbox[2] * bbox[3], 4)
            annotations.append(
                {
                    "id": annotation_id,
                    "image_id": image_id,
                    "category_id": category_id,
                    "bbox": bbox,
                    "area": area,
                    "iscrowd": 0,
                    "segmentation": segmentation,
                }
            )
            annotation_id += 1

    return {
        "format": "coco",
        "info": {"description": dataset.name, "version": "1.0"},
        "licenses": [],
        "images": images,
        "annotations": annotations,
        "categories": [
            {"id": category_id, "name": label}
            for label, category_id in sorted(categories.items(), key=lambda row: row[1])
        ],
    }


def _export_items(db: Session, dataset: Dataset) -> list[dict[str, Any]]:
    owner = db.get(User, dataset.owner_id)
    tasks = (
        db.execute(
            select(AnnotationTask).where(AnnotationTask.dataset_id == dataset.id)
        )
        .scalars()
        .all()
    )
    image_ids = [task.image_id for task in tasks]
    images = {
        image.id: image
        for image in db.execute(
            select(DatasetImage).where(DatasetImage.id.in_(image_ids))
        )
        .scalars()
        .all()
    }
    resource_backends = {
        row.resource_id: row.storage_backend
        for row in db.execute(
            select(ResourceFile).where(
                ResourceFile.resource_type == "dataset_image",
                ResourceFile.resource_id.in_(image_ids),
            )
        )
        .scalars()
        .all()
    }
    items: list[dict[str, Any]] = []
    for task in tasks:
        image = images.get(task.image_id)
        try:
            annotation = (
                json.loads(task.annotation_json) if task.annotation_json else None
            )
        except json.JSONDecodeError:
            annotation = None
        items.append(
            {
                "task_id": task.id,
                "image_id": task.image_id,
                "filename": image.filename if image else None,
                "storage_key": image.storage_key if image else None,
                "storage_backend": resource_backends.get(task.image_id)
                or (
                    storage_backend(db, owner)
                    if owner is not None
                    else ("obs" if obs_service.obs_configured() else "local")
                ),
                "split": (image.split if image else None) or "train",
                "status": task.status,
                "annotations": annotation,
            }
        )
    return items


def _valid_annotation_shapes(
    item: dict[str, Any],
) -> list[tuple[str, list[float], list[float] | None]]:
    annotation = item.get("annotations") or {}
    shapes: list[tuple[str, list[float], list[float] | None]] = []
    for result in annotation.get("result") or []:
        if not isinstance(result, dict):
            continue
        value = result.get("value") or {}
        if not isinstance(value, dict):
            continue
        polygon = None
        bbox = _bbox_from_value(value)
        if result.get("type") == "polygonlabels":
            polygon = _polygon_from_value(value)
            if polygon:
                bbox = _bbox_from_polygon(polygon)
        if bbox:
            shapes.append((_annotation_label(value), bbox, polygon))
    return shapes


def _export_categories(items: list[dict[str, Any]]) -> list[str]:
    categories: list[str] = []
    for item in items:
        for label, _, _ in _valid_annotation_shapes(item):
            if label not in categories:
                categories.append(label)
    return categories


def _normalized(value: float, total: int) -> float:
    if total <= 0:
        return 0.0
    return round(max(0.0, min(1.0, value / total)), 6)


def _yolo_export(dataset: Dataset, items: list[dict[str, Any]]) -> dict[str, Any]:
    categories = _export_categories(items)
    category_ids = {label: index for index, label in enumerate(categories)}
    images: list[dict[str, Any]] = []
    for item in items:
        annotation = item.get("annotations") or {}
        width = int(annotation.get("width") or 0)
        height = int(annotation.get("height") or 0)
        lines: list[str] = []
        if width > 0 and height > 0:
            for label, bbox, polygon in _valid_annotation_shapes(item):
                class_id = category_ids[label]
                if polygon:
                    points = [
                        str(_normalized(value, width if index % 2 == 0 else height))
                        for index, value in enumerate(polygon)
                    ]
                    lines.append(" ".join([str(class_id), *points]))
                    continue
                x, y, box_width, box_height = bbox
                values = (
                    _normalized(x + box_width / 2, width),
                    _normalized(y + box_height / 2, height),
                    _normalized(box_width, width),
                    _normalized(box_height, height),
                )
                lines.append(
                    " ".join([str(class_id), *(str(value) for value in values)])
                )
        images.append(
            {
                "image_id": item["image_id"],
                "file_name": item.get("filename") or item["image_id"],
                "width": width,
                "height": height,
                "split": item.get("split") or "train",
                "labels": lines,
            }
        )
    return {
        "format": "yolo",
        "dataset": dataset.name,
        "classes": categories,
        "images": images,
    }


def _voc_xml(item: dict[str, Any]) -> str:
    annotation = item.get("annotations") or {}
    width = int(annotation.get("width") or 0)
    height = int(annotation.get("height") or 0)
    filename = item.get("filename") or item["image_id"]
    root = ElementTree.Element("annotation")
    ElementTree.SubElement(root, "filename").text = filename
    size = ElementTree.SubElement(root, "size")
    ElementTree.SubElement(size, "width").text = str(width)
    ElementTree.SubElement(size, "height").text = str(height)
    ElementTree.SubElement(size, "depth").text = "3"
    for label, bbox, _ in _valid_annotation_shapes(item):
        x, y, box_width, box_height = bbox
        obj = ElementTree.SubElement(root, "object")
        ElementTree.SubElement(obj, "name").text = label
        ElementTree.SubElement(obj, "pose").text = "Unspecified"
        ElementTree.SubElement(obj, "truncated").text = "0"
        ElementTree.SubElement(obj, "difficult").text = "0"
        box = ElementTree.SubElement(obj, "bndbox")
        ElementTree.SubElement(box, "xmin").text = str(round(x, 4))
        ElementTree.SubElement(box, "ymin").text = str(round(y, 4))
        ElementTree.SubElement(box, "xmax").text = str(round(x + box_width, 4))
        ElementTree.SubElement(box, "ymax").text = str(round(y + box_height, 4))
    ElementTree.indent(root, space="  ")
    return ElementTree.tostring(root, encoding="unicode")


def _voc_export(dataset: Dataset, items: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "format": "voc",
        "dataset": dataset.name,
        "classes": _export_categories(items),
        "records": [
            {
                "image_id": item["image_id"],
                "file_name": item.get("filename") or item["image_id"],
                "split": item.get("split") or "train",
                "xml": _voc_xml(item),
            }
            for item in items
        ],
    }


def _archive_image_name(item: dict[str, Any]) -> str:
    original = Path(item.get("filename") or "image.bin").name
    suffix = re.sub(r"[^A-Za-z0-9.]", "", Path(original).suffix.lower())
    return f"{item['image_id']}{suffix or '.bin'}"


def _archive_response(
    db: Session,
    owner: User,
    dataset: Dataset,
    items: list[dict[str, Any]],
    export_format: str,
    data: dict[str, Any],
) -> Response:
    buffer = io.BytesIO()
    try:
        with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            if export_format == "json":
                archive.writestr(
                    "annotations.json", json.dumps(data, ensure_ascii=False, indent=2)
                )
            elif export_format == "coco":
                archive_data = {
                    **data,
                    "images": [
                        {
                            **image,
                            "file_name": _archive_image_name(items[image["id"] - 1]),
                        }
                        for image in data["images"]
                    ],
                }
                archive.writestr(
                    "annotations/instances_default.json",
                    json.dumps(archive_data, ensure_ascii=False, indent=2),
                )
            elif export_format == "yolo":
                names = "\n".join(
                    f"  {index}: {json.dumps(label, ensure_ascii=False)}"
                    for index, label in enumerate(data["classes"])
                )
                archive.writestr(
                    "data.yaml",
                    "path: .\ntrain: images/train\nval: images/val\ntest: images/test\nnames:\n"
                    + (names or "  {}")
                    + "\n",
                )
                labels_by_id = {
                    row["image_id"]: row["labels"] for row in data["images"]
                }
                for item in items:
                    split = item.get("split") or "train"
                    archive.writestr(
                        f"labels/{split}/{item['image_id']}.txt",
                        "\n".join(labels_by_id[item["image_id"]]) + "\n",
                    )
            elif export_format == "voc":
                records = {row["image_id"]: row for row in data["records"]}
                splits: dict[str, list[str]] = {}
                for item in items:
                    image_id = item["image_id"]
                    split = item.get("split") or "train"
                    splits.setdefault(split, []).append(image_id)
                    xml_root = ElementTree.fromstring(records[image_id]["xml"])
                    filename_node = xml_root.find("filename")
                    if filename_node is not None:
                        filename_node.text = _archive_image_name(item)
                    ElementTree.indent(xml_root, space="  ")
                    archive.writestr(
                        f"Annotations/{image_id}.xml",
                        ElementTree.tostring(xml_root, encoding="unicode"),
                    )
                for split, image_ids in splits.items():
                    archive.writestr(
                        f"ImageSets/Main/{split}.txt", "\n".join(image_ids) + "\n"
                    )

            for item in items:
                storage_key = item.get("storage_key")
                if not storage_key:
                    continue
                prefix = "JPEGImages" if export_format == "voc" else "images"
                split = item.get("split") or "train"
                image_path = (
                    f"{prefix}/{_archive_image_name(item)}"
                    if export_format in {"json", "coco", "voc"}
                    else f"{prefix}/{split}/{_archive_image_name(item)}"
                )
                archive.writestr(
                    image_path,
                    read_storage_key(
                        db,
                        owner,
                        storage_key,
                        item.get("storage_backend"),
                    ),
                )
    except (FileNotFoundError, httpx.HTTPError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    filename = f"wave-dataset-{dataset.id}-{export_format}.zip"
    return Response(
        content=buffer.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{dataset_id}/export", response_model=None)
def export_annotations(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    export_format: Literal["json", "coco", "yolo", "voc"] = Query(
        "json", alias="format"
    ),
    download: bool = Query(False),
) -> dict | Response:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_read(db, user, d)
    items = _export_items(db, d)
    if export_format == "coco":
        data = _coco_export(d, items)
    elif export_format == "yolo":
        data = _yolo_export(d, items)
    elif export_format == "voc":
        data = _voc_export(d, items)
    else:
        data = {"format": "json", "tasks": items}
    if download:
        return _archive_response(db, user, d, items, export_format, data)
    return {"ok": True, "data": data}


# ============================================================
# 标注任务端点
# ============================================================


@router.get("/{dataset_id}/tasks")
def list_tasks(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_read(db, user, d)
    tasks = (
        db.execute(select(AnnotationTask).where(AnnotationTask.dataset_id == d.id))
        .scalars()
        .all()
    )
    out = []
    for t in tasks:
        img = db.get(DatasetImage, t.image_id)
        out.append(
            {
                "id": t.id,
                "image_id": t.image_id,
                "filename": img.filename if img else "",
                "status": t.status,
            }
        )
    return {"ok": True, "data": out}


@router.patch("/{dataset_id}/tasks/{task_id}")
def patch_task(
    dataset_id: str,
    task_id: str,
    body: TaskPatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_write(db, user, d)
    t = db.get(AnnotationTask, task_id)
    if not t or t.dataset_id != d.id:
        raise HTTPException(status_code=404, detail="任务不存在")
    if body.status:
        t.status = body.status
    db.commit()
    return {"ok": True, "data": {"id": t.id, "status": t.status}}


@router.post("/{dataset_id}/annotations")
def save_annotations(
    dataset_id: str,
    payload: AnnotationPayload,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_write(db, user, d)
    img = db.get(DatasetImage, payload.image_id)
    if not img or img.dataset_id != d.id:
        raise HTTPException(status_code=404, detail="图片不存在")
    task = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == payload.image_id)
    ).scalar_one_or_none()
    if not task:
        task = AnnotationTask(
            dataset_id=d.id, image_id=payload.image_id, status="in_progress"
        )
        db.add(task)
        db.flush()
    result: list[dict[str, Any]] = [
        {"type": "rectanglelabels", "value": b} for b in payload.boxes
    ]
    for poly in payload.polygons:
        result.append({"type": "polygonlabels", "value": poly})
    ls_like = {
        "version": 1,
        "image_id": payload.image_id,
        "width": payload.width,
        "height": payload.height,
        "result": result,
    }
    task.annotation_json = json.dumps(ls_like, ensure_ascii=False)
    task.status = "completed"
    db.commit()
    return {"ok": True, "data": {"saved": True, "dataset_id": dataset_id}}


@router.post("/{dataset_id}/images/annotations/query")
def query_image_annotations(
    dataset_id: str,
    body: ImageAnnotationsQuery,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批量获取图片的标注数据（用于数据集浏览叠加标注框）。"""
    d = _resolve_dataset(
        db,
        dataset_id=dataset_id,
        project_slug=body.project_slug,
        user=user,
    )
    require_dataset_read(db, user, d)

    if not body.image_ids:
        return {"ok": True, "data": {"annotations": {}}}

    tasks = (
        db.execute(
            select(AnnotationTask).where(
                AnnotationTask.dataset_id == d.id,
                AnnotationTask.image_id.in_(body.image_ids),
                AnnotationTask.status == "completed",
                AnnotationTask.annotation_json.is_not(None),
            )
        )
        .scalars()
        .all()
    )

    annotations: dict[str, Any] = {}
    for task in tasks:
        try:
            annotations[task.image_id] = json.loads(task.annotation_json)
        except json.JSONDecodeError:
            continue

    return {"ok": True, "data": {"annotations": annotations}}


@router.post("/{dataset_id}/annotation-status")
def check_annotation_status(
    dataset_id: str,
    body: AnnotationStatusPayload,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批量检查图片的标注状态（数据库 + 外部标注文件）。"""
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_read(db, user, d)

    # 查询数据库中的标注任务
    tasks = (
        db.execute(
            select(AnnotationTask).where(
                AnnotationTask.dataset_id == d.id,
                AnnotationTask.image_id.in_(body.image_ids),
            )
        )
        .scalars()
        .all()
    )
    db_annotated = {
        t.image_id: t.status == "completed" and t.annotation_json is not None
        for t in tasks
    }

    # 查询图片的 storage_key
    images = fetch_images_by_ids(db, d, body.image_ids)
    image_map = {img.id: img for img in images}

    # 批量检测外部标注文件
    storage_keys = [img.storage_key for img in images]
    file_annotations = detect_annotations_batch(storage_keys, d.id)

    result = {}
    for image_id in body.image_ids:
        if image_id not in image_map:
            continue
        img = image_map[image_id]
        is_db_annotated = db_annotated.get(image_id, False)
        file_ann = file_annotations.get(img.storage_key, (False, "none"))
        is_file_annotated = file_ann[0]
        ann_format = file_ann[1] if is_file_annotated else "none"

        result[image_id] = {
            "annotated": is_db_annotated or is_file_annotated,
            "source": (
                "database"
                if is_db_annotated
                else ("file" if is_file_annotated else "none")
            ),
            "format": ann_format,
        }

    return {"ok": True, "data": result}
