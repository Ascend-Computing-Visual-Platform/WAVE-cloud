from __future__ import annotations

import os
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import Project, User, Workspace


def test_list_models_empty(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test listing models when none exist."""
    res = client.get("/api/models/", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["ok"] is True
    assert res.json()["data"] == []


def test_upload_model(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test uploading a model file."""
    model_data = b"fake model data" * 100
    res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("model.pt", BytesIO(model_data), "application/octet-stream")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["id"]
    assert body["data"]["filename"] == "model.pt"
    assert body["data"]["size_bytes"] == len(model_data)
    assert body["data"]["created_at"]


def test_upload_empty_model_file(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test uploading empty model file returns error."""
    res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("model.pt", BytesIO(b""), "application/octet-stream")},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is False
    assert "空文件" in res.json()["error"]


def test_list_models_after_upload(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test that uploaded model appears in list."""
    model_data = b"fake model"
    upload_res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("model.pt", BytesIO(model_data), "application/octet-stream")},
    )
    model_id = upload_res.json()["data"]["id"]

    res = client.get("/api/models/", headers=auth_headers)
    assert res.status_code == 200
    models = res.json()["data"]
    assert len(models) == 1
    assert models[0]["id"] == model_id
    assert models[0]["filename"] == "model.pt"


def test_models_can_be_attributed_and_filtered_by_project(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    user = db.execute(select(User).where(User.username == "testuser")).scalar_one()
    workspace = db.execute(
        select(Workspace).where(Workspace.owner_id == user.id)
    ).scalar_one()
    first = Project(
        workspace_id=workspace.id,
        slug="models-first",
        name="Models First",
        visibility="private",
        created_by=user.id,
    )
    second = Project(
        workspace_id=workspace.id,
        slug="models-second",
        name="Models Second",
        visibility="private",
        created_by=user.id,
    )
    db.add_all([first, second])
    db.commit()

    uploaded = client.post(
        "/api/models/upload",
        headers=auth_headers,
        data={"wave_project_id": str(first.id)},
        files={
            "file": (
                "project-model.onnx",
                BytesIO(b"project model"),
                "application/octet-stream",
            )
        },
    )
    assert uploaded.status_code == 200
    model = uploaded.json()["data"]
    assert model["wave_project_id"] == first.id

    first_models = client.get(
        f"/api/models/?project_id={first.id}",
        headers=auth_headers,
    ).json()["data"]
    second_models = client.get(
        f"/api/models/?project_id={second.id}",
        headers=auth_headers,
    ).json()["data"]
    assert [item["id"] for item in first_models] == [model["id"]]
    assert second_models == []


def test_presign_model_download(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test presigning a model download URL."""
    # Upload model
    model_data = b"fake model"
    upload_res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("model.pt", BytesIO(model_data), "application/octet-stream")},
    )
    model_id = upload_res.json()["data"]["id"]

    # Presign download URL
    res = client.get(
        f"/api/models/{model_id}/presign-download",
        headers=auth_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["url"]
    assert body["data"]["expires_at"]


def test_presign_nonexistent_model(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test presigning nonexistent model."""
    res = client.get(
        "/api/models/nonexistent/presign-download",
        headers=auth_headers,
    )
    assert res.status_code == 404


def test_presign_other_user_model(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test that user can't presign other user's model."""
    # Upload model with first user
    model_data = b"fake model"
    upload_res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("model.pt", BytesIO(model_data), "application/octet-stream")},
    )
    model_id = upload_res.json()["data"]["id"]

    # Create second user
    client.post(
        "/api/auth/register",
        json={"username": "carol2", "password": "password1", "display_name": "Carol 2"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "carol2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    # Second user tries to presign first user's model
    res = client.get(
        f"/api/models/{model_id}/presign-download",
        headers=other_headers,
    )
    assert res.status_code == 404


def test_model_isolation(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test that models from different users are isolated."""
    # Upload model with first user
    model_data1 = b"model 1 data"
    upload_res1 = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("model1.pt", BytesIO(model_data1), "application/octet-stream")},
    )
    model_id1 = upload_res1.json()["data"]["id"]

    # Create second user
    client.post(
        "/api/auth/register",
        json={"username": "dave2", "password": "password1", "display_name": "Dave 2"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "dave2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    # Second user uploads their model
    model_data2 = b"model 2 data"
    upload_res2 = client.post(
        "/api/models/upload",
        headers=other_headers,
        files={"file": ("model2.pt", BytesIO(model_data2), "application/octet-stream")},
    )
    model_id2 = upload_res2.json()["data"]["id"]

    # First user should only see their model
    list_res1 = client.get("/api/models/", headers=auth_headers)
    models1 = [m["id"] for m in list_res1.json()["data"]]
    assert model_id1 in models1
    assert model_id2 not in models1

    # Second user should only see their model
    list_res2 = client.get("/api/models/", headers=other_headers)
    models2 = [m["id"] for m in list_res2.json()["data"]]
    assert model_id2 in models2
    assert model_id1 not in models2


def test_delete_model_removes_file_and_resource_record(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    model_data = b"model bytes"
    upload_res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("owned.pt", BytesIO(model_data), "application/octet-stream")},
    )
    model_id = upload_res.json()["data"]["id"]

    files_res = client.get(
        f"/api/resource-files?resource_type=model&resource_id={model_id}",
        headers=auth_headers,
    )
    assert files_res.status_code == 200
    files = files_res.json()["data"]
    assert len(files) == 1
    storage_key = files[0]["storage_key"]
    assert (Path(os.environ["DATA_DIR"]) / storage_key).exists()

    delete_res = client.delete(f"/api/models/{model_id}", headers=auth_headers)
    assert delete_res.status_code == 200
    assert delete_res.json()["data"]["files_deleted"] == 1
    assert not (Path(os.environ["DATA_DIR"]) / storage_key).exists()

    files_after = client.get(
        f"/api/resource-files?resource_type=model&resource_id={model_id}",
        headers=auth_headers,
    )
    assert files_after.json()["data"] == []


def test_other_user_cannot_delete_model(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    upload_res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("owned.pt", BytesIO(b"model"), "application/octet-stream")},
    )
    model_id = upload_res.json()["data"]["id"]

    client.post(
        "/api/auth/register",
        json={"username": "eve2", "password": "password1", "display_name": "Eve 2"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "eve2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    res = client.delete(f"/api/models/{model_id}", headers=other_headers)
    assert res.status_code == 404
