from __future__ import annotations

from fastapi.testclient import TestClient


def test_workspace_usage_and_members(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # Create a workspace first (new API doesn't auto-create)
    created = client.post(
        "/api/workspaces/",
        headers=auth_headers,
        json={"display_name": "Test Workspace"},
    )
    assert created.status_code == 200
    ws_slug = created.json()["data"]["slug"]

    listed = client.get("/api/workspaces/", headers=auth_headers)
    assert listed.status_code == 200
    assert len(listed.json()["data"]) >= 1

    usage = client.get(f"/api/workspaces/{ws_slug}/usage", headers=auth_headers)
    assert usage.status_code == 200
    body = usage.json()["data"]
    assert body["limit"] >= 15
    assert "used" in body
    assert "reset_label" in body

    members = client.get(f"/api/workspaces/{ws_slug}/members", headers=auth_headers)
    assert members.status_code == 200
    assert len(members.json()["data"]) >= 1
    assert members.json()["data"][0]["user"]["username"] == "testuser"


def test_activity_feed(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.get("/api/activity/", headers=auth_headers)
    assert res.status_code == 200
    assert "items" in res.json()["data"]
