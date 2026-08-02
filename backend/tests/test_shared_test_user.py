from __future__ import annotations

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth_utils import verify_password
from app.config import Settings
from app.models.user import User
from app.services.shared_test_user import ensure_shared_test_user


def _settings(**overrides: str | None) -> Settings:
    values = {
        "shared_test_username": None,
        "shared_test_password": None,
        "shared_test_display_name": "Shared Tester",
    }
    values.update(overrides)
    return Settings(**values)


def test_shared_test_user_is_disabled_without_credentials(db: Session) -> None:
    assert ensure_shared_test_user(db, _settings()) is None
    assert db.execute(select(User)).scalars().all() == []


def test_shared_test_user_requires_complete_credentials(db: Session) -> None:
    with pytest.raises(ValueError, match="configured together"):
        ensure_shared_test_user(db, _settings(shared_test_username="tester"))


def test_shared_test_user_is_created_and_can_authenticate(db: Session) -> None:
    user = ensure_shared_test_user(
        db,
        _settings(
            shared_test_username="tester",
            shared_test_password="test-password-1",
        ),
    )

    assert user is not None
    assert user.username == "tester"
    assert user.password_hash != "test-password-1"
    assert verify_password("test-password-1", user.password_hash)


def test_shared_test_user_password_is_refreshed(db: Session) -> None:
    first = ensure_shared_test_user(
        db,
        _settings(
            shared_test_username="tester",
            shared_test_password="test-password-1",
        ),
    )
    second = ensure_shared_test_user(
        db,
        _settings(
            shared_test_username="tester",
            shared_test_password="test-password-2",
        ),
    )

    assert first is not None
    assert second is not None
    assert first.id == second.id
    assert verify_password("test-password-2", second.password_hash)
    assert not verify_password("test-password-1", second.password_hash)
