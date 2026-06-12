from __future__ import annotations

import secrets
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel

from app.db_models import User
from app.dependencies import get_current_user
from app.services.huawei_cloud import integration_status

router = APIRouter()

_api_keys: dict[int, list[dict[str, Any]]] = {}


class InferenceResponse(BaseModel):
    predictions: list[dict[str, Any]]
    model_id: str | None = None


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
