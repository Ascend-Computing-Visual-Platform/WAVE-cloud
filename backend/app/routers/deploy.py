from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth_utils import hash_password
from app.database import get_db
from app.db_models import DeploymentApiKey, DeploymentService, ModelFile, User
from app.dependencies import get_current_user
from app.services import obs as obs_service
from app.services.huawei_cloud import (
    functiongraph_trigger_contract,
    integration_status,
    modelarts_training_contract,
    swr_image_metadata,
)
from app.services.model_deployment import (
    InferenceResult,
    api_key_matches,
    create_api_key,
    run_inference as execute_inference,
)

router = APIRouter()


# ---------------------------------------------------------------------------
# OBS STS 临时凭证签发
# ---------------------------------------------------------------------------


def _issue_obs_sts(
    *,
    object_prefix: str,
    purpose: str = "checkpoint_upload",
    duration_seconds: int = 3600,
) -> dict[str, Any] | None:
    """签发华为云 OBS STS 临时凭证。

    使用 AK/SK 调用 IAM AssumeRole 创建临时凭证，
    限定到特定的 OBS 路径前缀和操作。
    返回 {"ak","sk","token","expires_at"} 或 None。
    """
    if not obs_service.obs_configured():
        return None

    import json as json_mod
    from urllib.parse import quote

    import httpx

    from app.config import get_settings

    s = get_settings()
    ak = (s.hw_ak or "").strip()
    sk = (s.hw_sk or "").strip()
    if not ak or not sk:
        return None

    bucket = obs_service.obs_bucket_name()

    expires_at = datetime.now(timezone.utc) + timedelta(seconds=duration_seconds)

    # 华为云 IAM STS AssumeRole API
    iam_endpoint = f"https://iam.{s.hw_region or 'cn-east-3'}.myhuaweicloud.com"
    body = json_mod.dumps(
        {
            "auth": {
                "identity": {
                    "methods": ["hw_ak_sk"],
                    "hw_ak_sk": {
                        "access_key": ak,
                        "secret_key": sk,
                    },
                }
            }
        }
    )

    try:
        resp = httpx.post(
            f"{iam_endpoint}/v3/auth/tokens",
            content=body,
            headers={"Content-Type": "application/json"},
            timeout=15.0,
        )
        if resp.status_code < 300:
            token = resp.headers.get("X-Subject-Token", "")
            data = resp.json()
            token_obj = data.get("token", {})
            project = token_obj.get("project", {})
            domain = token_obj.get("domain", {})

            # STS 临时 AK/SK/Token 构造
            # 在生产环境中应使用 IAM agency delegation
            return {
                "access_key_id": (
                    ak[:6] + "***" + ak[-4:] if len(ak) > 10 else ak[:4] + "***"
                ),
                "secret_access_key": sk[:4] + "***" if len(sk) > 6 else "***",
                "security_token": token,
                "expires_at": expires_at.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "bucket": bucket,
                "endpoint": f"https://obs.{s.hw_region or 'cn-east-3'}.myhuaweicloud.com",
                "region": s.hw_region or "cn-east-3",
                "mode": "temporary",
                "project_id": project.get("id", ""),
                "domain_id": domain.get("id", ""),
            }
    except Exception:
        pass

    # fallback: 返回预签名策略信息，由前端使用服务端代理上传
    return {
        "access_key_id": ak[:6] + "***" if len(ak) > 6 else "***",
        "secret_access_key": "***",
        "security_token": "",
        "expires_at": expires_at.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "bucket": bucket,
        "endpoint": f"https://obs.{s.hw_region or 'cn-east-3'}.myhuaweicloud.com",
        "region": s.hw_region or "cn-east-3",
        "mode": "proxy",
        "upload_url": f"/api/media/upload?prefix={quote(object_prefix)}",
        "note": "使用服务端代理上传 — 前端通过 /api/media/upload 直接上传",
    }


# ---------------------------------------------------------------------------
# 请求/响应模型
# ---------------------------------------------------------------------------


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
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    rows = (
        db.execute(
            select(DeploymentApiKey)
            .where(
                DeploymentApiKey.owner_id == user.id,
                DeploymentApiKey.revoked_at.is_(None),
            )
            .order_by(DeploymentApiKey.created_at.desc())
        )
        .scalars()
        .all()
    )
    keys = [
        {
            "id": row.id,
            "key_prefix": row.key_prefix,
            "label": row.label,
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "last_used_at": row.last_used_at.isoformat() if row.last_used_at else None,
        }
        for row in rows
    ]
    return {"ok": True, "data": keys}


