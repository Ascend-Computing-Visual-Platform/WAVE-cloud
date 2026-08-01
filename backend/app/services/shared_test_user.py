from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth_utils import hash_password, verify_password
from app.config import Settings
from app.models.user import User
from app.services.default_workspace import ensure_default_workspace


def ensure_shared_test_user(db: Session, settings: Settings) -> User | None:
    """Create or refresh the optional shared test account from server secrets."""
    username = (settings.shared_test_username or "").strip()
    password = settings.shared_test_password or ""

    if not username and not password:
        return None
    if not username or not password:
        raise ValueError(
            "SHARED_TEST_USERNAME and SHARED_TEST_PASSWORD must be configured together"
        )
    if len(username) < 3 or len(password) < 8:
        raise ValueError(
            "shared test username must be at least 3 characters and password at least 8"
        )

    user = db.execute(
        select(User).where(User.username == username)
    ).scalar_one_or_none()
    if user is None:
        user = User(
            username=username,
            password_hash=hash_password(password),
            display_name=settings.shared_test_display_name or username,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        ensure_default_workspace(db, user)
        return user

    changed = False
    if not verify_password(password, user.password_hash):
        user.password_hash = hash_password(password)
        changed = True
    if (
        settings.shared_test_display_name
        and user.display_name != settings.shared_test_display_name
    ):
        user.display_name = settings.shared_test_display_name
        changed = True
    if changed:
        db.add(user)
        db.commit()
        db.refresh(user)
    ensure_default_workspace(db, user)
    return user
