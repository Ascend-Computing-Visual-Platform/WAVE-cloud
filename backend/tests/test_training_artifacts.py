from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.services.training_artifacts import sync_local_training_output


def test_local_training_output_registers_deployable_model_and_results(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    job = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "artifact sync", "status": "succeeded"},
    ).json()["data"]
    output = Path(get_settings().data_dir) / "trainings" / job["id"]
    (output / "dataset" / "images").mkdir(parents=True)
    (output / "dataset" / "images" / "source.jpg").write_bytes(b"source")
    output.mkdir(parents=True, exist_ok=True)
    (output / "best.onnx").write_bytes(b"onnx")
    (output / "results.csv").write_text("epoch,loss\n1,0.2\n", encoding="utf-8")

    synced = sync_local_training_output(
        job["id"],
        output,
        summary={
            "status": "succeeded",
            "test_results": {"precision": 0.8, "recall": 0.7, "mAP50": 0.75},
        },
    )

    assert synced["output_model_id"]
    assert {item["name"] for item in synced["artifacts"]} == {
        "best.onnx",
        "results.csv",
    }
    result = client.get(
        f"/api/jobs/{job['id']}/result",
        headers=auth_headers,
    ).json()["data"]
    assert result["output_model"]["id"] == synced["output_model_id"]
    assert result["test_results"]["mAP50"] == 0.75
    assert result["deployment_ready"] is True
    assert result["deployment_blocker"] is None


def test_local_training_without_onnx_reports_deployment_blocker(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    job = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "checkpoint only", "status": "succeeded"},
    ).json()["data"]
    output = Path(get_settings().data_dir) / "trainings" / job["id"]
    output.mkdir(parents=True, exist_ok=True)
    (output / "best.pt").write_bytes(b"checkpoint")

    synced = sync_local_training_output(job["id"], output)
    result = client.get(
        f"/api/jobs/{job['id']}/result",
        headers=auth_headers,
    ).json()["data"]

    assert synced["deployment_ready"] is False
    assert result["deployment_ready"] is False
    assert "ONNX" in result["deployment_blocker"]
