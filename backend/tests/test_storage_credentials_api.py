from __future__ import annotations

from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db_models import User, UserCloudCredential


def test_obs_configuration_is_encrypted_and_private_to_account(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch,
) -> None:
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", Fernet.generate_key().decode())
    get_settings.cache_clear()

    response = client.put(
        "/api/storage/obs",
        headers=auth_headers,
        json={
            "obs_url": "https://owner-bucket.obs.cn-east-3.myhuaweicloud.com",
            "access_key": "owner-access-key",
            "secret_key": "owner-secret-key",
        },
    )

    assert response.status_code == 200
    assert response.json()["data"] == {
        "configured": True,
        "provider": "huawei_obs",
        "obs_url": "https://owner-bucket.obs.cn-east-3.myhuaweicloud.com",
        "updated_at": response.json()["data"]["updated_at"],
    }
    assert "owner-access-key" not in response.text
    assert "owner-secret-key" not in response.text
    row = db.execute(select(UserCloudCredential)).scalar_one()
    assert "owner-access-key" not in row.access_key_encrypted
    assert "owner-secret-key" not in row.secret_key_encrypted

    client.post(
        "/api/auth/register",
        json={"username": "storage-other", "password": "password1"},
    )
    login = client.post(
        "/api/auth/login",
        data={"username": "storage-other", "password": "password1"},
    )
    other_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}
    other = client.get("/api/storage/obs", headers=other_headers)
    assert other.status_code == 200
    assert other.json()["data"]["configured"] is False


def test_delete_obs_configuration_only_deletes_current_users_credential(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch,
) -> None:
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", Fernet.generate_key().decode())
    get_settings.cache_clear()
    client.put(
        "/api/storage/obs",
        headers=auth_headers,
        json={
            "obs_url": "https://owner-bucket.obs.cn-east-3.myhuaweicloud.com",
            "access_key": "owner-access-key",
            "secret_key": "owner-secret-key",
        },
    )

    response = client.delete("/api/storage/obs", headers=auth_headers)

    assert response.status_code == 204
    user = db.execute(select(User).where(User.username == "testuser")).scalar_one()
    row = db.execute(
        select(UserCloudCredential).where(UserCloudCredential.user_id == user.id)
    ).scalar_one_or_none()
    assert row is None
