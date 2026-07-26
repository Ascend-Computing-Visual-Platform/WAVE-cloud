"""Hard quota enforcement — blocks operations when workspace exceeds tier limits.

Usage:
    from app.services.quota import QuotaEnforcer, QuotaExceededError

    enforcer = QuotaEnforcer(db)
    enforcer.check_inference(workspace)  # raises QuotaExceededError if over limit
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.services.workspace_tier import STANDARD_TIER, BUSINESS_TIER


# Per-tier credit limits
TIER_LIMITS: dict[str, int] = {
    STANDARD_TIER: 15,
    BUSINESS_TIER: 100,
}

# Per-tier sub-limits
TIER_SUB_LIMITS: dict[str, dict[str, int]] = {
    STANDARD_TIER: {
        "inference_sessions": 10,
        "training_jobs": 5,
        "deploy_sessions": 3,
        "storage_datasets": 10,
    },
    BUSINESS_TIER: {
        "inference_sessions": 50,
        "training_jobs": 30,
        "deploy_sessions": 20,
        "storage_datasets": 50,
    },
}


class QuotaExceededError(Exception):
    def __init__(self, resource: str, used: int, limit: int, upgrade_url: str = ""):
        self.resource = resource
        self.used = used
        self.limit = limit
        self.upgrade_url = upgrade_url
        super().__init__(
            f"{resource} quota exceeded: {used}/{limit}. Upgrade: {upgrade_url}"
        )


@dataclass
class QuotaResult:
    allowed: bool
    resource: str
    used: int
    limit: int
    remaining: int
    tier: str


class QuotaEnforcer:
    """Enforces usage quotas per workspace tier.

    Checks against real DB counts; raises QuotaExceededError on violation.
    """

    def __init__(self, db: Session) -> None:
        self._db = db

    def check_inference(
        self,
        workspace: Any,
        *,
        owner_id: int | None = None,
    ) -> QuotaResult:
        return self._check("inference_sessions", workspace, owner_id)

    def check_training(
        self,
        workspace: Any,
        *,
        owner_id: int | None = None,
    ) -> QuotaResult:
        return self._check("training_jobs", workspace, owner_id)

    def check_deploy(
        self,
        workspace: Any,
        *,
        owner_id: int | None = None,
    ) -> QuotaResult:
        return self._check("deploy_sessions", workspace, owner_id)

    def check_storage(
        self,
        workspace: Any,
        *,
        owner_id: int | None = None,
    ) -> QuotaResult:
        return self._check("storage_datasets", workspace, owner_id)

    def check_total(
        self,
        workspace: Any,
        *,
        owner_id: int | None = None,
    ) -> QuotaResult:
        """Check total credit usage across all categories."""
        from app.services.workspaces import workspace_usage

        tier = (workspace.plan_tier or STANDARD_TIER).strip().lower()
        limit = TIER_LIMITS.get(tier, 15)
        uid = owner_id if owner_id is not None else workspace.owner_id
        usage = workspace_usage(self._db, workspace, uid)
        used = int(usage.get("used", 0))

        result = QuotaResult(
            allowed=used < limit,
            resource="total_credits",
            used=used,
            limit=limit,
            remaining=max(0, limit - used),
            tier=tier,
        )
        if not result.allowed:
            raise QuotaExceededError(
                resource="total_credits",
                used=used,
                limit=limit,
                upgrade_url=f"/workspace-settings/plan?upgrade=business&workspace={workspace.slug}",
            )
        return result

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _check(
        self,
        resource: str,
        workspace: Any,
        owner_id: int | None = None,
    ) -> QuotaResult:
        from datetime import datetime, timezone

        from sqlalchemy import func, select

        from app.db_models import (
            ComputeSession,
            CopilotSession,
            Dataset,
            TrainingJob,
        )

        tier = (workspace.plan_tier or STANDARD_TIER).strip().lower()
        limits = TIER_SUB_LIMITS.get(tier, TIER_SUB_LIMITS[STANDARD_TIER])
        limit = limits.get(resource, 5)
        uid = owner_id if owner_id is not None else workspace.owner_id
        month_start = datetime.now(timezone.utc).replace(
            day=1, hour=0, minute=0, second=0, microsecond=0
        )

        used = 0

        if resource == "inference_sessions":
            used = int(
                self._db.scalar(
                    select(func.count())
                    .select_from(CopilotSession)
                    .where(
                        CopilotSession.owner_id == uid,
                        CopilotSession.created_at >= month_start,
                    )
                )
                or 0
            )
        elif resource == "training_jobs":
            used = int(
                self._db.scalar(
                    select(func.count())
                    .select_from(TrainingJob)
                    .where(
                        TrainingJob.owner_id == uid,
                        TrainingJob.created_at >= month_start,
                    )
                )
                or 0
            )
        elif resource == "deploy_sessions":
            used = int(
                self._db.scalar(
                    select(func.count())
                    .select_from(ComputeSession)
                    .where(
                        ComputeSession.owner_id == uid,
                        ComputeSession.created_at >= month_start,
                    )
                )
                or 0
            )
        elif resource == "storage_datasets":
            used = int(
                self._db.scalar(
                    select(func.count())
                    .select_from(Dataset)
                    .where(
                        Dataset.owner_id == uid,
                        Dataset.created_at >= month_start,
                    )
                )
                or 0
            )

        result = QuotaResult(
            allowed=used < limit,
            resource=resource,
            used=used,
            limit=limit,
            remaining=max(0, limit - used),
            tier=tier,
        )
        if not result.allowed:
            raise QuotaExceededError(
                resource=resource,
                used=used,
                limit=limit,
                upgrade_url=f"/workspace-settings/plan?upgrade=business&workspace={workspace.slug}",
            )
        return result


def check_quota(
    db: Session,
    workspace: Any,
    resource: str,
    *,
    owner_id: int | None = None,
) -> QuotaResult:
    """Convenience function for inline quota checks."""
    enforcer = QuotaEnforcer(db)
    return enforcer._check(resource, workspace, owner_id)
