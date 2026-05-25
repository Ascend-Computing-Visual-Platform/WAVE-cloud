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
from app.storage_local import new_storage_key, write_local_file

router = APIRouter()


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
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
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
                d.updated_at.isoformat()
                if d.updated_at
                else d.created_at.isoformat()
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


@router.get("/{dataset_id}/images")
def list_images(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
    require_dataset_read(db, user, d)
    imgs = (
        db.execute(select(DatasetImage).where(DatasetImage.dataset_id == dataset_id))
        .scalars()
        .all()
    )
    return {
        "ok": True,
        "data": [
            {
                "id": x.id,
                "filename": x.filename,
                "created_at": x.created_at.isoformat() if x.created_at else None,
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
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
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
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
    require_dataset_read(db, user, d)
    img = db.get(DatasetImage, image_id)
    if not img or img.dataset_id != dataset_id:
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
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
    require_dataset_read(db, user, d)
    tasks = (
        db.execute(
            select(AnnotationTask).where(AnnotationTask.dataset_id == dataset_id)
        )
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
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
    require_dataset_read(db, user, d)
    tasks = (
        db.execute(
            select(AnnotationTask).where(AnnotationTask.dataset_id == dataset_id)
        )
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
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
    require_dataset_write(db, user, d)
    t = db.get(AnnotationTask, task_id)
    if not t or t.dataset_id != dataset_id:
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
    d = db.get(Dataset, dataset_id)
    if not d:
        raise HTTPException(status_code=404, detail="数据集不存在")
    require_dataset_write(db, user, d)
    img = db.get(DatasetImage, payload.image_id)
    if not img or img.dataset_id != dataset_id:
        raise HTTPException(status_code=404, detail="图片不存在")
    task = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == payload.image_id)
    ).scalar_one_or_none()
    if not task:
        task = AnnotationTask(
            dataset_id=dataset_id, image_id=payload.image_id, status="in_progress"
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
