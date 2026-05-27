from __future__ import annotations

from fastapi.testclient import TestClient


def test_register_and_login(client: TestClient) -> None:
    reg = client.post(
        "/api/auth/register",
        json={"username": "alice", "password": "password1", "display_name": "Alice"},
    )
    assert reg.status_code == 200
    body = reg.json()
    assert body["ok"] is True
    assert body["data"]["username"] == "alice"

    login = client.post(
        "/api/auth/login",
        data={"username": "alice", "password": "password1"},
    )
    assert login.status_code == 200
    login_body = login.json()
    assert login_body["ok"] is True
    assert login_body["data"]["access_token"]


def test_register_rejects_short_credentials(client: TestClient) -> None:
    res = client.post(
        "/api/auth/register",
        json={"username": "ab", "password": "12345"},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is False


def test_register_rejects_duplicate_username(client: TestClient) -> None:
    payload = {"username": "bob", "password": "password1"}
    client.post("/api/auth/register", json=payload)
    res = client.post("/api/auth/register", json=payload)
    assert res.json()["ok"] is False


def test_login_rejects_wrong_password(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"username": "carol", "password": "password1"},
    )
    res = client.post(
        "/api/auth/login",
        data={"username": "carol", "password": "wrong-password"},
    )
    assert res.json()["ok"] is False


def test_login_token_unlocks_protected_home_entrypoint(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"username": "homeuser", "password": "password1"},
    )

    login = client.post(
        "/api/auth/login",
        data={"username": "homeuser", "password": "password1"},
    )
    body = login.json()
    assert body["ok"] is True
    assert body["data"]["user"]["username"] == "homeuser"

    token = body["data"]["access_token"]
    protected = client.get(
        "/api/datasets/",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert protected.status_code == 200
    assert protected.json() == {"ok": True, "data": []}

    invalid = client.get(
        "/api/datasets/",
        headers={"Authorization": "Bearer not-a-valid-token"},
    )
    assert invalid.status_code == 401
    assert invalid.json()["detail"] == "无效令牌"


def test_huawei_demo_issues_token(client: TestClient) -> None:
    res = client.post("/api/auth/huawei/demo")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["access_token"]
    assert body["data"]["user"]["username"] == "iam_demo"


def test_huawei_authorize_demo_mode(client: TestClient) -> None:
    res = client.get("/api/auth/huawei/authorize")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["mode"] == "demo"
