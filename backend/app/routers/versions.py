from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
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
from app.services.preprocessing import (
    validate_preprocessing_steps,
    split_dataset,
    split_dataset_by_frame_count,
)

router = APIRouter()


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
        "data": [version_service.version_dict(v) for v in versions],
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
    # 校验预处理步骤
    if body.preprocessing:
        errors = validate_preprocessing_steps(body.preprocessing)
        if errors:
            raise HTTPException(
                status_code=422,
                detail=f"预处理配置错误: {'; '.join(errors)}",
            )

    # 数据集拆分: 优先使用帧数拆分，否则使用比例拆分
    if (
        body.train_frames is not None
        or body.valid_frames is not None
        or body.test_frames is not None
    ):
        split = split_dataset_by_frame_count(
            body.image_ids,
            train_frames=body.train_frames or 0,
            valid_frames=body.valid_frames or 0,
            test_frames=body.test_frames or 0,
            shuffle=True,
        )
    else:
        split = split_dataset(
            body.image_ids,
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
        image_ids=body.image_ids,
        image_count=len(body.image_ids),
        class_count=0,
        train_count=train,
        valid_count=valid,
        test_count=test,
        resize_strategy=body.resize_strategy,
        preprocessing=body.preprocessing,
        augmentation=body.augmentation,
    )
    return {"ok": True, "data": version_service.version_dict(ver)}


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
    return {"ok": True, "data": version_service.version_dict(ver)}
