from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.db_models import User
from app.dependencies import get_current_user
from app.services.huawei_cce import (
    HuaweiCceClient,
    HuaweiCceError,
    cce_readiness,
)
from app.services.obs import ObsCredentials, UserObsClient, parse_obs_url
from app.services.user_cloud_credentials import (
    delete_user_obs_credentials,
    get_user_obs_credential_metadata,
    get_user_obs_credentials,
    upsert_user_obs_credentials,
)

router = APIRouter()


class ObsCredentialRequest(BaseModel):
    access_key: SecretStr
    secret_key: SecretStr
    obs_url: str = Field(min_length=1, max_length=1024)
    verify: bool = True


def _safe_obs_metadata(metadata: dict) -> dict:
    url = metadata.get("obs_url")
    bucket = None
    endpoint = None
    if isinstance(url, str) and url:
        endpoint, bucket = parse_obs_url(url)
    return {
        **metadata,
        "bucket": bucket,
        "endpoint": endpoint,
    }


def _stored_credentials(db: Session, user: User) -> ObsCredentials | None:
    try:
        return get_user_obs_credentials(db, user)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=409,
            detail="Stored OBS credentials cannot be decrypted with the active key",
        ) from exc


@router.get("/credentials/obs")
def get_obs_credential_status(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    metadata = get_user_obs_credential_metadata(db, user)
    return {"ok": True, "data": _safe_obs_metadata(metadata)}


@router.put("/credentials/obs")
def configure_obs_credentials(
    body: ObsCredentialRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    settings = get_settings()
    if not settings.credential_encryption_key:
        raise HTTPException(
            status_code=503,
            detail="CREDENTIAL_ENCRYPTION_KEY is not configured",
        )
    credentials = ObsCredentials(
        access_key=body.access_key.get_secret_value(),
        secret_key=body.secret_key.get_secret_value(),
        obs_url=body.obs_url,
    )
    verification = None
    if body.verify:
        try:
            verification = UserObsClient(credentials).verify_access()
        except (RuntimeError, ImportError) as exc:
            raise HTTPException(
                status_code=422,
                detail="OBS credentials or bucket access could not be verified",
            ) from exc
    try:
        upsert_user_obs_credentials(
            db,
            user,
            access_key=credentials.access_key,
            secret_key=credentials.secret_key,
            obs_url=credentials.obs_url,
            encryption_key=settings.credential_encryption_key,
        )
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    metadata = _safe_obs_metadata(get_user_obs_credential_metadata(db, user))
    metadata["verification"] = verification
    return {"ok": True, "data": metadata}


@router.delete("/credentials/obs")
def remove_obs_credentials(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    deleted = delete_user_obs_credentials(db, user)
    return {"ok": True, "data": {"deleted": deleted, "configured": False}}


@router.post("/obs/verify")
def verify_obs_credentials(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    try:
        credentials = _stored_credentials(db, user)
        if credentials is None:
            raise HTTPException(
                status_code=409, detail="OBS credentials are not configured"
            )
        result = UserObsClient(credentials).verify_access()
    except HTTPException:
        raise
    except (RuntimeError, ImportError) as exc:
        raise HTTPException(status_code=502, detail="OBS verification failed") from exc
    return {"ok": True, "data": result}


@router.get("/cce/status")
def get_cce_status(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    credentials = _stored_credentials(db, user)
    return {"ok": True, "data": cce_readiness(credentials=credentials)}


@router.post("/cce/verify")
def verify_cce_cluster(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    credentials = _stored_credentials(db, user)
    try:
        result = HuaweiCceClient(credentials=credentials).verify_cluster()
    except HuaweiCceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"ok": True, "data": result}
