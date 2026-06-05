from __future__ import annotations

from fastapi.testclient import TestClient

from app.services.preferences import DATASET_SHOW_ANNOTATIONS


def test_get_dataset_show_annotations_default(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.get(
        f"/api/preferences/{DATASET_SHOW_ANNOTATIONS}", headers=auth_headers
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"] is True


def test_update_and_read_dataset_show_annotations(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    put = client.put(
        "/api/preferences",
        headers=auth_headers,
        json={"key": DATASET_SHOW_ANNOTATIONS, "value": False},
    )
    assert put.status_code == 200
    assert put.json()["data"] == {"key": DATASET_SHOW_ANNOTATIONS, "value": False}

    get_one = client.get(
        f"/api/preferences/{DATASET_SHOW_ANNOTATIONS}", headers=auth_headers
    )
    assert get_one.json()["data"] is False

    get_all = client.get("/api/preferences", headers=auth_headers)
    assert get_all.json()["data"][DATASET_SHOW_ANNOTATIONS] is False


def test_rejects_non_boolean_dataset_show_annotations(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.put(
        "/api/preferences",
        headers=auth_headers,
        json={"key": DATASET_SHOW_ANNOTATIONS, "value": "true"},
    )
    assert res.status_code == 422


def test_delete_resets_to_default(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    client.put(
        "/api/preferences",
        headers=auth_headers,
        json={"key": DATASET_SHOW_ANNOTATIONS, "value": False},
    )
    delete = client.delete(
        f"/api/preferences/{DATASET_SHOW_ANNOTATIONS}", headers=auth_headers
    )
    assert delete.status_code == 200

    res = client.get(
        f"/api/preferences/{DATASET_SHOW_ANNOTATIONS}", headers=auth_headers
    )
    assert res.json()["data"] is True


def test_preferences_require_auth(client: TestClient) -> None:
    res = client.get(f"/api/preferences/{DATASET_SHOW_ANNOTATIONS}")
    assert res.status_code == 401
