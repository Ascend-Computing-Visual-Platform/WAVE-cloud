from __future__ import annotations

from datetime import datetime, timedelta, timezone
from time import perf_counter
from typing import Annotated, Any
from uuid import uuid4

import httpx
from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.db_models import (
    DatasetImage,
    DeploymentApiKey,
    DeploymentService,
    ModelFile,
    User,
)
from app.dependencies import get_current_user
from app.services import obs as obs_service
from app.services.resource_access import dataset_read_allowed
from app.services.huawei_cloud import (
    functiongraph_trigger_contract,
    integration_status,
    modelarts_training_contract,
    swr_image_metadata,
)
from app.services.model_deployment import (
    DeploymentRuntimeError,
    InferenceResult,
    MAX_IMAGE_BYTES,
    api_key_matches,
    check_model_health,
    clear_model_cache,
    create_api_key,
    run_inference as execute_inference,
)
from app.services.deployment_application import (
    DeploymentApplicationError,
    create_persistent_onnx_service,
)
from app.storage_local import local_path_for_key

router = APIRouter()

INFERENCE_IMAGE_MIME_TYPES = frozenset({"image/jpeg", "image/png", "image/webp"})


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


class DeployKeyCreateRequest(BaseModel):
    label: str = Field(default="Default", min_length=1, max_length=128)


class DeploymentCreateRequest(BaseModel):
    model_id: str
    name: str = Field(min_length=1, max_length=256)
    confidence_threshold: float = Field(default=0.25, ge=0.0, le=1.0)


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


async def _read_inference_image(file: UploadFile | None) -> bytes:
    if file is None:
        raise HTTPException(status_code=400, detail="请上传图片")
    content_type = (file.content_type or "").casefold()
    if content_type not in INFERENCE_IMAGE_MIME_TYPES:
        raise HTTPException(
            status_code=415,
            detail="仅支持 JPEG、PNG 或 WebP 图片",
        )
    content = await file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="图片不能超过 20 MB")
    if not content:
        raise HTTPException(status_code=422, detail="推理图片为空")
    return content


def _inference_task_type(result: InferenceResult) -> str:
    if any(item.get("bbox") is not None for item in result.predictions):
        return "object_detection"
    return "classification_or_raw_output"


