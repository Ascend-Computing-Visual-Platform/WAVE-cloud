from __future__ import annotations

import os
import zipfile
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree

from fastapi.testclient import TestClient


def test_list_datasets_empty(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test listing datasets when none exist."""
    res = client.get("/api/datasets/", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["ok"] is True
    assert res.json()["data"] == []


def test_create_dataset(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test creating a new dataset."""
    res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "My Dataset", "label_config": {"labels": ["cat", "dog"]}},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["name"] == "My Dataset"
    assert body["data"]["image_count"] == 0
    assert body["data"]["id"]
    assert body["data"]["updated_at"]


def test_create_dataset_with_empty_name(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test creating dataset with empty name defaults to '未命名'."""
    res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "  ", "label_config": None},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["name"] == "未命名"


def test_list_datasets_after_creation(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test listing datasets returns created dataset."""
    # Create a dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test Dataset"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # List datasets
    list_res = client.get("/api/datasets/", headers=auth_headers)
    assert list_res.status_code == 200
    datasets = list_res.json()["data"]
    assert len(datasets) == 1
    assert datasets[0]["id"] == dataset_id
    assert datasets[0]["name"] == "Test Dataset"
    assert datasets[0]["image_count"] == 0


def test_update_dataset_owner_only(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Draft Dataset", "label_config": {"labels": ["old"]}},
    )
    dataset_id = create_res.json()["data"]["id"]

    updated = client.patch(
        f"/api/datasets/{dataset_id}",
        headers=auth_headers,
        json={"name": "Reviewed Dataset", "label_config": {"labels": ["new"]}},
    )
    assert updated.status_code == 200
    assert updated.json()["data"]["name"] == "Reviewed Dataset"
    assert updated.json()["data"]["label_config"] == {"labels": ["new"]}

    client.post(
        "/api/auth/register",
        json={
            "username": "dataset_editor2",
            "password": "password1",
            "display_name": "Editor 2",
        },
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "dataset_editor2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    denied = client.patch(
        f"/api/datasets/{dataset_id}",
        headers=other_headers,
        json={"name": "Stolen Dataset"},
    )
    assert denied.status_code == 403


def test_list_images_empty(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test listing images in empty dataset."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # List images
    res = client.get(f"/api/datasets/{dataset_id}/images", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["ok"] is True
    assert res.json()["data"] == []


def test_list_images_nonexistent_dataset(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test listing images from nonexistent dataset."""
    res = client.get("/api/datasets/nonexistent/images", headers=auth_headers)
    assert res.status_code == 404


def test_list_images_other_user_dataset(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test that user can't list images of other user's dataset."""
    # Create dataset with first user
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Create second user
    client.post(
        "/api/auth/register",
        json={"username": "alice2", "password": "password1", "display_name": "Alice 2"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "alice2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    # Try to access first user's dataset (exists but forbidden)
    res = client.get(f"/api/datasets/{dataset_id}/images", headers=other_headers)
    assert res.status_code == 403


def test_upload_image(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test uploading an image to a dataset."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image
    image_data = b"fake image data"
    res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(image_data), "image/jpeg")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["image_id"]
    assert body["data"]["task_id"]


def test_upload_empty_file(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test uploading empty file returns error."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload empty image
    res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b""), "image/jpeg")},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is False
    assert "空文件" in res.json()["error"]


def test_upload_image_nonexistent_dataset(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test uploading to nonexistent dataset."""
    res = client.post(
        "/api/datasets/nonexistent/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    assert res.status_code == 404


def test_list_images_after_upload(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test that uploaded image appears in list."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image
    client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )

    # List images
    res = client.get(f"/api/datasets/{dataset_id}/images", headers=auth_headers)
    assert res.status_code == 200
    images = res.json()["data"]
    assert len(images) == 1
    assert "test.jpg" in images[0]["filename"]


def test_presign_image(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test presigning an image URL."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    # Presign URL
    res = client.get(
        f"/api/datasets/{dataset_id}/images/{image_id}/presign",
        headers=auth_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["url"]
    assert body["data"]["expires_at"]


def test_presign_nonexistent_image(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test presigning nonexistent image."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Presign nonexistent image
    res = client.get(
        f"/api/datasets/{dataset_id}/images/nonexistent/presign",
        headers=auth_headers,
    )
    assert res.status_code == 404


def test_list_tasks(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test listing annotation tasks."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image (creates task)
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    task_id = upload_res.json()["data"]["task_id"]

    # List tasks
    res = client.get(f"/api/datasets/{dataset_id}/tasks", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    tasks = body["data"]
    assert len(tasks) == 1
    assert tasks[0]["id"] == task_id
    assert tasks[0]["status"] == "pending"


def test_patch_task_status(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test updating task status."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    task_id = upload_res.json()["data"]["task_id"]

    # Patch task status
    res = client.patch(
        f"/api/datasets/{dataset_id}/tasks/{task_id}",
        headers=auth_headers,
        json={"status": "completed"},
    )
    assert res.status_code == 200
    assert res.json()["data"]["status"] == "completed"


def test_save_annotations(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test saving annotations."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    # Save annotations
    boxes = [{"x": 10, "y": 20, "width": 100, "height": 50}]
    res = client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={"image_id": image_id, "width": 640, "height": 480, "boxes": boxes},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["saved"] is True


def test_export_annotations_json(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test exporting annotations in JSON format."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    # Save annotations
    client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={"image_id": image_id, "width": 640, "height": 480, "boxes": []},
    )

    # Export
    res = client.get(f"/api/datasets/{dataset_id}/export", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["format"] == "json"
    assert "tasks" in body["data"]


def test_export_annotations_coco(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]
    client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={
            "image_id": image_id,
            "width": 640,
            "height": 480,
            "boxes": [
                {
                    "label": "vehicle",
                    "x": 10,
                    "y": 20,
                    "width": 100,
                    "height": 50,
                }
            ],
        },
    )

    res = client.get(
        f"/api/datasets/{dataset_id}/export?format=coco", headers=auth_headers
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    data = body["data"]
    assert data["format"] == "coco"
    assert data["info"]["description"] == "Test"
    assert data["images"] == [
        {"id": 1, "file_name": "test.jpg", "width": 640, "height": 480}
    ]
    assert data["categories"] == [{"id": 1, "name": "vehicle"}]
    assert data["annotations"] == [
        {
            "id": 1,
            "image_id": 1,
            "category_id": 1,
            "bbox": [10.0, 20.0, 100.0, 50.0],
            "area": 5000.0,
            "iscrowd": 0,
            "segmentation": [],
        }
    ]


def _create_export_dataset(
    client: TestClient, auth_headers: dict[str, str]
) -> tuple[str, str]:
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Road Objects"},
    )
    dataset_id = create_res.json()["data"]["id"]
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("road.jpg", BytesIO(b"image-bytes"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]
    save_res = client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={
            "image_id": image_id,
            "width": 640,
            "height": 480,
            "boxes": [
                {
                    "label": "vehicle",
                    "x": 10,
                    "y": 20,
                    "width": 100,
                    "height": 50,
                }
            ],
        },
    )
    assert save_res.status_code == 200
    return dataset_id, image_id


def test_export_annotations_yolo(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    dataset_id, image_id = _create_export_dataset(client, auth_headers)

    res = client.get(
        f"/api/datasets/{dataset_id}/export?format=yolo", headers=auth_headers
    )

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["format"] == "yolo"
    assert data["classes"] == ["vehicle"]
    assert data["images"] == [
        {
            "image_id": image_id,
            "file_name": "road.jpg",
            "width": 640,
            "height": 480,
            "split": "train",
            "labels": ["0 0.09375 0.09375 0.15625 0.104167"],
        }
    ]


def test_export_annotations_voc(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    dataset_id, image_id = _create_export_dataset(client, auth_headers)

    res = client.get(
        f"/api/datasets/{dataset_id}/export?format=voc", headers=auth_headers
    )

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["format"] == "voc"
    assert data["classes"] == ["vehicle"]
    assert data["records"][0]["image_id"] == image_id
    root = ElementTree.fromstring(data["records"][0]["xml"])
    assert root.findtext("filename") == "road.jpg"
    assert root.findtext("size/width") == "640"
    assert root.findtext("object/name") == "vehicle"
    assert root.findtext("object/bndbox/xmax") == "110.0"


def test_download_yolo_archive(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    dataset_id, image_id = _create_export_dataset(client, auth_headers)

    res = client.get(
        f"/api/datasets/{dataset_id}/export?format=yolo&download=true",
        headers=auth_headers,
    )

    assert res.status_code == 200
    assert res.headers["content-type"] == "application/zip"
    assert "attachment" in res.headers["content-disposition"]
    with zipfile.ZipFile(BytesIO(res.content)) as archive:
        names = set(archive.namelist())
        assert "data.yaml" in names
        assert f"labels/train/{image_id}.txt" in names
        assert f"images/train/{image_id}.jpg" in names
        assert archive.read(f"images/train/{image_id}.jpg") == b"image-bytes"
        assert (
            archive.read(f"labels/train/{image_id}.txt").decode("utf-8").strip()
            == "0 0.09375 0.09375 0.15625 0.104167"
        )


def test_download_voc_archive_uses_matching_image_name(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    dataset_id, image_id = _create_export_dataset(client, auth_headers)

    res = client.get(
        f"/api/datasets/{dataset_id}/export?format=voc&download=true",
        headers=auth_headers,
    )

    assert res.status_code == 200
    with zipfile.ZipFile(BytesIO(res.content)) as archive:
        assert f"JPEGImages/{image_id}.jpg" in archive.namelist()
        xml = ElementTree.fromstring(archive.read(f"Annotations/{image_id}.xml"))
        assert xml.findtext("filename") == f"{image_id}.jpg"


def test_dataset_isolation(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test that datasets from different users are isolated."""
    # Create dataset with first user
    create_res1 = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "User1 Dataset"},
    )
    dataset_id1 = create_res1.json()["data"]["id"]

    # Create second user
    client.post(
        "/api/auth/register",
        json={"username": "bob2", "password": "password1", "display_name": "Bob 2"},
    )
    login_res2 = client.post(
        "/api/auth/login",
        data={"username": "bob2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res2.json()['data']['access_token']}"
    }

    # Second user creates their own dataset
    create_res2 = client.post(
        "/api/datasets/",
        headers=other_headers,
        json={"name": "User2 Dataset"},
    )
    dataset_id2 = create_res2.json()["data"]["id"]

    # First user should only see their dataset
    list_res1 = client.get("/api/datasets/", headers=auth_headers)
    datasets1 = [d["id"] for d in list_res1.json()["data"]]
    assert dataset_id1 in datasets1
    assert dataset_id2 not in datasets1

    # Second user should only see their dataset
    list_res2 = client.get("/api/datasets/", headers=other_headers)
    datasets2 = [d["id"] for d in list_res2.json()["data"]]
    assert dataset_id2 in datasets2
    assert dataset_id1 not in datasets2


def test_delete_dataset_removes_images_files_and_resource_records(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Delete Me"},
    )
    dataset_id = create_res.json()["data"]["id"]
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("sample.jpg", BytesIO(b"image bytes"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    files_res = client.get(
        f"/api/resource-files?resource_type=dataset_image&resource_id={image_id}",
        headers=auth_headers,
    )
    files = files_res.json()["data"]
    assert len(files) == 1
    storage_key = files[0]["storage_key"]
    assert (Path(os.environ["DATA_DIR"]) / storage_key).exists()

    deleted = client.delete(f"/api/datasets/{dataset_id}", headers=auth_headers)
    assert deleted.status_code == 200
    assert deleted.json()["data"]["images_deleted"] == 1
    assert deleted.json()["data"]["files_deleted"] == 1
    assert not (Path(os.environ["DATA_DIR"]) / storage_key).exists()

    files_after = client.get(
        f"/api/resource-files?resource_type=dataset_image&resource_id={image_id}",
        headers=auth_headers,
    )
    assert files_after.json()["data"] == []
    assert (
        client.get(f"/api/datasets/{dataset_id}", headers=auth_headers).status_code
        == 404
    )


def test_delete_image_removes_task_file_and_resource_record(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Image Delete"},
    )
    dataset_id = create_res.json()["data"]["id"]
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("single.jpg", BytesIO(b"image bytes"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    files_res = client.get(
        f"/api/resource-files?resource_type=dataset_image&resource_id={image_id}",
        headers=auth_headers,
    )
    files = files_res.json()["data"]
    assert len(files) == 1
    storage_key = files[0]["storage_key"]
    assert (Path(os.environ["DATA_DIR"]) / storage_key).exists()

    deleted = client.delete(
        f"/api/datasets/{dataset_id}/images/{image_id}",
        headers=auth_headers,
    )
    assert deleted.status_code == 200
    assert deleted.json()["data"]["files_deleted"] == 1
    assert not (Path(os.environ["DATA_DIR"]) / storage_key).exists()

    images = client.get(f"/api/datasets/{dataset_id}/images", headers=auth_headers)
    assert images.json()["data"] == []
    tasks = client.get(f"/api/datasets/{dataset_id}/tasks", headers=auth_headers)
    assert tasks.json()["data"] == []
    files_after = client.get(
        f"/api/resource-files?resource_type=dataset_image&resource_id={image_id}",
        headers=auth_headers,
    )
    assert files_after.json()["data"] == []


def test_other_user_cannot_delete_dataset_image(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Private Images"},
    )
    dataset_id = create_res.json()["data"]["id"]
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("owned.jpg", BytesIO(b"image bytes"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    client.post(
        "/api/auth/register",
        json={
            "username": "image_mallory2",
            "password": "password1",
            "display_name": "Mallory",
        },
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "image_mallory2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    denied = client.delete(
        f"/api/datasets/{dataset_id}/images/{image_id}",
        headers=other_headers,
    )
    assert denied.status_code == 403


def test_other_user_cannot_delete_dataset(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Private Dataset"},
    )
    dataset_id = create_res.json()["data"]["id"]

    client.post(
        "/api/auth/register",
        json={"username": "mallory2", "password": "password1", "display_name": "M"},
    )
    login_res = client.post(
        "/api/auth/login",
        data={"username": "mallory2", "password": "password1"},
    )
    other_headers = {
        "Authorization": f"Bearer {login_res.json()['data']['access_token']}"
    }

    res = client.delete(f"/api/datasets/{dataset_id}", headers=other_headers)
    assert res.status_code == 403
