from __future__ import annotations

from fastapi.testclient import TestClient


def test_ingest_metrics_and_logs(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    agent_headers = {**auth_headers, "X-Agent-Token": "test-agent-secret"}

    created = client.post(
        "/api/jobs/",
        headers=auth_headers,
        json={"name": "socket test", "status": "running"},
    )
    job_id = created.json()["data"]["id"]

    metrics = client.post(
        f"/api/jobs/{job_id}/metrics",
        headers=agent_headers,
        json={"loss": 0.42, "lr": 0.001, "epoch": 3.5},
    )
    assert metrics.status_code == 200
    assert metrics.json()["ok"] is True

    logs = client.post(
        f"/api/jobs/{job_id}/logs",
        headers=agent_headers,
        json={"lines": ["epoch 1 loss=0.5", "epoch 2 loss=0.42"]},
    )
    assert logs.status_code == 200
    assert logs.json()["data"]["count"] == 2


def test_ingest_rejects_without_agent_token(client: TestClient) -> None:
    res = client.post(
        "/api/jobs/job-missing/metrics",
        headers={"X-Agent-Token": "wrong"},
        json={"loss": 1.0},
    )
    assert res.status_code == 401


def test_ingest_unknown_job(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.post(
        "/api/jobs/00000000-0000-0000-0000-000000000000/metrics",
        headers={**auth_headers, "X-Agent-Token": "test-agent-secret"},
        json={"loss": 1.0},
    )
    assert res.status_code == 404
