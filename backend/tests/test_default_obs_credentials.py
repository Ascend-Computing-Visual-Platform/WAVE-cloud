from __future__ import annotations

from cryptography.fernet import Fernet
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.cloud_credential import UserCloudCredential
from app.models.user import User
from app.services.user_cloud_credentials import (
    get_user_obs_credentials,
    upsert_user_obs_credentials,
)


def _user(db: Session, username: str) -> User:
    user = User(username=username, password_hash="unused")
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _settings(key: str) -> Settings:
    return Settings(
        wave_local_only=False,
        obs_enabled=True,
        credential_encryption_key=key,
        hw_ak="default-ak",
        hw_sk="default-sk",
        obs_url="https://default-bucket.obs.cn-east-3.myhuaweicloud.com",
    )


def test_get_credentials_provisions_shared_default_for_new_user(
    db: Session,
) -> None:
    user = _user(db, "default-credential-user")
    settings = _settings(Fernet.generate_key().decode())

    credentials = get_user_obs_credentials(db, user, settings)

    assert credentials is not None
    assert credentials.access_key == "default-ak"
    assert credentials.secret_key == "default-sk"
    assert credentials.obs_url.startswith("https://default-bucket.")
    assert (
        not db.query(UserCloudCredential)
        .filter(UserCloudCredential.user_id == user.id)
        .first()
    )


def test_get_credentials_uses_environment_for_users_without_override(
    db: Session,
) -> None:
    user = _user(db, "environment-default-user")
    key = Fernet.generate_key().decode()
    settings = _settings(key)

    credentials = get_user_obs_credentials(db, user, settings)

    assert credentials is not None
    assert credentials.access_key == "default-ak"
    assert credentials.secret_key == "default-sk"
    assert (
        db.query(UserCloudCredential)
        .filter(UserCloudCredential.user_id == user.id)
        .first()
        is None
    )


def test_get_credentials_preserves_existing_user_override(db: Session) -> None:
    user = _user(db, "custom-credential-user")
    key = Fernet.generate_key().decode()
    upsert_user_obs_credentials(
        db,
        user,
        access_key="user-ak",
        secret_key="user-sk",
        obs_url="https://user-bucket.obs.cn-east-3.myhuaweicloud.com",
        encryption_key=key,
    )

    credentials = get_user_obs_credentials(db, user, _settings(key))

    assert credentials is not None
    assert credentials.access_key == "user-ak"
    assert credentials.secret_key == "user-sk"
    assert credentials.obs_url.startswith("https://user-bucket.")
