from __future__ import annotations

from fastapi.testclient import TestClient


def test_list_jobs(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test listing jobs."""
    res = client.get("/api/jobs/", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    # Should have placeholder job
    assert len(body["data"]) > 0
    assert body["data"][0]["id"] == "job-placeholder"
    assert "示例任务" in body["data"][0]["name"]


def test_migrate_job(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Test job migration endpoint."""
    res = client.post("/api/jobs/test-job/migrate", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["accepted"] is True
    assert body["data"]["job_id"] == "test-job"
