from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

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
    DeploymentRuntimeError,
    api_key_matches,
    check_model_health,
    clear_model_cache,
    create_api_key,
    run_inference as execute_inference,
)

router = APIRouter()


# ---------------------------------------------------------------------------
# OBS STS temporary credential issuing
# ---------------------------------------------------------------------------


def _issue_obs_sts(
    *,
    object_prefix: str,
    purpose: str = "checkpoint_upload",
    duration_seconds: int = 3600,
) -> dict[str, Any] | None:
    """Issue masked Huawei Cloud OBS STS credentials when configured."""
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

    # Huawei IAM STS AssumeRole API.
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

            # Return masked credentials; production should use IAM agency delegation.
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

    # Fallback to a server-side upload proxy contract.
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
        "note": "Use the server-side upload proxy through /api/media/upload.",
    }


# ---------------------------------------------------------------------------
# Request/response models
# ---------------------------------------------------------------------------


class InferenceResponse(BaseModel):
    predictions: list[dict[str, Any]]
    model_id: str | None = None


class DeploymentCreateRequest(BaseModel):
    model_id: str
    name: str = Field(min_length=1, max_length=256)
    confidence_threshold: float = Field(default=0.25, ge=0.0, le=1.0)


class DeployKeyCreateRequest(BaseModel):
    label: str = Field(default="Default", min_length=1, max_length=128)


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
    body: DeployKeyCreateRequest | None = None,
) -> dict:
    body = body or DeployKeyCreateRequest()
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
            "key": raw_key,  # Return the full key only once during creation.
            "key_prefix": entry.key_prefix,
            "label": entry.label,
            "created_at": entry.created_at.isoformat() if entry.created_at else None,
            "last_used_at": (
                entry.last_used_at.isoformat() if entry.last_used_at else None
            ),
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
    return {"ok": True, "data": _serialize_key(row)}


def _serialize_key(row: DeploymentApiKey) -> dict[str, Any]:
    return {
        "id": row.id,
        "service_id": row.service_id,
        "label": row.label,
        "key_prefix": row.key_prefix,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "last_used_at": row.last_used_at.isoformat() if row.last_used_at else None,
        "revoked_at": row.revoked_at.isoformat() if row.revoked_at else None,
    }


def _owned_service(db: Session, user: User, service_id: str) -> DeploymentService:
    service = db.get(DeploymentService, service_id)
    if not service or service.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Deployment service not found")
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
        "request_count": service.request_count,
        "last_request_at": (
            service.last_request_at.isoformat() if service.last_request_at else None
        ),
        "last_error": service.last_error,
        "created_at": service.created_at.isoformat() if service.created_at else None,
        "updated_at": service.updated_at.isoformat() if service.updated_at else None,
        "started_at": service.started_at.isoformat() if service.started_at else None,
        "stopped_at": service.stopped_at.isoformat() if service.stopped_at else None,
    }


