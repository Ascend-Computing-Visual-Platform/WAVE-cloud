from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from hashlib import sha256
import json
import re
from pathlib import Path
from time import monotonic, sleep
from typing import Annotated
from uuid import uuid4
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.config import get_settings
from app.db_models import (
    BillingAccount,
    BillingLedger,
    ComputeSession,
    ModelFile,
    TrainingJob,
    User,
)
from app.dependencies import get_current_user
from app.schemas.compute_market import (
    AutoDLWalletBalanceOut,
    BillingAccountOut,
    BillingGrantRequest,
    BillingMockGrantRequest,
    ComputeChip,
    ComputeArtifactDownloadRequest,
    ComputeArtifactVerifyRequest,
    ComputeQuoteRequest,
    ComputeSessionCreate,
    ComputeSessionOut,
    HuaweiWalletBalanceOut,
)
from app.services.compute_market import (
    estimate_cost_cents,
    get_sku,
    list_skus,
    quote_compute,
)
from app.services.compute_providers.live_preflight import (
    autodl_create_payload,
    build_live_provider_payload,
    compute_provider_status,
    missing_for_provider,
)
from app.services.compute_providers.autodl import (
    AutoDLClient,
    AutoDLError,
    redact_autodl_snapshot,
)
from app.services.autodl_project_training import (
    AutoDLProjectTrainingError,
    PreparedAutoDLDataset,
    prepare_autodl_training_dataset,
    run_autodl_project_training,
)
from app.services.aliyun_project_training import (
    AliyunProjectTrainingError,
    PreparedAliyunDataset,
    list_aliyun_oss_objects,
    presign_aliyun_oss_get_url,
    prepare_aliyun_yolo_training,
)

from app.services.compute_providers.aliyun_pai import build_aliyun_pai_payload
from app.services.compute_providers.huawei_modelarts import (
    HuaweiModelArtsClient,
    ModelArtsError,
    build_modelarts_payload,
    configured_modelarts_flavor_map,
    modelarts_flavor_map_from_response,
)
from app.services.compute_providers.huawei_billing import (
    HuaweiBillingClient,
    HuaweiBillingError,
)
from app.services.modelarts_project_training import (
    ModelArtsProjectTrainingError,
    PreparedModelArtsDataset,
    prepare_modelarts_yolo_training,
)
from app.services.obs import (
    expires_at_iso,
    list_bucket_objects,
    presign_bucket_get_url,
)
from app.services.compute_providers.provider_registry import (
    query_job_status,
    stop_job,
    submit_job,
)
from app.services.artifact_integrity import (
    ArtifactIntegrityError,
    ArtifactTooLargeError,
    verify_url_sha256,
)
from app.services.user_cloud_credentials import (
    settings_with_user_huawei_credentials,
)

router = APIRouter()


_HUAWEI_SKU_BY_CHIP = {
    "V100": "huawei-modelarts-v100",
    "A100": "huawei-modelarts-a100",
    "Ascend 910B": "huawei-modelarts-ascend910b",
}


def _current_modelarts_flavor_map(settings) -> dict[str, str]:
    """Return flavors visible to this principal plus explicit private-pool mappings."""
    explicit = configured_modelarts_flavor_map(settings)
    try:
        discovered = modelarts_flavor_map_from_response(
            HuaweiModelArtsClient(settings).list_training_job_flavors()
        )
    except ModelArtsError as exc:
        if explicit:
            return explicit
        raise HTTPException(
            status_code=502,
            detail=f"Unable to query ModelArts flavors for the current IAM principal: {exc}",
        ) from exc
    return {**discovered, **explicit}


def _huawei_available_sku_ids(flavor_map: dict[str, str]) -> set[str]:
    return {
        sku_id for chip, sku_id in _HUAWEI_SKU_BY_CHIP.items() if chip in flavor_map
    }


def _settings_for_huawei_flavor(settings, chip: str):
    flavor_map = _current_modelarts_flavor_map(settings)
    flavor_id = flavor_map.get(chip)
    if not flavor_id:
        visible = ", ".join(sorted(flavor_map)) or "none"
        raise HTTPException(
            status_code=409,
            detail=(
                f"{chip} is not available to the current Huawei Cloud IAM principal "
                f"in {settings.hw_region}. Visible accelerators: {visible}. Ask the "
                "Huawei Cloud administrator to add this IAM user group to an A100 "
                "resource pool, or select an available accelerator."
            ),
        )
    merged = configured_modelarts_flavor_map(settings)
    merged[chip] = flavor_id
    return settings.model_copy(
        update={"modelarts_flavor_map": json.dumps(merged, ensure_ascii=True)}
    )


def _mark_cloud_submission_failed(
    db: Session,
    job: TrainingJob | None,
    detail: str,
) -> None:
    """Persist a terminal WAVE state when no remote compute session was created."""
    if job is None:
        return
    message = detail.strip() or "Cloud provider submission failed"
    try:
        metrics = json.loads(job.metrics_snapshot_json or "{}")
    except (TypeError, json.JSONDecodeError):
        metrics = {}
    if not isinstance(metrics, dict):
        metrics = {}
    metrics.update(
        {
            "status": "failed",
            "cloud_submission": {
                "status": "failed",
                "error": message,
            },
        }
    )
    job.status = "failed"
    job.metrics_snapshot_json = json.dumps(metrics, ensure_ascii=False)
    db.add(job)
    db.commit()


class AutoDLPowerOnRequest(BaseModel):
    start_command: str | None = None


@router.get("/skus")
def get_compute_skus(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    provider: str | None = Query(default=None),
    chip: str | None = Query(default=None),
) -> dict:
    data = list_skus(provider=provider, chip=chip)
    settings = settings_with_user_huawei_credentials(db, user)
    if settings.wave_compute_provider_mode.lower() == "live" and provider in {
        None,
        "huawei_cloud",
    }:
        flavor_map = _current_modelarts_flavor_map(settings)
        for sku in data:
            if sku.provider != "huawei_cloud":
                continue
            flavor_id = flavor_map.get(sku.chip)
            sku.available_count = max(1, sku.available_count) if flavor_id else 0
            sku.enabled = bool(flavor_id)
            if flavor_id:
                sku.notes.append(f"Current-account ModelArts flavor: {flavor_id}")
            else:
                sku.notes.append(
                    "Unavailable to the current Huawei Cloud IAM principal in this region."
                )
    return {"ok": True, "data": data}


