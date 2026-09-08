from __future__ import annotations

import io
import json
import logging
import zipfile
from pathlib import Path
from typing import Annotated, Any
import xml.etree.ElementTree as ET

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth_utils import create_media_token
from app.database import get_db
from app.db_models import AnnotationTask, Dataset, DatasetImage, Project, User
from app.dependencies import get_current_user
from app.services.resource_access import (
    dataset_read_allowed,
    require_dataset_read,
    require_dataset_write,
)
from app.services.resource_files import delete_resource_files, record_resource_file
from app.services.permission_resolver import perm_at_least, resolve_project_permission
from app.services import obs as obs_service
from app.services.user_storage import UserStorage
from app.services.annotation_detection import detect_annotations_batch
from app.services.auto_annotation import AutoAnnotationError, predict_image
from app.services.dataset_browse import browse_dataset_images
from app.services.dataset_bulk import fetch_images_by_ids
from app.storage_local import (
    new_folder_storage_key,
    new_storage_key,
    storage_path_segment,
)

router = APIRouter()


def _mask_to_polygon_annotations(
    mask_raw: bytes, label: str = "object", min_area_ratio: float = 0.001
) -> dict[str, Any] | None:
    """Convert a binary mask image to polygon annotation payload.

    Uses OpenCV contour detection (available in the backend image stack).
    Returns {"width", "height", "polygons": [{"label", "points"}]} or None.
    """
    try:
        import numpy as np
        import cv2

        arr = np.frombuffer(mask_raw, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_GRAYSCALE)
        if img is None:
            return None
        h, w = img.shape
        binary = (img > 0).astype(np.uint8)
        contours, _ = cv2.findContours(
            binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )
        polygons: list[dict[str, Any]] = []
        for cnt in contours:
            if len(cnt) < 3 or cv2.contourArea(cnt) < min_area_ratio * h * w:
                continue
            pts = cnt.reshape(-1, 2).astype(float)
            polygons.append(
                {"label": label, "points": [[float(x), float(y)] for x, y in pts]}
            )
        if not polygons:
            return None
        return {"width": w, "height": h, "polygons": polygons}
    except Exception:
        return None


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


class AnnotationPayload(BaseModel):
    image_id: str
    width: int
    height: int
    boxes: list[dict[str, Any]] = []
    polygons: list[dict[str, Any]] = []


class AnnotationStatusPayload(BaseModel):
    image_ids: list[str]


class AutoAnnotationPayload(BaseModel):
    image_ids: list[str]
    confidence: float = 0.25
    iou: float = 0.45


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
            "wave_project_id": d.wave_project_id,
            "label_config": json.loads(lc) if lc else None,
        },
    }


