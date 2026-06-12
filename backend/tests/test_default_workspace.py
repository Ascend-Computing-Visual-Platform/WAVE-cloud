from __future__ import annotations

from fastapi.testclient import TestClient


def test_register_creates_default_workspace(client: TestClient) -> None:
    reg = client.post(
        "/api/auth/register",
        json={"username": "newbie", "password": "secret12", "display_name": "Loner459"},
    )
    assert reg.status_code == 200
    assert reg.json()["ok"] is True

    login = client.post(
        "/api/auth/login",
        data={"username": "newbie", "password": "secret12"},
    )
    token = login.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    listed = client.get("/api/workspaces/", headers=headers)
    assert listed.status_code == 200
    data = listed.json()["data"]
    assert len(data) == 1
    assert data[0]["display_name"] == "Loner459 的工作区"
    assert data[0]["plan"] == "Public Plan"
    assert data[0]["member_count"] == 1

    slug = data[0]["slug"]
    tier = client.get(f"/api/workspaces/{slug}/tier", headers=headers)
    assert tier.status_code == 200
    tier_body = tier.json()["data"]
    assert tier_body["plan_tier"] == "standard"
    assert tier_body["config"]["copilot_llm_provider"] == "external"


def test_list_ensures_workspace_for_legacy_user(client: TestClient, db) -> None:
    from app.db_models import User
    from app.auth_utils import hash_password

    user = User(
        username="legacy",
        password_hash=hash_password("secret12"),
        display_name="Legacy",
    )
    db.add(user)
    db.commit()

    login = client.post(
        "/api/auth/login",
        data={"username": "legacy", "password": "secret12"},
    )
    token = login.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    listed = client.get("/api/workspaces/", headers=headers)
    assert listed.status_code == 200
    assert len(listed.json()["data"]) == 1
    assert listed.json()["data"][0]["display_name"] == "Legacy 的工作区"


def test_huawei_demo_list_workspaces_is_idempotent(client: TestClient) -> None:
    demo = client.post("/api/auth/huawei/demo")
    assert demo.status_code == 200
    token = demo.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    first = client.get("/api/workspaces/", headers=headers)
    second = client.get("/api/workspaces/", headers=headers)
    assert first.status_code == 200
    assert second.status_code == 200
    assert len(first.json()["data"]) == 1
    assert first.json()["data"] == second.json()["data"]
