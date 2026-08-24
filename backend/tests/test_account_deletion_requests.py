from fastapi.testclient import TestClient


def test_deletion_request_requires_authentication(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/me/deletion-requests",
        json={"confirmation": "REQUEST ACCOUNT DELETION"},
    )
    assert response.status_code == 401


def test_owner_can_create_query_and_cancel_deletion_request(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    bad = client.post(
        "/api/v1/auth/me/deletion-requests",
        headers=auth_headers,
        json={"confirmation": "DELETE"},
    )
    assert bad.status_code == 422

    created = client.post(
        "/api/v1/auth/me/deletion-requests",
        headers=auth_headers,
        json={"confirmation": "REQUEST ACCOUNT DELETION", "reason": "不再使用"},
    )
    assert created.status_code == 200
    data = created.json()["data"]
    assert data["status"] == "pending"
    assert data["request_number"].startswith("WDR-")

    replay = client.post(
        "/api/v1/auth/me/deletion-requests",
        headers=auth_headers,
        json={"confirmation": "REQUEST ACCOUNT DELETION"},
    )
    assert replay.json()["data"]["id"] == data["id"]

    latest = client.get(
        "/api/v1/auth/me/deletion-requests/latest", headers=auth_headers
    )
    assert latest.status_code == 200
    assert latest.json()["data"]["id"] == data["id"]

    cancelled = client.post(
        f"/api/v1/auth/me/deletion-requests/{data['id']}/cancel",
        headers=auth_headers,
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["data"]["status"] == "cancelled"


def test_immediate_delete_is_disabled_by_default(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = client.delete("/api/v1/auth/me", headers=auth_headers)
    assert response.status_code == 409
    assert "删除申请" in response.json()["detail"]
