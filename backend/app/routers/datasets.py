from __future__ import annotations

import json
import logging
import math
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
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
) -> dict:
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
    if export_format == "coco":
        # 生成真实 COCO JSON
        coco = _build_coco_export(items, dataset_id)
        return {"ok": True, "data": coco}
    if export_format in ("xml", "voc"):
        # 生成 Pascal VOC XML（每张图一个文件，打包为 zip）
        # 没有标注的图片会被忽略；file_count=0 表示整个数据集都没有可导出的
        # 标注，由前端提示用户，而不是当成错误。
        import base64 as _base64

        zip_bytes, zip_name, file_count = _build_voc_xml_export(items, d.name)
        return {
            "ok": True,
            "data": {
                "format": "xml",
                "file_count": file_count,
                "filename": zip_name,
                "content_base64": (
                    _base64.b64encode(zip_bytes).decode("ascii") if file_count else ""
                ),
            },
        }
    # 没有标注的图片会被忽略；payload 里的 file_count=0 表示没有可导出的标注。
    payload, _ = _build_annotation_json_export(items, dataset_id, d.name)
    return {"ok": True, "data": payload}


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
    image_by_id: dict[int, dict] = {}
    annotations: list[dict] = []
    ann_id_counter = 1

    for item_idx, item in enumerate(items):
        img_id = item_idx + 1

        # 兼容多种标注结构：列表 / shapes / objects / Label Studio 的 result
        anns = item.get("annotations")
        if isinstance(anns, list):
            shapes = anns
            ann_width, ann_height = 0.0, 0.0
        elif isinstance(anns, dict):
            shapes = (
                anns.get("shapes") or anns.get("objects") or anns.get("result") or []
            )
            ann_width = _to_float(anns.get("width"))
            ann_height = _to_float(anns.get("height"))
        else:
            shapes = []
            ann_width, ann_height = 0.0, 0.0

        image_entry = {
            "id": img_id,
            "file_name": item.get("filename") or f"image_{img_id}.jpg",
            "width": int(round(ann_width)),
            "height": int(round(ann_height)),
        }

        # 没有标注的图片不进入导出结果
        if not shapes:
            continue

        ann_start = len(annotations)

        for shape in shapes:
            if not isinstance(shape, dict):
                continue

            converted = _normalize_coco_shape(shape, ann_width, ann_height)
            if converted is not None:
                shape = converted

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
            if bbox and isinstance(bbox, list) and len(bbox) == 4 and _numbers(*bbox):
                # [x, y, width, height]
                x, y, w, h = (float(v) for v in bbox)
                ann["bbox"] = [x, y, w, h]
                ann["area"] = w * h
                ann["iscrowd"] = 0
            elif _numbers(
                shape.get("x"),
                shape.get("y"),
                shape.get("width"),
                shape.get("height"),
            ):
                x = float(shape["x"])
                y = float(shape["y"])
                w = float(shape["width"])
                h = float(shape["height"])
                ann["bbox"] = [x, y, w, h]
                ann["area"] = w * h
                ann["iscrowd"] = 0

            # polygon / segmentation
            seg = (
                shape.get("segmentation") or shape.get("polygon") or shape.get("points")
            )
            if seg and isinstance(seg, list) and len(seg) > 0:
                if all(_is_point(pt) for pt in seg):
                    # [[x, y], [x, y], ...] -> COCO 需要扁平环 [[x, y, x, y, ...]]
                    ann["segmentation"] = [[c for pt in seg for c in pt]]
                elif all(_is_ring(ring) for ring in seg):
                    # 多环的 [[[x, y], ...], ...] -> 每个环分别拍平
                    ann["segmentation"] = [
                        [c for pt in ring for c in pt] for ring in seg
                    ]
                elif _numbers(seg[0]):
                    # 已经是一维环 [x, y, x, y, ...]
                    ann["segmentation"] = [seg]
                else:
                    ann["segmentation"] = seg

            # keypoints
            kp = shape.get("keypoints")
            if kp and isinstance(kp, list):
                ann["keypoints"] = kp
                ann["num_keypoints"] = sum(
                    1 for i in range(2, len(kp), 3) if _numbers(kp[i]) and kp[i] > 0
                )

            # 如果没有 bbox 但有 segmentation，从所有环推断 bbox
            if "bbox" not in ann and "segmentation" in ann:
                coords: list[float] = []
                for ring in ann["segmentation"]:
                    coords.extend(_ring_coords(ring))
                if coords:
                    xs = coords[0::2]
                    ys = coords[1::2]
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

        # 该图片的形状都没有可用的空间信息，同样不进入导出结果
        if len(annotations) == ann_start:
            continue
        images.append(image_entry)
        image_by_id[img_id] = image_entry

    # 从 annotations 回填 image width/height
    for ann in annotations:
        img = image_by_id.get(ann["image_id"])
        if img is None:
            continue
        bbox = ann.get("bbox", [])
        if len(bbox) >= 4:
            x_max = bbox[0] + bbox[2]
            y_max = bbox[1] + bbox[3]
            if x_max > img["width"]:
                img["width"] = int(x_max + 10)
            if y_max > img["height"]:
                img["height"] = int(y_max + 10)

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



