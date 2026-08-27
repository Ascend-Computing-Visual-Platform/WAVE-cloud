from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient


def test_task_templates_include_four_tasks_and_initial_models(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.get("/api/task-templates", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert {item["task_type"] for item in data} == {
        "classify",
        "detect",
        "track",
        "segment",
    }
    models = {
        model["label"] for template in data for model in template["recommended_models"]
    }
    assert {
        "AlexNet",
        "ResNet50",
        "YOLOv5",
        "YOLOv8",
        "YOLOv11",
        "YOLOv26",
        "SiamFC++",
        "ByteTrack",
        "UNET",
        "UNET++",
    }.issubset(models)
    segment = next(item for item in data if item["task_type"] == "segment")
    assert "mask-pairs" in segment["dataset_formats"]


def test_validate_yolo_dataset_structure(
    client: TestClient, auth_headers: dict[str, str], tmp_path: Path
) -> None:
    (tmp_path / "images" / "train").mkdir(parents=True)
    (tmp_path / "labels" / "train").mkdir(parents=True)
    (tmp_path / "images" / "val").mkdir(parents=True)
    (tmp_path / "labels" / "val").mkdir(parents=True)
    (tmp_path / "images" / "train" / "a.jpg").write_bytes(b"fake")
    (tmp_path / "labels" / "train" / "a.txt").write_text("0 0.5 0.5 0.1 0.1")
    (tmp_path / "images" / "val" / "b.jpg").write_bytes(b"fake")
    (tmp_path / "labels" / "val" / "b.txt").write_text("0 0.5 0.5 0.1 0.1")
    (tmp_path / "data.yaml").write_text(
        "path: .\ntrain: images/train\nval: images/val\nnames: [drone]\n",
        encoding="utf-8",
    )

    res = client.post(
        "/api/task-specs/validate-yolo",
        headers=auth_headers,
        json={"local_path": str(tmp_path)},
    )
    assert res.status_code == 200
    body = res.json()["data"]
    assert body["valid"] is True
    assert body["data_yaml_found"] is True
    assert {split["name"] for split in body["splits"]} >= {"train", "val"}


def test_validate_imagefolder_dataset_structure(
    client: TestClient, auth_headers: dict[str, str], tmp_path: Path
) -> None:
    for split in ("train", "val"):
        for class_name in ("center", "random"):
            class_dir = tmp_path / split / class_name
            class_dir.mkdir(parents=True)
            (class_dir / f"{split}.jpg").write_bytes(b"fake")

    response = client.post(
        "/api/task-specs/validate-dataset",
        headers=auth_headers,
        json={
            "task_type": "classify",
            "format": "imagefolder",
            "local_path": str(tmp_path),
        },
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["valid"] is True
    assert data["image_count"] == 4
    assert data["classes"] == ["center", "random"]


def test_pipeline_preview_and_dry_run(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    spec = _detect_spec()

    preview = client.post(
        "/api/pipelines/preview",
        headers=auth_headers,
        json=spec,
    )
    assert preview.status_code == 200
    steps = [step["type"] for step in preview.json()["data"]["steps"]]
    assert steps == [
        "dataset_check",
        "dataset_convert",
        "train",
        "evaluate",
        "distill",
        "prune",
        "quantize",
        "export",
        "benchmark",
        "deploy_validate",
    ]

    dry_run = client.post(
        "/api/pipelines/dry-run",
        headers=auth_headers,
        json=spec,
    )
    assert dry_run.status_code == 200
    command = dry_run.json()["data"]["command"]
    commands = dry_run.json()["data"]["commands"]
    assert "scripts/run-local-gpu-train.ps1" in command
    assert "-Model yolo26n.pt" in command
    assert any("docker run" in item for item in commands)
    assert any("--model yolo26" in item for item in commands)
    assert any("--output /workspace/artifacts" in item for item in commands)
    assert "E:\\test_drone_data" in command


def test_local_gpu_agent_dry_run_honors_market_checkpoint(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    spec = _detect_spec()
    spec["compute"]["provider"] = "local_gpu_agent"
    spec["model"]["checkpoint"] = "yolo26s.pt"

    response = client.post(
        "/api/pipelines/dry-run",
        headers=auth_headers,
        json=spec,
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["provider"] == "local_gpu_agent"
    assert "--model yolo26s.pt" in data["command"]
    assert "<agent-materialized-dataset>" in data["command"]


def test_task_spec_rejects_untrusted_checkpoint_location(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    spec = _detect_spec()
    spec["model"]["checkpoint"] = "https://attacker.invalid/model.pt"
    response = client.post(
        "/api/task-specs/validate",
        headers=auth_headers,
        json=spec,
    )
    assert response.status_code == 422


def test_pipeline_job_creation_persists_train_studio_config(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    spec = _detect_spec()

    res = client.post(
        "/api/pipelines/jobs",
        headers=auth_headers,
        json=spec,
    )
    assert res.status_code == 200
    data = res.json()["data"]
    job = data["job"]
    assert job["status"] == "queued"
    assert job["mode"] == "local"
    assert job["hyperparams"]["task_spec"]["execution_mode"] == "local"
    assert job["name"].startswith("yolo26 detect training")
    assert data["pipeline"]["provider"] == "local_docker"
    assert data["dry_run"]["provider"] == "local_docker"
    assert data["warnings"]
    assert job["hyperparams"]["source"] == "train_studio"
    assert job["hyperparams"]["task_spec"]["model"]["name"] == "yolo26"
    assert job["hyperparams"]["dry_run"]["commands"]


def test_pipeline_job_creation_is_idempotent_for_mobile_retry(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    spec = _detect_spec()
    headers = {**auth_headers, "Idempotency-Key": "harmony-training-retry-001"}

    first = client.post("/api/pipelines/jobs", headers=headers, json=spec)
    replay = client.post("/api/pipelines/jobs", headers=headers, json=spec)

    assert first.status_code == 200
    assert replay.status_code == 200
    first_data = first.json()["data"]
    replay_data = replay.json()["data"]
    assert first_data["idempotent_replay"] is False
    assert replay_data["idempotent_replay"] is True
    assert replay_data["job"]["id"] == first_data["job"]["id"]


def test_pipeline_job_idempotency_key_rejects_parameter_change(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    headers = {**auth_headers, "Idempotency-Key": "harmony-training-conflict-001"}
    spec = _detect_spec()
    first = client.post("/api/pipelines/jobs", headers=headers, json=spec)
    assert first.status_code == 200

    changed = _detect_spec()
    changed["train"]["epochs"] = 99
    conflict = client.post("/api/pipelines/jobs", headers=headers, json=changed)

    assert conflict.status_code == 409
    assert "不同训练参数" in conflict.json()["detail"]


def test_pipeline_job_rejects_unsafe_idempotency_key(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    response = client.post(
        "/api/pipelines/jobs",
        headers={**auth_headers, "Idempotency-Key": "short"},
        json=_detect_spec(),
    )
    assert response.status_code == 422


def test_pipeline_job_links_project_dataset_and_version(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    workspace = client.get("/api/workspaces/", headers=auth_headers).json()["data"][0]
    project = client.post(
        f"/api/workspaces/{workspace['slug']}/projects",
        headers=auth_headers,
        json={"name": "Linked Training Project", "visibility": "private"},
    ).json()["data"]
    dataset = client.post(
        "/api/datasets/",
        headers=auth_headers,
        json={
            "name": "Linked Dataset",
            "wave_project_id": int(project["id"]),
        },
    ).json()["data"]
    version = client.post(
        f"/api/workspaces/{workspace['slug']}/projects/{project['slug']}/versions",
        headers=auth_headers,
        json={
            "name": "v1",
            "image_ids": ["image-a", "image-b"],
            "train_ratio": 0.5,
            "valid_ratio": 0.5,
        },
    ).json()["data"]
    spec = _detect_spec()
    spec["dataset"].update(
        {
            "id": dataset["id"],
            "version_id": version["id"],
            "local_path": None,
        }
    )

    response = client.post(
        "/api/pipelines/jobs",
        headers=auth_headers,
        json=spec,
    )
    assert response.status_code == 200
    job = response.json()["data"]["job"]
    assert job["wave_project_id"] == int(project["id"])
    assert job["wave_version_id"] == version["id"]


def test_cloud_pipeline_job_does_not_submit_remote_job(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    from app.routers import pipelines

    spec = _detect_spec()
    spec["execution_mode"] = "cloud"
    spec["compute"]["provider"] = "huawei_modelarts"

    def fail_if_submitted(*args, **kwargs):
        raise AssertionError("pipeline job creation must not submit a cloud job")

    monkeypatch.setattr(pipelines, "submit_job", fail_if_submitted, raising=False)
    res = client.post("/api/pipelines/jobs", headers=auth_headers, json=spec)

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["job"]["mode"] == "cloud"
    assert data["job"]["status"] == "queued"
    assert data["remote_job_id"] is None
    assert data["job"]["remote_job_id"] is None
    assert any("ComputeSession" in warning for warning in data["warnings"])


def test_task_spec_infers_execution_mode_for_legacy_requests(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    local = client.post(
        "/api/task-specs/validate",
        headers=auth_headers,
        json=_detect_spec(),
    )
    cloud_spec = _detect_spec()
    cloud_spec["compute"]["provider"] = "huawei_modelarts"
    cloud = client.post(
        "/api/task-specs/validate",
        headers=auth_headers,
        json=cloud_spec,
    )

    assert local.status_code == 200
    assert local.json()["data"]["task_spec"]["execution_mode"] == "local"
    assert cloud.status_code == 200
    assert cloud.json()["data"]["task_spec"]["execution_mode"] == "cloud"


def test_task_spec_rejects_execution_mode_provider_mismatch(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    local_with_cloud_provider = _detect_spec()
    local_with_cloud_provider["execution_mode"] = "local"
    local_with_cloud_provider["compute"]["provider"] = "huawei_modelarts"
    cloud_with_local_provider = _detect_spec()
    cloud_with_local_provider["execution_mode"] = "cloud"

    local_response = client.post(
        "/api/task-specs/validate",
        headers=auth_headers,
        json=local_with_cloud_provider,
    )
    cloud_response = client.post(
        "/api/task-specs/validate",
        headers=auth_headers,
        json=cloud_with_local_provider,
    )

    assert local_response.status_code == 422
    assert cloud_response.status_code == 422
    assert "incompatible" in local_response.text
    assert "incompatible" in cloud_response.text


def test_client_policy_rejects_cloud_compute_provider(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    from app.services import local_only

    monkeypatch.setattr(
        local_only,
        "get_settings",
        lambda: type("ClientSettings", (), {"wave_local_only": True})(),
    )
    spec = _detect_spec()
    spec["compute"]["provider"] = "huawei_modelarts"

    response = client.post(
        "/api/task-specs/validate",
        headers=auth_headers,
        json=spec,
    )
    assert response.status_code == 403


def _detect_spec() -> dict[str, Any]:
    return {
        "task_type": "detect",
        "dataset": {
            "id": "local-drone-dataset",
            "version_id": "v1",
            "format": "yolo",
            "local_path": r"E:\test_drone_data",
        },
        "model": {"name": "yolo26", "pretrained": True},
        "train": {
            "epochs": 3,
            "batch": "auto",
            "imgsz": 640,
            "optimizer": "adamw",
            "lr": 0.001,
            "workers": 2,
            "seed": 42,
        },
        "compression": {
            "distill": {
                "enabled": True,
                "teacher_model": "yolov11",
                "alpha": 0.5,
                "temperature": 4,
            },
            "prune": {
                "enabled": True,
                "method": "magnitude",
                "ratio": 0.2,
                "finetune_epochs": 2,
            },
            "quantize": {
                "enabled": True,
                "method": "int8_ptq",
                "backend": "ascend",
            },
        },
        "compute": {
            "provider": "local_docker",
            "profile_id": None,
            "max_budget": 30,
            "max_hours": 2,
            "gpu_type": "RTX 4090",
        },
        "export": {"formats": ["onnx", "ascend_om"], "benchmark": True},
    }
