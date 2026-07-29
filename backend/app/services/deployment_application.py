"""Shared persisted ONNX deployment application service."""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import DeploymentApiKey, DeploymentService, ModelFile
from app.services.model_deployment import (
    DeploymentRuntimeError,
    create_api_key,
    validate_onnx_model,
)


class DeploymentApplicationError(ValueError):
    pass


@dataclass(frozen=True)
class CreatedDeployment:
    service: DeploymentService
    plaintext_api_key: str


def create_persistent_onnx_service(
    db: Session,
    *,
    owner_id: int,
    model_id: str,
    name: str | None = None,
    confidence_threshold: float = 0.25,
) -> CreatedDeployment:
    """Create one persisted CPU ONNX service without committing the transaction."""

    model = db.get(ModelFile, model_id)
    if not model or model.owner_id != owner_id:
        raise DeploymentApplicationError("模型不存在或无权访问")
    if not model.filename.casefold().endswith(".onnx"):
        raise DeploymentApplicationError(
            "在线服务仅支持 ONNX 模型，请先导出并上传 .onnx 文件。"
        )
    if not 0.0 <= confidence_threshold <= 1.0:
        raise DeploymentApplicationError("confidence_threshold 必须在 0 到 1 之间")
    clean_name = (name or model.filename).strip() or model.filename
    duplicate = db.execute(
        select(DeploymentService).where(
            DeploymentService.owner_id == owner_id,
            DeploymentService.name == clean_name,
        )
    ).scalar_one_or_none()
    if duplicate:
        raise DeploymentApplicationError("同名部署服务已存在，请使用不同名称")
    try:
        validate_onnx_model(model)
    except DeploymentRuntimeError as exc:
        raise DeploymentApplicationError(f"ONNX 模型不可用：{exc}") from exc

    raw_key, key_prefix, key_hash = create_api_key()
    service = DeploymentService(
        owner_id=owner_id,
        model_id=model.id,
        name=clean_name,
        status="running",
        endpoint_path="",
        runtime="onnxruntime",
        confidence_threshold=confidence_threshold,
    )
    db.add(service)
    db.flush()
    service.endpoint_path = f"/api/deploy/inference/{service.id}"
    db.add(
        DeploymentApiKey(
            owner_id=owner_id,
            service_id=service.id,
            label="auto",
            key_prefix=key_prefix,
            key_hash=key_hash,
        )
    )
    db.flush()
    return CreatedDeployment(service=service, plaintext_api_key=raw_key)


def deployment_public_dict(service: DeploymentService) -> dict:
    return {
        "id": service.id,
        "model_id": service.model_id,
        "name": service.name,
        "status": service.status,
        "endpoint_path": service.endpoint_path,
        "runtime": service.runtime,
        "capability": "single_machine_onnxruntime_cpu",
        "request_count": service.request_count,
        "last_request_at": (
            service.last_request_at.isoformat() if service.last_request_at else None
        ),
        "last_error": service.last_error,
        "created_at": service.created_at.isoformat() if service.created_at else None,
    }