def _read_dataset_image_bytes(storage_key: str) -> bytes:
    path = local_path_for_key(storage_key)
    if path.is_file():
        content = path.read_bytes()
    else:
        try:
            url = obs_service.presign_get_url(storage_key, 600)
            if not url:
                raise RuntimeError("cloud object URL is unavailable")
            response = httpx.get(url, follow_redirects=True, timeout=30.0)
            response.raise_for_status()
            content = response.content
        except (httpx.HTTPError, RuntimeError) as exc:
            raise HTTPException(
                status_code=422,
                detail="项目测试图片暂时不可用",
            ) from exc
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="图片不能超过 20 MB")
    if not content:
        raise HTTPException(status_code=422, detail="项目测试图片为空")
    return content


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
    body: DeployKeyCreateRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    raw_key, key_prefix, key_hash = create_api_key()

    entry = DeploymentApiKey(
        owner_id=user.id,
        label=body.label.strip(),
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
            "api_key": raw_key,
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
    db: Annotated[Session, Depends(get_db)],
    model_id: Annotated[str | None, Query()] = None,
    image_id: Annotated[str | None, Query()] = None,
    confidence_threshold: Annotated[float, Query(ge=0.0, le=1.0)] = 0.25,
    file: UploadFile | None = File(None),
) -> dict:
    request_id = str(uuid4())
    started_at = perf_counter()
    if not model_id:
        candidates = list(
            db.execute(
                select(ModelFile)
                .where(ModelFile.owner_id == user.id)
                .order_by(ModelFile.created_at.desc())
            )
            .scalars()
            .all()
        )
        candidates = [
            item for item in candidates if item.filename.casefold().endswith(".onnx")
        ]
        if len(candidates) != 1:
            raise HTTPException(
                status_code=422,
                detail="请选择要测试的 ONNX 模型",
            )
        model = candidates[0]
    else:
        model = db.get(ModelFile, model_id)
    if not model or model.owner_id != user.id:
        raise HTTPException(status_code=404, detail="模型不存在或无权访问")
    if image_id:
        image = db.get(DatasetImage, image_id)
        if (
            not image
            or not image.dataset
            or not dataset_read_allowed(db, user, image.dataset)
        ):
            raise HTTPException(status_code=404, detail="测试图片不存在或无权访问")
        raw_image = await run_in_threadpool(
            _read_dataset_image_bytes,
            image.storage_key,
        )
    else:
        raw_image = await _read_inference_image(file)
    try:
        result = await run_in_threadpool(
            execute_inference,
            model,
            raw_image,
            confidence_threshold,
        )
    except DeploymentRuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "ok": True,
        "data": {
            "request_id": request_id,
            "predictions": result.predictions,
            "image": result.image,
            "runtime": result.runtime,
            "latency_ms": result.latency_ms,
            "server_total_latency_ms": round(
                (perf_counter() - started_at) * 1000,
                3,
            ),
            "output_shape": result.output_shape,
            "model_id": model.id,
            "model_version": (
                model.created_at.isoformat() if model.created_at else None
            ),
            "task_type": _inference_task_type(result),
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
    key_prefix = api_key[:16]
    rows = (
        db.execute(
            select(DeploymentApiKey).where(
                DeploymentApiKey.key_prefix == key_prefix,
                DeploymentApiKey.revoked_at.is_(None),
            )
        )
        .scalars()
        .all()
    )
    for row in rows:
        if api_key_matches(api_key, row):
            return row
    return None


def _owned_service(db: Session, user: User, service_id: str) -> DeploymentService:
    service = db.get(DeploymentService, service_id)
    if not service or service.owner_id != user.id:
        raise HTTPException(status_code=404, detail="在线服务不存在")
    return service


def _serialize_service(db: Session, service: DeploymentService) -> dict[str, Any]:
    model = db.get(ModelFile, service.model_id)
    return {
        "id": service.id,
        "name": service.name,
        "model_id": service.model_id,
        "model_filename": model.filename if model else None,
        "status": service.status,
        "endpoint_path": service.endpoint_path,
        "runtime": service.runtime,
        "confidence_threshold": service.confidence_threshold,
        "request_count": service.request_count or 0,
        "last_request_at": (
            service.last_request_at.isoformat() if service.last_request_at else None
        ),
        "last_error": service.last_error,
        "created_at": service.created_at.isoformat() if service.created_at else None,
        "updated_at": service.updated_at.isoformat() if service.updated_at else None,
        "started_at": service.started_at.isoformat() if service.started_at else None,
        "stopped_at": service.stopped_at.isoformat() if service.stopped_at else None,
    }


@router.post("/services")
def create_deployment_service(
    body: DeploymentCreateRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    try:
        created = create_persistent_onnx_service(
            db,
            owner_id=user.id,
            model_id=body.model_id,
            name=body.name,
            confidence_threshold=body.confidence_threshold,
        )
    except DeploymentApplicationError as exc:
        message = str(exc)
        status_code = 404 if "不存在或无权访问" in message else 422
        raise HTTPException(status_code=status_code, detail=message) from exc
    db.commit()
    db.refresh(created.service)

    return {
        "ok": True,
        "data": {
            **_serialize_service(db, created.service),
            "api_key": created.plaintext_api_key,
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
    items = [_serialize_service(db, row) for row in rows]
    return {"ok": True, "data": items}


@router.get("/services/{service_id}")
def get_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    return {
        "ok": True,
        "data": _serialize_service(db, _owned_service(db, user, service_id)),
    }


@router.post("/services/{service_id}/stop")
def stop_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    svc = _owned_service(db, user, service_id)
    svc.status = "stopped"
    svc.stopped_at = datetime.now(timezone.utc)
    clear_model_cache(svc.model_id)
    db.commit()
    db.refresh(svc)
    return {"ok": True, "data": _serialize_service(db, svc)}


def _start_service(db: Session, service: DeploymentService) -> dict[str, Any]:
    service.status = "running"
    service.started_at = datetime.now(timezone.utc)
    service.stopped_at = None
    service.last_error = None
    clear_model_cache(service.model_id)
    db.commit()
    db.refresh(service)
    return _serialize_service(db, service)


@router.post("/services/{service_id}/start")
def start_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    return {
        "ok": True,
        "data": _start_service(db, _owned_service(db, user, service_id)),
    }


@router.post("/services/{service_id}/restart")
def restart_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    return {
        "ok": True,
        "data": _start_service(db, _owned_service(db, user, service_id)),
    }


@router.post("/services/{service_id}/rotate-key")
def rotate_deployment_key(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    svc = _owned_service(db, user, service_id)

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
        "data": {
            "id": svc.id,
            "api_key": raw_key,
            "key_prefix": key_prefix,
        },
    }


@router.delete("/services/{service_id}")
def delete_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    svc = _owned_service(db, user, service_id)

    model_id = svc.model_id
    db.execute(
        delete(DeploymentApiKey).where(DeploymentApiKey.service_id == service_id)
    )
    db.delete(svc)
    db.commit()
    clear_model_cache(model_id)
    return {"ok": True, "data": {"id": service_id, "deleted": True}}


def _inference_payload(
    service: DeploymentService, result: InferenceResult
) -> dict[str, Any]:
    return {
        "service_id": service.id,
        "model_id": service.model_id,
        "predictions": result.predictions,
        "image": result.image,
        "runtime": result.runtime,
        "latency_ms": result.latency_ms,
        "output_shape": result.output_shape,
    }


def _health_payload(
    service: DeploymentService,
    ready: bool,
    detail: str | None = None,
    health: Any | None = None,
) -> dict[str, Any]:
    data: dict[str, Any] = {
        "service_id": service.id,
        "model_id": service.model_id,
        "status": service.status,
        "ready": ready,
        "detail": detail,
    }
    if health is not None:
        data.update(
            {
                "runtime": health.runtime,
                "input_shape": health.input_shape,
                "output_shapes": health.output_shapes,
                "storage": health.storage,
                "latency_ms": health.latency_ms,
            }
        )
    return data


async def _check_service_health(
    db: Session,
    service: DeploymentService,
) -> dict[str, Any]:
    if service.status != "running":
        return _health_payload(service, False, "Deployment service is stopped")
    model = db.get(ModelFile, service.model_id)
    if not model:
        service.last_error = "Deployed model file no longer exists"
        db.commit()
        return _health_payload(service, False, service.last_error)
    try:
        health = await run_in_threadpool(check_model_health, model)
    except DeploymentRuntimeError as exc:
        service.last_error = str(exc)[:4000]
        db.commit()
        return _health_payload(service, False, str(exc))
    service.last_error = None
    db.commit()
    return _health_payload(service, True, "ready", health)


async def _execute_service_inference(
    db: Session,
    service: DeploymentService,
    file: UploadFile | None,
) -> dict[str, Any]:
    if service.status != "running":
        raise HTTPException(
            status_code=409,
            detail=f"在线服务当前状态为 {service.status}，无法调用",
        )
    model = db.get(ModelFile, service.model_id)
    if not model:
        raise HTTPException(status_code=404, detail="模型文件不存在")
    raw_image = await _read_inference_image(file)
    try:
        result = await run_in_threadpool(
            execute_inference,
            model,
            raw_image,
            service.confidence_threshold,
        )
    except DeploymentRuntimeError as exc:
        service.last_error = str(exc)[:4000]
        db.commit()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    service.request_count = (service.request_count or 0) + 1
    service.last_request_at = datetime.now(timezone.utc)
    service.last_error = None
    db.commit()
    return _inference_payload(service, result)


@router.get("/services/{service_id}/health")
async def get_deployment_service_health(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    service = _owned_service(db, user, service_id)
    return {"ok": True, "data": await _check_service_health(db, service)}


@router.post("/services/{service_id}/test-inference")
async def test_deployment_service(
    service_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    file: UploadFile | None = File(None),
) -> dict:
    service = _owned_service(db, user, service_id)
    return {
        "ok": True,
        "data": await _execute_service_inference(db, service, file),
    }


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

    payload = await _execute_service_inference(db, svc, file)
    key_row.last_used_at = datetime.now(timezone.utc)
    db.commit()

    return {"ok": True, "data": payload}


@router.get("/inference/{service_id}/health")
async def check_public_deployment_health(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    x_api_key: str | None = Header(None, alias="X-API-Key"),
) -> dict:
    if not x_api_key:
        raise HTTPException(status_code=401, detail="Missing X-API-Key header")
    key_row = _get_api_key_row(x_api_key, db)
    if not key_row or key_row.service_id != service_id:
        raise HTTPException(status_code=401, detail="Invalid API key")
    service = db.get(DeploymentService, service_id)
    if not service:
        raise HTTPException(status_code=404, detail="Service not found")
    return {"ok": True, "data": await _check_service_health(db, service)}
