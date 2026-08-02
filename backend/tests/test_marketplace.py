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


def test_workflow_publish_upserts_a_public_marketplace_resource(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/workflows/",
        headers=auth_headers,
        json={"name": "Traffic Tracking Workflow"},
    )
    assert created.status_code == 200
    slug = created.json()["data"]["url_slug"]
    spec = {
        "version": "1.0",
        "inputs": [{"type": "WorkflowImage", "name": "frame"}],
        "steps": [{"type": "Detect", "name": "detect", "inputs": {}}],
        "outputs": [],
        "metadata": {
            "ui": {
                "nodes": {
                    "$inputs": {"x": 0, "y": 0},
                    "$steps.detect": {"x": 0, "y": 240},
                    "$outputs": {"x": 0, "y": 480},
                },
                "edges": [
                    {
                        "id": "input-detect",
                        "source": "$inputs",
                        "target": "$steps.detect",
                    }
                ],
                "groups": [],
            }
        },
    }
    saved = client.post(
        f"/api/workflows/{slug}",
        headers=auth_headers,
        json={"spec": spec},
    )
    assert saved.status_code == 200

    first_publish = client.post(
        f"/api/workflows/{slug}/publish",
        headers=auth_headers,
    )
    assert first_publish.status_code == 200
    publication = first_publish.json()["data"]
    assert publication["status"] == "published"
    assert publication["visibility"] == "public"

    listed = client.get(
        "/api/marketplace/assets?kind=workflow&q=Traffic",
        headers=auth_headers,
    )
    assert listed.status_code == 200
    workflow_assets = [
        asset
        for asset in listed.json()["data"]
        if asset.get("source_type") == "workflow" and asset.get("source_id") == slug
    ]
    assert len(workflow_assets) == 1
    assert workflow_assets[0]["kind"] == "workflow"
    assert workflow_assets[0]["status"] == "published"
    assert workflow_assets[0]["config"]["spec"] == spec

    updated_spec = {
        **spec,
        "steps": [
            *spec["steps"],
            {"type": "Track", "name": "track", "inputs": {}},
        ],
    }
    client.post(
        f"/api/workflows/{slug}",
        headers=auth_headers,
        json={"spec": updated_spec},
    )
    second_publish = client.post(
        f"/api/workflows/{slug}/publish",
        headers=auth_headers,
    )
    assert second_publish.status_code == 200
    assert second_publish.json()["data"]["asset_id"] == publication["asset_id"]

    mine = client.get("/api/marketplace/assets/mine", headers=auth_headers)
    matching = [
        asset
        for asset in mine.json()["data"]
        if asset.get("source_type") == "workflow" and asset.get("source_id") == slug
    ]
    assert len(matching) == 1
    assert matching[0]["config"]["spec"] == updated_spec

    client.post(
        "/api/auth/register",
        json={
            "username": "workflow_importer",
            "password": "password1",
            "display_name": "Workflow Importer",
        },
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "workflow_importer", "password": "password1"},
    )
    importer_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    imported = client.post(
        f"/api/marketplace/assets/{publication['asset_id']}/import",
        headers=importer_headers,
    )
    assert imported.status_code == 200
    imported_data = imported.json()["data"]
    assert imported_data["imported"] is True
    assert imported_data["name"] == "Traffic Tracking Workflow"
    assert imported_data["url_slug"] != slug

    imported_spec = client.get(
        f"/api/workflows/{imported_data['url_slug']}", headers=importer_headers
    )
    assert imported_spec.status_code == 200
    assert imported_spec.json()["data"] == updated_spec

    importer_workflows = client.get("/api/workflows/", headers=importer_headers)
    assert importer_workflows.status_code == 200
    assert [row["name"] for row in importer_workflows.json()["data"]] == [
        "Traffic Tracking Workflow"
    ]

    listed_after_import = client.get(
        "/api/marketplace/assets?kind=workflow&q=Traffic",
        headers=importer_headers,
    )
    imported_asset = next(
        asset
        for asset in listed_after_import.json()["data"]
        if asset["id"] == publication["asset_id"]
    )
    assert imported_asset["downloads"] == 1


def test_non_workflow_asset_cannot_be_imported(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = client.post(
        "/api/marketplace/assets/builtin:model:yolov8n/import",
        headers=auth_headers,
    )
    assert response.status_code == 404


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
