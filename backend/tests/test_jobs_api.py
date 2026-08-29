from __future__ import annotations

import json

from fastapi.testclient import TestClient

from app.db_models import TrainingJob
from app.storage_local import write_local_file


def test_jobs_require_auth(client: TestClient) -> None:
    assert client.get("/api/jobs").status_code == 401


def test_create_list_migrate_job(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    empty = client.get("/api/jobs", headers=auth_headers)
    assert empty.status_code == 200
    assert empty.json()["ok"] is True
    assert empty.json()["data"] == []

    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={
            "name": "yolov8n 微调",
            "git_commit": "a1b2c3d",
            "status": "running",
            "mode": "local",
        },
    )
    assert created.status_code == 200
    body = created.json()
    assert body["ok"] is True
    job = body["data"]
    assert job["name"] == "yolov8n 微调"
    assert job["status"] == "running"
    assert job["mode"] == "local"
    assert job["git_commit"] == "a1b2c3d"
    assert job["db_meta_version"] == "meta-1"

    listed = client.get("/api/jobs", headers=auth_headers)
    assert len(listed.json()["data"]) == 1

    migrated = client.post(
        f"/api/jobs/{job['id']}/migrate",
        headers=auth_headers,
        json={},
    )
    assert migrated.status_code == 200
    mig = migrated.json()["data"]
    assert mig["accepted"] is True
    assert mig["job"]["mode"] == "cloud"
    assert mig["job"]["status"] == "queued"
    assert mig["job"]["db_meta_version"] == "meta-2"
    assert mig["job"]["obs_checkpoint_key"].startswith("local://wave/jobs/")

    again = client.post(
        f"/api/jobs/{job['id']}/migrate",
        headers=auth_headers,
        json={},
    )
    assert again.status_code == 409


def test_list_job_checkpoints_local_fallback(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "cloud checkpoints"},
    )
    job_id = created.json()["data"]["id"]

    empty = client.get(f"/api/jobs/{job_id}/checkpoints", headers=auth_headers)
    assert empty.status_code == 200
    empty_data = empty.json()["data"]
    assert empty_data["prefix"] == f"wave/jobs/{job_id}/checkpoints"
    assert empty_data["storage"] == "local"
    assert empty_data["checkpoints"] == []

    write_local_file(
        f"wave/jobs/{job_id}/checkpoints/latest.pth",
        b"checkpoint",
        "application/octet-stream",
    )
    listed = client.get(f"/api/jobs/{job_id}/checkpoints", headers=auth_headers)
    assert listed.status_code == 200
    checkpoints = listed.json()["data"]["checkpoints"]
    assert len(checkpoints) == 1
    assert checkpoints[0]["filename"] == "latest.pth"
    assert checkpoints[0]["uri"] == f"local://wave/jobs/{job_id}/checkpoints/latest.pth"
    assert checkpoints[0]["size"] == len(b"checkpoint")
    assert checkpoints[0]["is_latest"] is True


def test_patch_job_status(client: TestClient, auth_headers: dict[str, str]) -> None:
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "patch me"},
    )
    job_id = created.json()["data"]["id"]
    patched = client.patch(
        f"/api/jobs/{job_id}",
        headers=auth_headers,
        json={"status": "succeeded"},
    )
    assert patched.status_code == 200
    assert patched.json()["data"]["status"] == "succeeded"


