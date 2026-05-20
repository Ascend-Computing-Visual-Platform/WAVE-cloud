from __future__ import annotations

from io import BytesIO

from fastapi.testclient import TestClient


def test_unauthorized_access_returns_401(client: TestClient) -> None:
    """Test that accessing protected endpoints without auth returns 401."""
    res = client.get("/api/datasets/")
    assert res.status_code == 401


def test_invalid_token_returns_401(client: TestClient) -> None:
    """Test that invalid token returns 401."""
    res = client.get(
        "/api/datasets/",
        headers={"Authorization": "Bearer invalid-token"},
    )
    assert res.status_code == 401


def test_malformed_auth_header_returns_401(client: TestClient) -> None:
    """Test that malformed auth header returns 401."""
    res = client.get(
        "/api/datasets/",
        headers={"Authorization": "NotBearer token"},
    )
    assert res.status_code == 401


def test_missing_auth_header_returns_401(client: TestClient) -> None:
    """Test that missing auth header returns 401."""
    res = client.get("/api/datasets/")
    assert res.status_code == 401


def test_patch_task_with_no_status(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test patching task with no status still works."""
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

    # Patch with empty body
    res = client.patch(
        f"/api/datasets/{dataset_id}/tasks/{task_id}",
        headers=auth_headers,
        json={},
    )
    assert res.status_code == 200


def test_dataset_image_filename_with_special_chars(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test uploading image with special characters in filename."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image with special chars
    res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("image-with-@#$.jpg", BytesIO(b"data"), "image/jpeg")},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_create_dataset_with_complex_label_config(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test creating dataset with complex label configuration."""
    config = {
        "labels": ["cat", "dog", "bird"],
        "colors": {"cat": "#FF0000", "dog": "#00FF00"},
        "metadata": {"version": 1, "description": "Pet classification"},
    }

    res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Complex Config", "label_config": config},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["id"]


def test_save_annotations_creates_task_if_not_exists(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test that save_annotations creates task if it doesn't exist."""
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

    # Save annotations (task should be auto-created)
    res = client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={"image_id": image_id, "width": 640, "height": 480, "boxes": []},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_large_annotation_box_values(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test saving annotations with large coordinate values."""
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

    # Save annotations with large values
    boxes = [
        {"x": 999999, "y": 999999, "width": 10000, "height": 10000},
    ]
    res = client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={
            "image_id": image_id,
            "width": 1000000,
            "height": 1000000,
            "boxes": boxes,
        },
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_empty_annotation_boxes(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test saving annotations with empty boxes list."""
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

    # Save annotations with no boxes
    res = client.post(
        f"/api/datasets/{dataset_id}/annotations",
        headers=auth_headers,
        json={"image_id": image_id, "width": 640, "height": 480, "boxes": []},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True
