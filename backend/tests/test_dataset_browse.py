from __future__ import annotations

import json
from io import BytesIO

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AnnotationTask, Dataset, DatasetImage, Project
from app.services.dataset_browse import browse_dataset_images


def _create_dataset(client: TestClient, headers: dict[str, str]) -> str:
    res = client.post(
        "/api/datasets/",
        headers=headers,
        json={"name": "Browse Test", "label_config": {"labels": ["cat", "dog"]}},
    )
    return res.json()["data"]["id"]


def _upload_image(
    client: TestClient,
    headers: dict[str, str],
    dataset_id: str,
    filename: str,
) -> str:
    res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=headers,
        files={"file": (filename, BytesIO(b"data"), "image/jpeg")},
    )
    return res.json()["data"]["image_id"]


def test_browse_returns_facets_and_pagination(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    dataset_id = _create_dataset(client, auth_headers)
    image_id = _upload_image(client, auth_headers, dataset_id, "alpha.jpg")

    img = db.get(DatasetImage, image_id)
    assert img is not None
    img.tags_json = json.dumps(["outdoor"])
    img.split = "train"
    db.commit()

    ann_task = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == image_id)
    ).scalar_one()
    ann_task.status = "completed"
    ann_task.annotation_json = json.dumps(
        {
            "result": [
                {"type": "rectanglelabels", "value": {"label": "cat", "x": 1, "y": 2}},
            ]
        }
    )
    db.commit()

    res = client.get(f"/api/datasets/{dataset_id}/browse", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True

    data = body["data"]
    assert data["pagination"]["total"] == 1
    assert data["facets"]["tags"] == ["outdoor"]
    assert "cat" in data["facets"]["classes"]
    assert data["images"][0]["filename"] == "alpha.jpg"
    assert data["images"][0]["classes"] == ["cat"]
    assert data["images"][0]["preview_url"]


def test_browse_filters_by_filename_and_split(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    dataset_id = _create_dataset(client, auth_headers)
    id_a = _upload_image(client, auth_headers, dataset_id, "cat_a.jpg")
    id_b = _upload_image(client, auth_headers, dataset_id, "dog_b.jpg")

    img_a = db.get(DatasetImage, id_a)
    img_b = db.get(DatasetImage, id_b)
    assert img_a and img_b
    img_a.split = "train"
    img_b.split = "val"
    db.commit()

    res = client.get(
        f"/api/datasets/{dataset_id}/browse",
        headers=auth_headers,
        params={"filename": "cat", "split": "train"},
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["pagination"]["total"] == 1
    assert data["images"][0]["id"] == id_a


def test_browse_filters_by_tag_and_class(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    dataset_id = _create_dataset(client, auth_headers)
    image_id = _upload_image(client, auth_headers, dataset_id, "tagged.jpg")

    img = db.get(DatasetImage, image_id)
    assert img is not None
    img.tags_json = json.dumps(["night"])
    db.commit()

    task = db.execute(
        select(AnnotationTask).where(AnnotationTask.image_id == image_id)
    ).scalar_one()
    task.status = "completed"
    task.annotation_json = json.dumps(
        {"result": [{"type": "polygonlabels", "value": {"label": "dog"}}]}
    )
    db.commit()

    by_tag = client.get(
        f"/api/datasets/{dataset_id}/browse",
        headers=auth_headers,
        params={"tag": "night"},
    )
    assert by_tag.json()["data"]["pagination"]["total"] == 1

    by_class = client.get(
        f"/api/datasets/{dataset_id}/browse",
        headers=auth_headers,
        params={"class": "dog"},
    )
    assert by_class.json()["data"]["pagination"]["total"] == 1

    miss = client.get(
        f"/api/datasets/{dataset_id}/browse",
        headers=auth_headers,
        params={"class": "cat"},
    )
    assert miss.json()["data"]["pagination"]["total"] == 0


def test_browse_requires_auth(client: TestClient) -> None:
    res = client.get("/api/datasets/ds-1/browse")
    assert res.status_code == 401


def test_browse_resolves_project_slug_when_multiple_datasets_linked(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    client.post(
        "/api/workspaces/",
        headers=auth_headers,
        json={"slug": "dup-ds-ws", "display_name": "Dup DS", "visibility": "private"},
    )
    project_res = client.post(
        "/api/workspaces/dup-ds-ws/projects",
        headers=auth_headers,
        json={"name": "Dup Project"},
    )
    assert project_res.status_code == 200, project_res.text
    project_slug = project_res.json()["data"]["slug"]
    project = db.execute(
        select(Project).where(Project.slug == project_slug)
    ).scalar_one()

    empty_dataset = Dataset(owner_id=1, name="empty", wave_project_id=project.id)
    primary_dataset = Dataset(owner_id=1, name="primary", wave_project_id=project.id)
    db.add_all([empty_dataset, primary_dataset])
    db.commit()
    db.refresh(empty_dataset)
    db.refresh(primary_dataset)

    image_id = _upload_image(client, auth_headers, primary_dataset.id, "linked.jpg")

    res = client.get(
        f"/api/datasets/{project_slug}/browse",
        headers=auth_headers,
        params={"project_slug": project_slug},
    )
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert data["pagination"]["total"] == 1
    assert data["images"][0]["id"] == image_id


def test_create_dataset_reuses_existing_project_dataset(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    client.post(
        "/api/workspaces/",
        headers=auth_headers,
        json={
            "slug": "ds-reuse-ws",
            "display_name": "Reuse WS",
            "visibility": "private",
        },
    )
    project_res = client.post(
        "/api/workspaces/ds-reuse-ws/projects",
        headers=auth_headers,
        json={"name": "Reuse Project"},
    )
    project_id = project_res.json()["data"]["id"]

    first = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Primary", "wave_project_id": project_id},
    )
    second = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Duplicate", "wave_project_id": project_id},
    )
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["data"]["id"] == second.json()["data"]["id"]
    assert (
        db.execute(select(Dataset).where(Dataset.wave_project_id == project_id))
        .scalars()
        .all()
    ).__len__() == 1


def test_browse_uses_supplied_account_obs_client(db: Session) -> None:
    dataset = Dataset(owner_id=1, name="Account OBS")
    db.add(dataset)
    db.flush()
    image = DatasetImage(
        dataset_id=dataset.id,
        filename="account.jpg",
        storage_key="datasets/account.jpg",
    )
    db.add(image)
    db.commit()

    class AccountObsClient:
        def presign_get_url(self, storage_key: str, expires_seconds: int) -> str:
            assert storage_key == "datasets/account.jpg"
            assert expires_seconds == 3600
            return "https://account-specific.example/signed"

    data = browse_dataset_images(db, dataset, obs_client=AccountObsClient())

    assert data["images"][0]["preview_url"] == (
        "https://account-specific.example/signed"
    )
