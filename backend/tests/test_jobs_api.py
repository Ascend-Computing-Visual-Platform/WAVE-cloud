from __future__ import annotations

from fastapi.testclient import TestClient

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