# ============================================================
# 数据集浏览端点
# ============================================================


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
    storage = UserStorage(db, user)
    data = browse_dataset_images(
        db,
        d,
        obs_client=storage.obs_client,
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
    mask: UploadFile | None = File(default=None),
    label: str | None = Form(default=None),
    relative_path: str | None = Form(default=None),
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
    if relative_path:
        try:
            key, fname = new_folder_storage_key(
                f"datasets/{project_segment}", relative_path
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    else:
        key = new_storage_key(f"datasets/{project_segment}", fname)
    content_type = file.content_type
    storage = UserStorage(db, user)
    stored = None
    try:
        stored = storage.put_bytes(key, raw, content_type)
        key = stored.key
        backend = stored.backend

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
        db.flush()

        # Optional mask file: convert binary mask to polygon annotations immediately
        if mask is not None:
            try:
                mask_raw = await mask.read()
                polygons = _mask_to_polygon_annotations(
                    mask_raw, label=label or "object"
                )
                if polygons:
                    ls_like = {
                        "version": 1,
                        "image_id": img.id,
                        "width": polygons["width"],
                        "height": polygons["height"],
                        "result": [
                            {"type": "polygonlabels", "value": p}
                            for p in polygons["polygons"]
                        ],
                    }
                    task.annotation_json = json.dumps(ls_like, ensure_ascii=False)
                    task.status = "completed"
            except Exception:
                logging.getLogger("app.routers.datasets").warning(
                    "mask_to_polygon_failed dataset_id=%s", dataset_id
                )
        db.commit()
    except Exception:
        db.rollback()
        if stored is not None:
            storage.delete(stored.key, stored.backend)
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
    url = UserStorage(db, user).presign_get_url(img.storage_key, 3600)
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


@router.get("/{dataset_id}/export")
def export_annotations(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    export_format: str = Query("json", alias="format"),
) -> Any:
    d = _resolve_dataset(db, dataset_id=dataset_id)
    require_dataset_read(db, user, d)
    tasks = (
        db.execute(select(AnnotationTask).where(AnnotationTask.dataset_id == d.id))
        .scalars()
        .all()
    )
    items = []
    for t in tasks:
        img = db.get(DatasetImage, t.image_id)
        ann = json.loads(t.annotation_json) if t.annotation_json else None
        items.append(
            {
                "task_id": t.id,
                "image_id": t.image_id,
                "filename": img.filename if img else None,
                "status": t.status,
                "annotations": ann,
            }
        )
    normalized_format = export_format.strip().lower()
    if normalized_format == "coco":
        coco = _build_coco_export(items, dataset_id)
        return {"ok": True, "data": coco}
    if normalized_format in {"xml", "voc", "pascal_voc"}:
        archive = _build_pascal_voc_zip(items)
        safe_name = (
            "".join(
                ch if ch.isalnum() or ch in {"-", "_"} else "_" for ch in d.name
            ).strip("_")
            or "dataset"
        )
        return Response(
            content=archive,
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{safe_name}-pascal-voc-xml.zip"'
            },
        )
    if normalized_format != "json":
        raise HTTPException(status_code=400, detail="不支持的导出格式")
    return {"ok": True, "data": {"format": "json", "tasks": items}}


# ---------------------------------------------------------------------------
# Pascal VOC XML 导出辅助函数
# ---------------------------------------------------------------------------


def _annotation_shapes(annotations: Any) -> list[dict[str, Any]]:
    if isinstance(annotations, list):
        return [item for item in annotations if isinstance(item, dict)]
    if isinstance(annotations, dict):
        for key in ("result", "shapes", "objects"):
            value = annotations.get(key)
            if isinstance(value, list):
                return [item for item in value if isinstance(item, dict)]
    return []


def _shape_label(shape: dict[str, Any]) -> str:
    value = shape.get("value") if isinstance(shape.get("value"), dict) else shape
    for key in ("rectanglelabels", "polygonlabels", "labels"):
        labels = value.get(key)
        if isinstance(labels, list) and labels:
            return str(labels[0])
    return str(
        value.get("label") or shape.get("label") or shape.get("class") or "object"
    )


def _shape_bbox(
    shape: dict[str, Any],
    *,
    width: int,
    height: int,
) -> tuple[int, int, int, int] | None:
    value = shape.get("value") if isinstance(shape.get("value"), dict) else shape
    shape_type = str(shape.get("type") or "")

    if all(key in value for key in ("x1", "y1", "x2", "y2")):
        coords = tuple(float(value[key]) for key in ("x1", "y1", "x2", "y2"))
    elif isinstance(value.get("bbox"), list) and len(value["bbox"]) == 4:
        x, y, w, h = (float(v) for v in value["bbox"])
        coords = (x, y, x + w, y + h)
    elif all(key in value for key in ("x", "y", "width", "height")):
        x = float(value["x"])
        y = float(value["y"])
        w = float(value["width"])
        h = float(value["height"])
        if shape_type == "rectanglelabels" and value.get("rectanglelabels"):
            coords = (
                x * width / 100.0,
                y * height / 100.0,
                (x + w) * width / 100.0,
                (y + h) * height / 100.0,
            )
        else:
            coords = (x, y, x + w, y + h)
    else:
        points = (
            value.get("points") or value.get("polygon") or value.get("segmentation")
        )
        if not isinstance(points, list) or not points:
            return None
        if isinstance(points[0], (int, float)):
            flat = [float(v) for v in points]
            if len(flat) < 4:
                return None
            pairs = list(zip(flat[0::2], flat[1::2]))
        elif isinstance(points[0], list):
            pairs = [(float(p[0]), float(p[1])) for p in points if len(p) >= 2]
        else:
            return None
        if not pairs:
            return None
        if shape_type == "polygonlabels":
            pairs = [(x * width / 100.0, y * height / 100.0) for x, y in pairs]
        xs = [p[0] for p in pairs]
        ys = [p[1] for p in pairs]
        coords = (min(xs), min(ys), max(xs), max(ys))

    x1, y1, x2, y2 = coords
    if width > 0:
        x1 = max(0.0, min(x1, float(width - 1)))
        x2 = max(0.0, min(x2, float(width - 1)))
    if height > 0:
        y1 = max(0.0, min(y1, float(height - 1)))
        y2 = max(0.0, min(y2, float(height - 1)))
    xmin, xmax = sorted((int(round(x1)), int(round(x2))))
    ymin, ymax = sorted((int(round(y1)), int(round(y2))))
    return xmin, ymin, xmax, ymax


def _build_pascal_voc_xml(item: dict[str, Any]) -> bytes:
    annotations = (
        item.get("annotations") if isinstance(item.get("annotations"), dict) else {}
    )
    width = int(annotations.get("width") or 0)
    height = int(annotations.get("height") or 0)
    filename = str(item.get("filename") or f"{item.get('image_id') or 'image'}.jpg")

    root = ET.Element("annotation")
    ET.SubElement(root, "folder").text = "images"
    ET.SubElement(root, "filename").text = filename
    source = ET.SubElement(root, "source")
    ET.SubElement(source, "database").text = "WAVE"
    size = ET.SubElement(root, "size")
    ET.SubElement(size, "width").text = str(width)
    ET.SubElement(size, "height").text = str(height)
    ET.SubElement(size, "depth").text = "3"
    ET.SubElement(root, "segmented").text = "0"

    for shape in _annotation_shapes(annotations):
        bbox = _shape_bbox(shape, width=width, height=height)
        if bbox is None:
            continue
        obj = ET.SubElement(root, "object")
        ET.SubElement(obj, "name").text = _shape_label(shape)
        ET.SubElement(obj, "pose").text = "Unspecified"
        ET.SubElement(obj, "truncated").text = "0"
        ET.SubElement(obj, "difficult").text = "0"
        box = ET.SubElement(obj, "bndbox")
        for key, coordinate in zip(("xmin", "ymin", "xmax", "ymax"), bbox):
            ET.SubElement(box, key).text = str(coordinate)

    tree = ET.ElementTree(root)
    ET.indent(tree, space="  ")
    output = io.BytesIO()
    tree.write(output, encoding="utf-8", xml_declaration=True)
    return output.getvalue()


def _build_pascal_voc_zip(items: list[dict[str, Any]]) -> bytes:
    output = io.BytesIO()
    used_names: set[str] = set()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for index, item in enumerate(items, start=1):
            if item.get("status") != "completed" or not item.get("annotations"):
                continue
            filename = str(item.get("filename") or f"image_{index}.jpg")
            stem = (
                "".join(
                    ch if ch.isalnum() or ch in {"-", "_", "."} else "_"
                    for ch in Path(filename).stem
                ).strip("._")
                or f"image_{index}"
            )
            candidate = stem
            suffix = 2
            while candidate in used_names:
                candidate = f"{stem}_{suffix}"
                suffix += 1
            used_names.add(candidate)
            archive.writestr(
                f"Annotations/{candidate}.xml", _build_pascal_voc_xml(item)
            )
    return output.getvalue()


# ---------------------------------------------------------------------------
# COCO 导出辅助函数
# ---------------------------------------------------------------------------


def _build_coco_export(
    items: list[dict[str, Any]],
    dataset_id: str,
) -> dict[str, Any]:
    """将标注任务列表转换为 COCO JSON 格式。

    支持的标注类型:
      - bbox: [x, y, width, height] → COCO bbox
      - polygon: [[x1,y1], [x2,y2], ...] → COCO segmentation
      - keypoint: [x1,y1,v1, x2,y2,v2, ...] → COCO keypoints
    """
    from datetime import datetime, timezone

    # 收集类别
    categories: dict[str, int] = {}
    category_list: list[dict] = []
    cat_id_counter = 1

    images: list[dict] = []
    annotations: list[dict] = []
    ann_id_counter = 1

    for item_idx, item in enumerate(items):
        img_id = item_idx + 1
        images.append(
            {
                "id": img_id,
                "file_name": item.get("filename") or f"image_{img_id}.jpg",
                "width": 0,  # 需预加载图片或从 annotations 推断
                "height": 0,
            }
        )

        anns = item.get("annotations")
        if not anns:
            continue

        # 兼容多种标注结构
        shapes = (
            anns
            if isinstance(anns, list)
            else anns.get("shapes") or anns.get("objects") or []
        )

        for shape in shapes:
            if not isinstance(shape, dict):
                continue

            label = shape.get("label") or shape.get("class") or "object"
            if label not in categories:
                categories[label] = cat_id_counter
                category_list.append(
                    {
                        "id": cat_id_counter,
                        "name": label,
                        "supercategory": "object",
                    }
                )
                cat_id_counter += 1

            category_id = categories[label]
            ann: dict[str, Any] = {
                "id": ann_id_counter,
                "image_id": img_id,
                "category_id": category_id,
            }

            # bbox 格式
            bbox = shape.get("bbox") or shape.get("box")
            if bbox and isinstance(bbox, list) and len(bbox) == 4:
                # [x, y, width, height]
                x, y, w, h = bbox
                ann["bbox"] = [x, y, w, h]
                ann["area"] = w * h
                ann["iscrowd"] = 0
            elif (
                "x" in shape and "y" in shape and "width" in shape and "height" in shape
            ):
                x, y, w, h = shape["x"], shape["y"], shape["width"], shape["height"]
                ann["bbox"] = [x, y, w, h]
                ann["area"] = w * h
                ann["iscrowd"] = 0

            # polygon / segmentation
            seg = (
                shape.get("segmentation") or shape.get("polygon") or shape.get("points")
            )
            if seg and isinstance(seg, list) and len(seg) > 0:
                if isinstance(seg[0], list):
                    ann["segmentation"] = seg
                elif isinstance(seg[0], (int, float)):
                    ann["segmentation"] = [seg]

            # keypoints
            kp = shape.get("keypoints")
            if kp and isinstance(kp, list):
                ann["keypoints"] = kp
                ann["num_keypoints"] = sum(1 for i in range(2, len(kp), 3) if kp[i] > 0)

            # 如果没有 bbox 但有 segmentation，从 seg 推断 bbox
            if "bbox" not in ann and "segmentation" in ann:
                seg_flat = ann["segmentation"][0]
                xs = seg_flat[0::2]
                ys = seg_flat[1::2]
                x_min, x_max = min(xs), max(xs)
                y_min, y_max = min(ys), max(ys)
                ann["bbox"] = [x_min, y_min, x_max - x_min, y_max - y_min]
                ann["area"] = (x_max - x_min) * (y_max - y_min)
                ann["iscrowd"] = 0

            # 如果完全没有空间信息，跳过
            if "bbox" not in ann:
                continue

            annotations.append(ann)
            ann_id_counter += 1

    # 从 annotations 回填 image width/height
    for ann in annotations:
        img_id = ann["image_id"]
        if img_id <= len(images):
            bbox = ann.get("bbox", [])
            if len(bbox) >= 4:
                x_max = bbox[0] + bbox[2]
                y_max = bbox[1] + bbox[3]
                if x_max > images[img_id - 1]["width"]:
                    images[img_id - 1]["width"] = int(x_max + 10)
                if y_max > images[img_id - 1]["height"]:
                    images[img_id - 1]["height"] = int(y_max + 10)

    for img in images:
        if img["width"] == 0:
            img["width"] = 640
        if img["height"] == 0:
            img["height"] = 640

    return {
        "images": images,
        "annotations": annotations,
        "categories": category_list,
        "info": {
            "description": f"WAVE dataset export (dataset_id={dataset_id})",
            "version": "1.0",
            "year": datetime.now(timezone.utc).year,
            "contributor": "WAVE-cloud",
            "date_created": datetime.now(timezone.utc).strftime(
                "%Y-%m-%dT%H:%M:%S+00:00"
            ),
        },
        "licenses": [
            {
                "id": 1,
                "name": "WAVE Dataset License",
                "url": "",
            }
        ],
    }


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


@router.post("/{dataset_id}/auto-annotate")
def auto_annotate_images(
    dataset_id: str,
    payload: AutoAnnotationPayload,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Run the configured detector and store reviewable draft annotations."""
    d = _resolve_dataset(db, dataset_id=dataset_id, user=user)
    require_dataset_write(db, user, d)

    image_ids = list(dict.fromkeys(payload.image_ids))
    if not image_ids:
        return {"ok": True, "data": {"images": [], "model": None}}
    if len(image_ids) > 200:
        raise HTTPException(status_code=400, detail="单次 AI 预标注最多支持 200 张图片")

    images = (
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == d.id,
                DatasetImage.id.in_(image_ids),
            )
        )
        .scalars()
        .all()
    )
    image_by_id = {image.id: image for image in images}
    missing = [image_id for image_id in image_ids if image_id not in image_by_id]
    if missing:
        raise HTTPException(status_code=404, detail=f"图片不存在：{missing[0]}")

    storage = UserStorage(db, user)
    rows: list[dict[str, Any]] = []
    model_name: str | None = None
    for image_id in image_ids:
        image = image_by_id[image_id]
        try:
            prediction = predict_image(
                storage,
                image.storage_key,
                confidence=payload.confidence,
                iou=payload.iou,
            )
        except AutoAnnotationError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

        model_name = prediction["model"]
        task = db.execute(
            select(AnnotationTask).where(AnnotationTask.image_id == image.id)
        ).scalar_one_or_none()
        if not task:
            task = AnnotationTask(
                dataset_id=d.id, image_id=image.id, status="in_progress"
            )
            db.add(task)
            db.flush()

        draft_result = [
            {
                "type": "rectanglelabels",
                "value": {
                    "label": detection["label"],
                    "confidence": detection["confidence"],
                    "x1": detection["x1"],
                    "y1": detection["y1"],
                    "x2": detection["x2"],
                    "y2": detection["y2"],
                },
            }
            for detection in prediction["detections"]
        ]
        task.annotation_json = json.dumps(
            {
                "version": 1,
                "draft": True,
                "source": "ai_preannotation",
                "model": prediction["model"],
                "image_id": image.id,
                "width": prediction["width"],
                "height": prediction["height"],
                "result": draft_result,
            },
            ensure_ascii=False,
        )
        task.status = "in_progress"
        rows.append(
            {
                "image_id": image.id,
                "filename": image.filename,
                "width": prediction["width"],
                "height": prediction["height"],
                "detections": prediction["detections"],
            }
        )

    db.commit()
    return {
        "ok": True,
        "data": {
            "images": rows,
            "model": model_name,
            "confidence": max(0.01, min(float(payload.confidence), 0.99)),
            "iou": max(0.01, min(float(payload.iou), 0.99)),
            "review_required": True,
        },
    }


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
