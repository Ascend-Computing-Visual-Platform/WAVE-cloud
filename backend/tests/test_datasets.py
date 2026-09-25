from __future__ import annotations

import base64
import io
import os
import zipfile
from io import BytesIO
from pathlib import Path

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

    # Save an annotation with no shapes: the image is not annotated, so the
    # export must skip it instead of failing.
    client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={"image_id": image_id, "width": 640, "height": 480, "boxes": []},
    )

    # Export still succeeds, with nothing to export
    res = client.get(f"/api/datasets/{dataset_id}/export", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["format"] == "json"
    assert body["data"]["file_count"] == 0
    assert body["data"]["images"] == []


def test_export_annotations_json_skips_unannotated(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Only images with shapes are exported; unannotated ones are ignored."""
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    annotated_id = None
    for name, boxes in (
        ("annotated.jpg", [{"x": 10, "y": 20, "width": 100, "height": 50}]),
        ("plain.jpg", []),
    ):
        upload_res = client.post(
            f"/api/datasets/{dataset_id}/images",
            headers=auth_headers,
            files={"file": (name, BytesIO(b"data"), "image/jpeg")},
        )
        image_id = upload_res.json()["data"]["image_id"]
        if boxes:
            annotated_id = image_id
        client.post(
            f"/api/datasets/{dataset_id}/annotations",
            headers=auth_headers,
            json={"image_id": image_id, "width": 640, "height": 480, "boxes": boxes},
        )

    res = client.get(f"/api/datasets/{dataset_id}/export", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["format"] == "json"
    assert body["data"]["file_count"] == 1
    assert len(body["data"]["images"]) == 1
    exported = body["data"]["images"][0]
    assert exported["image_id"] == annotated_id
    assert exported["filename"] == "annotated.jpg"
    assert len(exported["annotations"]) == 1


def test_export_annotations_coco(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test exporting annotations in COCO format."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Export COCO
    res = client.get(
        f"/api/datasets/{dataset_id}/export?format=coco", headers=auth_headers
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    data = body["data"]
    # 真实 COCO 结构
    assert data["images"] == []
    assert data["annotations"] == []
    assert data["categories"] == []
    assert "info" in data
    assert "licenses" in data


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


def test_export_manual_polygon_annotations(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """标注板手动画的多边形（百分比坐标）必须能被 JSON/XML 导出。

    回归：前端标注板保存只写浏览器内存 store，导出（只读 AnnotationTask）是空的。
    前端现在把手动多边形 POST 到这里，本测试锁定该 payload 形状（百分比 points、
    polygonlabels）确实能导出成像素多边形与对应标签。
    """
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Manual"},
    )
    dataset_id = create_res.json()["data"]["id"]
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("manual.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    res = client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={
            "image_id": image_id,
            "width": 640,
            "height": 480,
            "boxes": [],
            "polygons": [
                {
                    "id": "poly-1",
                    "polygonlabels": ["cat"],
                    "closed": True,
                    "points": [[10, 20], [30, 20], [30, 40]],
                }
            ],
        },
    )
    assert res.status_code == 200, res.text

    # JSON 导出：百分比坐标还原成像素多边形
    data = client.get(f"/api/datasets/{dataset_id}/export", headers=auth_headers).json()[
        "data"
    ]
    assert data["file_count"] == 1
    image = data["images"][0]
    assert image["image_id"] == image_id
    assert image["width"] == 640
    assert image["height"] == 480
    shape = image["annotations"][0]
    assert shape["type"] == "polygon"
    assert shape["label"] == "cat"
    assert shape["points"] == [[64, 96], [192, 96], [192, 192]]

    # XML 导出（VOC zip）同样带上该标注
    xdata = client.get(
        f"/api/datasets/{dataset_id}/export?format=xml", headers=auth_headers
    ).json()["data"]
    assert xdata["file_count"] == 1
    with zipfile.ZipFile(io.BytesIO(base64.b64decode(xdata["content_base64"]))) as zf:
        xml = zf.read("manual.xml").decode()
    assert "<name>cat</name>" in xml
