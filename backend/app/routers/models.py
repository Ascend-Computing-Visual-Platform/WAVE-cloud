from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.db_models import DeploymentService, ModelFile, Project, User
from app.dependencies import get_current_user
from app.services import obs as obs_service
from app.services.permission_resolver import perm_at_least, resolve_project_permission
from app.services.resource_files import delete_resource_files, record_resource_file
from app.services.user_storage import UserStorage
from app.storage_local import new_storage_key

router = APIRouter()


@router.get("")
@router.get("/")
def list_models(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project_id: Annotated[int | None, Query()] = None,
) -> dict:
    query = select(ModelFile).where(ModelFile.owner_id == user.id)
    if project_id is not None:
        project = db.get(Project, project_id)
        if not project or not perm_at_least(
            resolve_project_permission(db, user.id, project.id), "read"
        ):
            raise HTTPException(status_code=404, detail="项目不存在")
        query = query.where(ModelFile.wave_project_id == project.id)
    rows = db.execute(query.order_by(ModelFile.created_at.desc())).scalars().all()
    return {
        "ok": True,
        "data": [
            {
                "id": r.id,
                "filename": r.filename,
                "size_bytes": r.size_bytes,
                "wave_project_id": r.wave_project_id,
                "storage_key": r.storage_key,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/upload")
async def upload_model(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    file: UploadFile = File(...),
    wave_project_id: Annotated[int | None, Form()] = None,
) -> dict:
    if wave_project_id is not None:
        project = db.get(Project, wave_project_id)
        if not project or not perm_at_least(
            resolve_project_permission(db, user.id, project.id), "write"
        ):
            raise HTTPException(status_code=404, detail="项目不存在")
    raw = await file.read()
    if not raw:
        return {"ok": False, "error": "空文件"}
    fname = file.filename or "model.bin"
    key = new_storage_key("models", fname)
    storage = UserStorage(db, user)
    stored = None
    try:
        stored = storage.put_bytes(key, raw, file.content_type)
        mf = ModelFile(
            owner_id=user.id,
            wave_project_id=wave_project_id,
            filename=fname,
            storage_key=stored.key,
            size_bytes=len(raw),
        )
        db.add(mf)
        db.flush()
        record_resource_file(
            db,
            owner=user,
            resource_type="model",
            resource_id=mf.id,
            storage_key=stored.key,
            filename=fname,
            content_type=file.content_type,
            size_bytes=len(raw),
            storage_backend_override=stored.backend,
        )
        db.commit()
        db.refresh(mf)
    except Exception:
        db.rollback()
        if stored is not None:
            storage.delete(stored.key, stored.backend)
        raise
    return {
        "ok": True,
        "data": {
            "id": mf.id,
            "filename": mf.filename,
            "size_bytes": mf.size_bytes,
            "wave_project_id": mf.wave_project_id,
            "created_at": mf.created_at.isoformat() if mf.created_at else None,
        },
    }


@router.get("/{model_id}/presign-download")
def presign_download(
    model_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    mf = db.get(ModelFile, model_id)
    if not mf or mf.owner_id != user.id:
        raise HTTPException(status_code=404, detail="模型不存在")
    from app.auth_utils import create_media_token

    if mf.storage_key.startswith("obs://"):
        raw = mf.storage_key.removeprefix("obs://")
        bucket, separator, key = raw.partition("/")
        url = (
            obs_service.presign_bucket_get_url(
                bucket,
                key,
                3600,
                region=get_settings().hw_region,
            )
            if separator and bucket and key
            else None
        )
    elif mf.storage_key.startswith("oss://"):
        from app.services.aliyun_project_training import (
            presign_aliyun_oss_get_url,
        )

        url = presign_aliyun_oss_get_url(mf.storage_key, 3600)
    else:
        url = UserStorage(db, user).presign_get_url(mf.storage_key, 3600)
    if url:
        return {
            "ok": True,
            "data": {"url": url, "expires_at": obs_service.expires_at_iso(3600)},
        }
    tk = create_media_token(mf.storage_key, 3600)
    return {
        "ok": True,
        "data": {
            "url": f"/api/media/model-file?tk={tk}",
            "expires_at": obs_service.expires_at_iso(3600),
        },
    }


@router.delete("/{model_id}")
def delete_model(
    model_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    mf = db.get(ModelFile, model_id)
    if not mf or mf.owner_id != user.id:
        raise HTTPException(status_code=404, detail="model not found")
    deployed = db.execute(
        select(DeploymentService.id).where(DeploymentService.model_id == model_id)
    ).first()
    if deployed:
        raise HTTPException(
            status_code=409,
            detail="Delete the model's deployment services before deleting the model",
        )
    deleted_files = delete_resource_files(
        db,
        owner=user,
        resource_type="model",
        resource_id=mf.id,
    )
    db.delete(mf)
    db.commit()
    return {
        "ok": True,
        "data": {"id": model_id, "deleted": True, "files_deleted": deleted_files},
    }
