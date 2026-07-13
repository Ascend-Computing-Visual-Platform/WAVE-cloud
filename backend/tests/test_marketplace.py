from __future__ import annotations

from fastapi.testclient import TestClient


def test_marketplace_assets_publish_and_save(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    listed = client.get("/api/marketplace/assets?kind=model", headers=auth_headers)
    assert listed.status_code == 200
    assert any(item["id"] == "builtin:model:yolov8n" for item in listed.json()["data"])

    created = client.post(
        "/api/marketplace/assets",
        headers=auth_headers,
        json={
            "kind": "dataset",
            "title": "Factory Defect Dataset",
            "summary": "Surface defect images for inspection demos.",
            "license": "CC BY 4.0",
            "tags": ["defect", "inspection"],
            "source_type": "dataset",
            "source_id": "dataset-1",
        },
    )
    assert created.status_code == 200
    asset = created.json()["data"]
    assert asset["status"] == "draft"
    assert asset["visibility"] == "private"

    mine = client.get("/api/marketplace/assets/mine", headers=auth_headers)
    assert mine.status_code == 200
    assert mine.json()["data"][0]["title"] == "Factory Defect Dataset"

    published = client.post(
        f"/api/marketplace/assets/{asset['id']}/publish",
        headers=auth_headers,
    )
    assert published.status_code == 200
    assert published.json()["data"]["status"] == "published"
    assert published.json()["data"]["visibility"] == "public"

    saved = client.post(
        "/api/marketplace/assets/builtin:model:yolov8n/save",
        headers=auth_headers,
    )
    assert saved.status_code == 200
    assert saved.json()["data"]["saved"] is True

    listed_again = client.get(
        "/api/marketplace/assets?kind=model", headers=auth_headers
    )
    builtin = next(
        item
        for item in listed_again.json()["data"]
        if item["id"] == "builtin:model:yolov8n"
    )
    assert builtin["saved"] is True


def test_private_asset_cannot_be_saved_by_other_user(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/marketplace/assets",
        headers=auth_headers,
        json={
            "kind": "model",
            "title": "Private Model",
            "summary": "Not published yet.",
            "source_type": "model",
            "source_id": "model-1",
        },
    )
    asset_id = created.json()["data"]["id"]

    client.post(
        "/api/auth/register",
        json={"username": "market2", "password": "password1", "display_name": "M2"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "market2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    res = client.post(
        f"/api/marketplace/assets/{asset_id}/save",
        headers=other_headers,
    )
    assert res.status_code == 404


def test_owner_can_delete_marketplace_asset(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/marketplace/assets",
        headers=auth_headers,
        json={"kind": "config", "title": "Temporary Config"},
    )
    asset_id = created.json()["data"]["id"]

    deleted = client.delete(
        f"/api/marketplace/assets/{asset_id}",
        headers=auth_headers,
    )
    assert deleted.status_code == 200
    assert deleted.json()["data"]["deleted"] is True

    mine = client.get("/api/marketplace/assets/mine", headers=auth_headers)
    assert all(item["id"] != asset_id for item in mine.json()["data"])


def test_community_threads_and_replies(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/marketplace/community/threads",
        headers=auth_headers,
        json={
            "title": "How should I benchmark Ascend inference?",
            "body": "Looking for a repeatable edge benchmark setup.",
            "category": "compute",
            "asset_id": "builtin:compute:ascend-310b4",
        },
    )
    assert created.status_code == 200
    thread = created.json()["data"]
    assert thread["category"] == "compute"

    reply = client.post(
        f"/api/marketplace/community/threads/{thread['id']}/replies",
        headers=auth_headers,
        json={"body": "Use a fixed image set and record cold/warm latency separately."},
    )
    assert reply.status_code == 200

    detail = client.get(
        f"/api/marketplace/community/threads/{thread['id']}",
        headers=auth_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["data"]["reply_count"] == 1
    assert detail.json()["data"]["replies"][0]["body"].startswith("Use a fixed")


def test_thread_and_reply_can_only_be_managed_by_author(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/marketplace/community/threads",
        headers=auth_headers,
        json={"title": "Owner topic", "body": "Initial body"},
    )
    thread_id = created.json()["data"]["id"]
    reply = client.post(
        f"/api/marketplace/community/threads/{thread_id}/replies",
        headers=auth_headers,
        json={"body": "Owner reply"},
    )
    reply_id = reply.json()["data"]["id"]

    client.post(
        "/api/auth/register",
        json={"username": "community2", "password": "password1", "display_name": "C2"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "community2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    assert (
        client.patch(
            f"/api/marketplace/community/threads/{thread_id}",
            headers=other_headers,
            json={"title": "Hijacked"},
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/marketplace/community/replies/{reply_id}",
            headers=other_headers,
        ).status_code
        == 404
    )

    updated = client.patch(
        f"/api/marketplace/community/threads/{thread_id}",
        headers=auth_headers,
        json={"title": "Updated topic"},
    )
    assert updated.status_code == 200
    assert updated.json()["data"]["title"] == "Updated topic"

    deleted_reply = client.delete(
        f"/api/marketplace/community/replies/{reply_id}",
        headers=auth_headers,
    )
    assert deleted_reply.status_code == 200
    assert deleted_reply.json()["data"]["deleted"] is True