@router.get("/account")
def get_compute_account(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    account = _get_or_create_account(db, user.id)
    db.commit()
    db.refresh(account)
    return {"ok": True, "data": _account_to_out(account).model_dump()}


@router.get("/providers/status")
def get_compute_provider_status(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    chip: ComputeChip = Query(default="RTX 4090"),
) -> dict:
    settings = settings_with_user_huawei_credentials(db, user)
    return {
        "ok": True,
        "data": compute_provider_status(settings, autodl_chip=chip),
    }


@router.get("/autodl/wallet")
def get_autodl_wallet_balance(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    wallet = _autodl_wallet_out(_autodl_call("wallet"))
    return {"ok": True, "data": wallet.model_dump()}


@router.get("/huawei/wallet")
def get_huawei_wallet_balance(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    settings = settings_with_user_huawei_credentials(db, user)
    wallet = _huawei_wallet_out(_huawei_billing_call(settings))
    return {"ok": True, "data": wallet.model_dump()}


@router.get("/autodl/instances")
def list_autodl_instances(
    user: Annotated[User, Depends(get_current_user)],
    page_index: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
) -> dict:
    _ = user
    response = _autodl_call("list", page_index, page_size)
    return {"ok": True, "data": _autodl_instance_rows(response)}


@router.get("/autodl/images/private")
def list_autodl_private_images(
    user: Annotated[User, Depends(get_current_user)],
    page_index: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
) -> dict:
    _ = user
    return {"ok": True, "data": _autodl_call("images", page_index, page_size)}


@router.get("/autodl/instances/{instance_uuid}/status")
def get_autodl_instance_status(
    instance_uuid: str,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    return {"ok": True, "data": _autodl_call("status", instance_uuid)}


@router.get("/autodl/instances/{instance_uuid}/snapshot")
def get_autodl_instance_snapshot(
    instance_uuid: str,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    return {"ok": True, "data": _autodl_call("snapshot", instance_uuid)}


@router.post("/autodl/instances/{instance_uuid}/power-on")
def power_on_autodl_instance(
    instance_uuid: str,
    body: AutoDLPowerOnRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    settings = _require_autodl_live("开机 AutoDL 实例")
    if not settings.autodl_enable_real_create:
        raise HTTPException(
            status_code=409,
            detail="AutoDL 开机可能产生费用，需设置 AUTODL_ENABLE_REAL_CREATE=true",
        )
    return {
        "ok": True,
        "data": _autodl_call(
            "power_on", instance_uuid, start_command=body.start_command
        ),
    }


@router.post("/autodl/instances/{instance_uuid}/power-off")
def power_off_autodl_instance(
    instance_uuid: str,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    _require_autodl_live("关机 AutoDL 实例")
    return {"ok": True, "data": _autodl_call("power_off", instance_uuid)}


@router.post("/autodl/instances/{instance_uuid}/release")
def release_autodl_instance(
    instance_uuid: str,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    _require_autodl_live("释放 AutoDL 实例")
    return {"ok": True, "data": _autodl_call("release", instance_uuid)}


@router.post("/account/dev-grant")
def grant_mock_balance(
    body: BillingGrantRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    if not get_settings().compute_mock_grant_enabled:
        raise HTTPException(
            status_code=403,
            detail="模拟充值未启用；仅可在本地开发环境显式开启。",
        )
    account = _get_or_create_account(db, user.id)
    cents = int(round(body.amount_cny * 100))
    account.balance_cents += cents
    _add_ledger(
        db,
        user.id,
        account,
        "grant",
        cents,
        None,
        "模拟充值，仅用于开发和演示，不代表真实支付。",
    )
    db.commit()
    db.refresh(account)
    return {"ok": True, "data": _account_to_out(account).model_dump()}


@router.post("/account/mock-grant")
def grant_idempotent_mock_balance(
    body: BillingMockGrantRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Add integer cents to the mock ledger with owner-scoped idempotency.

    The deterministic primary key makes concurrent retries roll back atomically;
    this route never contacts a payment provider and is disabled by default.
    """
    if not get_settings().compute_mock_grant_enabled:
        raise HTTPException(
            status_code=403,
            detail="模拟充值未启用；仅可在本地开发环境显式开启。",
        )
    digest = sha256(f"{user.id}:{body.idempotency_key}".encode("utf-8")).hexdigest()
    ledger_id = f"mockgrant-{digest[:48]}"
    account = _get_or_create_account(db, user.id)
    existing = db.get(BillingLedger, ledger_id)
    if existing:
        if existing.amount_cents != body.amount_cents:
            raise HTTPException(status_code=409, detail="幂等键已用于其他金额。")
        return _mock_grant_response(account, existing, True)

    balance_before = account.balance_cents
    account.balance_cents += body.amount_cents
    ledger = BillingLedger(
        id=ledger_id,
        owner_id=user.id,
        session_id=None,
        entry_type="mock_grant",
        amount_cents=body.amount_cents,
        balance_after_cents=account.balance_cents,
        frozen_after_cents=account.frozen_cents,
        description="模拟充值，仅用于开发和演示，不代表真实支付。",
    )
    db.add(ledger)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        replay = db.get(BillingLedger, ledger_id)
        replay_account = _get_or_create_account(db, user.id)
        if replay is None:
            raise
        if replay.amount_cents != body.amount_cents:
            raise HTTPException(status_code=409, detail="幂等键已用于其他金额。")
        return _mock_grant_response(replay_account, replay, True)
    db.refresh(account)
    db.refresh(ledger)
    response = _mock_grant_response(account, ledger, False)
    response["data"]["balance_before_cents"] = balance_before
    return response


@router.get("/account/ledger")
def list_mock_billing_ledger(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    limit: int = Query(default=50, ge=1, le=200),
) -> dict:
    rows = (
        db.execute(
            select(BillingLedger)
            .where(BillingLedger.owner_id == user.id)
            .order_by(BillingLedger.created_at.desc(), BillingLedger.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return {
        "ok": True,
        "data": [
            {
                "id": row.id,
                "entry_type": row.entry_type,
                "amount_cents": row.amount_cents,
                "balance_after_cents": row.balance_after_cents,
                "frozen_after_cents": row.frozen_after_cents,
                "description": row.description,
                "created_at": row.created_at.isoformat() if row.created_at else None,
                "mock": row.entry_type in {"grant", "mock_grant"},
            }
            for row in rows
        ],
    }


@router.post("/quote")
def quote_compute_session(
    body: ComputeQuoteRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    settings = settings_with_user_huawei_credentials(db, user)
    account = _get_or_create_account(db, user.id)
    uses_real_autodl_balance = _uses_real_autodl_billing(body.provider)
    uses_real_huawei_balance = _uses_real_huawei_billing(body.provider, settings)
    available_balance_cents = _available_cents(account)
    if uses_real_autodl_balance:
        wallet = _autodl_wallet_out(_autodl_call("wallet"))
        available_balance_cents = wallet.available_milli_cny // 10
    elif uses_real_huawei_balance:
        _huawei_wallet_out(_huawei_billing_call(settings))
        # BSS cash balance does not include every postpaid, enterprise-credit,
        # or resource-package arrangement. ModelArts remains authoritative.
        available_balance_cents = None
    available_sku_ids = None
    if (
        body.provider == "huawei_cloud"
        and settings.wave_compute_provider_mode.lower() == "live"
    ):
        available_sku_ids = _huawei_available_sku_ids(
            _current_modelarts_flavor_map(settings)
        )
    quote = quote_compute(
        body.task_spec,
        provider=body.provider,
        chip=body.chip,
        max_hours=body.max_hours,
        available_balance_cents=available_balance_cents,
        real_autodl_balance=uses_real_autodl_balance,
        real_balance_provider="华为云" if uses_real_huawei_balance else None,
        available_sku_ids=available_sku_ids,
    )
    db.commit()
    return {"ok": True, "data": quote.model_dump()}


@router.post("/sessions")
def create_compute_session(
    body: ComputeSessionCreate,
    background_tasks: BackgroundTasks,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    settings = settings_with_user_huawei_credentials(db, user)
    request_fingerprint = _compute_session_request_fingerprint(body)
    sku = get_sku(body.sku_id)
    if not sku:
        raise HTTPException(
            status_code=409, detail="所选算力规格当前没有空闲实例，请切换芯片或平台。"
        )

    job: TrainingJob | None = None
    if body.job_id:
        job = db.get(TrainingJob, body.job_id)
        if not job or job.owner_id != user.id:
            raise HTTPException(status_code=404, detail="训练任务不存在或无权访问")
        active_session = (
            db.execute(
                select(ComputeSession)
                .where(
                    ComputeSession.owner_id == user.id,
                    ComputeSession.job_id == body.job_id,
                    ComputeSession.status.in_(
                        {"creating", "starting", "queued", "running", "stopping"}
                    ),
                )
                .order_by(ComputeSession.created_at.desc())
            )
            .scalars()
            .first()
        )
        if active_session:
            active_payload = json.loads(active_session.provider_payload_json)
            stored_fingerprint = (active_payload.get("idempotency") or {}).get(
                "request_fingerprint"
            )
            if (
                active_session.sku_id != body.sku_id
                or active_session.max_hours != body.max_hours
                or (
                    stored_fingerprint is not None
                    and stored_fingerprint != request_fingerprint
                )
            ):
                raise HTTPException(
                    status_code=409,
                    detail="训练任务已有参数不同的活跃算力会话。",
                )
            replay = _session_to_out(active_session).model_dump()
            replay["idempotent_replay"] = True
            return {"ok": True, "data": replay}

    huawei_available_sku_ids = None
    if (
        sku.provider == "huawei_cloud"
        and settings.wave_compute_provider_mode.lower() == "live"
    ):
        try:
            settings = _settings_for_huawei_flavor(settings, sku.chip)
            huawei_available_sku_ids = {sku.id}
        except HTTPException as exc:
            _mark_cloud_submission_failed(db, job, str(exc.detail))
            raise

    account = _get_or_create_account(db, user.id)
    uses_real_autodl_billing = _uses_real_autodl_billing(sku.provider)
    uses_real_huawei_billing = _uses_real_huawei_billing(sku.provider, settings)
    uses_real_provider_billing = _uses_real_provider_billing(sku.provider)
    available_balance_cents = _available_cents(account)
    if uses_real_autodl_billing:
        wallet = _autodl_wallet_out(_autodl_call("wallet"))
        available_balance_cents = wallet.available_milli_cny // 10
    elif uses_real_huawei_billing:
        _huawei_wallet_out(_huawei_billing_call(settings))
        available_balance_cents = None
    elif uses_real_provider_billing:
        available_balance_cents = None
    quote = quote_compute(
        body.task_spec,
        provider=sku.provider,
        chip=sku.chip,
        max_hours=body.max_hours,
        available_balance_cents=available_balance_cents,
        real_autodl_balance=uses_real_autodl_billing,
        real_balance_provider="华为云" if uses_real_huawei_billing else None,
        available_sku_ids=huawei_available_sku_ids,
    )
    if not quote.selected_sku or quote.selected_sku.id != sku.id:
        raise HTTPException(
            status_code=409, detail="所选算力规格不满足当前模型和数据集需求。"
        )

    hold_cents = quote.estimated_cost_cents
    if uses_real_autodl_billing and quote.enough_balance is False:
        raise HTTPException(
            status_code=409,
            detail="授权 AutoDL 账号真实余额不足，无法创建实例。",
        )
    if not uses_real_provider_billing and _available_cents(account) < hold_cents:
        raise HTTPException(status_code=409, detail="模拟余额不足，无法开机。")

    now = datetime.now(timezone.utc)
    prepared_dataset: PreparedAutoDLDataset | None = None
    prepared_modelarts_dataset: PreparedModelArtsDataset | None = None
    prepared_aliyun_dataset: PreparedAliyunDataset | None = None
    cloud_run_key = uuid4().hex[:12]
    project_training_enabled = (
        sku.provider == "autodl"
        and settings.wave_compute_provider_mode.lower() == "live"
        and settings.autodl_enable_real_create
        and settings.autodl_project_training_enabled
    )
    if project_training_enabled:
        try:
            prepared_dataset = prepare_autodl_training_dataset(
                db,
                user.id,
                body.task_spec,
                settings,
            )
        except AutoDLProjectTrainingError as exc:
            _mark_cloud_submission_failed(db, job, str(exc))
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    modelarts_project_training_enabled = (
        sku.provider == "huawei_cloud"
        and settings.wave_compute_provider_mode.lower() == "live"
        and settings.modelarts_project_training_enabled
    )
    if modelarts_project_training_enabled:
        try:
            prepared_modelarts_dataset = prepare_modelarts_yolo_training(
                db,
                user.id,
                body.task_spec,
                cloud_run_key,
                settings,
            )
        except ModelArtsProjectTrainingError as exc:
            _mark_cloud_submission_failed(db, job, str(exc))
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    aliyun_project_training_enabled = (
        sku.provider == "aliyun_cloud"
        and settings.wave_compute_provider_mode.lower() == "live"
        and settings.aliyun_project_training_enabled
    )
    if aliyun_project_training_enabled:
        try:
            prepared_aliyun_dataset = prepare_aliyun_yolo_training(
                db,
                user.id,
                body.task_spec,
                cloud_run_key,
                settings,
            )
        except AliyunProjectTrainingError as exc:
            _mark_cloud_submission_failed(db, job, str(exc))
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    provider_payload = build_live_provider_payload(
        provider=sku.provider,
        sku=sku,
        task_spec=body.task_spec,
        runtime_plan=quote.runtime_plan.model_dump(),
        settings=settings,
    )
    provider_payload["idempotency"] = {
        "scope": "owner_training_job",
        "request_fingerprint": request_fingerprint,
    }
    instance_id = f"sim-{sku.provider}-{now.strftime('%Y%m%d%H%M%S')}"
    status = "running"
    cloud_result = None
    if settings.wave_compute_provider_mode.lower() == "live" and sku.provider in {
        "huawei_cloud",
        "aliyun_cloud",
    }:
        provider_name = (
            "huawei_modelarts" if sku.provider == "huawei_cloud" else "aliyun_pai"
        )
        if sku.provider == "huawei_cloud":
            try:
                modelarts_job_name = f"wave-{body.task_spec.task_type}-{cloud_run_key}"
                cloud_payload = build_modelarts_payload(
                    body.task_spec,
                    job_name=modelarts_job_name,
                    settings=settings,
                    data_obs_url=(
                        prepared_modelarts_dataset.data_uri
                        if prepared_modelarts_dataset
                        else None
                    ),
                    boot_file_override=(
                        prepared_modelarts_dataset.boot_file
                        if prepared_modelarts_dataset
                        else None
                    ),
                )
            except (ValueError, RuntimeError) as exc:
                _mark_cloud_submission_failed(db, job, str(exc))
                raise HTTPException(status_code=409, detail=str(exc)) from exc
        else:
            cloud_payload = build_aliyun_pai_payload(
                body.task_spec,
                job_name=f"wave-{body.task_spec.task_type}-{cloud_run_key}",
                max_hours=body.max_hours,
                settings=settings,
                data_uri=(
                    prepared_aliyun_dataset.data_uri
                    if prepared_aliyun_dataset
                    else None
                ),
                artifact_uri=(
                    prepared_aliyun_dataset.artifact_uri
                    if prepared_aliyun_dataset
                    else None
                ),
                command_override=(
                    prepared_aliyun_dataset.command if prepared_aliyun_dataset else None
                ),
            )
        cloud_result = submit_job(provider_name, cloud_payload, settings=settings)
        if not cloud_result.ok or not cloud_result.remote_job_id:
            detail = (
                "; ".join(cloud_result.errors) or "cloud provider submission failed"
            )
            _mark_cloud_submission_failed(db, job, detail)
            status_code = 409 if cloud_result.mode == "live_preflight" else 502
            raise HTTPException(status_code=status_code, detail=detail)
        output_uri = ""
        outputs = cloud_payload.get("algorithm", {}).get("outputs", [])
        if isinstance(outputs, list) and outputs:
            remote = outputs[0].get("remote", {})
            obs = remote.get("obs", {}) if isinstance(remote, dict) else {}
            output_uri = str(obs.get("obs_url") or "")
        if prepared_aliyun_dataset:
            output_uri = prepared_aliyun_dataset.artifact_uri
        provider_payload = {
            **provider_payload,
            "mode": "live_create_submitted",
            "remote_job_id": cloud_result.remote_job_id,
            "provider_response": cloud_result.data,
            "artifact_uri": output_uri,
        }
        instance_id = cloud_result.remote_job_id
        status = cloud_result.status
    if sku.provider == "autodl":
        try:
            live_result = _maybe_create_autodl_instance(sku, body.task_spec)
        except Exception as exc:
            if prepared_dataset:
                Path(prepared_dataset.archive_path).unlink(missing_ok=True)
            detail = exc.detail if isinstance(exc, HTTPException) else str(exc)
            _mark_cloud_submission_failed(db, job, str(detail))
            raise
        if live_result is not None:
            instance_id = live_result["instance_id"]
            status = "starting"
            provider_payload = {
                **provider_payload,
                "mode": "live_create_submitted",
                "autodl_instance_uuid": instance_id,
                "autodl_response": live_result["response"],
                "billing": {
                    "source": "autodl_wallet",
                    "local_mock_hold_applied": False,
                },
                "next_step": "AutoDL 实例创建请求已提交，后续应轮询 status/snapshot 并同步训练日志。",
            }

    if prepared_dataset:
        provider_payload["training"] = {
            "mode": f"project_dataset_{body.task_spec.dataset.format}",
            "stage": "queued",
            "message": "Dataset validated; waiting for background dispatch",
            "dataset": prepared_dataset.summary(),
            "guardrails": {
                "epochs": body.task_spec.train.epochs,
                "model": body.task_spec.model.name,
                "max_hours": body.max_hours,
                "auto_power_off": settings.autodl_auto_power_off_after_training,
            },
        }
    if prepared_modelarts_dataset:
        provider_payload["training"] = {
            "mode": f"project_dataset_{body.task_spec.dataset.format}",
            "stage": status,
            "message": "Dataset and platform training code uploaded; ModelArts job submitted",
            "dataset": prepared_modelarts_dataset.summary(),
            "guardrails": {
                "model": body.task_spec.model.name,
                "epochs": body.task_spec.train.epochs,
                "max_hours": body.max_hours,
            },
        }
    if prepared_aliyun_dataset:
        provider_payload["training"] = {
            "mode": f"project_dataset_{body.task_spec.dataset.format}",
            "stage": status,
            "message": "Dataset and platform training code uploaded; PAI-DLC job submitted",
            "dataset": prepared_aliyun_dataset.summary(),
            "guardrails": {
                "model": body.task_spec.model.name,
                "epochs": body.task_spec.train.epochs,
                "max_hours": body.max_hours,
            },
        }

    if not uses_real_provider_billing:
        account.frozen_cents += hold_cents
    session = ComputeSession(
        owner_id=user.id,
        job_id=body.job_id,
        provider=sku.provider,
        sku_id=sku.id,
        chip=sku.chip,
        status=status,
        instance_id=instance_id,
        max_hours=body.max_hours,
        price_cents_per_hour=sku.price_cents_per_hour,
        estimated_hold_cents=hold_cents,
        actual_cost_cents=0,
        sku_snapshot_json=json.dumps(
            sku.to_out().model_dump(mode="json"), ensure_ascii=False
        ),
        runtime_plan_json=json.dumps(
            quote.runtime_plan.model_dump(mode="json"), ensure_ascii=False
        ),
        provider_payload_json=json.dumps(
            provider_payload,
            ensure_ascii=False,
        ),
        started_at=now,
    )
    db.add(session)
    db.flush()
    _sync_linked_training_job(db, session)
    if not uses_real_provider_billing:
        _add_ledger(
            db,
            user.id,
            account,
            "hold",
            0,
            session.id,
            f"冻结 {hold_cents / 100:.2f} CNY 用于 {sku.provider_label} {sku.chip} 模拟会话。",
        )
    db.commit()
    db.refresh(session)
    if prepared_dataset:
        background_tasks.add_task(
            run_autodl_project_training,
            session.id,
            prepared_dataset.archive_path,
            body.task_spec.model_dump(mode="json"),
        )
    data = _session_to_out(session).model_dump()
    data["idempotent_replay"] = False
    return {"ok": True, "data": data}


@router.get("/sessions")
def list_compute_sessions(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    job_id: str | None = Query(default=None),
    project_id: int | None = Query(default=None, ge=1),
    status: str | None = Query(default=None, max_length=32),
    limit: int = Query(default=20, ge=1, le=100),
) -> dict:
    query = select(ComputeSession).where(ComputeSession.owner_id == user.id)
    if job_id:
        query = query.where(ComputeSession.job_id == job_id)
    if project_id is not None:
        query = query.join(
            TrainingJob,
            TrainingJob.id == ComputeSession.job_id,
        ).where(
            TrainingJob.owner_id == user.id,
            TrainingJob.wave_project_id == project_id,
        )
    if status:
        query = query.where(ComputeSession.status == status.strip().lower())
    rows = (
        db.execute(query.order_by(ComputeSession.created_at.desc()).limit(limit))
        .scalars()
        .all()
    )
    return {
        "ok": True,
        "data": [_session_to_out(session).model_dump() for session in rows],
    }


def _compute_session_request_fingerprint(body: ComputeSessionCreate) -> str:
    canonical = {
        "task_spec": body.task_spec.model_dump(mode="json"),
        "sku_id": body.sku_id,
        "max_hours": body.max_hours,
        "job_id": body.job_id,
    }
    encoded = json.dumps(
        canonical, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    ).encode("utf-8")
    return sha256(encoded).hexdigest()


def _maybe_create_autodl_instance(sku, task_spec) -> dict | None:
    settings = get_settings()
    if settings.wave_compute_provider_mode.lower() != "live":
        return None
    if not settings.autodl_enable_real_create:
        return None
    missing = missing_for_provider("autodl", settings, sku)
    if task_spec.compute.image_id:
        missing = [item for item in missing if item != "AUTODL_IMAGE_UUID"]
    if missing:
        raise HTTPException(
            status_code=409,
            detail=f"AutoDL 真实创建配置不完整：{', '.join(missing)}",
        )
    payload = autodl_create_payload(sku, task_spec, settings)
    if "<missing>" in json.dumps(payload, ensure_ascii=False):
        raise HTTPException(status_code=409, detail="AutoDL 创建请求缺少镜像或规格配置")
    try:
        response = AutoDLClient(settings).create_instance(payload)
    except AutoDLError as exc:
        message = str(exc)
        status_code = (
            409
            if any(
                marker in message.lower()
                for marker in (
                    "暂无库存",
                    "库存不足",
                    "no stock",
                    "insufficient capacity",
                )
            )
            else 502
        )
        raise HTTPException(
            status_code=status_code,
            detail=f"AutoDL 创建实例失败：{message}",
        ) from exc
    instance_id = response.get("data")
    if not instance_id:
        raise HTTPException(status_code=502, detail="AutoDL 创建实例未返回实例 ID")
    return {"instance_id": str(instance_id), "response": response}


def _autodl_call(action: str, *args, **kwargs) -> dict:
    settings = get_settings()
    if not settings.autodl_token:
        raise HTTPException(status_code=409, detail="AUTODL_TOKEN 未配置")
    try:
        client = AutoDLClient(settings)
        if action == "wallet":
            return client.wallet_balance()
        if action == "list":
            return redact_autodl_snapshot(client.list_instances(*args))
        if action == "images":
            return redact_autodl_snapshot(client.list_private_images(*args))
        if action == "status":
            return client.status(*args)
        if action == "snapshot":
            return redact_autodl_snapshot(client.snapshot(*args))
        if action == "power_on":
            return redact_autodl_snapshot(client.power_on(*args, **kwargs))
        if action == "power_off":
            return redact_autodl_snapshot(client.power_off(*args))
        if action == "release":
            return redact_autodl_snapshot(client.release(*args))
    except AutoDLError as exc:
        raise HTTPException(status_code=502, detail=f"AutoDL 请求失败：{exc}") from exc
    raise HTTPException(status_code=400, detail=f"未知 AutoDL 操作：{action}")


def _autodl_instance_rows(response: dict) -> list[dict]:
    data = response.get("data")
    if isinstance(data, list):
        rows = data
    elif isinstance(data, dict):
        rows = data.get("list")
    else:
        rows = None
    if not isinstance(rows, list):
        raise HTTPException(
            status_code=502, detail="AutoDL instance list response is invalid"
        )
    return [row for row in rows if isinstance(row, dict)]


def _autodl_wallet_out(response: dict) -> AutoDLWalletBalanceOut:
    data = response.get("data")
    if not isinstance(data, dict):
        raise HTTPException(status_code=502, detail="AutoDL 余额响应缺少 data")
    try:
        # AutoDL may return a negative cash balance after an account debt.
        # Preserve it so the UI cannot mistake an overdrawn account for zero.
        cash = int(data["assets"])
        voucher = max(0, int(data.get("voucher_balance", 0)))
        accumulate = max(0, int(data.get("accumulate", 0)))
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="AutoDL 余额响应格式无效") from exc
    return AutoDLWalletBalanceOut(
        cash_balance_milli_cny=cash,
        voucher_balance_milli_cny=voucher,
        available_milli_cny=cash + voucher,
        accumulate_milli_cny=accumulate,
    )


def _huawei_billing_call(settings=None) -> dict:
    client = HuaweiBillingClient(settings or get_settings())
    if not client.configured:
        raise HTTPException(
            status_code=409,
            detail="Huawei Cloud credentials are not configured; set HW_AK and HW_SK",
        )
    try:
        return client.account_balance()
    except HuaweiBillingError as exc:
        raise HTTPException(
            status_code=502, detail=f"华为云余额查询失败：{exc}"
        ) from exc


def _cny_to_milli(value: object) -> int:
    try:
        return int(
            (Decimal(str(value or "0")) * 1000).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
        )
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=502, detail="华为云余额响应金额格式无效"
        ) from exc


def _huawei_wallet_out(response: dict) -> HuaweiWalletBalanceOut:
    balances = response.get("account_balances")
    if not isinstance(balances, list):
        raise HTTPException(
            status_code=502, detail="华为云余额响应缺少 account_balances"
        )
    by_type = {1: 0, 2: 0, 5: 0, 7: 0}
    try:
        for item in balances:
            account_type = int(item.get("account_type"))
            if account_type in by_type:
                by_type[account_type] += _cny_to_milli(item.get("amount"))
    except (AttributeError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="华为云余额响应格式无效") from exc
    debt = _cny_to_milli(response.get("debt_amount"))
    available = by_type[1] + by_type[5] + by_type[7] - debt
    settings = get_settings()
    portal_url = settings.huawei_billing_portal_url
    return HuaweiWalletBalanceOut(
        currency=str(response.get("currency") or "CNY"),
        cash_balance_milli_cny=by_type[1],
        bonus_balance_milli_cny=by_type[5],
        deposit_balance_milli_cny=by_type[7],
        credit_limit_milli_cny=by_type[2],
        debt_milli_cny=debt,
        available_milli_cny=available,
        billing_url=portal_url,
        recharge_url=portal_url,
    )


def _uses_real_autodl_billing(provider: str | None) -> bool:
    settings = get_settings()
    return (
        provider == "autodl"
        and settings.wave_compute_provider_mode.lower() == "live"
        and settings.autodl_enable_real_create
    )


def _uses_real_huawei_billing(provider: str | None, settings=None) -> bool:
    settings = settings or get_settings()
    return (
        provider == "huawei_cloud"
        and settings.huawei_billing_enabled
        and settings.wave_compute_provider_mode.lower() == "live"
        and HuaweiBillingClient(settings).configured
    )


def _uses_real_provider_billing(provider: str | None) -> bool:
    settings = get_settings()
    if settings.wave_compute_provider_mode.lower() != "live":
        return False
    if provider == "autodl":
        return settings.autodl_enable_real_create
    return provider in {"huawei_cloud", "aliyun_cloud"}


def _require_autodl_live(action: str):
    settings = get_settings()
    if settings.wave_compute_provider_mode.lower() != "live":
        raise HTTPException(
            status_code=409,
            detail=f"{action} 需要设置 WAVE_COMPUTE_PROVIDER_MODE=live",
        )
    return settings


@router.get("/sessions/{session_id}")
def get_compute_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    session = _get_owned_session(db, user.id, session_id)
    settings = settings_with_user_huawei_credentials(db, user)
    _refresh_managed_cloud_session(db, session, settings)
    return {"ok": True, "data": _session_to_out(session).model_dump()}


def _owned_training_artifact(
    session: ComputeSession, artifact_uri: str
) -> tuple[dict, dict, list[dict], dict]:
    payload = json.loads(session.provider_payload_json)
    training = payload.get("training")
    artifacts = training.get("artifacts") if isinstance(training, dict) else None
    if not isinstance(training, dict) or not isinstance(artifacts, list):
        raise HTTPException(status_code=404, detail="Training artifact not found")
    artifact = next(
        (
            item
            for item in artifacts
            if isinstance(item, dict)
            and str(item.get("uri") or item.get("path")) == artifact_uri
        ),
        None,
    )
    if artifact is None:
        raise HTTPException(status_code=404, detail="Training artifact not found")
    return payload, training, artifacts, artifact


@router.post("/sessions/{session_id}/artifacts/download")
def get_compute_artifact_download(
    session_id: str,
    body: ComputeArtifactDownloadRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    session = _get_owned_session(db, user.id, session_id)
    artifact_uri = body.artifact_uri.strip()
    _owned_training_artifact(session, artifact_uri)
    if not artifact_uri.startswith("obs://"):
        raise HTTPException(
            status_code=409,
            detail="A download URL is not available for this artifact provider",
        )
    raw = artifact_uri.removeprefix("obs://")
    bucket, separator, key = raw.partition("/")
    if not bucket or not separator or not key:
        raise HTTPException(status_code=409, detail="Invalid OBS artifact URI")
    url = presign_bucket_get_url(
        bucket,
        key,
        900,
        region=get_settings().hw_region,
        settings=settings_with_user_huawei_credentials(db, user),
    )
    if not url:
        raise HTTPException(status_code=502, detail="Failed to sign OBS artifact URL")
    return {
        "ok": True,
        "data": {"url": url, "expires_at": expires_at_iso(900)},
    }


@router.post("/sessions/{session_id}/artifacts/verify")
def verify_compute_artifact(
    session_id: str,
    body: ComputeArtifactVerifyRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    session = _get_owned_session(db, user.id, session_id)
    artifact_uri = body.artifact_uri.strip()
    payload, training, artifacts, artifact = _owned_training_artifact(
        session, artifact_uri
    )
    integrity = artifact.get("integrity")
    expected = integrity.get("checksum") if isinstance(integrity, dict) else None
    if not isinstance(expected, str):
        raise HTTPException(
            status_code=409,
            detail="Artifact has no training-manifest SHA-256 to verify",
        )
    if not artifact_uri.startswith("obs://"):
        raise HTTPException(
            status_code=409,
            detail="Server-side verification currently supports OBS artifacts",
        )
    raw = artifact_uri.removeprefix("obs://")
    bucket, separator, key = raw.partition("/")
    if not bucket or not separator or not key:
        raise HTTPException(status_code=409, detail="Invalid OBS artifact URI")
    settings = settings_with_user_huawei_credentials(db, user)
    url = presign_bucket_get_url(
        bucket,
        key,
        300,
        region=settings.hw_region,
        settings=settings,
    )
    if not url:
        raise HTTPException(status_code=502, detail="Failed to sign OBS artifact URL")
    try:
        result = verify_url_sha256(
            url,
            expected,
            max_bytes=settings.huawei_artifact_verify_max_bytes,
            timeout_seconds=settings.huawei_artifact_verify_timeout_seconds,
        )
    except ArtifactTooLargeError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except ArtifactIntegrityError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    verified_at = datetime.now(timezone.utc).isoformat()
    artifact["integrity"] = {
        **integrity,
        "status": "verified" if result.matched else "mismatch",
        "computed_sha256": result.computed_sha256,
        "verified_size_bytes": result.size_bytes,
        "verified_at": verified_at,
    }
    payload["training"] = {**training, "artifacts": artifacts}
    session.provider_payload_json = json.dumps(payload, ensure_ascii=False)
    if session.job_id:
        job = db.get(TrainingJob, session.job_id)
        if job and job.owner_id == user.id:
            from app.services import jobs as jobs_service

            jobs_service.update_metrics_snapshot(job, {"artifacts": artifacts})
    db.commit()
    data = {
        "artifact_uri": artifact_uri,
        "status": artifact["integrity"]["status"],
        "expected_sha256": result.expected_sha256,
        "computed_sha256": result.computed_sha256,
        "size_bytes": result.size_bytes,
        "verified_at": verified_at,
    }
    if not result.matched:
        raise HTTPException(status_code=409, detail=data)
    return {"ok": True, "data": data}


@router.post("/sessions/{session_id}/power-off")
def power_off_compute_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    settings = _require_autodl_live("关闭真实算力会话")
    session = _get_owned_session(db, user.id, session_id)
    if session.provider in {"huawei_cloud", "aliyun_cloud"}:
        settings = settings_with_user_huawei_credentials(db, user)
        return _stop_managed_cloud_session(db, session, settings)
    instance_id = _real_autodl_instance_id(session)
    if session.status == "released":
        raise HTTPException(status_code=409, detail="AutoDL 实例已经释放，无法再次关机")

    previous_status = session.status
    session.status = "stopping"
    _record_session_lifecycle(session, "power_off", "requested")
    db.commit()

    try:
        provider_state = _autodl_instance_state(_autodl_call("status", instance_id))
        response: dict | None = None
        if provider_state not in _AUTODL_STOPPED_STATES:
            response = _autodl_call("power_off", instance_id)
            provider_state = _wait_for_autodl_shutdown(
                instance_id,
                settings.autodl_lifecycle_wait_seconds,
            )
    except HTTPException as exc:
        db.refresh(session)
        session.status = previous_status
        _record_session_lifecycle(
            session,
            "power_off",
            "failed",
            error=str(exc.detail),
        )
        db.commit()
        raise

    if provider_state in _AUTODL_RELEASED_STATES:
        session.status = "released"
    else:
        session.status = "stopped"
    session.stopped_at = datetime.now(timezone.utc)
    _record_session_lifecycle(
        session,
        "power_off",
        "completed",
        provider_state=provider_state,
        response=response,
    )
    db.commit()
    db.refresh(session)
    return {"ok": True, "data": _session_to_out(session).model_dump()}


@router.post("/sessions/{session_id}/release")
def release_compute_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _require_autodl_live("释放真实算力会话")
    session = _get_owned_session(db, user.id, session_id)
    if session.provider in {"huawei_cloud", "aliyun_cloud"}:
        if session.status not in {"stopped", "succeeded", "failed", "released"}:
            raise HTTPException(
                status_code=409,
                detail="Stop the managed cloud job before releasing the WAVE session",
            )
        session.status = "released"
        session.stopped_at = session.stopped_at or datetime.now(timezone.utc)
        _record_session_lifecycle(
            session, "release", "completed", provider_state="released"
        )
        db.commit()
        db.refresh(session)
        return {"ok": True, "data": _session_to_out(session).model_dump()}
    instance_id = _real_autodl_instance_id(session)
    if session.status == "released":
        return {"ok": True, "data": _session_to_out(session).model_dump()}

    provider_state = _autodl_instance_state(_autodl_call("status", instance_id))
    if provider_state in _AUTODL_RELEASED_STATES:
        session.status = "released"
        session.stopped_at = session.stopped_at or datetime.now(timezone.utc)
        _record_session_lifecycle(
            session,
            "release",
            "completed",
            provider_state=provider_state,
        )
        db.commit()
        db.refresh(session)
        return {"ok": True, "data": _session_to_out(session).model_dump()}
    if provider_state not in _AUTODL_STOPPED_STATES:
        raise HTTPException(
            status_code=409,
            detail="请先关闭真实实例，并等待会话状态变为 stopped 后再释放",
        )

    previous_status = session.status
    session.status = "releasing"
    _record_session_lifecycle(
        session,
        "release",
        "requested",
        provider_state=provider_state,
    )
    db.commit()
    try:
        response = _autodl_call("release", instance_id)
    except HTTPException as exc:
        db.refresh(session)
        session.status = previous_status
        _record_session_lifecycle(
            session,
            "release",
            "failed",
            provider_state=provider_state,
            error=str(exc.detail),
        )
        db.commit()
        raise

    session.status = "released"
    session.stopped_at = session.stopped_at or datetime.now(timezone.utc)
    _record_session_lifecycle(
        session,
        "release",
        "completed",
        provider_state="released",
        response=response,
    )
    db.commit()
    db.refresh(session)
    return {"ok": True, "data": _session_to_out(session).model_dump()}


@router.post("/sessions/{session_id}/stop")
def stop_compute_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    session = _get_owned_session(db, user.id, session_id)
    if session.status != "running":
        return {"ok": True, "data": _session_to_out(session).model_dump()}

    account = _get_or_create_account(db, user.id)
    now = datetime.now(timezone.utc)
    started_at = session.started_at or session.created_at or now
    elapsed_seconds = max(1.0, (now - _as_aware(started_at)).total_seconds())
    elapsed_hours = elapsed_seconds / 3600
    actual = min(
        session.estimated_hold_cents,
        max(1, estimate_cost_cents(session.price_cents_per_hour, elapsed_hours)),
    )
    release = session.estimated_hold_cents - actual

    account.frozen_cents = max(0, account.frozen_cents - session.estimated_hold_cents)
    account.balance_cents = max(0, account.balance_cents - actual)
    session.status = "stopped"
    session.stopped_at = now
    session.actual_cost_cents = actual
    _add_ledger(
        db,
        user.id,
        account,
        "capture",
        -actual,
        session.id,
        f"停止模拟算力会话，按实际运行时长扣费 {actual / 100:.2f} CNY。",
    )
    if release > 0:
        _add_ledger(
            db,
            user.id,
            account,
            "release",
            0,
            session.id,
            f"释放未使用冻结余额 {release / 100:.2f} CNY。",
        )
    db.commit()
    db.refresh(session)
    return {"ok": True, "data": _session_to_out(session).model_dump()}


def _managed_provider_name(session: ComputeSession) -> str | None:
    if session.provider == "huawei_cloud":
        return "huawei_modelarts"
    if session.provider == "aliyun_cloud":
        return "aliyun_pai"
    return None


def _linked_provider_name(session: ComputeSession) -> str | None:
    if session.provider == "autodl":
        return "autodl"
    return _managed_provider_name(session)


def _training_job_status(session_status: str) -> str:
    normalized = session_status.strip().lower()
    if normalized in {"succeeded", "completed"}:
        return "succeeded"
    if normalized in {"failed", "error"}:
        return "failed"
    if normalized in {"stopped", "released", "releasing", "stopping"}:
        return "paused"
    if normalized == "running":
        return "running"
    return "queued"


def _sync_linked_training_job(db: Session, session: ComputeSession) -> None:
    if not session.job_id:
        return
    job = db.get(TrainingJob, session.job_id)
    provider = _linked_provider_name(session)
    if not job or job.owner_id != session.owner_id or not provider:
        return
    job.mode = "cloud"
    live_execution = (
        get_settings().wave_compute_provider_mode.lower() == "live"
        and not str(session.instance_id or "").startswith("sim-")
    )
    job.remote_job_id = session.instance_id if live_execution else None
    job.accelerator = session.sku_id
    job.status = _training_job_status(session.status) if live_execution else "queued"
    from app.services.experiment_stats import mark_finished, mark_started, persist_run

    if job.status == "running":
        mark_started(job)
    elif session.status.strip().lower() in {
        "succeeded",
        "completed",
        "failed",
        "error",
        "stopped",
        "released",
    }:
        if job.finished_at is None:
            mark_finished(job)
        if not job.stats_storage_key:
            persist_run(db, job)
    config = json.loads(job.config_json or "{}")
    task_spec = config.get("task_spec")
    if isinstance(task_spec, dict) and provider in {
        "huawei_modelarts",
        "aliyun_pai",
    }:
        compute = task_spec.get("compute")
        if isinstance(compute, dict):
            compute["provider"] = provider
    config["managed_compute_session_id"] = session.id
    config["managed_compute_provider"] = provider
    config["execution_mode"] = "live" if live_execution else "simulation"
    job.config_json = json.dumps(config, ensure_ascii=False)
    if not live_execution:
        from app.services import jobs as jobs_service

        jobs_service.update_metrics_snapshot(
            job,
            {
                "compute_session_id": session.id,
                "provider": provider,
                "execution_mode": "simulation",
                "execution_started": False,
            },
        )


def _extract_modelarts_log_content(log_data: object) -> str:
    if not isinstance(log_data, dict):
        return ""
    content = log_data.get("content")
    if isinstance(content, str):
        return content
    logs = log_data.get("Logs") or log_data.get("logs")
    if isinstance(logs, str):
        return logs
    if isinstance(logs, list):
        return "\n".join(str(item) for item in logs)
    return str(log_data.get("log") or log_data.get("message") or "")


def _provider_log_tail(logs: str, status: str, limit: int = 12000) -> str:
    if len(logs) <= limit:
        return logs
    if status != "failed":
        return logs[-limit:]

    lines = logs.splitlines()
    error_pattern = re.compile(
        r"traceback|(?:error|exception):|notimplementederror|runtimeerror|valueerror",
        re.IGNORECASE,
    )
    context_indexes: set[int] = set()
    for index, line in enumerate(lines):
        if error_pattern.search(line):
            context_indexes.update(range(max(0, index - 4), min(len(lines), index + 8)))
    diagnostic = "\n".join(
        lines[index] if len(lines[index]) <= 1000 else lines[index][:1000] + "..."
        for index in sorted(context_indexes)
    )
    terminal_tail = logs[-3500:]
    if not diagnostic:
        return logs[-limit:]
    diagnostic_budget = limit - len(terminal_tail) - 64
    return (
        diagnostic[-diagnostic_budget:]
        + "\n--- provider terminal tail ---\n"
        + terminal_tail
    )


def _artifact_listing_from_uri(uri: object, settings=None) -> list[dict]:
    if not isinstance(uri, str):
        return []
    if uri.startswith("oss://"):
        try:
            objects = list_aliyun_oss_objects(uri)
        except AliyunProjectTrainingError:
            return []
        artifacts = [
            {
                **item,
                "name": str(item.get("key") or "").rsplit("/", 1)[-1],
                "path": f"oss://{_oss_bucket_from_uri(uri)}/{item.get('key')}",
                "uri": f"oss://{_oss_bucket_from_uri(uri)}/{item.get('key')}",
            }
            for item in objects
            if item.get("key") and not str(item["key"]).endswith("/")
        ]
        return _dedupe_artifact_listing(artifacts, _artifact_prefix_from_uri(uri))
    if not uri.startswith("obs://"):
        return []
    raw = uri[6:]
    bucket, separator, prefix = raw.partition("/")
    if not bucket:
        return []
    try:
        resolved_settings = settings or get_settings()
        objects = list_bucket_objects(
            bucket,
            prefix.rstrip("/") if separator else "",
            region=resolved_settings.hw_region,
            settings=resolved_settings,
        )
    except RuntimeError:
        return []
    if not objects:
        return []
    artifacts = []
    for item in objects:
        key = str(item.get("key") or "")
        if not key or key.endswith("/"):
            continue
        obs_uri = f"obs://{bucket}/{key}"
        artifacts.append(
            {
                **item,
                "name": key.rsplit("/", 1)[-1],
                "path": obs_uri,
                "uri": obs_uri,
            }
        )
    return _dedupe_artifact_listing(artifacts, prefix)


def _artifact_prefix_from_uri(uri: str) -> str:
    return uri.partition("://")[2].partition("/")[2].strip("/")


def _dedupe_artifact_listing(
    artifacts: list[dict],
    prefix: str,
) -> list[dict]:
    """Keep one logical artifact per filename, preferring the shallowest object."""
    deduped: list[dict] = []
    positions: dict[str, int] = {}
    scores: dict[str, tuple[int, int]] = {}
    normalized_prefix = prefix.strip("/")

    for artifact in artifacts:
        name = str(artifact.get("name") or "").strip()
        if not name:
            continue
        key = str(artifact.get("key") or "").strip("/")
        relative_key = key
        if normalized_prefix and key.startswith(f"{normalized_prefix}/"):
            relative_key = key[len(normalized_prefix) + 1 :]
        score = (relative_key.count("/"), len(relative_key))
        identity = name.casefold()
        position = positions.get(identity)
        if position is None:
            positions[identity] = len(deduped)
            scores[identity] = score
            deduped.append(artifact)
        elif score < scores[identity]:
            scores[identity] = score
            deduped[position] = artifact
    return deduped


def _enrich_artifact_metadata(
    db: Session,
    session: ComputeSession,
    artifacts: list[dict],
    settings=None,
) -> list[dict]:
    job = db.get(TrainingJob, session.job_id) if session.job_id else None
    if job and job.owner_id != session.owner_id:
        job = None
    provenance = {
        "provider": _managed_provider_name(session),
        "compute_session_id": session.id,
        "remote_job_id": session.instance_id,
        "training_job_id": job.id if job else None,
        "wave_project_id": job.wave_project_id if job else None,
        "wave_version_id": job.wave_version_id if job else None,
    }

    manifest_artifact = next(
        (
            item
            for item in artifacts
            if str(item.get("name") or "") == "artifact_manifest.json"
        ),
        None,
    )
    manifest = (
        _read_training_json(str(manifest_artifact.get("uri")), settings)
        if manifest_artifact
        else None
    )
    manifest_entries = manifest.get("artifacts") if isinstance(manifest, dict) else []
    if not isinstance(manifest_entries, list):
        manifest_entries = []

    enriched: list[dict] = []
    for item in artifacts:
        artifact = {**item, "provenance": provenance}
        etag = str(item.get("etag") or "").strip() or None
        declared = next(
            (
                entry
                for entry in manifest_entries
                if isinstance(entry, dict)
                and str(artifact.get("uri") or "").endswith(
                    "/" + str(entry.get("path") or "")
                )
            ),
            None,
        )
        if declared and declared.get("sha256"):
            artifact["integrity"] = {
                "algorithm": "sha256",
                "checksum": str(declared["sha256"]),
                "status": "declared_by_training_job",
                "provider_etag": etag,
            }
        elif etag:
            artifact["integrity"] = {
                "status": "provider_version_only",
                "provider_etag": etag,
            }
        else:
            artifact["integrity"] = {"status": "unavailable"}
        enriched.append(artifact)
    return enriched


def _oss_bucket_from_uri(uri: str) -> str:
    authority = uri.removeprefix("oss://").split("/", 1)[0]
    return authority.split(".oss-", 1)[0]


def _refresh_managed_cloud_session(
    db: Session,
    session: ComputeSession,
    settings=None,
    status_result=None,
) -> None:
    provider = _managed_provider_name(session)
    if (
        not provider
        or not session.instance_id
        or session.status in {"released", "succeeded", "failed", "stopped"}
    ):
        return
    resolved_settings = settings or get_settings()
    if resolved_settings.wave_compute_provider_mode.lower() != "live":
        return
    result = status_result or query_job_status(
        provider,
        session.instance_id,
        settings=resolved_settings,
    )
    if not result.ok:
        return
    session.status = result.status
    payload = json.loads(session.provider_payload_json)
    training = payload.get("training")
    if not isinstance(training, dict):
        training = {}
    training["stage"] = result.status
    provider_label = "ModelArts" if provider == "huawei_modelarts" else "PAI-DLC"
    training["message"] = (
        f"{provider_label} status: {result.data.get('raw_status', result.status)}"
    )
    logs = _extract_modelarts_log_content(
        result.data.get("modelarts_logs") or result.data.get("aliyun_logs")
    )
    if logs:
        training["log_tail"] = _provider_log_tail(logs, result.status)
    if result.data.get("task_id"):
        training["taskId"] = result.data["task_id"]
    if result.data.get("pod_id"):
        training["taskId"] = result.data["pod_id"]
    if result.data.get("log_url"):
        training["logUrlAvailable"] = True
    artifact_items = _artifact_listing_from_uri(
        payload.get("artifact_uri"),
        resolved_settings,
    )
    if artifact_items:
        artifact_items = _enrich_artifact_metadata(
            db,
            session,
            artifact_items,
            resolved_settings,
        )
    if artifact_items:
        training["artifacts"] = artifact_items
    payload["training"] = training
    payload["remote_status"] = result.data.get("raw_status", result.status)
    payload["provider_status_response"] = result.data
    session.provider_payload_json = json.dumps(payload, ensure_ascii=False)
    _sync_linked_training_job(db, session)
    if artifact_items or _training_job_status(session.status) == "succeeded":
        _sync_remote_training_artifacts(
            db,
            session,
            artifact_items,
            resolved_settings,
        )
    _record_session_lifecycle(
        session,
        "status_sync",
        "completed",
        provider_state=result.status,
        response=result.data,
    )
    db.commit()
    db.refresh(session)


def _sync_remote_training_artifacts(
    db: Session,
    session: ComputeSession,
    artifacts: list[dict],
    settings=None,
) -> None:
    """把托管训练产物接入统一测试/部署契约。"""
    if not session.job_id:
        return
    job = db.get(TrainingJob, session.job_id)
    if not job or job.owner_id != session.owner_id:
        return

    from app.services import jobs as jobs_service

    patch: dict[str, object] = {
        "artifacts": artifacts,
        "provider": _managed_provider_name(session),
        "compute_session_id": session.id,
    }
    onnx_artifact = next(
        (
            item
            for item in artifacts
            if str(item.get("name") or "").casefold().endswith(".onnx")
            and str(item.get("uri") or "").startswith(("obs://", "oss://"))
        ),
        None,
    )
    if onnx_artifact and _training_job_status(session.status) == "succeeded":
        uri = str(onnx_artifact["uri"])
        model = db.execute(
            select(ModelFile).where(
                ModelFile.owner_id == job.owner_id,
                ModelFile.storage_key == uri,
            )
        ).scalar_one_or_none()
        if not model:
            model = ModelFile(
                owner_id=job.owner_id,
                wave_project_id=job.wave_project_id,
                filename=str(onnx_artifact.get("name") or "best.onnx"),
                storage_key=uri,
                size_bytes=int(
                    onnx_artifact.get("size") or onnx_artifact.get("size_bytes") or 0
                ),
            )
            db.add(model)
            db.flush()
        patch.update(
            {
                "output_model_id": model.id,
                "output_model_filename": model.filename,
                "output_model_runtime": "onnxruntime",
                "deployment_ready": True,
                "deployment_blocker": None,
            }
        )
    elif _training_job_status(session.status) == "succeeded":
        patch.update(
            {
                "deployment_ready": False,
                "deployment_blocker": (
                    "Training succeeded, but no ONNX export is available for deployment"
                ),
            }
        )

    summary_artifact = next(
        (
            item
            for item in artifacts
            if str(item.get("name") or "") == "train_summary.json"
            and str(item.get("uri") or "").startswith(("obs://", "oss://"))
        ),
        None,
    )
    if summary_artifact:
        summary = _read_training_json(str(summary_artifact["uri"]), settings)
        if isinstance(summary, dict):
            patch["training_summary"] = summary
            test_results = summary.get("test_results") or summary.get("metrics")
            if isinstance(test_results, dict):
                patch["test_results"] = test_results
                patch.update(test_results)
    jobs_service.update_metrics_snapshot(job, patch)


def _read_training_json(uri: str, settings=None) -> dict | None:
    if uri.startswith("obs://"):
        raw = uri.removeprefix("obs://")
        bucket, separator, key = raw.partition("/")
        if not separator or not bucket or not key:
            return None
        resolved_settings = settings or get_settings()
        url = presign_bucket_get_url(
            bucket,
            key,
            300,
            region=resolved_settings.hw_region,
            settings=resolved_settings,
        )
    elif uri.startswith("oss://"):
        url = presign_aliyun_oss_get_url(uri, 300)
    else:
        return None
    if not url:
        return None
    try:
        import httpx

        response = httpx.get(url, timeout=20.0)
        response.raise_for_status()
        if len(response.content) > 2 * 1024 * 1024:
            return None
        value = response.json()
    except (httpx.HTTPError, ValueError):
        return None
    return value if isinstance(value, dict) else None


def _stop_managed_cloud_session(
    db: Session,
    session: ComputeSession,
    settings=None,
) -> dict:
    provider = _managed_provider_name(session)
    if not provider or not session.instance_id:
        raise HTTPException(
            status_code=409, detail="The session is not a manageable cloud training job"
        )
    if session.status in {"stopped", "succeeded", "failed", "released"}:
        return {"ok": True, "data": _session_to_out(session).model_dump()}
    result = stop_job(provider, session.instance_id, settings=settings)
    if not result.ok:
        raise HTTPException(
            status_code=502, detail="; ".join(result.errors) or "Cloud job stop failed"
        )
    session.status = "stopped"
    session.stopped_at = datetime.now(timezone.utc)
    _record_session_lifecycle(
        session,
        "power_off",
        "completed",
        provider_state=result.status,
        response=result.data,
    )
    _sync_linked_training_job(db, session)
    db.commit()
    db.refresh(session)
    return {"ok": True, "data": _session_to_out(session).model_dump()}


def _get_or_create_account(db: Session, owner_id: int) -> BillingAccount:
    account = db.execute(
        select(BillingAccount).where(BillingAccount.owner_id == owner_id)
    ).scalar_one_or_none()
    if account:
        return account
    account = BillingAccount(owner_id=owner_id, balance_cents=10000, frozen_cents=0)
    db.add(account)
    db.flush()
    _add_ledger(
        db,
        owner_id,
        account,
        "grant",
        10000,
        None,
        "首次进入算力市场赠送 100.00 CNY 模拟余额。",
    )
    return account


def _get_owned_session(db: Session, owner_id: int, session_id: str) -> ComputeSession:
    session = db.get(ComputeSession, session_id)
    if not session or session.owner_id != owner_id:
        raise HTTPException(status_code=404, detail="算力会话不存在或无权访问")
    return session


_AUTODL_STOPPED_STATES = {"shutdown", "stopped", "off", "powered_off"}
_AUTODL_RELEASED_STATES = {"released", "deleted"}
_AUTODL_TRANSITIONAL_STATES = {
    "creating",
    "starting",
    "running",
    "powering_off",
    "shutting_down",
    "stopping",
}


def _real_autodl_instance_id(session: ComputeSession) -> str:
    if (
        session.provider != "autodl"
        or not session.instance_id
        or not session.instance_id.startswith("pro-")
    ):
        raise HTTPException(
            status_code=409,
            detail="该算力会话不是可管理的 AutoDL 真实实例",
        )
    return session.instance_id


def _autodl_instance_state(response: dict) -> str:
    state = response.get("data")
    if not isinstance(state, str) or not state.strip():
        raise HTTPException(status_code=502, detail="AutoDL 状态响应格式无效")
    return state.strip().lower()


def _wait_for_autodl_shutdown(instance_id: str, timeout_seconds: int) -> str:
    deadline = monotonic() + max(1, timeout_seconds)
    while True:
        state = _autodl_instance_state(_autodl_call("status", instance_id))
        if state in _AUTODL_STOPPED_STATES | _AUTODL_RELEASED_STATES:
            return state
        if state not in _AUTODL_TRANSITIONAL_STATES:
            raise HTTPException(
                status_code=409,
                detail=f"AutoDL 实例处于无法关机的状态：{state}",
            )
        if monotonic() >= deadline:
            raise HTTPException(
                status_code=504,
                detail=f"等待 AutoDL 实例关机超时，当前状态：{state}",
            )
        sleep(2)


def _record_session_lifecycle(
    session: ComputeSession,
    action: str,
    state: str,
    *,
    provider_state: str | None = None,
    response: dict | None = None,
    error: str | None = None,
) -> None:
    payload = json.loads(session.provider_payload_json)
    lifecycle = payload.get("lifecycle")
    if not isinstance(lifecycle, dict):
        lifecycle = {}
    event: dict[str, object] = {
        "action": action,
        "state": state,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if provider_state is not None:
        event["provider_state"] = provider_state
    if response is not None:
        event["response"] = response
    if error is not None:
        event["error"] = error
    lifecycle[action] = event
    payload["lifecycle"] = lifecycle
    session.provider_payload_json = json.dumps(payload, ensure_ascii=False)


def _add_ledger(
    db: Session,
    owner_id: int,
    account: BillingAccount,
    entry_type: str,
    amount_cents: int,
    session_id: str | None,
    description: str,
) -> None:
    db.add(
        BillingLedger(
            owner_id=owner_id,
            session_id=session_id,
            entry_type=entry_type,
            amount_cents=amount_cents,
            balance_after_cents=account.balance_cents,
            frozen_after_cents=account.frozen_cents,
            description=description,
        )
    )


def _mock_grant_response(
    account: BillingAccount,
    ledger: BillingLedger,
    replay: bool,
) -> dict:
    if ledger.entry_type != "mock_grant":
        raise HTTPException(status_code=409, detail="幂等键与账本类型冲突。")
    return {
        "ok": True,
        "data": {
            "ledger_id": ledger.id,
            "amount_cents": ledger.amount_cents,
            "balance_before_cents": ledger.balance_after_cents - ledger.amount_cents,
            "balance_after_cents": ledger.balance_after_cents,
            "idempotent_replay": replay,
            "mock": True,
            "account": _account_to_out(account).model_dump(),
        },
    }


def _account_to_out(account: BillingAccount) -> BillingAccountOut:
    return BillingAccountOut(
        currency=account.currency,
        balance_cents=account.balance_cents,
        frozen_cents=account.frozen_cents,
        available_cents=_available_cents(account),
    )


def _available_cents(account: BillingAccount) -> int:
    return max(0, account.balance_cents - account.frozen_cents)


def _session_to_out(session: ComputeSession) -> ComputeSessionOut:
    return ComputeSessionOut(
        id=session.id,
        provider=session.provider,  # type: ignore[arg-type]
        sku_id=session.sku_id,
        chip=session.chip,  # type: ignore[arg-type]
        status=session.status,
        instance_id=session.instance_id,
        job_id=session.job_id,
        max_hours=session.max_hours,
        price_cents_per_hour=session.price_cents_per_hour,
        estimated_hold_cents=session.estimated_hold_cents,
        actual_cost_cents=session.actual_cost_cents,
        runtime_plan=json.loads(session.runtime_plan_json),
        provider_payload=_provider_payload_for_output(session),
        created_at=_iso(session.created_at),
        started_at=_iso(session.started_at),
        stopped_at=_iso(session.stopped_at),
    )


def _provider_payload_for_output(session: ComputeSession) -> dict:
    payload = json.loads(session.provider_payload_json)
    training = payload.get("training")
    artifacts = training.get("artifacts") if isinstance(training, dict) else None
    if not isinstance(artifacts, list):
        return payload

    artifact_uri = payload.get("artifact_uri")
    prefix = (
        _artifact_prefix_from_uri(artifact_uri) if isinstance(artifact_uri, str) else ""
    )
    normalized_training = dict(training)
    normalized_training["artifacts"] = _dedupe_artifact_listing(artifacts, prefix)
    payload["training"] = normalized_training
    return payload


def _iso(value: datetime | None) -> str | None:
    if not value:
        return None
    return _as_aware(value).isoformat()


def _as_aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


@router.get("/ssh/check")
def check_ssh_connectivity(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """测试远程 GPU 服务器 SSH 连通性。"""
    from app.services.compute_providers.remote_exec import (
        remote_check_connectivity,
        remote_docker_present,
    )

    ok, msg = remote_check_connectivity()
    docker_ok, docker_msg = (False, "not checked")
    if ok:
        docker_ok, docker_msg = remote_docker_present()

    return {
        "ok": True,
        "data": {
            "ssh": {"connected": ok, "message": msg},
            "docker": {"available": docker_ok, "message": docker_msg},
            "host": get_settings().wave_ssh_host or "not configured",
        },
    }