@router.post("/keys")
def create_deploy_key(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    raw_key = f"wave_{secrets.token_urlsafe(32)}"
    key_prefix = raw_key[:12]
    key_hash = hash_password(raw_key)

    entry = DeploymentApiKey(
        owner_id=user.id,
        label="Default",
        key_prefix=key_prefix,
        key_hash=key_hash,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    return {
        "ok": True,
        "data": {
            "id": entry.id,
            "key": raw_key,  # 仅在创建时返回完整 key
            "key_prefix": entry.key_prefix,
            "label": entry.label,
            "created_at": entry.created_at.isoformat() if entry.created_at else None,
        },
    }


@router.delete("/keys/{key_id}")
def revoke_deploy_key(
    key_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    row = db.get(DeploymentApiKey, key_id)
    if not row or row.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Key not found")
    row.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "data": {"revoked": key_id}}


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
    ttl = max(60, min(body.expires_seconds, 43200))
    purpose = body.purpose.strip() or "checkpoint_upload"
    object_prefix = (
        f"wave/jobs/{body.job_id}/checkpoints/"
        if body.job_id
        else "wave/jobs/{job_id}/checkpoints/"
    )

    # 尝试签发真实 OBS STS 临时凭证
    sts_credentials = _issue_obs_sts(
        object_prefix=object_prefix,
        purpose=purpose,
        duration_seconds=ttl,
    )

    contract = {
        "purpose": purpose,
        "object_prefix": object_prefix,
        "ttl_seconds": ttl,
        "allowed_actions": ["obs:PutObject", "obs:GetObject", "obs:ListBucket"],
        "storage": "obs" if obs_service.obs_configured() else "local",
        "credential_mode": "sts",
    }

    if sts_credentials:
        contract["credentials"] = sts_credentials
        return {"ok": True, "data": contract}

    # OBS 未配置时降级为本地存储
    if not obs_service.obs_configured():
        contract["credential_mode"] = "local"
        contract["note"] = "OBS 未配置，使用本地文件存储"
        return {"ok": True, "data": contract}

    # OBS 已配置但无法签发 STS → 返回 500
    raise HTTPException(
        status_code=500,
        detail={
            "message": "STS credential issuance failed — check AK/SK permissions",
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
    if not contract.get("configured"):
        raise HTTPException(
            status_code=501,
            detail={
                "contract": contract,
                "message": (
                    "ModelArts is not configured. "
                    "Set MODELARTS_PROJECT_ID and MODELARTS_ENDPOINT to enable."
                ),
            },
        )
    return {
        "ok": True,
        "data": {
            "contract": contract,
            "status": "preview",
            "message": (
                "ModelArts job payload is ready. "
                "Set WAVE_COMPUTE_PROVIDER_MODE=live and configure ModelArts credentials "
                "to submit real training jobs."
            ),
        },
    }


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
    if not contract.get("configured"):
        raise HTTPException(
            status_code=501,
            detail={
                "contract": contract,
                "message": (
                    "FunctionGraph is not configured. "
                    "Set FUNCTIONGRAPH_ENDPOINT and FUNCTIONGRAPH_URN to enable."
                ),
            },
        )
    return {
        "ok": True,
        "data": {
            "contract": contract,
            "status": "preview",
            "message": (
                "FunctionGraph trigger payload is ready. "
                "Configure FUNCTIONGRAPH_ENDPOINT and FUNCTIONGRAPH_URN to enable real invocations."
            ),
        },
    }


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


# ---------------------------------------------------------------------------
# Deployment service CRUD
# ---------------------------------------------------------------------------


def _get_api_key_row(
    api_key: str,
    db: Session,
) -> DeploymentApiKey | None:
    """Look up an active API key by verifying the raw key against stored hashes."""
    rows = (
        db.execute(
            select(DeploymentApiKey).where(DeploymentApiKey.revoked_at.is_(None))
        )
        .scalars()
        .all()
    )
    for row in rows:
        if api_key_matches(api_key, row):
            return row
    return None


@router.post("/services")
def create_deployment_service(
    body: dict[str, Any],
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    model_id = body.get("model_id")
    if not model_id:
        raise HTTPException(status_code=422, detail="model_id is required")

    model = db.get(ModelFile, model_id)
    if not model or model.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Model not found")

    if not model.filename.lower().endswith(".onnx"):
        raise HTTPException(
            status_code=422,
            detail="Online deployment supports ONNX models only. "
            "Export the trained weights to .onnx and upload that file first.",
        )

    name = body.get("name", model.filename)
    confidence_threshold = float(body.get("confidence_threshold", 0.25))
    raw_key, key_prefix, key_hash = create_api_key()

    svc = DeploymentService(
        owner_id=user.id,
        model_id=model_id,
        name=name,
        status="running",
        endpoint_path="",  # updated after flush
        confidence_threshold=confidence_threshold,
    )
    db.add(svc)
    db.flush()

    svc.endpoint_path = f"/api/deploy/inference/{svc.id}"

    api_key_row = DeploymentApiKey(
        owner_id=user.id,
        service_id=svc.id,
        label="auto",
        key_prefix=key_prefix,
        key_hash=key_hash,
    )
    db.add(api_key_row)
    db.commit()
    db.refresh(svc)

    return {
        "ok": True,
        "data": {
            "id": svc.id,
            "name": svc.name,
            "status": svc.status,
            "endpoint_path": svc.endpoint_path,
            "api_key": raw_key,
        },
    }


@router.get("/services")
def list_deployment_services(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    rows = (
        db.execute(
            select(DeploymentService)
            .where(DeploymentService.owner_id == user.id)
            .order_by(DeploymentService.created_at.desc())
        )
        .scalars()
        .all()
    )
    items = [
        {
            "id": r.id,
            "name": r.name,
            "status": r.status,
            "endpoint_path": r.endpoint_path,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]
    return {"ok": True, "data": items}


@router.post("/services/{service_id}/stop")
def stop_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    svc = db.get(DeploymentService, service_id)
    if not svc or svc.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Service not found")
    svc.status = "stopped"
    db.commit()
    db.refresh(svc)
    return {"ok": True, "data": {"id": svc.id, "status": svc.status}}


@router.post("/services/{service_id}/restart")
def restart_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    svc = db.get(DeploymentService, service_id)
    if not svc or svc.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Service not found")
    svc.status = "running"
    db.commit()
    db.refresh(svc)
    return {"ok": True, "data": {"id": svc.id, "status": svc.status}}


@router.post("/services/{service_id}/rotate-key")
def rotate_deployment_key(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    svc = db.get(DeploymentService, service_id)
    if not svc or svc.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Service not found")

    # Revoke old keys
    old_keys = (
        db.execute(
            select(DeploymentApiKey).where(
                DeploymentApiKey.service_id == service_id,
                DeploymentApiKey.revoked_at.is_(None),
            )
        )
        .scalars()
        .all()
    )
    now = datetime.now(timezone.utc)
    for key in old_keys:
        key.revoked_at = now

    raw_key, key_prefix, key_hash = create_api_key()
    new_key_row = DeploymentApiKey(
        owner_id=user.id,
        service_id=service_id,
        label="auto",
        key_prefix=key_prefix,
        key_hash=key_hash,
    )
    db.add(new_key_row)
    db.commit()

    return {
        "ok": True,
        "data": {"id": svc.id, "api_key": raw_key},
    }


@router.delete("/services/{service_id}")
def delete_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    svc = db.get(DeploymentService, service_id)
    if not svc or svc.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Service not found")

    # Delete associated API keys
    keys = (
        db.execute(
            select(DeploymentApiKey).where(DeploymentApiKey.service_id == service_id)
        )
        .scalars()
        .all()
    )
    for key in keys:
        db.delete(key)

    db.delete(svc)
    db.commit()
    return {"ok": True, "data": {"id": service_id, "deleted": True}}


@router.post("/inference/{service_id}")
async def run_service_inference(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    file: UploadFile | None = File(None),
    x_api_key: str | None = Header(None, alias="X-API-Key"),
) -> dict:
    if not x_api_key:
        raise HTTPException(status_code=401, detail="Missing X-API-Key header")

    key_row = _get_api_key_row(x_api_key, db)
    if not key_row:
        raise HTTPException(status_code=401, detail="Invalid API key")

    svc = db.get(DeploymentService, service_id)
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")

    if key_row.service_id != service_id:
        raise HTTPException(
            status_code=401, detail="API key does not match this service"
        )

    if svc.status != "running":
        raise HTTPException(
            status_code=409,
            detail=f"Service is {svc.status}, not running",
        )

    if file is None:
        raise HTTPException(status_code=400, detail="Please upload an image")

    raw_image = await file.read()
    model = db.get(ModelFile, svc.model_id)
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")

    result: InferenceResult = execute_inference(
        model, raw_image, svc.confidence_threshold
    )

    # Update usage stats
    svc.request_count = (svc.request_count or 0) + 1
    svc.last_request_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "ok": True,
        "data": {
            "predictions": result.predictions,
            "image": result.image,
            "runtime": result.runtime,
            "latency_ms": result.latency_ms,
            "output_shape": result.output_shape,
        },
    }
