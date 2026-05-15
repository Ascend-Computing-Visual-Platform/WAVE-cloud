from __future__ import annotations

from fastapi.testclient import TestClient


def test_protected_route_requires_auth(client: TestClient) -> None:
    res = client.get("/api/datasets/")
    assert res.status_code == 401


def test_protected_route_with_valid_token(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.get("/api/datasets/", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["ok"] is True
