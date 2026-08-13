from __future__ import annotations

from hashlib import sha256
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.db_models import User, UserCloudCredential
from app.dependencies import get_current_user
from app.services.user_cloud_credentials import (
    get_user_huawei_credentials,
    import_shared_test_user_obs_credentials,
    upsert_user_huawei_credentials,
    upsert_user_obs_credentials,
)
from app.services.user_storage import UserStorage

router = APIRouter()


class ObsCredentialBody(BaseModel):
    obs_url: str = Field(min_length=1, max_length=1024)
    access_key: str = Field(min_length=1, max_length=512)
    secret_key: str = Field(min_length=1, max_length=512)


class HuaweiCredentialBody(BaseModel):
    access_key: str = Field(min_length=8, max_length=512)
    secret_key: str = Field(min_length=16, max_length=512)


def _credential(db: Session, user: User) -> UserCloudCredential | None:
    return db.execute(
        select(UserCloudCredential).where(UserCloudCredential.user_id == user.id)
    ).scalar_one_or_none()


@router.get("/obs")
def get_obs_configuration(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    settings = get_settings()
    row = _credential(db, user)
    if row is None:
        try:
            row = import_shared_test_user_obs_credentials(db, user, settings)
        except (RuntimeError, ValueError) as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {
        "ok": True,
        "data": {
            "configured": bool(row and row.obs_url.strip()),
            "provider": row.provider if row else "huawei_obs",
            "obs_url": row.obs_url if row and row.obs_url.strip() else None,
            "updated_at": (
                row.updated_at.isoformat() if row and row.updated_at else None
            ),
        },
    }


@router.put("/obs")
def put_obs_configuration(
    body: ObsCredentialBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    encryption_key = get_settings().credential_encryption_key
    if not encryption_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="CREDENTIAL_ENCRYPTION_KEY is not configured",
        )
    try:
        row = upsert_user_obs_credentials(
            db,
            user,
            access_key=body.access_key,
            secret_key=body.secret_key,
            obs_url=body.obs_url,
            encryption_key=encryption_key,
        )
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "ok": True,
        "data": {
            "configured": True,
            "provider": row.provider,
            "obs_url": row.obs_url,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        },
    }


@router.delete("/obs", status_code=status.HTTP_204_NO_CONTENT)
def delete_obs_configuration(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> Response:
    row = _credential(db, user)
    if row is not None:
        if row.provider == "huawei_cloud":
            row.obs_url = ""
            db.add(row)
        else:
            db.delete(row)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/huawei")
def get_huawei_configuration(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    settings = get_settings()
    row = _credential(db, user)
    if row is not None:
        try:
            credentials = get_user_huawei_credentials(db, user, settings)
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        return {
            "ok": True,
            "data": {
                "configured": credentials is not None,
                "source": "user",
                "access_key_hint": (
                    f"****{credentials.access_key[-4:]}" if credentials else None
                ),
                "updated_at": row.updated_at.isoformat() if row.updated_at else None,
                "encryption_ready": bool(settings.credential_encryption_key),
            },
        }

    from app.services.compute_providers.huawei_modelarts import resolve_credentials

    fallback = resolve_credentials(settings)
    return {
        "ok": True,
        "data": {
            "configured": fallback is not None,
            "source": fallback.source if fallback else "none",
            "access_key_hint": None,
            "updated_at": None,
            "encryption_ready": bool(settings.credential_encryption_key),
        },
    }


@router.put("/huawei")
def put_huawei_configuration(
    body: HuaweiCredentialBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    settings = get_settings()
    if not settings.credential_encryption_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="CREDENTIAL_ENCRYPTION_KEY is not configured",
        )
    try:
        row = upsert_user_huawei_credentials(
            db,
            user,
            access_key=body.access_key,
            secret_key=body.secret_key,
            encryption_key=settings.credential_encryption_key,
        )
        credentials = get_user_huawei_credentials(db, user, settings)
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "ok": True,
        "data": {
            "configured": True,
            "source": "user",
            "access_key_hint": (
                f"****{credentials.access_key[-4:]}" if credentials else None
            ),
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
            "encryption_ready": True,
        },
    }


@router.delete("/huawei", status_code=status.HTTP_204_NO_CONTENT)
def delete_huawei_configuration(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> Response:
    row = _credential(db, user)
    if row is not None:
        db.delete(row)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/objects", status_code=status.HTTP_201_CREATED)
async def upload_object_proxy(
    file: Annotated[UploadFile, File()],
    key: Annotated[str, Query(min_length=1, max_length=1024)],
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Strict owner-scoped proxy upload for local storage or personal OBS."""
    limit = get_settings().max_upload_size_bytes
    content = await file.read(limit + 1)
    if len(content) > limit:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Upload exceeds the {limit}-byte limit",
        )
    storage = UserStorage(db, user)
    try:
        stored = storage.put_bytes(key, content, file.content_type)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=502, detail="Object storage upload failed"
        ) from exc
    return {
        "ok": True,
        "data": {
            "key": stored.key,
            "backend": stored.backend,
            "size_bytes": len(content),
            "sha256": sha256(content).hexdigest(),
        },
    }


@router.delete("/objects", status_code=status.HTTP_204_NO_CONTENT)
def delete_object_proxy(
    key: Annotated[str, Query(min_length=1, max_length=1024)],
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> Response:
    storage = UserStorage(db, user)
    try:
        scoped_key = storage.scoped_key(key)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not storage.delete(scoped_key):
        raise HTTPException(status_code=404, detail="Stored object not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
