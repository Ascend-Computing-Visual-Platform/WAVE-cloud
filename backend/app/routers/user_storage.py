from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.db_models import User, UserCloudCredential
from app.dependencies import get_current_user
from app.services.user_cloud_credentials import (
    import_shared_test_user_obs_credentials,
    upsert_user_obs_credentials,
)

router = APIRouter()


class ObsCredentialBody(BaseModel):
    obs_url: str = Field(min_length=1, max_length=1024)
    access_key: str = Field(min_length=1, max_length=512)
    secret_key: str = Field(min_length=1, max_length=512)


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
            "configured": row is not None,
            "provider": row.provider if row else "huawei_obs",
            "obs_url": row.obs_url if row else None,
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
        db.delete(row)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
