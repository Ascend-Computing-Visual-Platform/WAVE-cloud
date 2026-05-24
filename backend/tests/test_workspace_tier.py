from __future__ import annotations

import pytest
from sqlalchemy.orm import Session

from app.auth_utils import hash_password
from app.db_models import User, Workspace
from app.db_models import WorkspaceTierConfig
from app.services.tier_errors import (
    FeatureNotEnabledError,
    TierDowngradeBlockedError,
    TierRequiredError,
)
from app.services.workspace_tier import (
    TierGateway,
    backfill_tier_configs,
    ensure_tier_config,
    set_workspace_tier,
    update_tier_config,
)


def _user(db: Session, name: str = "tieruser") -> User:
    u = User(username=name, password_hash=hash_password("secret12"), display_name=name)
    db.add(u)
    db.flush()
    return u


def test_tier_gateway_require_tier(db: Session) -> None:
    owner = _user(db)
    ws = Workspace(
        slug="tier-test",
        display_name="Tier Test",
        owner_id=owner.id,
        plan_tier="standard",
    )
    db.add(ws)
    db.flush()
    ensure_tier_config(db, ws)
    gw = TierGateway()
    with pytest.raises(TierRequiredError):
        gw.require_tier(ws, "business")


def test_tier_gateway_llm_confidential(db: Session) -> None:
    owner = _user(db, "tieruser2")
    ws = Workspace(
        slug="tier-conf",
        display_name="Conf",
        owner_id=owner.id,
        plan_tier="standard",
    )
    db.add(ws)
    db.flush()
    ensure_tier_config(db, ws)
    gw = TierGateway()
    with pytest.raises(TierRequiredError):
        gw.get_llm_policy(ws, "confidential")


def test_tier_gateway_feature(db: Session) -> None:
    owner = _user(db, "tieruser3")
    ws = Workspace(
        slug="tier-feat",
        display_name="Feat",
        owner_id=owner.id,
        plan_tier="standard",
    )
    db.add(ws)
    db.flush()
    cfg = ensure_tier_config(db, ws)
    ws.tier_config = cfg
    gw = TierGateway()
    with pytest.raises(FeatureNotEnabledError):
        gw.require_feature(ws, "obs_sts")


def test_get_llm_policy_business_local(db: Session) -> None:
    owner = _user(db, "bizllm")
    ws = Workspace(
        slug="biz-llm",
        display_name="Biz",
        owner_id=owner.id,
        plan_tier="business",
    )
    db.add(ws)
    db.flush()
    cfg = ensure_tier_config(db, ws)
    ws.tier_config = cfg
    gw = TierGateway()
    policy = gw.get_llm_policy(ws, "internal")
    assert policy.provider == "local"
    assert policy.allow_external is False


def test_get_llm_policy_standard_external_tos(db: Session) -> None:
    owner = _user(db, "stdllm")
    ws = Workspace(
        slug="std-llm",
        display_name="Std",
        owner_id=owner.id,
        plan_tier="standard",
    )
    db.add(ws)
    db.flush()
    cfg = ensure_tier_config(db, ws)
    ws.tier_config = cfg
    gw = TierGateway()
    policy = gw.get_llm_policy(ws, "internal")
    assert policy.provider == "external"
    assert policy.require_tos_consent is True


def test_get_audit_config_business_exportable(db: Session) -> None:
    owner = _user(db, "bizaudit")
    ws = Workspace(
        slug="biz-audit",
        display_name="Biz Audit",
        owner_id=owner.id,
        plan_tier="business",
    )
    db.add(ws)
    db.flush()
    cfg = ensure_tier_config(db, ws)
    cfg.audit_log_enabled = True
    ws.tier_config = cfg
    gw = TierGateway()
    audit = gw.get_audit_config(ws)
    assert audit.enabled is True
    assert audit.exportable is True