def _build_annotation_json_export(
    items: list[dict[str, Any]],
    dataset_id: str,
    dataset_name: str,
) -> tuple[dict[str, Any], int]:
    """将标注任务列表转换为纯标注 JSON（坐标与 VOC XML 导出保持一致）。

    只输出真正含有标注形状的图片；返回 (payload, image_count)。
    """
    from datetime import datetime, timezone

    images: list[dict[str, Any]] = []

    for item in items:
        ann = item.get("annotations")
        if not isinstance(ann, dict):
            continue

        result = ann.get("result")
        if not isinstance(result, list) or not result:
            shapes_raw = ann.get("shapes") or ann.get("objects")
            result = shapes_raw if isinstance(shapes_raw, list) else []
        if not result:
            continue

        width = _to_float(ann.get("width"))
        height = _to_float(ann.get("height"))
        shapes: list[dict[str, Any]] = []
        max_x = 0.0
        max_y = 0.0

        for shape in result:
            if not isinstance(shape, dict):
                continue
            value = shape.get("value")
            if not isinstance(value, dict):
                continue
            stype = str(shape.get("type") or "")
            label = _read_shape_label(value)

            if stype in ("rectanglelabels", "rectangle", "box") or (
                not stype and ("x1" in value or "x" in value)
            ):
                box = _shape_to_pixels(value, width, height)
                if box is None:
                    continue
                left, right = sorted((box[0], box[2]))
                top, bottom = sorted((box[1], box[3]))
                shapes.append(
                    {
                        "type": "rectangle",
                        "label": label,
                        "x": int(round(left)),
                        "y": int(round(top)),
                        "width": int(round(right - left)),
                        "height": int(round(bottom - top)),
                    }
                )
                max_x = max(max_x, right)
                max_y = max(max_y, bottom)
                continue

            if stype in ("polygonlabels", "polygon") or (
                not stype and "points" in value
            ):
                pts = _points_to_pixels(value.get("points"), width, height)
                if len(pts) < 3:
                    continue
                shapes.append(
                    {
                        "type": "polygon",
                        "label": label,
                        "points": [
                            [int(round(px)), int(round(py))] for px, py in pts
                        ],
                    }
                )
                max_x = max(max_x, max(p[0] for p in pts))
                max_y = max(max_y, max(p[1] for p in pts))

        if not shapes:
            continue

        img_w = width if width > 1 else max_x
        img_h = height if height > 1 else max_y
        images.append(
            {
                "image_id": item.get("image_id"),
                "filename": item.get("filename")
                or f"{item.get('image_id') or 'image'}.jpg",
                "width": int(round(max(img_w, max_x, 1.0))),
                "height": int(round(max(img_h, max_y, 1.0))),
                "annotations": shapes,
            }
        )

    payload = {
        "format": "json",
        "dataset": {"id": dataset_id, "name": dataset_name},
        "exported_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00"),
        "file_count": len(images),
        "images": images,
    }
    return payload, len(images)