def test_native_job_control_has_fixed_transitions(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "native controls", "status": "running"},
    )
    job_id = created.json()["data"]["id"]

    paused = client.post(
        f"/api/jobs/{job_id}/control",
        headers=auth_headers,
        json={"action": "pause"},
    )
    assert paused.status_code == 200
    assert paused.json()["data"]["job"]["status"] == "paused"
    assert paused.json()["data"]["control_plane_only"] is True

    resumed = client.post(
        f"/api/jobs/{job_id}/control",
        headers=auth_headers,
        json={"action": "resume"},
    )
    assert resumed.status_code == 200
    assert resumed.json()["data"]["job"]["status"] == "queued"

    invalid = client.post(
        f"/api/jobs/{job_id}/control",
        headers=auth_headers,
        json={"action": "pause"},
    )
    assert invalid.status_code == 409

    unknown_action = client.post(
        f"/api/jobs/{job_id}/control",
        headers=auth_headers,
        json={"action": "terminate"},
    )
    assert unknown_action.status_code == 422

    cancel_candidate = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "cancel queued", "status": "queued"},
    ).json()["data"]
    cancelled = client.post(
        f"/api/jobs/{cancel_candidate['id']}/control",
        headers=auth_headers,
        json={"action": "cancel"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["data"]["job"]["status"] == "stopped"


def test_native_job_control_requires_owner(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "owner only", "status": "failed"},
    )
    job_id = created.json()["data"]["id"]
    assert (
        client.post(f"/api/jobs/{job_id}/control", json={"action": "retry"}).status_code
        == 401
    )


def test_job_owner_can_read_bounded_recent_log_tail(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "mobile logs", "status": "running"},
    )
    job_id = created.json()["data"]["id"]
    ingested = client.post(
        f"/api/jobs/{job_id}/logs",
        headers={"X-Agent-Token": "test-agent-secret"},
        json={"lines": ["epoch 1", "loss 0.4", "map50 0.8"]},
    )
    assert ingested.status_code == 200

    tail = client.get(f"/api/jobs/{job_id}/logs?limit=2", headers=auth_headers)
    assert tail.status_code == 200
    data = tail.json()["data"]
    assert data["lines"] == ["loss 0.4", "map50 0.8"]
    assert data["log_count"] == 3
    assert data["retained_count"] == 3
    assert data["summary_only"] is True
    assert client.get(f"/api/jobs/{job_id}/logs").status_code == 401


def test_get_job_and_start_local(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "start me", "git_commit": "abc1234"},
    )
    job_id = created.json()["data"]["id"]

    got = client.get(f"/api/jobs/{job_id}", headers=auth_headers)
    assert got.status_code == 200
    assert got.json()["data"]["git_commit"] == "abc1234"

    started = client.post(f"/api/jobs/{job_id}/start", headers=auth_headers, json={})
    assert started.status_code == 200
    assert started.json()["data"]["status"] == "running"

    again = client.post(f"/api/jobs/{job_id}/start", headers=auth_headers, json={})
    assert again.status_code == 400


def test_jobs_isolated_per_user(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"username": "job_a", "password": "password1"},
    )
    a_token = client.post(
        "/api/auth/login",
        data={"username": "job_a", "password": "password1"},
    ).json()["data"]["access_token"]
    a_headers = {"Authorization": f"Bearer {a_token}"}

    client.post(
        "/api/auth/register",
        json={"username": "job_b", "password": "password1"},
    )
    b_token = client.post(
        "/api/auth/login",
        data={"username": "job_b", "password": "password1"},
    ).json()["data"]["access_token"]
    b_headers = {"Authorization": f"Bearer {b_token}"}

    job_id = client.post(
        "/api/jobs",
        headers=a_headers,
        json={"name": "private"},
    ).json()["data"]["id"]

    assert client.get("/api/jobs", headers=b_headers).json()["data"] == []
    assert (
        client.post(
            f"/api/jobs/{job_id}/migrate", headers=b_headers, json={}
        ).status_code
        == 404
    )
    assert (
        client.get(f"/api/jobs/{job_id}/checkpoints", headers=b_headers).status_code
        == 404
    )