@router.get("/services")
def list_deployment_services(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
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
    return {"ok": True, "data": [_serialize_service(db, row) for row in rows]}


@router.post("/services")
def create_deployment_service(
    body: DeploymentCreateRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    model = db.get(ModelFile, body.model_id)
    if not model or model.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Model not found")
    if not model.filename.lower().endswith(".onnx"):
        raise HTTPException(
            status_code=422,
            detail="Online deployment supports .onnx models only",
        )
    now = datetime.now(timezone.utc)
    service = DeploymentService(
        owner_id=user.id,
        model_id=model.id,
        name=body.name.strip(),
        status="running",
        endpoint_path="pending",
        runtime="onnxruntime",
        confidence_threshold=body.confidence_threshold,
        started_at=now,
    )
    db.add(service)
    db.flush()
    service.endpoint_path = f"/api/deploy/inference/{service.id}"
    plain, prefix, key_hash = create_api_key()
    key = DeploymentApiKey(
        owner_id=user.id,
        service_id=service.id,
        label=f"{service.name} key",
        key_prefix=prefix,
        key_hash=key_hash,
    )
    db.add(key)
    db.commit()
    db.refresh(service)
    return {
        "ok": True,
        "data": {**_serialize_service(db, service), "api_key": plain},
    }


@router.get("/services/{service_id}")
def get_deployment_service(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    return {
        "ok": True,
        "data": _serialize_service(db, _owned_service(db, user, service_id)),
    }


@router.post("/services/{service_id}/stop")
def stop_deployment_service(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    service = _owned_service(db, user, service_id)
    service.status = "stopped"
    service.stopped_at = datetime.now(timezone.utc)
    clear_model_cache(service.model_id)
    db.commit()
    db.refresh(service)
    return {"ok": True, "data": _serialize_service(db, service)}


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
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    return {
        "ok": True,
        "data": _start_service(db, _owned_service(db, user, service_id)),
    }


@router.post("/services/{service_id}/restart")
def restart_deployment_service(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    return {
        "ok": True,
        "data": _start_service(db, _owned_service(db, user, service_id)),
    }


@router.post("/services/{service_id}/rotate-key")
def rotate_deployment_key(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    service = _owned_service(db, user, service_id)
    now = datetime.now(timezone.utc)
    rows = (
        db.execute(
            select(DeploymentApiKey).where(
                DeploymentApiKey.service_id == service.id,
                DeploymentApiKey.revoked_at.is_(None),
            )
        )
        .scalars()
        .all()
    )
    for row in rows:
        row.revoked_at = now
    plain, prefix, key_hash = create_api_key()
    key = DeploymentApiKey(
        owner_id=user.id,
        service_id=service.id,
        label=f"{service.name} key",
        key_prefix=prefix,
        key_hash=key_hash,
    )
    db.add(key)
    db.commit()
    return {"ok": True, "data": {**_serialize_key(key), "api_key": plain}}


@router.delete("/services/{service_id}")
def delete_deployment_service(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    service = _owned_service(db, user, service_id)
    model_id = service.model_id
    db.execute(
        delete(DeploymentApiKey).where(DeploymentApiKey.service_id == service.id)
    )
    db.delete(service)
    db.commit()
    clear_model_cache(model_id)
    return {"ok": True, "data": {"id": service_id, "deleted": True}}


def _inference_payload(service: DeploymentService, result: Any) -> dict[str, Any]:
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
        service.last_error = str(exc)
        db.commit()
        return _health_payload(service, False, str(exc))
    service.last_error = None
    db.commit()
    return _health_payload(service, True, "ready", health)


async def _run_service_inference(
    db: Session,
    service: DeploymentService,
    file: UploadFile,
) -> dict[str, Any]:
    if service.status != "running":
        raise HTTPException(status_code=409, detail="Deployment service is stopped")
    model = db.get(ModelFile, service.model_id)
    if not model:
        raise HTTPException(
            status_code=404, detail="Deployed model file no longer exists"
        )
    raw = await file.read()
    try:
        result = await run_in_threadpool(
            execute_inference,
            model,
            raw,
            service.confidence_threshold,
        )
    except DeploymentRuntimeError as exc:
        service.last_error = str(exc)
        service.last_request_at = datetime.now(timezone.utc)
        db.commit()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    service.request_count += 1
    service.last_request_at = datetime.now(timezone.utc)
    service.last_error = None
    db.commit()
    return _inference_payload(service, result)


@router.get("/services/{service_id}/health")
async def get_deployment_service_health(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    service = _owned_service(db, user, service_id)
    return {"ok": True, "data": await _check_service_health(db, service)}


@router.post("/services/{service_id}/test-inference")
async def test_deployment_service(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    file: UploadFile = File(...),
) -> dict:
    service = _owned_service(db, user, service_id)
    return {"ok": True, "data": await _run_service_inference(db, service, file)}


def _service_from_api_key(
    db: Session,
    service_id: str,
    supplied_key: str | None,
) -> DeploymentService:
    service = db.get(DeploymentService, service_id)
    if not service:
        raise HTTPException(status_code=404, detail="Deployment service not found")
    if not supplied_key:
        raise HTTPException(status_code=401, detail="X-API-Key header is required")
    keys = (
        db.execute(
            select(DeploymentApiKey).where(
                DeploymentApiKey.owner_id == service.owner_id,
                DeploymentApiKey.revoked_at.is_(None),
            )
        )
        .scalars()
        .all()
    )
    key = next((row for row in keys if api_key_matches(supplied_key, row)), None)
    if (
        not key
        or key.service_id not in (None, service.id)
        or not api_key_matches(supplied_key, key)
    ):
        raise HTTPException(status_code=401, detail="Invalid or revoked API key")
    key.last_used_at = datetime.now(timezone.utc)
    return service


@router.post("/inference/{service_id}")
async def invoke_deployment_service(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    x_api_key: Annotated[str | None, Header(alias="X-API-Key")] = None,
    file: UploadFile = File(...),
) -> dict:
    service = _service_from_api_key(db, service_id, x_api_key)
    return {"ok": True, "data": await _run_service_inference(db, service, file)}


@router.get("/inference/{service_id}/health")
async def check_public_deployment_health(
    service_id: str,
    db: Annotated[Session, Depends(get_db)],
    x_api_key: Annotated[str | None, Header(alias="X-API-Key")] = None,
) -> dict:
    service = _service_from_api_key(db, service_id, x_api_key)
    return {"ok": True, "data": await _check_service_health(db, service)}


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

    # Try to issue real OBS STS temporary credentials.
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

    # Fall back to local storage when OBS is not configured.
    if not obs_service.obs_configured():
        contract["credential_mode"] = "local"
        contract["note"] = "OBS is not configured; use local file storage."
        return {"ok": True, "data": contract}

    # OBS is configured but STS issuing failed.
    raise HTTPException(
        status_code=500,
        detail={
            "message": "STS credential issuance failed; check AK/SK permissions",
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