def test_require_feature_byok_and_audit_export(db: Session) -> None:
    owner = _user(db, "featok")
    ws = Workspace(
        slug="feat-ok",
        display_name="Feat",
        owner_id=owner.id,
        plan_tier="business",
    )
    db.add(ws)
    db.flush()
    cfg = ensure_tier_config(db, ws)
    cfg.byok_kms_key_id = "kms-1"
    cfg.audit_log_enabled = True
    ws.tier_config = cfg
    gw = TierGateway()
    gw.require_feature(ws, "byok")
    gw.require_feature(ws, "audit_export")


def test_set_workspace_tier_invalid(db: Session) -> None:
    owner = _user(db, "badtier")
    ws = Workspace(
        slug="bad-tier",
        display_name="Bad",
        owner_id=owner.id,
        plan_tier="standard",
    )
    db.add(ws)
    db.flush()
    ensure_tier_config(db, ws)
    with pytest.raises(ValueError, match="Invalid tier"):
        set_workspace_tier(db, ws, "enterprise")


def test_set_workspace_tier_upgrade_applies_defaults(db: Session) -> None:
    owner = _user(db, "upgrade")
    ws = Workspace(
        slug="upgrade-ws",
        display_name="Up",
        owner_id=owner.id,
        plan_tier="standard",
    )
    db.add(ws)
    db.flush()
    cfg = set_workspace_tier(db, ws, "business")
    assert ws.plan_tier == "business"
    assert cfg.copilot_llm_provider == "local"
    assert cfg.audit_log_enabled is True


def test_set_workspace_tier_downgrade_dedicated_queue_blocked(db: Session) -> None:
    owner = _user(db, "dqblock")
    ws = Workspace(
        slug="dq-block",
        display_name="DQ",
        owner_id=owner.id,
        plan_tier="business",
    )
    db.add(ws)
    db.flush()
    cfg = ensure_tier_config(db, ws)
    cfg.dedicated_queue_enabled = True
    with pytest.raises(TierDowngradeBlockedError):
        set_workspace_tier(db, ws, "standard")


def test_update_tier_config_success(db: Session) -> None:
    owner = _user(db, "cfgok")
    ws = Workspace(
        slug="cfg-ok",
        display_name="Cfg",
        owner_id=owner.id,
        plan_tier="business",
    )
    db.add(ws)
    db.flush()
    ensure_tier_config(db, ws)
    cfg = update_tier_config(db, ws, {"copilot_llm_provider": "external"})
    assert cfg.copilot_llm_provider == "external"


def test_update_tier_config_invalid_provider(db: Session) -> None:
    owner = _user(db, "cfgbad")
    ws = Workspace(
        slug="cfg-bad",
        display_name="Cfg Bad",
        owner_id=owner.id,
        plan_tier="business",
    )
    db.add(ws)
    db.flush()
    ensure_tier_config(db, ws)
    with pytest.raises(ValueError, match="Invalid copilot_llm_provider"):
        update_tier_config(db, ws, {"copilot_llm_provider": "invalid"})


def test_ensure_tier_config_reuses_existing(db: Session) -> None:
    owner = _user(db, "reuse")
    ws = Workspace(
        slug="reuse-ws",
        display_name="Reuse",
        owner_id=owner.id,
        plan_tier="standard",
    )
    db.add(ws)
    db.flush()
    first = ensure_tier_config(db, ws)
    second = ensure_tier_config(db, ws)
    assert first.workspace_id == second.workspace_id
    count = db.query(WorkspaceTierConfig).filter_by(workspace_id=ws.id).count()
    assert count == 1


def test_backfill_tier_configs(db: Session) -> None:
    owner = _user(db, "backfill")
    ws1 = Workspace(
        slug="bf-1",
        display_name="BF1",
        owner_id=owner.id,
        plan_tier="standard",
    )
    ws2 = Workspace(
        slug="bf-2",
        display_name="BF2",
        owner_id=owner.id,
        plan_tier="business",
    )
    db.add_all([ws1, ws2])
    db.flush()
    created = backfill_tier_configs(db)
    assert created == 2
    assert db.get(WorkspaceTierConfig, ws1.id) is not None
    assert db.get(WorkspaceTierConfig, ws2.id) is not None
