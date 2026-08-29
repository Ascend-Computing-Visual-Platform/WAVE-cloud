from __future__ import annotations

from datetime import datetime

from fastapi.testclient import TestClient


def test_workspace_usage_and_members(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    listed0 = client.get("/api/workspaces/", headers=auth_headers)
    assert listed0.status_code == 200
    assert len(listed0.json()["data"]) >= 1
    ws_slug = listed0.json()["data"][0]["slug"]

    listed = client.get("/api/workspaces/", headers=auth_headers)
    assert listed.status_code == 200
    assert len(listed.json()["data"]) >= 1

    usage = client.get(f"/api/workspaces/{ws_slug}/usage", headers=auth_headers)
    assert usage.status_code == 200
    body = usage.json()["data"]
    assert body["limit"] >= 15
    assert "used" in body
    assert body["reset_label"] == "每月 1 日重置"
    assert datetime.fromisoformat(body["reset_at"]).day == 1

    members = client.get(f"/api/workspaces/{ws_slug}/members", headers=auth_headers)
    assert members.status_code == 200
    payload = members.json()["data"]
    assert len(payload["members"]) >= 1
    assert payload["members"][0]["username"] == "testuser"


def test_activity_feed(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.get("/api/activity/", headers=auth_headers)
    assert res.status_code == 200
    assert "items" in res.json()["data"]
