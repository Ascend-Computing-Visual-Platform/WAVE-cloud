from __future__ import annotations

import secrets
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel

from app.db_models import User
from app.dependencies import get_current_user
from app.services import obs as obs_service
from app.services.huawei_cloud import (
    functiongraph_trigger_contract,
    integration_status,
    modelarts_training_contract,
    swr_image_metadata,
)

router = APIRouter()

_api_keys: dict[int, list[dict[str, Any]]] = {}


class InferenceResponse(BaseModel):
    predictions: list[dict[str, Any]]
    model_id: str | None = None


class CloudStsRequest(BaseModel):
    purpose: str = "checkpoint_upload"
    job_id: str | None = None
    expires_seconds: int = 900


class ModelArtsTrainingRequest(BaseModel):
    job_id: str | None = None
    name: str | None = None
    image_uri: str | None = None
    code_dir: str | None = None
    boot_file: str | None = None
    obs_output_dir: str | None = None
    spec_id: str | None = None
    hyperparameters: dict[str, Any] | None = None


class FunctionGraphTriggerRequest(BaseModel):
    event_type: str = "training_event"
    job_id: str | None = None
    payload: dict[str, Any] | None = None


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


@router.get("/cloud/modelarts/jobs")
def list_modelarts_jobs_contract(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    status = integration_status()["modelarts"]
    return {
        "ok": True,
        "data": {
            "configured": status["configured"],
            "adapter": status["adapter"],
            "jobs": [],
            "message": "ModelArts job listing client is not wired yet",
        },
    }


@router.post("/cloud/modelarts/jobs")
def create_modelarts_job_contract(
    body: ModelArtsTrainingRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    contract = modelarts_training_contract(body.model_dump())
    raise HTTPException(
        status_code=501,
        detail={
            "message": "Huawei ModelArts training job creation is not wired yet",
            "contract": contract,
        },
    )


@router.get("/cloud/swr/images")
def get_swr_image_metadata(
    user: Annotated[User, Depends(get_current_user)],
    repository: Annotated[str | None, Query()] = None,
    tag: Annotated[str | None, Query()] = None,
) -> dict:
    _ = user
    return {"ok": True, "data": swr_image_metadata(repository, tag)}


@router.post("/cloud/functiongraph/triggers")
def create_functiongraph_trigger_contract(
    body: FunctionGraphTriggerRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    contract = functiongraph_trigger_contract(body.model_dump())
    raise HTTPException(
        status_code=501,
        detail={
            "message": "Huawei FunctionGraph async invocation is not wired yet",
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
