from __future__ import annotations

from fastapi.testclient import TestClient


def test_get_workspace_tier(client: TestClient, auth_headers: dict[str, str]) -> None:
    listed = client.get("/api/workspaces/", headers=auth_headers)
    assert listed.status_code == 200
    slug = listed.json()["data"][0]["slug"]

    res = client.get(f"/api/workspaces/{slug}/tier", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()["data"]
    assert body["plan_tier"] == "standard"
    assert body["config"]["copilot_llm_provider"] == "external"
    assert "upgrade_url" in body


def test_upgrade_workspace_to_business(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    listed = client.get("/api/workspaces/", headers=auth_headers)
    slug = listed.json()["data"][0]["slug"]

    res = client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "business"},
    )
    assert res.status_code == 200
    body = res.json()["data"]
    assert body["plan_tier"] == "business"
    assert body["config"]["audit_log_enabled"] is True
    assert body["config"]["obs_sts_enabled"] is True
    assert body["config"]["copilot_llm_provider"] == "local"


def test_standard_workspace_can_update_tier_config(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    listed = client.get("/api/workspaces/", headers=auth_headers)
    slug = listed.json()["data"][0]["slug"]

    client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "standard"},
    )

    res = client.patch(
        f"/api/workspaces/{slug}/tier/config",
        headers=auth_headers,
        json={"audit_log_enabled": True},
    )
    assert res.status_code == 200
    assert res.json()["data"]["config"]["audit_log_enabled"] is True


def test_downgrade_blocked_by_byok(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    listed = client.get("/api/workspaces/", headers=auth_headers)
    slug = listed.json()["data"][0]["slug"]

    client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "business"},
    )
    client.patch(
        f"/api/workspaces/{slug}/tier/config",
        headers=auth_headers,
        json={"byok_kms_key_id": "kms-test-key"},
    )

    res = client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "standard"},
    )
    assert res.status_code == 409
    assert res.json()["code"] == "TIER_DOWNGRADE_BLOCKED"


def _workspace_slug(client: TestClient, auth_headers: dict[str, str]) -> str:
    listed = client.get("/api/workspaces/", headers=auth_headers)
    assert listed.status_code == 200
    return listed.json()["data"][0]["slug"]


def test_patch_tier_config_success(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    slug = _workspace_slug(client, auth_headers)
    client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "business"},
    )
    res = client.patch(
        f"/api/workspaces/{slug}/tier/config",
        headers=auth_headers,
        json={"copilot_llm_provider": "external"},
    )
    assert res.status_code == 200
    assert res.json()["data"]["config"]["copilot_llm_provider"] == "external"


def test_patch_tier_invalid_plan(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    slug = _workspace_slug(client, auth_headers)
    res = client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "enterprise"},
    )
    assert res.status_code == 422


def test_patch_tier_config_invalid_provider(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    slug = _workspace_slug(client, auth_headers)
    client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "business"},
    )
    res = client.patch(
        f"/api/workspaces/{slug}/tier/config",
        headers=auth_headers,
        json={"copilot_llm_provider": "invalid"},
    )
    assert res.status_code == 422


def test_patch_tier_requires_admin(
    client: TestClient, auth_headers: dict[str, str], db
) -> None:
    from app.db_models import User, WorkspaceMember

    slug = _workspace_slug(client, auth_headers)
    client.post(
        "/api/auth/register",
        json={"username": "member2", "password": "secret12", "display_name": "M2"},
    )
    login = client.post(
        "/api/auth/login",
        data={"username": "member2", "password": "secret12"},
    )
    member_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}
    ws_row = client.get("/api/workspaces/", headers=auth_headers).json()["data"][0]
    member_user = db.query(User).filter_by(username="member2").one()
    db.add(
        WorkspaceMember(
            workspace_id=ws_row["id"],
            user_id=member_user.id,
            role="member",
        )
    )
    db.commit()

    res = client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=member_headers,
        json={"plan_tier": "business"},
    )
    assert res.status_code == 403


def test_get_tier_requires_membership(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    slug = _workspace_slug(client, auth_headers)
    client.post(
        "/api/auth/register",
        json={"username": "outsider", "password": "secret12", "display_name": "Out"},
    )
    login = client.post(
        "/api/auth/login",
        data={"username": "outsider", "password": "secret12"},
    )
    other_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}
    res = client.get(f"/api/workspaces/{slug}/tier", headers=other_headers)
    assert res.status_code == 403


def test_downgrade_blocked_by_dedicated_queue(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    slug = _workspace_slug(client, auth_headers)
    client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "business"},
    )
    client.patch(
        f"/api/workspaces/{slug}/tier/config",
        headers=auth_headers,
        json={"dedicated_queue_enabled": True},
    )
    res = client.patch(
        f"/api/workspaces/{slug}/tier",
        headers=auth_headers,
        json={"plan_tier": "standard"},
    )
    assert res.status_code == 409
    assert res.json()["code"] == "TIER_DOWNGRADE_BLOCKED"


def test_create_workspace_has_tier_config(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/workspaces/",
        headers=auth_headers,
        json={"display_name": "Extra WS", "visibility": "private"},
    )
    assert created.status_code == 200
    slug = created.json()["data"]["slug"]
    res = client.get(f"/api/workspaces/{slug}/tier", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()["data"]
    assert body["plan_tier"] == "standard"
    assert body["config"]["copilot_llm_provider"] == "external"


def test_list_workspace_includes_plan_tier(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    listed = client.get("/api/workspaces/", headers=auth_headers)
    assert listed.status_code == 200
    for ws in listed.json()["data"]:
        assert "plan_tier" in ws
        assert ws["plan_tier"] in ("standard", "business")
