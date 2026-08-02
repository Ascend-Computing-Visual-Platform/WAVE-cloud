from __future__ import annotations

from io import BytesIO

import httpx
from fastapi.testclient import TestClient

from app.auth_utils import create_media_token


def test_dataset_image_missing_token(client: TestClient) -> None:
    """Test dataset image endpoint without token."""
    res = client.get("/api/media/dataset-image")
    assert res.status_code == 422  # missing required query param


def test_dataset_image_invalid_token(client: TestClient) -> None:
    """Test dataset image endpoint with invalid token."""
    res = client.get("/api/media/dataset-image?tk=invalid-token")
    assert res.status_code == 401


def test_model_file_missing_token(client: TestClient) -> None:
    """Test model file endpoint without token."""
    res = client.get("/api/media/model-file")
    assert res.status_code == 422  # missing required query param


def test_model_file_invalid_token(client: TestClient) -> None:
    """Test model file endpoint with invalid token."""
    res = client.get("/api/media/model-file?tk=invalid-token")
    assert res.status_code == 401


def test_dataset_image_with_valid_token(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    """Test accessing dataset image with valid token."""
    # Create dataset and upload image
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    image_data = b"fake image data for testing"
    upload_res = client.post(
        f"/api/datasets/{dataset_id}/images",
        headers=auth_headers,
        files={"file": ("test.jpg", BytesIO(image_data), "image/jpeg")},
    )
    image_id = upload_res.json()["data"]["image_id"]

    # Presign URL
    presign_res = client.get(
        f"/api/datasets/{dataset_id}/images/{image_id}/presign",
        headers=auth_headers,
    )
    url = presign_res.json()["data"]["url"]

    # Access image if it's a local URL (starts with /api/media)
    if "/api/media/dataset-image?tk=" in url:
        token = url.split("tk=")[1]
        res = client.get(f"/api/media/dataset-image?tk={token}")
        assert res.status_code == 200


def test_dataset_image_proxies_cloud_object(
    client: TestClient,
    monkeypatch,
) -> None:
    token = create_media_token("datasets/cloud-image.jpg", 3600)
    request = httpx.Request("GET", "https://obs.example/cloud-image.jpg")
    upstream = httpx.Response(
        200,
        content=b"cloud-image",
        headers={"content-type": "image/jpeg"},
        request=request,
    )
    monkeypatch.setattr(
        "app.routers.media.obs_service.presign_get_url",
        lambda *_args, **_kwargs: str(request.url),
    )
    monkeypatch.setattr(
        "app.routers.media.httpx.get",
        lambda *_args, **_kwargs: upstream,
    )

    response = client.get(f"/api/media/dataset-image?tk={token}")

    assert response.status_code == 200
    assert response.content == b"cloud-image"
    assert response.headers["content-type"].startswith("image/jpeg")
