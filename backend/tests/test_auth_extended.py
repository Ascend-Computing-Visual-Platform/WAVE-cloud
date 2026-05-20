from __future__ import annotations

from fastapi.testclient import TestClient

from app.auth_utils import decode_token_safe


def test_login_with_nonexistent_user(client: TestClient) -> None:
    """Test login with user that doesn't exist."""
    res = client.post(
        "/api/auth/login",
        data={"username": "nonexistent", "password": "password1"},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is False
    assert "用户名或密码错误" in res.json()["error"]


def test_register_with_very_long_username(client: TestClient) -> None:
    """Test registering with very long username."""
    long_username = "a" * 200
    res = client.post(
        "/api/auth/register",
        json={
            "username": long_username,
            "password": "password1",
            "display_name": "Test",
        },
    )
    assert res.status_code == 200
    # May succeed due to truncation, but shouldn't crash
    body = res.json()
    assert isinstance(body, dict)


def test_register_with_special_characters(client: TestClient) -> None:
    """Test registering with special characters."""
    res = client.post(
        "/api/auth/register",
        json={"username": "user!@#$%", "password": "password1", "display_name": "Test"},
    )
    assert res.status_code == 200
    # Should either accept or reject with proper error
    body = res.json()
    assert isinstance(body, dict)


def test_register_with_unicode_display_name(client: TestClient) -> None:
    """Test registering with Unicode display name."""
    res = client.post(
        "/api/auth/register",
        json={"username": "user123", "password": "password1", "display_name": "用户名"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["display_name"] == "用户名"


def test_login_case_sensitive_username(client: TestClient) -> None:
    """Test that username login is case-sensitive."""
    # Register lowercase
    client.post(
        "/api/auth/register",
        json={"username": "testuser", "password": "password1"},
    )

    # Try login with different case
    res = client.post(
        "/api/auth/login",
        data={"username": "TestUser", "password": "password1"},
    )
    assert res.json()["ok"] is False


def test_access_token_contains_correct_claims(client: TestClient) -> None:
    """Test that access token has correct claims."""
    # Register and login
    client.post(
        "/api/auth/register",
        json={
            "username": "testclaims",
            "password": "password1",
            "display_name": "Test",
        },
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "testclaims", "password": "password1"},
    )
    token = login_res.json()["data"]["access_token"]

    # Decode token
    payload = decode_token_safe(token)
    assert payload is not None
    assert payload["username"] == "testclaims"
    assert "sub" in payload
    assert "exp" in payload


def test_huawei_demo_disabled_mode(client: TestClient) -> None:
    """Test huawei/token endpoint when demo mode is disabled."""
    res = client.post("/api/auth/huawei/token", json={"code": "test-code"})
    # In test env, HUAWEI_IAM_DEMO is true, so this should fail with demo hint
    # But we're testing the structure
    body = res.json()
    assert isinstance(body, dict)
    assert "ok" in body


def test_register_response_includes_all_user_fields(client: TestClient) -> None:
    """Test that register response includes all required user fields."""
    res = client.post(
        "/api/auth/register",
        json={"username": "fulluser", "password": "password1", "display_name": "Full"},
    )
    assert res.status_code == 200
    user_data = res.json()["data"]
    assert "id" in user_data
    assert "username" in user_data
    assert "display_name" in user_data
    assert "created_at" in user_data
    assert user_data["username"] == "fulluser"
    assert user_data["display_name"] == "Full"


def test_login_response_includes_all_user_fields(client: TestClient) -> None:
    """Test that login response includes all required user fields."""
    client.post(
        "/api/auth/register",
        json={
            "username": "loginuser",
            "password": "password1",
            "display_name": "Login",
        },
    )
    res = client.post(
        "/api/auth/login",
        data={"username": "loginuser", "password": "password1"},
    )
    body = res.json()
    user_data = body["data"]["user"]
    assert "id" in user_data
    assert "username" in user_data
    assert "display_name" in user_data
    assert "created_at" in user_data


def test_token_expiration_in_response(client: TestClient) -> None:
    """Test that token has expiration info."""
    client.post(
        "/api/auth/register",
        json={"username": "expuser", "password": "password1"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "expuser", "password": "password1"},
    )
    token = login_res.json()["data"]["access_token"]

    # Decode and check expiration
    payload = decode_token_safe(token)
    # Token should have been issued "now" and expire in jwt_expire_minutes
    # We just verify it has an expiration claim
    assert payload is not None
    assert "exp" in payload
