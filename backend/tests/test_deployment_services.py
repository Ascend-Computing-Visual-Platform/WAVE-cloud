from __future__ import annotations

import io

import onnx
from fastapi.testclient import TestClient
from onnx import TensorProto, helper
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import DeploymentApiKey, DeploymentService
from app.services.model_deployment import InferenceResult, clear_model_cache


def _upload_onnx(client: TestClient, auth_headers: dict[str, str]) -> str:
    response = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("detector.onnx", b"test-onnx", "application/octet-stream")},
    )
    assert response.status_code == 200
    return response.json()["data"]["id"]


def _brightness_model_bytes() -> bytes:
    input_info = helper.make_tensor_value_info(
        "images", TensorProto.FLOAT, [1, 3, 8, 8]
    )
    output_info = helper.make_tensor_value_info("scores", TensorProto.FLOAT, [1, 2])
    shape = helper.make_tensor("shape", TensorProto.INT64, [2], [1, 1])
    one = helper.make_tensor("one", TensorProto.FLOAT, [1, 1], [1.0])
    graph = helper.make_graph(
        [
            helper.make_node(
                "ReduceMean", ["images"], ["mean_raw"], axes=[1, 2, 3], keepdims=1
            ),
            helper.make_node("Reshape", ["mean_raw", "shape"], ["mean"]),
            helper.make_node("Sub", ["one", "mean"], ["dark"]),
            helper.make_node("Concat", ["mean", "dark"], ["scores"], axis=1),
        ],
        "brightness-classifier",
        [input_info],
        [output_info],
        [shape, one],
    )
    model = helper.make_model(
        graph,
        producer_name="wave-tests",
        opset_imports=[helper.make_opsetid("", 13)],
    )
    model.ir_version = 10
    metadata = model.metadata_props.add()
    metadata.key = "names"
    metadata.value = '{"0": "bright", "1": "dark"}'
    onnx.checker.check_model(model)
    return model.SerializeToString()


def _png(color: tuple[int, int, int]) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (12, 10), color).save(buffer, format="PNG")
    return buffer.getvalue()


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


def test_real_model_service_health_fifty_calls_and_cache_recovery(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    uploaded = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={
            "file": (
                "brightness.onnx",
                _brightness_model_bytes(),
                "application/octet-stream",
            )
        },
    )
    assert uploaded.status_code == 200
    model_id = uploaded.json()["data"]["id"]

    created = client.post(
        "/api/deploy/services",
        headers=auth_headers,
        json={
            "model_id": model_id,
            "name": "Brightness Runtime",
            "confidence_threshold": 0.25,
        },
    )
    assert created.status_code == 200
    service = created.json()["data"]
    service_id = service["id"]
    api_key = service["api_key"]

    health = client.get(
        f"/api/deploy/inference/{service_id}/health",
        headers={"X-API-Key": api_key},
    )
    assert health.status_code == 200
    health_data = health.json()["data"]
    assert health_data["ready"] is True
    assert health_data["runtime"] == "onnxruntime-cpu"
    assert health_data["input_shape"] == [1, 3, 8, 8]

    for _ in range(50):
        response = client.post(
            f"/api/deploy/inference/{service_id}",
            headers={"X-API-Key": api_key},
            files={"file": ("bright.png", _png((255, 255, 255)), "image/png")},
        )
        assert response.status_code == 200
        prediction = response.json()["data"]["predictions"][0]
        assert prediction["class_name"] == "bright"
        assert prediction["confidence"] > 0.9

    clear_model_cache(model_id)
    recovered = client.post(
        f"/api/deploy/inference/{service_id}",
        headers={"X-API-Key": api_key},
        files={"file": ("dark.png", _png((0, 0, 0)), "image/png")},
    )
    assert recovered.status_code == 200
    assert recovered.json()["data"]["predictions"][0]["class_name"] == "dark"

    stopped = client.post(
        f"/api/deploy/services/{service_id}/stop", headers=auth_headers
    )
    assert stopped.status_code == 200
    stopped_health = client.get(
        f"/api/deploy/services/{service_id}/health",
        headers=auth_headers,
    )
    assert stopped_health.status_code == 200
    assert stopped_health.json()["data"]["ready"] is False
