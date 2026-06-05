from __future__ import annotations

import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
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
from app.services.permission_resolver import perm_at_least, resolve_project_permission
from app.services import obs as obs_service
from app.services.annotation_detection import detect_annotations_batch
from app.services.dataset_browse import browse_dataset_images
from app.storage_local import new_storage_key, write_local_file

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


class AnnotationPayload(BaseModel):
    image_id: str
    width: int
    height: int
    boxes: list[dict[str, Any]] = []
    polygons: list[dict[str, Any]] = []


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
    data = browse_dataset_images(
        db,
        d,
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
    key = new_storage_key(f"datasets/{dataset_id}", fname)
    content_type = file.content_type
    if obs_service.obs_configured():
        obs_service.put_object_bytes(key, raw, content_type)
    else:
        write_local_file(key, raw, content_type)

    img = DatasetImage(
        dataset_id=dataset_id,
        filename=fname,
        storage_key=key,
        content_type=content_type,
    )
    db.add(img)
    db.flush()
    task = AnnotationTask(dataset_id=dataset_id, image_id=img.id, status="pending")
    db.add(task)
    db.commit()
    return {"ok": True, "data": {"image_id": img.id, "task_id": task.id}}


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
    url = obs_service.presign_get_url(img.storage_key, 3600)
    exp = obs_service.expires_at_iso(3600)
    if url:
        return {"ok": True, "data": {"url": url, "expires_at": exp}}
    tk = create_media_token(img.storage_key, 3600)
    return {
        "ok": True,
        "data": {"url": f"/api/media/dataset-image?tk={tk}", "expires_at": exp},
    }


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
        return {
            "ok": True,
            "data": {
                "format": "coco",
                "info": {"description": "stub"},
                "stub": True,
                "tasks": items,
            },
        }
    return {"ok": True, "data": {"format": "json", "tasks": items}}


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


class AnnotationStatusPayload(BaseModel):
    image_ids: list[str]


class ImageAnnotationsQuery(BaseModel):
    image_ids: list[str]
    project_slug: str | None = None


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
    images = (
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == d.id,
                DatasetImage.id.in_(body.image_ids),
            )
        )
        .scalars()
        .all()
    )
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


class TaskPatch(BaseModel):
    status: str | None = None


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

    images = (
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == d.id,
                DatasetImage.id.in_(body.image_ids),
            )
        )
        .scalars()
        .all()
    )

    if not images:
        raise HTTPException(status_code=404, detail="未找到指定图片")

    updated = 0
    for img in images:
        existing_tags: list[str] = []
        if img.tags_json:
            try:
                existing_tags = json.loads(img.tags_json)
            except json.JSONDecodeError:
                existing_tags = []

        if body.mode == "replace":
            new_tags = body.tags
        elif body.mode == "remove":
            new_tags = [t for t in existing_tags if t not in body.tags]
        else:  # add
            new_tags = list(set(existing_tags + body.tags))

        img.tags_json = json.dumps(new_tags, ensure_ascii=False)
        updated += 1

    db.commit()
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

    images = (
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == d.id,
                DatasetImage.id.in_(body.image_ids),
            )
        )
        .scalars()
        .all()
    )

    if not images:
        raise HTTPException(status_code=404, detail="未找到指定图片")

    updated = 0
    for img in images:
        existing_meta: dict[str, Any] = {}
        if img.meta_json:
            try:
                existing_meta = json.loads(img.meta_json)
            except json.JSONDecodeError:
                existing_meta = {}

        # 合并元数据
        existing_meta.update(body.metadata)
        img.meta_json = json.dumps(existing_meta, ensure_ascii=False)
        updated += 1

    db.commit()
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

    valid_splits = {"train", "val", "test", "unlabeled"}
    if body.split not in valid_splits:
        raise HTTPException(
            status_code=400,
            detail=f"无效的划分类型，支持: {', '.join(valid_splits)}",
        )

    images = (
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == d.id,
                DatasetImage.id.in_(body.image_ids),
            )
        )
        .scalars()
        .all()
    )

    if not images:
        raise HTTPException(status_code=404, detail="未找到指定图片")

    updated = 0
    for img in images:
        img.split = body.split
        updated += 1

    db.commit()
    return {"ok": True, "data": {"updated": updated, "split": body.split}}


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

    images = (
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == d.id,
                DatasetImage.id.in_(body.image_ids),
            )
        )
        .scalars()
        .all()
    )

    if not images:
        raise HTTPException(status_code=404, detail="未找到指定图片")

    updated = 0
    for img in images:
        img.is_empty = body.is_empty
        updated += 1

    db.commit()
    return {"ok": True, "data": {"updated": updated, "is_empty": body.is_empty}}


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

    images = (
        db.execute(
            select(DatasetImage).where(
                DatasetImage.dataset_id == d.id,
                DatasetImage.id.in_(body.image_ids),
            )
        )
        .scalars()
        .all()
    )

    if not images:
        return {"ok": True, "data": {"deleted": 0}}

    deleted = 0
    for img in images:
        # 删除关联的标注任务
        if img.task:
            db.delete(img.task)

        # 删除存储文件（本地存储）
        try:
            from app.storage_local import local_path_for_key

            file_path = local_path_for_key(img.storage_key)
            if file_path.exists():
                file_path.unlink()
        except (ValueError, OSError):
            pass  # 忽略文件删除失败

        db.delete(img)
        deleted += 1

    db.commit()
    return {"ok": True, "data": {"deleted": deleted}}