def test_agent_claims_reports_and_finishes_job(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    agent_headers = {"X-Agent-Token": "test-agent-secret"}
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "agent lifecycle", "hyperparams": {"epochs": 2}},
    )
    job_id = created.json()["data"]["id"]

    claimed = client.post(
        "/api/jobs/agent/claim",
        headers=agent_headers,
        json={"mode": "local", "runner_id": "runner-a"},
    )
    assert claimed.status_code == 200
    claim_body = claimed.json()["data"]
    assert claim_body["claimed"] is True
    assert claim_body["job"]["id"] == job_id
    assert claim_body["job"]["status"] == "running"
    assert claim_body["job"]["metrics_summary"]["agent_state"] == "claimed"
    assert claim_body["job"]["metrics_summary"]["runner_id"] == "runner-a"

    agent_status = client.get("/api/jobs/agent/status", headers=auth_headers)
    assert agent_status.status_code == 200
    assert agent_status.json()["data"]["online"] is True
    assert agent_status.json()["data"]["runner_id"] == "runner-a"

    heartbeat = client.post(
        "/api/jobs/agent/heartbeat",
        headers=agent_headers,
        json={
            "runner_id": "runner-a",
            "provider": "local_gpu_agent",
            "capabilities": {
                "ready": True,
                "gpu_name": "RTX 4090",
                "cuda_available": True,
            },
        },
    )
    assert heartbeat.status_code == 200
    assert heartbeat.json()["data"]["accepted"] is True
    status_after_heartbeat = client.get("/api/jobs/agent/status", headers=auth_headers)
    assert status_after_heartbeat.json()["data"]["capabilities"]["ready"] is True
    assert (
        status_after_heartbeat.json()["data"]["capabilities"]["gpu_name"] == "RTX 4090"
    )

    metrics = client.post(
        f"/api/jobs/{job_id}/metrics",
        headers=agent_headers,
        json={"loss": 0.25, "lr": 0.001, "epoch": 2},
    )
    assert metrics.status_code == 200

    logs = client.post(
        f"/api/jobs/{job_id}/logs",
        headers=agent_headers,
        json={"line": "epoch=2 loss=0.2500"},
    )
    assert logs.status_code == 200

    running = client.get(f"/api/jobs/{job_id}", headers=auth_headers)
    summary = running.json()["data"]["metrics_summary"]
    assert summary["latest_metrics"]["loss"] == 0.25
    assert summary["last_log"] == "epoch=2 loss=0.2500"
    assert summary["log_count"] == 1

    finished = client.post(
        f"/api/jobs/{job_id}/finish",
        headers=agent_headers,
        json={
            "status": "succeeded",
            "runner_id": "runner-a",
            "message": "done",
            "metrics": {"epoch": 2, "loss": 0.25, "lr": 0.001},
        },
    )
    assert finished.status_code == 200
    done = finished.json()["data"]
    assert done["status"] == "succeeded"
    assert done["metrics_summary"]["final_status"] == "succeeded"
    assert done["metrics_summary"]["finish_message"] == "done"

    again = client.post(
        f"/api/jobs/{job_id}/finish",
        headers=agent_headers,
        json={"status": "succeeded"},
    )
    assert again.status_code == 409


def test_local_training_agent_cannot_claim_cloud_jobs(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "cloud queue", "mode": "cloud"},
    )
    job_id = created.json()["data"]["id"]

    claimed = client.post(
        "/api/jobs/agent/claim",
        headers={"X-Agent-Token": "test-agent-secret"},
        json={"mode": "cloud", "runner_id": "local-runner"},
    )

    assert claimed.status_code == 400
    assert "mode=local" in claimed.json()["detail"]
    queued = client.get(f"/api/jobs/{job_id}", headers=auth_headers).json()["data"]
    assert queued["status"] == "queued"


def test_agent_accepts_evaluation_metrics_without_loss(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    agent_headers = {"X-Agent-Token": "test-agent-secret"}
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "evaluation metrics"},
    )
    job_id = created.json()["data"]["id"]
    client.post(
        "/api/jobs/agent/claim",
        headers=agent_headers,
        json={"mode": "local", "runner_id": "runner-metrics"},
    )
    response = client.post(
        f"/api/jobs/{job_id}/metrics",
        headers=agent_headers,
        json={"epoch": 1, "precision": 0.81, "recall": 0.72, "mAP50": 0.76},
    )
    assert response.status_code == 200
    snapshot = client.get(f"/api/jobs/{job_id}", headers=auth_headers).json()["data"][
        "metrics_summary"
    ]
    assert snapshot["precision"] == 0.81
    assert snapshot["mAP50"] == 0.76


