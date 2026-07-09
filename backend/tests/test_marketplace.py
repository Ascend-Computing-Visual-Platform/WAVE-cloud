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
