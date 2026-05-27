"""Workspace tenant tier: Standard / Business policy gateway."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import (
    LLMProvider,
    Workspace,
    WorkspaceTier,
    WorkspaceTierConfig,
)
from app.services.tier_errors import (
    FeatureNotEnabledError,
    TierDowngradeBlockedError,
    TierRequiredError,
)

STANDARD_TIER = WorkspaceTier.standard.value
BUSINESS_TIER = WorkspaceTier.business.value

VALID_TIERS = frozenset({STANDARD_TIER, BUSINESS_TIER})
VALID_LLM_PROVIDERS = frozenset({p.value for p in LLMProvider})


def upgrade_url_for(workspace: Workspace) -> str:
    return f"/workspace-settings/plan?upgrade=business&workspace={workspace.slug}"


def standard_tier_defaults() -> dict[str, Any]:
    return {
        "copilot_llm_provider": LLMProvider.external.value,
        "audit_log_enabled": False,
        "audit_log_retention_days": 90,
        "audit_log_immutable": True,
        "obs_sts_enabled": False,
        "obs_sts_token_ttl_seconds": 900,
        "byok_kms_key_id": None,
        "dedicated_queue_enabled": False,
    }


def business_tier_defaults() -> dict[str, Any]:
    return {
        "copilot_llm_provider": LLMProvider.local.value,
        "audit_log_enabled": True,
        "audit_log_retention_days": 90,
        "audit_log_immutable": True,
        "obs_sts_enabled": True,
        "obs_sts_token_ttl_seconds": 900,
        "byok_kms_key_id": None,
        "dedicated_queue_enabled": False,
    }


def defaults_for_tier(tier: str) -> dict[str, Any]:
    if tier == BUSINESS_TIER:
        return business_tier_defaults()
    return standard_tier_defaults()


def ensure_tier_config(db: Session, workspace: Workspace) -> WorkspaceTierConfig:
    if workspace.tier_config is not None:
        return workspace.tier_config
    existing = db.get(WorkspaceTierConfig, workspace.id)
    if existing:
        workspace.tier_config = existing
        return existing
    tier = workspace.plan_tier or STANDARD_TIER
    cfg = WorkspaceTierConfig(workspace_id=workspace.id, **defaults_for_tier(tier))
    db.add(cfg)
    db.flush()
    workspace.tier_config = cfg
    return cfg


def apply_tier_defaults(config: WorkspaceTierConfig, tier: str) -> None:
    for key, value in defaults_for_tier(tier).items():
        setattr(config, key, value)


def tier_config_to_dict(config: WorkspaceTierConfig) -> dict[str, Any]:
    return {
        "workspace_id": config.workspace_id,
        "copilot_llm_provider": config.copilot_llm_provider,
        "audit_log_enabled": config.audit_log_enabled,
        "audit_log_retention_days": config.audit_log_retention_days,
        "audit_log_immutable": config.audit_log_immutable,
        "obs_sts_enabled": config.obs_sts_enabled,
        "obs_sts_token_ttl_seconds": config.obs_sts_token_ttl_seconds,
        "byok_kms_key_id": config.byok_kms_key_id,
        "dedicated_queue_enabled": config.dedicated_queue_enabled,
    }


def tier_summary(db: Session, workspace: Workspace) -> dict[str, Any]:
    cfg = ensure_tier_config(db, workspace)
    return {
        "workspace_id": workspace.id,
        "plan_tier": workspace.plan_tier or STANDARD_TIER,
        "config": tier_config_to_dict(cfg),
        "upgrade_url": upgrade_url_for(workspace),
    }


def downgrade_blockers(config: WorkspaceTierConfig) -> list[dict[str, str]]:
    blockers: list[dict[str, str]] = []
    if config.byok_kms_key_id:
        blockers.append(
            {
                "code": "byok_active",
                "message": "BYOK 密钥仍绑定，请先解绑后再降级",
            }
        )
    if config.dedicated_queue_enabled:
        blockers.append(
            {
                "code": "dedicated_queue",
                "message": "专属算力队列仍启用，请先关闭",
            }
        )
    return blockers


@dataclass(frozen=True)
class LLMPolicy:
    provider: str
    allow_external: bool
    require_tos_consent: bool = False


@dataclass(frozen=True)
class AuditConfig:
    enabled: bool
    retention_days: int
    immutable: bool
    exportable: bool


class TierGateway:
    def require_tier(self, workspace: Workspace, tier: str) -> None:
        current = workspace.plan_tier or STANDARD_TIER
        if current != tier:
            raise TierRequiredError(
                required=tier,
                current=current,
                upgrade_url=upgrade_url_for(workspace),
            )

    def require_feature(self, workspace: Workspace, feature: str) -> None:
        config = workspace.tier_config
        if config is None:
            raise FeatureNotEnabledError(feature=feature)
        feature_map = {
            "byok": lambda c: bool(c.byok_kms_key_id),
            "audit_export": lambda c: c.audit_log_enabled,
            "obs_sts": lambda c: c.obs_sts_enabled,
            "dedicated_queue": lambda c: c.dedicated_queue_enabled,
        }
        checker = feature_map.get(feature)
        if checker is None or not checker(config):
            raise FeatureNotEnabledError(feature=feature)

    def get_llm_policy(
        self, workspace: Workspace, resource_sensitivity: str = "internal"
    ) -> LLMPolicy:
        sensitivity = (resource_sensitivity or "internal").lower()
        current = workspace.plan_tier or STANDARD_TIER
        if sensitivity == "confidential":
            if current != BUSINESS_TIER:
                raise TierRequiredError(
                    required=BUSINESS_TIER,
                    current=current,
                    upgrade_url=upgrade_url_for(workspace),
                )
            return LLMPolicy(provider=LLMProvider.local.value, allow_external=False)
        config = workspace.tier_config
        if current == BUSINESS_TIER and config is not None:
            provider = config.copilot_llm_provider or LLMProvider.local.value
            return LLMPolicy(
                provider=provider,
                allow_external=(provider == LLMProvider.external.value),
            )
        return LLMPolicy(
            provider=LLMProvider.external.value,
            allow_external=True,
            require_tos_consent=True,
        )

    def get_audit_config(self, workspace: Workspace) -> AuditConfig:
        config = workspace.tier_config
        current = workspace.plan_tier or STANDARD_TIER
        if config is None:
            return AuditConfig(
                enabled=False,
                retention_days=90,
                immutable=True,
                exportable=False,
            )
        return AuditConfig(
            enabled=bool(config.audit_log_enabled),
            retention_days=int(config.audit_log_retention_days),
            immutable=bool(config.audit_log_immutable),
            exportable=(current == BUSINESS_TIER),
        )


tier_gateway = TierGateway()


def set_workspace_tier(
    db: Session, workspace: Workspace, new_tier: str
) -> WorkspaceTierConfig:
    if new_tier not in VALID_TIERS:
        raise ValueError(f"Invalid tier: {new_tier}")
    current = workspace.plan_tier or STANDARD_TIER
    cfg = ensure_tier_config(db, workspace)
    if current == BUSINESS_TIER and new_tier == STANDARD_TIER:
        blockers = downgrade_blockers(cfg)
        if blockers:
            raise TierDowngradeBlockedError(blockers=blockers)
        apply_tier_defaults(cfg, STANDARD_TIER)
    elif new_tier == BUSINESS_TIER and current != BUSINESS_TIER:
        apply_tier_defaults(cfg, BUSINESS_TIER)
    workspace.plan_tier = new_tier
    db.flush()
    return cfg


def update_tier_config(
    db: Session, workspace: Workspace, updates: dict[str, Any]
) -> WorkspaceTierConfig:
    cfg = ensure_tier_config(db, workspace)
    if workspace.plan_tier != BUSINESS_TIER:
        raise TierRequiredError(
            required=BUSINESS_TIER,
            current=workspace.plan_tier or STANDARD_TIER,
            upgrade_url=upgrade_url_for(workspace),
        )
    allowed = {
        "copilot_llm_provider",
        "audit_log_enabled",
        "audit_log_retention_days",
        "audit_log_immutable",
        "obs_sts_enabled",
        "obs_sts_token_ttl_seconds",
        "byok_kms_key_id",
        "dedicated_queue_enabled",
    }
    for key, value in updates.items():
        if key not in allowed or value is None:
            continue
        if key == "copilot_llm_provider" and value not in VALID_LLM_PROVIDERS:
            raise ValueError(f"Invalid copilot_llm_provider: {value}")
        setattr(cfg, key, value)
    db.flush()
    return cfg


def backfill_tier_configs(db: Session) -> int:
    """Insert default tier config rows for workspaces missing one."""
    rows = db.execute(select(Workspace.id, Workspace.plan_tier)).all()
    created = 0
    for ws_id, plan_tier in rows:
        if db.get(WorkspaceTierConfig, ws_id):
            continue
        tier = plan_tier or STANDARD_TIER
        db.add(WorkspaceTierConfig(workspace_id=ws_id, **defaults_for_tier(tier)))
        created += 1
    if created:
        db.commit()
    return created
