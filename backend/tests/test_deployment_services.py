from __future__ import annotations

import onnx
from fastapi.testclient import TestClient
from onnx import TensorProto, helper
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import DeploymentApiKey, DeploymentService
from app.services.model_deployment import InferenceResult


def _tiny_onnx_bytes() -> bytes:
    input_info = helper.make_tensor_value_info(
        "images", TensorProto.FLOAT, [1, 3, 8, 8]
    )
    output_info = helper.make_tensor_value_info(
        "output", TensorProto.FLOAT, [1, 3, 8, 8]
    )
    graph = helper.make_graph(
        [helper.make_node("Identity", ["images"], ["output"])],
        "deployment-api-test-model",
        [input_info],
        [output_info],
    )
    model = helper.make_model(
        graph,
        producer_name="wave-deployment-tests",
        opset_imports=[helper.make_opsetid("", 13)],
    )
    model.ir_version = 10
    onnx.checker.check_model(model)
    return model.SerializeToString()


def _upload_onnx(
    client: TestClient,
    auth_headers: dict[str, str],
    *,
    content: bytes | None = None,
) -> str:
    response = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={
            "file": (
                "detector.onnx",
                content if content is not None else _tiny_onnx_bytes(),
                "application/octet-stream",
            )
        },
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
    detail = client.get(f"/api/deploy/services/{service_id}", headers=auth_headers)
    assert detail.status_code == 200
    assert detail.json()["data"]["model_filename"] == "detector.onnx"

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
    generic = client.post(
        "/api/deploy/inference",
        headers=auth_headers,
        params={"model_id": model_id, "confidence_threshold": 0.4},
        files={"file": ("photo.png", b"image", "image/png")},
    )
    assert generic.status_code == 200
    generic_data = generic.json()["data"]
    assert generic_data["runtime"] == "onnxruntime-cpu"
    assert generic_data["request_id"]
    assert generic_data["model_version"]
    assert generic_data["task_type"] == "object_detection"
    assert generic_data["server_total_latency_ms"] >= 0

    dataset = client.post(
        "/api/datasets",
        headers=auth_headers,
        json={"name": "Inference images"},
    ).json()["data"]
    uploaded_image = client.post(
        f"/api/datasets/{dataset['id']}/images",
        headers=auth_headers,
        files={"file": ("project-photo.png", b"project-image", "image/png")},
    )
    assert uploaded_image.status_code == 200
    image_id = uploaded_image.json()["data"]["image_id"]
    generic_by_image_id = client.post(
        "/api/deploy/inference",
        headers=auth_headers,
        params={
            "model_id": model_id,
            "image_id": image_id,
            "confidence_threshold": 0.4,
        },
    )
    assert generic_by_image_id.status_code == 200
    assert generic_by_image_id.json()["data"]["runtime"] == "onnxruntime-cpu"

    jwt_test = client.post(
        f"/api/deploy/services/{service_id}/test-inference",
        headers=auth_headers,
        files={"file": ("photo.png", b"image", "image/png")},
    )
    assert jwt_test.status_code == 200
    assert jwt_test.json()["data"]["service_id"] == service_id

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

    started = client.post(
        f"/api/deploy/services/{service_id}/start", headers=auth_headers
    )
    assert started.json()["data"]["status"] == "running"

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


def test_invalid_onnx_file_cannot_be_published(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    model_id = _upload_onnx(
        client,
        auth_headers,
        content=b"not-an-onnx-model",
    )
    response = client.post(
        "/api/deploy/services",
        headers=auth_headers,
        json={"model_id": model_id, "name": "Invalid ONNX"},
    )
    assert response.status_code == 422
    assert "ONNX 模型不可用" in response.text


def test_inference_upload_size_is_bounded_before_runtime(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    model_id = _upload_onnx(client, auth_headers)
    monkeypatch.setattr("app.routers.deploy.MAX_IMAGE_BYTES", 4)
    response = client.post(
        "/api/deploy/inference",
        headers=auth_headers,
        params={"model_id": model_id},
        files={"file": ("oversized.png", b"12345", "image/png")},
    )
    assert response.status_code == 413


def test_inference_upload_rejects_empty_and_unsupported_files(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    model_id = _upload_onnx(client, auth_headers)
    empty = client.post(
        "/api/deploy/inference",
        headers=auth_headers,
        params={"model_id": model_id},
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert empty.status_code == 422
    unsupported = client.post(
        "/api/deploy/inference",
        headers=auth_headers,
        params={"model_id": model_id},
        files={"file": ("notes.txt", b"not-an-image", "text/plain")},
    )
    assert unsupported.status_code == 415
