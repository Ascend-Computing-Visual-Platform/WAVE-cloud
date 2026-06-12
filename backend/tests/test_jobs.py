from __future__ import annotations

from fastapi.testclient import TestClient


def test_list_jobs(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test listing jobs after creating one."""
    created = client.post(
        "/api/jobs/",
        headers=auth_headers,
        json={
            "name": "示例任务（后端占位）",
            "mode": "cloud",
            "status": "queued",
        },
    )
    assert created.status_code == 200

    res = client.get("/api/jobs/", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert len(body["data"]) > 0
    assert "示例任务" in body["data"][0]["name"]


def test_migrate_job(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test job migration endpoint."""
    created = client.post(
        "/api/jobs/",
        headers=auth_headers,
        json={"name": "migrate test", "mode": "local", "status": "queued"},
    )
    assert created.status_code == 200
    job_id = created.json()["data"]["id"]

    res = client.post(f"/api/jobs/{job_id}/migrate", headers=auth_headers, json={})
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["accepted"] is True
    assert body["data"]["job_id"] == job_id
