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


def test_business_config_requires_tier(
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
    assert res.status_code == 402
    assert res.json()["code"] == "TIER_REQUIRED"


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
