from __future__ import annotations

import secrets
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel

from app.db_models import User
from app.dependencies import get_current_user
from app.services import obs as obs_service
from app.services.huawei_cloud import integration_status

router = APIRouter()

_api_keys: dict[int, list[dict[str, Any]]] = {}


class InferenceResponse(BaseModel):
    predictions: list[dict[str, Any]]
    model_id: str | None = None


class CloudStsRequest(BaseModel):
    purpose: str = "checkpoint_upload"
    job_id: str | None = None
    expires_seconds: int = 900


@router.get("/keys")
def list_deploy_keys(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    keys = _api_keys.get(user.id, [])
    return {"ok": True, "data": keys}


@router.post("/keys")
def create_deploy_key(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    key = f"wave_{secrets.token_urlsafe(24)}"
    entry = {"id": secrets.token_hex(8), "key": key, "label": "Default"}
    _api_keys.setdefault(user.id, []).append(entry)
    return {"ok": True, "data": entry}


@router.get("/cloud/status")
def get_cloud_status(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    return {"ok": True, "data": integration_status()}


@router.post("/cloud/sts")
def create_cloud_sts_contract(
    body: CloudStsRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    ttl = max(60, min(body.expires_seconds, 3600))
    purpose = body.purpose.strip() or "checkpoint_upload"
    object_prefix = (
        f"wave/jobs/{body.job_id}/checkpoints/"
        if body.job_id
        else "wave/jobs/{job_id}/checkpoints/"
    )
    contract = {
        "purpose": purpose,
        "object_prefix": object_prefix,
        "ttl_seconds": ttl,
        "allowed_actions": ["obs:PutObject", "obs:GetObject", "obs:ListBucket"],
        "storage": "obs" if obs_service.obs_configured() else "local",
        "credential_mode": "sts",
    }
    raise HTTPException(
        status_code=501,
        detail={
            "message": "Huawei IAM STS credential issuing is not wired yet",
            "contract": contract,
        },
    )


@router.post("/inference")
async def run_inference(
    user: Annotated[User, Depends(get_current_user)],
    model_id: Annotated[str | None, Query()] = None,
    file: UploadFile | None = File(None),
) -> dict:
    _ = user
    if file is None:
        raise HTTPException(status_code=400, detail="请上传图片")
    await file.read()
    return {
        "ok": True,
        "data": {
            "predictions": [
                {
                    "class": "object",
                    "confidence": 0.92,
                    "x": 120,
                    "y": 80,
                    "width": 200,
                    "height": 160,
                }
            ],
            "model_id": model_id or "stub",
        },
    }
