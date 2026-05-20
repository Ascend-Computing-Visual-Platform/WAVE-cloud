from __future__ import annotations

from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient


def test_presign_image_with_obs_disabled(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test presigning image when OBS is not configured returns media token URL."""
    # Create dataset
    create_res = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={"name": "Test"},
    )
    dataset_id = create_res.json()["data"]["id"]

    # Upload image
    from io import BytesIO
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
    # Should use media token since OBS is not configured
    assert "/api/media/dataset-image?tk=" in body["data"]["url"]


def test_presign_download_with_obs_disabled(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test presigning model download when OBS not configured."""
    from io import BytesIO
    
    # Upload model
    model_data = b"fake model"
    upload_res = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("model.pt", BytesIO(model_data), "application/octet-stream")},
    )
    model_id = upload_res.json()["data"]["id"]

    # Presign download
    res = client.get(
        f"/api/models/{model_id}/presign-download",
        headers=auth_headers,
    )
    assert res.status_code == 200
    body = res.json()
    # Should use media token since OBS is not configured
    assert "/api/media/model-file?tk=" in body["data"]["url"]