def test_agent_provider_filter_preserves_other_local_queues(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    agent_headers = {"X-Agent-Token": "test-agent-secret"}
    ssh_job = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={
            "name": "ssh queue",
            "hyperparams": {"task_spec": {"compute": {"provider": "ssh_gpu"}}},
        },
    ).json()["data"]
    gpu_job = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={
            "name": "local gpu queue",
            "hyperparams": {"task_spec": {"compute": {"provider": "local_gpu_agent"}}},
        },
    ).json()["data"]

    response = client.post(
        "/api/jobs/agent/claim",
        headers=agent_headers,
        json={
            "mode": "local",
            "runner_id": "gpu-filtered",
            "provider": "local_gpu_agent",
        },
    )
    assert response.status_code == 200
    assert response.json()["data"]["job"]["id"] == gpu_job["id"]
    assert (
        client.get(f"/api/jobs/{ssh_job['id']}", headers=auth_headers).json()["data"][
            "status"
        ]
        == "queued"
    )


def test_job_result_exposes_metrics_artifacts_and_output_model(
    client: TestClient,
    auth_headers: dict[str, str],
    db,
) -> None:
    uploaded = client.post(
        "/api/models/upload",
        headers=auth_headers,
        files={"file": ("best.onnx", b"onnx", "application/onnx")},
    )
    model_id = uploaded.json()["data"]["id"]
    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "deployable result", "status": "succeeded"},
    )
    job_id = created.json()["data"]["id"]
    job = db.get(TrainingJob, job_id)
    assert job is not None
    job.metrics_snapshot_json = json.dumps(
        {
            "test_results": {
                "precision": 0.9,
                "recall": 0.8,
                "mAP50": 0.85,
            },
            "artifacts": [
                {
                    "name": "best.onnx",
                    "kind": "deployable_model",
                    "size_bytes": 4,
                }
            ],
            "output_model_id": model_id,
        }
    )
    db.commit()

    response = client.get(f"/api/jobs/{job_id}/result", headers=auth_headers)
    assert response.status_code == 200
    result = response.json()["data"]
    assert result["test_results"]["mAP50"] == 0.85
    assert result["artifacts"][0]["kind"] == "deployable_model"
    assert result["output_model"]["id"] == model_id
    assert result["deployment_ready"] is True


def test_agent_claim_no_queue_and_finish_failed(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    agent_headers = {"X-Agent-Token": "test-agent-secret"}
    empty = client.post(
        "/api/jobs/agent/claim",
        headers=agent_headers,
        json={"mode": "local", "runner_id": "runner-empty"},
    )
    assert empty.status_code == 200
    assert empty.json()["data"] == {"claimed": False, "job": None}

    created = client.post(
        "/api/jobs",
        headers=auth_headers,
        json={"name": "agent failure"},
    )
    job_id = created.json()["data"]["id"]
    client.post(
        "/api/jobs/agent/claim",
        headers=agent_headers,
        json={"mode": "local", "runner_id": "runner-fail"},
    )

    failed = client.post(
        f"/api/jobs/{job_id}/finish",
        headers=agent_headers,
        json={
            "status": "failed",
            "runner_id": "runner-fail",
            "message": "failed",
            "error": "boom",
        },
    )
    assert failed.status_code == 200
    body = failed.json()["data"]
    assert body["status"] == "failed"
    assert body["metrics_summary"]["final_status"] == "failed"
    assert body["metrics_summary"]["error"] == "boom"


def test_agent_claim_validates_mode(client: TestClient) -> None:
    res = client.post(
        "/api/jobs/agent/claim",
        headers={"X-Agent-Token": "test-agent-secret"},
        json={"mode": "sideways"},
    )
    assert res.status_code == 400
