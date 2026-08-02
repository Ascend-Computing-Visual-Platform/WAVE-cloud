from __future__ import annotations

from app.services import huawei_cloud


def test_cloud_status_does_not_expose_secrets(client, auth_headers) -> None:
    res = client.get("/api/deploy/cloud/status", headers=auth_headers)

    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    data = body["data"]
    assert data["obs"]["configured"] is False
    assert data["obs"]["storage"] == "local"
    assert "secret" not in str(data).lower()


def test_integration_status_contains_backend_b_targets() -> None:
    data = huawei_cloud.integration_status()

    assert set(data) == {
        "obs",
        "sts",
        "cce",
        "modelarts",
        "swr",
        "functiongraph",
    }
    assert data["cce"]["required"] == [
        "HW_AK/HW_SK",
        "HUAWEI_PROJECT_ID",
        "CCE_CLUSTER_ID",
        "CCE_ENDPOINT",
    ]
    assert data["cce"]["configured"] is False
    assert data["sts"]["required"] == ["HW_AK", "HW_SK", "OBS_URL", "IAM_STS_ADAPTER"]
    assert data["sts"]["policy_scope"] == "wave/jobs/{job_id}/checkpoints/"
    assert data["modelarts"]["required"] == [
        "MODELARTS_PROJECT_ID",
        "MODELARTS_ENDPOINT",
    ]
    assert data["modelarts"]["adapter"] == "contract"
    assert data["modelarts"]["supported_actions"] == [
        "create_training_job",
        "get_training_job",
    ]
    assert data["swr"]["required"] == ["SWR_ENDPOINT", "SWR_NAMESPACE"]
    assert data["swr"]["adapter"] == "metadata"
    assert data["functiongraph"]["required"] == [
        "FUNCTIONGRAPH_ENDPOINT",
        "FUNCTIONGRAPH_URN",
    ]
    assert data["functiongraph"]["adapter"] == "contract"


def test_cloud_sts_contract_is_safe_failure(client, auth_headers) -> None:
    res = client.post(
        "/api/deploy/cloud/sts",
        headers=auth_headers,
        json={"job_id": "job-123", "expires_seconds": 7200},
    )

    assert res.status_code == 200
    data = res.json()["data"]
    contract = data
    assert contract["object_prefix"] == "wave/jobs/job-123/checkpoints/"
    assert contract["ttl_seconds"] == 7200
    assert contract["credential_mode"] == "local"
    assert "secret" not in str(res.json()).lower()


def test_modelarts_job_contract_is_safe_failure(client, auth_headers) -> None:
    res = client.post(
        "/api/deploy/cloud/modelarts/jobs",
        headers=auth_headers,
        json={
            "job_id": "job-123",
            "name": "wave-smoke-train",
            "image_uri": "swr.cn/test/wave:latest",
            "code_dir": "obs://wave/jobs/job-123/code/",
            "obs_output_dir": "obs://wave/jobs/job-123/output/",
        },
    )

    assert res.status_code == 501
    detail = res.json()["detail"]
    contract = detail["contract"]
    assert contract["provider"] == "huawei_modelarts"
    assert contract["job_id"] == "job-123"
    assert contract["boot_file"] == "train.py"
    assert contract["configured"] is False
    assert "secret" not in str(res.json()).lower()


def test_swr_image_metadata_contract(client, auth_headers) -> None:
    res = client.get(
        "/api/deploy/cloud/swr/images?repository=wave-trainer&tag=v1",
        headers=auth_headers,
    )

    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    data = body["data"]
    assert data["provider"] == "huawei_swr"
    assert data["configured"] is False
    assert data["repository"] == "wave-trainer"
    assert data["tag"] == "v1"
    assert data["image_uri"] is None


def test_functiongraph_trigger_contract_is_safe_failure(client, auth_headers) -> None:
    res = client.post(
        "/api/deploy/cloud/functiongraph/triggers",
        headers=auth_headers,
        json={
            "event_type": "training.completed",
            "job_id": "job-123",
            "payload": {"checkpoint": "local://wave/jobs/job-123/latest.pth"},
        },
    )

    assert res.status_code == 501
    detail = res.json()["detail"]
    contract = detail["contract"]
    assert contract["provider"] == "huawei_functiongraph"
    assert contract["event_type"] == "training.completed"
    assert contract["job_id"] == "job-123"
    assert contract["payload_keys"] == ["checkpoint"]
    assert "secret" not in str(res.json()).lower()
