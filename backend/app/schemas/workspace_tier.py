from __future__ import annotations

from pydantic import BaseModel, Field


class WorkspaceTierUpdate(BaseModel):
    plan_tier: str = Field(..., pattern="^(standard|business)$")


class WorkspaceTierConfigUpdate(BaseModel):
    copilot_llm_provider: str | None = Field(
        default=None, pattern="^(external|local|none)$"
    )
    audit_log_enabled: bool | None = None
    audit_log_retention_days: int | None = Field(default=None, ge=1, le=3650)
    audit_log_immutable: bool | None = None
    obs_sts_enabled: bool | None = None
    obs_sts_token_ttl_seconds: int | None = Field(default=None, ge=60, le=3600)
    byok_kms_key_id: str | None = None
    dedicated_queue_enabled: bool | None = None
