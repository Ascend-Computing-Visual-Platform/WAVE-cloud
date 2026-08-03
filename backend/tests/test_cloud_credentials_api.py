from __future__ import annotations

import httpx
from cryptography.fernet import Fernet
from sqlalchemy import select

from app.config import Settings, get_settings
from app.models.cloud_credential import UserCloudCredential
from app.services.huawei_cce import HuaweiCceClient, cce_readiness


OBS_URL = "https://wave-test.obs.cn-east-3.myhuaweicloud.com"


def _set_encryption_key(monkeypatch) -> str:
    key = Fernet.generate_key().decode()
    monkeypatch.setenv("CREDENTIAL_ENCRYPTION_KEY", key)
    get_settings.cache_clear()
    return key


def test_obs_credentials_api_encrypts_and_never_echoes_secrets(
    client, auth_headers, db, monkeypatch
) -> None:
    _set_encryption_key(monkeypatch)
    response = client.put(
        "/api/deploy/cloud/credentials/obs",
        headers=auth_headers,
        json={
            "access_key": "test-access-key",
            "secret_key": "test-secret-key",
            "obs_url": OBS_URL,
            "verify": False,
        },
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["configured"] is True
    assert data["bucket"] == "wave-test"
    serialized = str(response.json()).lower()
    assert "test-access-key" not in serialized
    assert "test-secret-key" not in serialized

    row = db.execute(select(UserCloudCredential)).scalar_one()
    assert "test-access-key" not in row.access_key_encrypted
    assert "test-secret-key" not in row.secret_key_encrypted

    status = client.get(
        "/api/deploy/cloud/credentials/obs", headers=auth_headers
    ).json()["data"]
    assert status["configured"] is True
    assert "access_key" not in status
    assert "secret_key" not in status

    deleted = client.delete("/api/deploy/cloud/credentials/obs", headers=auth_headers)
    assert deleted.status_code == 200
    assert deleted.json()["data"] == {"deleted": True, "configured": False}


def test_obs_credentials_are_verified_before_storage(
    client, auth_headers, db, monkeypatch
) -> None:
    _set_encryption_key(monkeypatch)

    def fail_verification(_self):
        raise RuntimeError("invalid credentials")

    monkeypatch.setattr(
        "app.routers.cloud_credentials.UserObsClient.verify_access",
        fail_verification,
    )
    response = client.put(
        "/api/deploy/cloud/credentials/obs",
        headers=auth_headers,
        json={
            "access_key": "invalid-ak",
            "secret_key": "invalid-sk",
            "obs_url": OBS_URL,
            "verify": True,
        },
    )

    assert response.status_code == 422
    assert db.execute(select(UserCloudCredential)).scalar_one_or_none() is None
    assert "invalid-ak" not in str(response.json())
    assert "invalid-sk" not in str(response.json())


def test_obs_verify_endpoint_returns_only_safe_metadata(
    client, auth_headers, monkeypatch
) -> None:
    _set_encryption_key(monkeypatch)
    client.put(
        "/api/deploy/cloud/credentials/obs",
        headers=auth_headers,
        json={
            "access_key": "verify-ak",
            "secret_key": "verify-sk",
            "obs_url": OBS_URL,
            "verify": False,
        },
    )
    monkeypatch.setattr(
        "app.routers.cloud_credentials.UserObsClient.verify_access",
        lambda _self: {
            "configured": True,
            "reachable": True,
            "bucket": "wave-test",
            "endpoint": "https://obs.cn-east-3.myhuaweicloud.com",
            "status_code": 200,
        },
    )

    response = client.post("/api/deploy/cloud/obs/verify", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["data"]["reachable"] is True
    assert "verify-ak" not in str(response.json())
    assert "verify-sk" not in str(response.json())


def test_cce_readiness_reports_missing_fields_without_secrets() -> None:
    data = cce_readiness(Settings(hw_ak=None, hw_sk=None))

    assert data["configured"] is False
    assert "HW_AK/HW_SK" in data["missing"]
    assert "secret" not in str(data).lower()


def test_cce_client_signs_and_returns_safe_cluster_status() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        authorization = request.headers["Authorization"]
        assert "Access=test-ak" in authorization
        assert "test-sk" not in authorization
        return httpx.Response(
            200,
            json={
                "metadata": {"uid": "cluster-123", "name": "wave-cce"},
                "status": {"phase": "Available"},
            },
        )

    settings = Settings(
        hw_ak="test-ak",
        hw_sk="test-sk",
        huawei_project_id="project-123",
        cce_cluster_id="cluster-123",
        cce_endpoint="https://cce.cn-east-3.myhuaweicloud.com",
        cce_namespace="acvp-cloud",
    )
    transport = httpx.MockTransport(handler)
    result = HuaweiCceClient(
        settings,
        client=httpx.Client(transport=transport),
    ).verify_cluster()

    assert result["reachable"] is True
    assert result["cluster_id"] == "cluster-123"
    assert result["cluster_name"] == "wave-cce"
    assert result["phase"] == "Available"
    assert "test-ak" not in str(result)
    assert "test-sk" not in str(result)
