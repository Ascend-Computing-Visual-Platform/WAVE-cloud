from __future__ import annotations

from fastapi.testclient import TestClient


def _workspace_slug(client: TestClient, headers: dict[str, str]) -> str:
    listed = client.get("/api/workspaces/", headers=headers)
    assert listed.status_code == 200
    return listed.json()["data"][0]["slug"]


def _create_project(client: TestClient, headers: dict[str, str], ws_slug: str) -> str:
    res = client.post(
        f"/api/workspaces/{ws_slug}/projects",
        headers=headers,
        json={"name": "Version Test", "visibility": "private"},
    )
    assert res.status_code == 200, res.text
    return res.json()["data"]["slug"]


def test_list_versions_empty(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    ws_slug = _workspace_slug(client, auth_headers)
    project_slug = _create_project(client, auth_headers, ws_slug)

    res = client.get(
        f"/api/workspaces/{ws_slug}/projects/{project_slug}/versions",
        headers=auth_headers,
    )
    assert res.status_code == 200
    assert res.json()["data"] == []


def test_create_and_get_version(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    ws_slug = _workspace_slug(client, auth_headers)
    project_slug = _create_project(client, auth_headers, ws_slug)

    created = client.post(
        f"/api/workspaces/{ws_slug}/projects/{project_slug}/versions",
        headers=auth_headers,
        json={
            "name": "v1-test",
            "image_ids": ["img-a", "img-b", "img-c"],
            "train_ratio": 0.6,
            "valid_ratio": 0.2,
            "resize_strategy": "stretch_512x512",
            "preprocessing": [{"type": "auto-orient"}],
        },
    )
    assert created.status_code == 200, created.text
    body = created.json()["data"]
    assert body["name"] == "v1-test"
    assert body["version_num"] == 1
    assert body["image_count"] == 3

    listed = client.get(
        f"/api/workspaces/{ws_slug}/projects/{project_slug}/versions",
        headers=auth_headers,
    )
    assert len(listed.json()["data"]) == 1

    detail = client.get(
        f"/api/workspaces/{ws_slug}/projects/{project_slug}/versions/{body['id']}",
        headers=auth_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["data"]["id"] == body["id"]


def test_create_version_rejects_invalid_preprocessing(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    ws_slug = _workspace_slug(client, auth_headers)
    project_slug = _create_project(client, auth_headers, ws_slug)

    res = client.post(
        f"/api/workspaces/{ws_slug}/projects/{project_slug}/versions",
        headers=auth_headers,
        json={
            "name": "bad",
            "image_ids": ["img-1"],
            "preprocessing": [{"type": "resize", "width": 4, "height": 512}],
        },
    )
    assert res.status_code == 422


def test_create_version_rejects_invalid_augmentation(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    ws_slug = _workspace_slug(client, auth_headers)
    project_slug = _create_project(client, auth_headers, ws_slug)

    res = client.post(
        f"/api/workspaces/{ws_slug}/projects/{project_slug}/versions",
        headers=auth_headers,
        json={
            "name": "bad-aug",
            "image_ids": ["img-1"],
            "augmentation": [{"type": "flip", "direction": "diagonal"}],
        },
    )
    assert res.status_code == 422
