from __future__ import annotations

from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient


def test_huawei_authorize_without_demo_without_oidc(client: TestClient) -> None:
    """Test huawei/authorize when demo is off and OIDC not configured."""
    with patch("app.routers.auth.get_settings") as mock_settings:
        settings = MagicMock()
        settings.huawei_iam_demo = False
        settings.oidc_issuer = None
        settings.oidc_client_id = None
        settings.oidc_redirect_uri = None
        mock_settings.return_value = settings

        res = client.get("/api/auth/huawei/authorize")
        assert res.status_code == 200
        body = res.json()
        assert body["ok"] is False
        assert "未配置" in body["error"] or "未配置" in body["error"].encode(
            "utf-8"
        ).decode("utf-8")


def test_huawei_demo_disabled(client: TestClient) -> None:
    """Test huawei/demo endpoint when demo mode is disabled."""
    with patch("app.routers.auth.get_settings") as mock_settings:
        settings = MagicMock()
        settings.huawei_iam_demo = False
        mock_settings.return_value = settings

        res = client.post("/api/auth/huawei/demo")
        assert res.status_code == 200
        body = res.json()
        assert body["ok"] is False
        assert "未开启" in body["error"]


def test_huawei_token_without_code(client: TestClient) -> None:
    """Test huawei/token without code parameter."""
    with patch("app.routers.auth.get_settings") as mock_settings:
        settings = MagicMock()
        settings.huawei_iam_demo = False
        mock_settings.return_value = settings

        res = client.post("/api/auth/huawei/token", json={})
        assert res.status_code == 200
        body = res.json()
        assert body["ok"] is False


def test_huawei_token_in_demo_mode(client: TestClient) -> None:
    """Test huawei/token rejects code exchange when demo mode is on."""
    res = client.post("/api/auth/huawei/token", json={"code": "test-code"})
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is False
    assert "演示模式" in body["error"]


def test_multiple_users_have_separate_auth(client: TestClient) -> None:
    """Test that multiple users are properly isolated."""
    # Register first user
    res1 = client.post(
        "/api/auth/register",
        json={"username": "user1", "password": "password1"},
    )
    assert res1.json()["ok"] is True
    user1_id = res1.json()["data"]["id"]

    # Register second user
    res2 = client.post(
        "/api/auth/register",
        json={"username": "user2", "password": "password2"},
    )
    assert res2.json()["ok"] is True
    user2_id = res2.json()["data"]["id"]

    # Users should have different IDs
    assert user1_id != user2_id

    # Each user should get valid token
    login1 = client.post(
        "/api/auth/login",
        data={"username": "user1", "password": "password1"},
    )
    assert login1.json()["ok"] is True

    login2 = client.post(
        "/api/auth/login",
        data={"username": "user2", "password": "password2"},
    )
    assert login2.json()["ok"] is True


def test_password_verification_is_case_sensitive(client: TestClient) -> None:
    """Test that password verification is case-sensitive."""
    client.post(
        "/api/auth/register",
        json={"username": "casesensitive", "password": "Password123"},
    )

    # Correct password works
    res1 = client.post(
        "/api/auth/login",
        data={"username": "casesensitive", "password": "Password123"},
    )
    assert res1.json()["ok"] is True

    # Different case fails
    res2 = client.post(
        "/api/auth/login",
        data={"username": "casesensitive", "password": "password123"},
    )
    assert res2.json()["ok"] is False
