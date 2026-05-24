from __future__ import annotations

import pytest
from sqlalchemy.orm import Session

from app.auth_utils import hash_password
from app.db_models import User, Workspace
from app.services.tier_errors import FeatureNotEnabledError, TierRequiredError
from app.services.workspace_tier import TierGateway, ensure_tier_config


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
