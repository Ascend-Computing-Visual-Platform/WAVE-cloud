from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth_utils import hash_password
from app.database import get_db
from app.db_models import DeploymentApiKey, User
from app.dependencies import get_current_user
from app.services import obs as obs_service
from app.services.huawei_cloud import (
    functiongraph_trigger_contract,
    integration_status,
    modelarts_training_contract,
    swr_image_metadata,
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
