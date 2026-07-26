from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import DeploymentApiKey, DeploymentService
from app.services.model_deployment import InferenceResult


def _upload_onnx(client: TestClient, auth_headers: dict[str, str]) -> str:
    response = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("detector.onnx", b"test-onnx", "application/octet-stream")},
    )
    assert response.status_code == 200
    return response.json()["data"]["id"]


def test_deployment_lifecycle_api_key_and_persistence(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch,
) -> None:
    model_id = _upload_onnx(client, auth_headers)
    created = client.post(
        "/api/deploy/services",
        headers=auth_headers,
        json={
            "model_id": model_id,
            "name": "Detector API",
            "confidence_threshold": 0.3,
        },
    )
    assert created.status_code == 200
    payload = created.json()["data"]
    service_id = payload["id"]
    api_key = payload["api_key"]
    assert api_key.startswith("wave_sk_")
    assert payload["status"] == "running"
    assert payload["endpoint_path"] == f"/api/deploy/inference/{service_id}"

    persisted = db.get(DeploymentService, service_id)
    assert persisted is not None
    stored_key = db.execute(
        select(DeploymentApiKey).where(DeploymentApiKey.service_id == service_id)
    ).scalar_one()
    assert stored_key.key_hash != api_key
    assert api_key not in stored_key.key_hash

    listed = client.get("/api/deploy/services", headers=auth_headers).json()["data"]
    assert listed[0]["id"] == service_id
    assert "api_key" not in listed[0]

    def fake_inference(*_args, **_kwargs) -> InferenceResult:
        return InferenceResult(
            predictions=[
                {
                    "class_id": 0,
                    "class_name": "square",
                    "confidence": 0.91,
                    "bbox": {"x": 2, "y": 3, "width": 10, "height": 12},
                }
            ],
            image={"width": 32, "height": 24},
            runtime="onnxruntime-cpu",
            latency_ms=1.2,
            output_shape=[1, 1, 6],
        )

    monkeypatch.setattr("app.routers.deploy.execute_inference", fake_inference)
    unauthorized = client.post(
        f"/api/deploy/inference/{service_id}",
        files={"file": ("photo.png", b"image", "image/png")},
    )
    assert unauthorized.status_code == 401

    inference = client.post(
        f"/api/deploy/inference/{service_id}",
        headers={"X-API-Key": api_key},
        files={"file": ("photo.png", b"image", "image/png")},
    )
    assert inference.status_code == 200
    assert inference.json()["data"]["predictions"][0]["class_name"] == "square"

    stopped = client.post(
        f"/api/deploy/services/{service_id}/stop", headers=auth_headers
    )
    assert stopped.json()["data"]["status"] == "stopped"
    stopped_call = client.post(
        f"/api/deploy/inference/{service_id}",
        headers={"X-API-Key": api_key},
        files={"file": ("photo.png", b"image", "image/png")},
    )
    assert stopped_call.status_code == 409

    restarted = client.post(
        f"/api/deploy/services/{service_id}/restart", headers=auth_headers
    )
    assert restarted.json()["data"]["status"] == "running"

    rotated = client.post(
        f"/api/deploy/services/{service_id}/rotate-key", headers=auth_headers
    )
    assert rotated.status_code == 200
    new_key = rotated.json()["data"]["api_key"]
    assert new_key != api_key
    old_key_call = client.post(
        f"/api/deploy/inference/{service_id}",
        headers={"X-API-Key": api_key},
        files={"file": ("photo.png", b"image", "image/png")},
    )
    assert old_key_call.status_code == 401

    blocked_delete = client.delete(f"/api/models/{model_id}", headers=auth_headers)
    assert blocked_delete.status_code == 409
    deleted = client.delete(f"/api/deploy/services/{service_id}", headers=auth_headers)
    assert deleted.status_code == 200
    db.expire_all()
    assert db.get(DeploymentService, service_id) is None
    assert (
        client.delete(f"/api/models/{model_id}", headers=auth_headers).status_code
        == 200
    )


def test_non_onnx_model_cannot_be_published(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    uploaded = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("weights.pt", b"weights", "application/octet-stream")},
    ).json()["data"]
    response = client.post(
        "/api/deploy/services",
        headers=auth_headers,
        json={"model_id": uploaded["id"], "name": "Unsupported"},
    )
    assert response.status_code == 422
