from __future__ import annotations

from cryptography.fernet import Fernet
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.cloud_credential import UserCloudCredential
from app.models.user import User
from app.services.user_cloud_credentials import (
    get_user_obs_credentials,
    import_shared_test_user_obs_credentials,
    upsert_user_obs_credentials,
)


def _user(db: Session) -> User:
    user = User(username="credential-owner", password_hash="unused")
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_credentials_are_encrypted_at_rest_and_decrypted_for_owner(db: Session) -> None:
    user = _user(db)
    key = Fernet.generate_key().decode()
    row = upsert_user_obs_credentials(
        db,
        user,
        access_key="test-access-key",
        secret_key="test-secret-key",
        obs_url="https://test-bucket.obs.cn-east-3.myhuaweicloud.com",
        encryption_key=key,
    )

    assert "test-access-key" not in row.access_key_encrypted
    assert "test-secret-key" not in row.secret_key_encrypted

    credentials = get_user_obs_credentials(
        db, user, Settings(credential_encryption_key=key)
    )
    assert credentials is not None
    assert credentials.access_key == "test-access-key"
    assert credentials.secret_key == "test-secret-key"
    assert credentials.obs_url.endswith("myhuaweicloud.com")


def test_credentials_are_isolated_by_user(db: Session) -> None:
    owner = _user(db)
    other = User(username="other-user", password_hash="unused")
    db.add(other)
    db.commit()
    db.refresh(other)
    key = Fernet.generate_key().decode()
    upsert_user_obs_credentials(
        db,
        owner,
        access_key="owner-ak",
        secret_key="owner-sk",
        obs_url="https://test-bucket.obs.cn-east-3.myhuaweicloud.com",
        encryption_key=key,
    )

    assert (
        get_user_obs_credentials(db, other, Settings(credential_encryption_key=key))
        is None
    )


def test_shared_account_import_updates_single_credential_row(db: Session) -> None:
    user = _user(db)
    key = Fernet.generate_key().decode()
    settings = Settings(
        credential_encryption_key=key,
        hw_ak="first-ak",
        hw_sk="first-sk",
        obs_url="https://test-bucket.obs.cn-east-3.myhuaweicloud.com",
    )
    import_shared_test_user_obs_credentials(db, user, settings)
    settings.hw_sk = "rotated-sk"
    import_shared_test_user_obs_credentials(db, user, settings)

    rows = db.execute(select(UserCloudCredential)).scalars().all()
    assert len(rows) == 1
    credentials = get_user_obs_credentials(db, user, settings)
    assert credentials is not None
    assert credentials.secret_key == "rotated-sk"
