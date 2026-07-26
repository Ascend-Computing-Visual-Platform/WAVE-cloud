from __future__ import annotations

import json
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import Project, User
from app.dependencies import (
    get_current_user,
    require_project_read,
    require_project_write,
)
from app.schemas.workspace import VersionCreate
from app.services import versions as version_service
from app.services.augmentation import validate_augmentation_steps
from app.services.preprocessing import (
    validate_preprocessing_steps,
    split_dataset,
    split_dataset_by_frame_count,
)

router = APIRouter()


class VersionRename(BaseModel):
    name: str


@router.get("/{project_slug}/versions")
def list_versions(
    workspace_slug: str,
    project_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    versions = version_service.list_versions(db, project.id)
    return {
        "ok": True,
        "data": [version_service.version_dict(v, db=db) for v in versions],
    }


@router.post("/{project_slug}/versions")
def create_version(
    workspace_slug: str,
    project_slug: str,
    body: VersionCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    # 校验预处理与增强步骤
    if body.preprocessing:
        errors = validate_preprocessing_steps(body.preprocessing)
        if errors:
            raise HTTPException(
                status_code=422,
                detail=f"预处理配置错误: {'; '.join(errors)}",
            )
    if body.augmentation:
        errors = validate_augmentation_steps(body.augmentation)
        if errors:
            raise HTTPException(
                status_code=422,
                detail=f"数据增强配置错误: {'; '.join(errors)}",
            )

    image_ids = (
        version_service.list_project_dataset_image_ids(db, project.id)
        if body.use_all_images
        else body.image_ids
    )
    if not image_ids:
        raise HTTPException(status_code=422, detail="数据集中没有可用图片")

    # 数据集拆分: 优先使用帧数拆分，否则使用比例拆分
    if (
        body.train_frames is not None
        or body.valid_frames is not None
        or body.test_frames is not None
    ):
        split = split_dataset_by_frame_count(
            image_ids,
            train_frames=body.train_frames or 0,
            valid_frames=body.valid_frames or 0,
            test_frames=body.test_frames or 0,
            shuffle=True,
        )
    else:
        split = split_dataset(
            image_ids,
            train_ratio=body.train_ratio,
            valid_ratio=body.valid_ratio,
            shuffle=True,
        )

    train = len(split["train"])
    valid = len(split["valid"])
    test = len(split["test"])

    ver = version_service.create_version(
        db,
        project_id=project.id,
        user_id=user.id,
        name=body.name,
        notes=body.notes,
        image_ids=image_ids,
        image_count=len(image_ids),
        class_count=0,
        train_count=train,
        valid_count=valid,
        test_count=test,
        resize_strategy=body.resize_strategy,
        preprocessing=body.preprocessing,
        augmentation=body.augmentation,
    )

    result = version_service.version_dict(ver, db=db)

    # 实时通知工作区内的其他成员
    import asyncio
    from app.realtime import emit_project_version_changed

    try:
        ws_id: int = getattr(project, "workspace_id", 0)
        asyncio.ensure_future(
            emit_project_version_changed(
                ws_id,
                project.id,
                {"action": "created", "version": result, "by_user_id": user.id},
            )
        )
    except Exception:
        pass

    return {"ok": True, "data": result}


@router.get("/{project_slug}/versions/{version_id}")
def get_version(
    workspace_slug: str,
    project_slug: str,
    version_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    ver = version_service.get_version(db, version_id)
    if not ver or ver.project_id != project.id:
        raise HTTPException(status_code=404, detail="版本不存在")
    return {"ok": True, "data": version_service.version_dict(ver, db=db)}


@router.patch("/{project_slug}/versions/{version_id}")
def rename_version(
    workspace_slug: str,
    project_slug: str,
    version_id: str,
    body: VersionRename,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    ver = version_service.get_version(db, version_id)
    if not ver or ver.project_id != project.id:
        raise HTTPException(status_code=404, detail="版本不存在")
    updated = version_service.rename_version(db, version_id, body.name)
    if not updated:
        raise HTTPException(status_code=404, detail="版本不存在")
    return {"ok": True, "data": version_service.version_dict(updated, db=db)}


@router.delete("/{project_slug}/versions/{version_id}")
def delete_version(
    workspace_slug: str,
    project_slug: str,
    version_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    ver = version_service.get_version(db, version_id)
    if not ver or ver.project_id != project.id:
        raise HTTPException(status_code=404, detail="版本不存在")
    version_service.delete_version(db, version_id)

    # 实时通知工作区成员
    import asyncio
    from app.realtime import emit_project_version_changed

    try:
        ws_id: int = getattr(project, "workspace_id", 0)
        asyncio.ensure_future(
            emit_project_version_changed(
                ws_id,
                project.id,
                {"action": "deleted", "version_id": version_id, "by_user_id": user.id},
            )
        )
    except Exception:
        pass

    return {"ok": True, "data": None}


@router.get("/{project_slug}/versions/{version_id}/images")
def get_version_images(
    workspace_slug: str,
    project_slug: str,
    version_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
) -> dict:
    ver = version_service.get_version(db, version_id)
    if not ver or ver.project_id != project.id:
        raise HTTPException(status_code=404, detail="版本不存在")
    images = version_service.get_version_images(
        db, version_id, offset=offset, limit=limit
    )
    return {
        "ok": True,
        "data": {
            "images": images,
            "total": ver.image_count,
        },
    }


@router.get("/{project_slug}/versions/{version_id}/export")
def export_version(
    workspace_slug: str,
    project_slug: str,
    version_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    """导出版本数据集信息（返回图片 ID 列表和元数据）。"""
    ver = version_service.get_version(db, version_id)
    if not ver or ver.project_id != project.id:
        raise HTTPException(status_code=404, detail="版本不存在")
    image_ids: list[str] = json.loads(ver.image_ids_json) if ver.image_ids_json else []
    return {
        "ok": True,
        "data": {
            "version": version_service.version_dict(ver, db=db),
            "image_ids": image_ids,
            "preprocessing": (
                json.loads(ver.preprocessing_json) if ver.preprocessing_json else []
            ),
            "augmentation": (
                json.loads(ver.augmentation_json) if ver.augmentation_json else []
            ),
        },
    }