def _build_voc_xml_export(
    items: list[dict[str, Any]],
    dataset_name: str,
) -> tuple[bytes, str, int]:
    """将标注任务列表转换为 Pascal VOC XML（每张图一个文件，打包为 zip）。

    与前端 datasetAnnotationShapes.ts 的坐标规则保持一致：
      - rectanglelabels: {x1,y1,x2,y2} 全在 [0,1.001] 视为归一化，否则为像素；
      - rectanglelabels: {x,y,width,height} 归一化 / 百分比(<=100) / 像素;
      - polygonlabels: points 支持 [[x,y],...] 与 [x,y,x,y,...] 两种结构。

    返回 (zip_bytes, zip_filename, xml_file_count)。
    """
    import io
    import zipfile

    xml_files: list[tuple[str, str]] = []
    used_names: set[str] = set()

    for item in items:
        ann = item.get("annotations")
        if not isinstance(ann, dict):
            continue

        result = ann.get("result")
        if not isinstance(result, list) or not result:
            shapes = ann.get("shapes") or ann.get("objects")
            result = shapes if isinstance(shapes, list) else []
        if not result:
            continue

        width = _to_float(ann.get("width"))
        height = _to_float(ann.get("height"))

        boxes: list[
            tuple[str, float, float, float, float, list[tuple[float, float]] | None]
        ] = []

        for shape in result:
            if not isinstance(shape, dict):
                continue
            value = shape.get("value")
            if not isinstance(value, dict):
                continue
            stype = shape.get("type")
            label = _read_shape_label(value)

            if stype in ("rectanglelabels", "rectangle", "box") or (
                stype is None and ("x1" in value or "x" in value)
            ):
                box = _shape_to_pixels(value, width, height)
                if box is None:
                    continue
                boxes.append((label, box[0], box[1], box[2], box[3], None))
                continue

            if stype in ("polygonlabels", "polygon") or (
                stype is None and "points" in value
            ):
                pts = _points_to_pixels(value.get("points"), width, height)
                if len(pts) < 3:
                    continue
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                boxes.append((label, min(xs), min(ys), max(xs), max(ys), pts))

        if not boxes:
            continue

        max_x = max(b[3] for b in boxes)
        max_y = max(b[4] for b in boxes)
        if width <= 1:
            width = max_x
        if height <= 1:
            height = max_y
        width = max(width, max_x, 1.0)
        height = max(height, max_y, 1.0)

        raw_name = item.get("filename") or f"{item.get('image_id') or 'image'}.jpg"
        base = _safe_xml_base(raw_name)
        name = f"{base}.xml"
        if name in used_names:
            idx = 2
            while f"{base}_{idx}.xml" in used_names:
                idx += 1
            name = f"{base}_{idx}.xml"
        used_names.add(name)
        xml_files.append((name, _render_voc_xml(raw_name, width, height, boxes)))

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, content in xml_files:
            archive.writestr(name, content)

    zip_name = f"dataset-{_safe_xml_base(dataset_name or 'dataset')}-annotations-voc.zip"
    return buffer.getvalue(), zip_name, len(xml_files)


def _read_shape_label(value: dict[str, Any]) -> str:
    label = value.get("label")
    if isinstance(label, str) and label:
        return label
    for key in ("rectanglelabels", "polygonlabels"):
        arr = value.get(key)
        if isinstance(arr, list) and arr and isinstance(arr[0], str):
            return arr[0]
    return "object"


def _looks_normalized(value: float) -> bool:
    return 0.0 <= value <= 1.001


def _numbers(*values: Any) -> bool:
    """全是有限实数（排除 bool / NaN / inf）。"""
    return all(
        isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
        for v in values
    )


def _is_point(value: Any) -> bool:
    """[x, y] 坐标点。"""
    return (
        isinstance(value, (list, tuple)) and len(value) == 2 and _numbers(*value)
    )


def _is_ring(value: Any) -> bool:
    """至少 3 个 [x, y] 点组成的多边形环。"""
    return (
        isinstance(value, (list, tuple))
        and len(value) >= 3
        and all(_is_point(pt) for pt in value)
    )


def _ring_coords(ring: Any) -> list[float]:
    """把一个环拍平成 [x1, y1, x2, y2, ...]；兼容 [[x,y],...] 与 [x,y,...]。"""
    if not isinstance(ring, (list, tuple)):
        return []
    if ring and _is_point(ring[0]):
        return [c for pt in ring if _is_point(pt) for c in (float(pt[0]), float(pt[1]))]
    coords: list[float] = []
    for i in range(0, len(ring) - 1, 2):
        if _numbers(ring[i], ring[i + 1]):
            coords.extend((float(ring[i]), float(ring[i + 1])))
    return coords


def _to_float(value: Any, default: float = 0.0) -> float:
    """把图片宽高之类的字段安全转成有限浮点数（接受数字或数字字符串）。"""
    if isinstance(value, bool) or value is None:
        return default
    try:
        result = float(value)
    except (TypeError, ValueError):
        return default
    return result if math.isfinite(result) else default


def _shape_to_pixels(
    value: dict[str, Any], width: float, height: float
) -> tuple[float, float, float, float] | None:
    x1, y1, x2, y2 = value.get("x1"), value.get("y1"), value.get("x2"), value.get("y2")
    if _numbers(x1, y1, x2, y2):
        x1, y1, x2, y2 = float(x1), float(y1), float(x2), float(y2)
        if _looks_normalized(x1) and _looks_normalized(y1) and _looks_normalized(
            x2
        ) and _looks_normalized(y2):
            return (x1 * width, y1 * height, x2 * width, y2 * height)
        return (x1, y1, x2, y2)

    x, y, w, h = value.get("x"), value.get("y"), value.get("width"), value.get("height")
    if not _numbers(x, y, w, h):
        return None
    x, y, w, h = float(x), float(y), float(w), float(h)
    if _looks_normalized(x) and _looks_normalized(y) and _looks_normalized(
        w
    ) and _looks_normalized(h):
        return (x * width, y * height, (x + w) * width, (y + h) * height)
    if x <= 100 and y <= 100 and w <= 100 and h <= 100:
        return (
            (x / 100) * width,
            (y / 100) * height,
            ((x + w) / 100) * width,
            ((y + h) / 100) * height,
        )
    return (x, y, x + w, y + h)


