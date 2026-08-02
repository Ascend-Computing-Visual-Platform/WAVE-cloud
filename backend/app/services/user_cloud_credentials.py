from __future__ import annotations

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.models.cloud_credential import UserCloudCredential
from app.models.user import User
from app.services.obs import ObsCredentials, parse_obs_url


def _cipher(encryption_key: str | None) -> Fernet:
    key = (encryption_key or "").strip()
    if not key:
        raise RuntimeError("CREDENTIAL_ENCRYPTION_KEY is not configured")
    try:
        return Fernet(key.encode("ascii"))
    except (TypeError, ValueError) as exc:
        raise RuntimeError(
            "CREDENTIAL_ENCRYPTION_KEY must be a valid Fernet key"
        ) from exc


def upsert_user_obs_credentials(
    db: Session,
    user: User,
    *,
    access_key: str,
    secret_key: str,
    obs_url: str,
    encryption_key: str,
) -> UserCloudCredential:
    ak = access_key.strip()
    sk = secret_key.strip()
    url = obs_url.strip().rstrip("/")
    if not (ak and sk and url):
        raise ValueError("HW_AK, HW_SK and OBS_URL must be configured together")
    parse_obs_url(url)
    cipher = _cipher(encryption_key)
    row = db.execute(
        select(UserCloudCredential).where(UserCloudCredential.user_id == user.id)
    ).scalar_one_or_none()
    if row is None:
        row = UserCloudCredential(user_id=user.id)
    row.provider = "huawei_obs"
    row.access_key_encrypted = cipher.encrypt(ak.encode()).decode("ascii")
    row.secret_key_encrypted = cipher.encrypt(sk.encode()).decode("ascii")
    row.obs_url = url
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def get_user_obs_credentials(
    db: Session,
    user: User,
    settings: Settings | None = None,
) -> ObsCredentials | None:
    row = db.execute(
        select(UserCloudCredential).where(UserCloudCredential.user_id == user.id)
    ).scalar_one_or_none()
    if row is None:
        return None
    cipher = _cipher((settings or get_settings()).credential_encryption_key)
    try:
        access_key = cipher.decrypt(row.access_key_encrypted.encode()).decode()
        secret_key = cipher.decrypt(row.secret_key_encrypted.encode()).decode()
    except (InvalidToken, UnicodeDecodeError) as exc:
        raise RuntimeError("Stored OBS credentials cannot be decrypted") from exc
    return ObsCredentials(
        access_key=access_key,
        secret_key=secret_key,
        obs_url=row.obs_url,
    )


def get_user_obs_credential_metadata(
    db: Session,
    user: User,
) -> dict[str, str | bool | None]:
    row = db.execute(
        select(UserCloudCredential).where(UserCloudCredential.user_id == user.id)
    ).scalar_one_or_none()
    if row is None:
        return {
            "configured": False,
            "provider": "huawei_obs",
            "obs_url": None,
            "updated_at": None,
        }
    return {
        "configured": True,
        "provider": row.provider,
        "obs_url": row.obs_url,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def delete_user_obs_credentials(db: Session, user: User) -> bool:
    row = db.execute(
        select(UserCloudCredential).where(UserCloudCredential.user_id == user.id)
    ).scalar_one_or_none()
    if row is None:
        return False
    db.delete(row)
    db.commit()
    return True


def import_shared_test_user_obs_credentials(
    db: Session,
    user: User,
    settings: Settings,
) -> UserCloudCredential | None:
    values = (settings.hw_ak, settings.hw_sk, settings.obs_url)
    if not any(values):
        return None
    if not all(values):
        raise ValueError("HW_AK, HW_SK and OBS_URL must be configured together")
    if not settings.credential_encryption_key:
        raise RuntimeError(
            "CREDENTIAL_ENCRYPTION_KEY is required to import shared account OBS credentials"
        )
    return upsert_user_obs_credentials(
        db,
        user,
        access_key=settings.hw_ak or "",
        secret_key=settings.hw_sk or "",
        obs_url=settings.obs_url or "",
        encryption_key=settings.credential_encryption_key,
    )