def _points_to_pixels(
    raw: Any, width: float, height: float
) -> list[tuple[float, float]]:
    if not isinstance(raw, list) or not raw:
        return []
    if _numbers(*raw):
        # 扁平结构 [x, y, x, y, ...]
        raw = [[raw[i], raw[i + 1]] for i in range(0, len(raw) - 1, 2)]

    points: list[tuple[float, float]] = []
    for pt in raw:
        if not isinstance(pt, (list, tuple)) or len(pt) < 2:
            continue
        px, py = pt[0], pt[1]
        if not _numbers(px, py):
            continue
        px, py = float(px), float(py)
        if _looks_normalized(px) and _looks_normalized(py):
            points.append((px * width, py * height))
        elif px <= 100 and py <= 100:
            points.append(((px / 100) * width, (py / 100) * height))
        else:
            points.append((px, py))
    return points


def _normalize_coco_shape(
    shape: dict[str, Any],
    width: float,
    height: float,
) -> dict[str, Any] | None:
    """把 Label Studio 形状（{type, value:{...}}）转成 COCO 构建器认识的扁平结构。

    非 Label Studio 结构返回 None，由调用方按原样处理。
    """
    value = shape.get("value")
    if not isinstance(value, dict):
        return None

    stype = str(shape.get("type") or "")
    label = _read_shape_label(value)

    if stype in ("rectanglelabels", "rectangle", "box") or (
        not stype and ("x1" in value or "x" in value)
    ):
        box = _shape_to_pixels(value, width, height)
        if box is None:
            return None
        left, right = sorted((box[0], box[2]))
        top, bottom = sorted((box[1], box[3]))
        return {
            "label": label,
            "x": left,
            "y": top,
            "width": right - left,
            "height": bottom - top,
        }

    if stype in ("polygonlabels", "polygon") or (not stype and "points" in value):
        pts = _points_to_pixels(value.get("points"), width, height)
        if len(pts) < 3:
            return None
        return {"label": label, "points": [[px, py] for px, py in pts]}

    return None


def _safe_xml_base(name: Any) -> str:
    import os as _os

    base = _os.path.basename(str(name or "").strip())
    base, _ext = _os.path.splitext(base)
    base = "".join(ch if (ch.isalnum() or ch in "-_.") else "_" for ch in base)
    return base or "image"


def _render_voc_xml(
    filename: Any,
    width: float,
    height: float,
    boxes: list[
        tuple[str, float, float, float, float, list[tuple[float, float]] | None]
    ],
) -> str:
    from xml.sax.saxutils import escape as _esc

    safe_name = _esc(str(filename))
    lines = [
        '<?xml version="1.0" encoding="utf-8"?>',
        "<annotation>",
        "  <folder>dataset</folder>",
        f"  <filename>{safe_name}</filename>",
        f"  <path>{safe_name}</path>",
        "  <source>",
        "    <database>WAVE-cloud</database>",
        "  </source>",
        "  <size>",
        f"    <width>{int(round(width))}</width>",
        f"    <height>{int(round(height))}</height>",
        "    <depth>3</depth>",
        "  </size>",
        "  <segmented>0</segmented>",
    ]
    for label, xmin, ymin, xmax, ymax, points in boxes:
        left, right = sorted((xmin, xmax))
        top, bottom = sorted((ymin, ymax))
        left = max(0.0, min(left, width))
        right = max(0.0, min(right, width))
        top = max(0.0, min(top, height))
        bottom = max(0.0, min(bottom, height))
        lines.extend(
            [
                "  <object>",
                f"    <name>{_esc(str(label))}</name>",
                "    <pose>Unspecified</pose>",
                "    <truncated>0</truncated>",
                "    <difficult>0</difficult>",
                "    <bndbox>",
                f"      <xmin>{int(round(left))}</xmin>",
                f"      <ymin>{int(round(top))}</ymin>",
                f"      <xmax>{int(round(right))}</xmax>",
                f"      <ymax>{int(round(bottom))}</ymax>",
                "    </bndbox>",
            ]
        )
        if points:
            lines.append("    <polygon>")
            for px, py in points:
                cx = max(0.0, min(px, width))
                cy = max(0.0, min(py, height))
                lines.extend(
                    [
                        "      <pt>",
                        f"        <x>{int(round(cx))}</x>",
                        f"        <y>{int(round(cy))}</y>",
                        "      </pt>",
                    ]
                )
            lines.append("    </polygon>")
        lines.append("  </object>")
    lines.append("</annotation>")
    return "\n".join(lines) + "\n"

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
