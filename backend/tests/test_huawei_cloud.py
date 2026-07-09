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

    assert set(data) == {"obs", "sts", "modelarts", "swr", "functiongraph"}
    assert data["sts"]["required"] == ["HW_AK", "HW_SK", "OBS_URL", "IAM_STS_ADAPTER"]
    assert data["sts"]["policy_scope"] == "wave/jobs/{job_id}/checkpoints/"
    assert data["modelarts"]["required"] == [
        "MODELARTS_PROJECT_ID",
        "MODELARTS_ENDPOINT",
    ]
    assert data["swr"]["required"] == ["SWR_ENDPOINT", "SWR_NAMESPACE"]
    assert data["functiongraph"]["required"] == [
        "FUNCTIONGRAPH_ENDPOINT",
        "FUNCTIONGRAPH_URN",
    ]


def test_cloud_sts_contract_is_safe_failure(client, auth_headers) -> None:
    res = client.post(
        "/api/deploy/cloud/sts",
        headers=auth_headers,
        json={"job_id": "job-123", "expires_seconds": 7200},
    )

    assert res.status_code == 501
    detail = res.json()["detail"]
    contract = detail["contract"]
    assert contract["object_prefix"] == "wave/jobs/job-123/checkpoints/"
    assert contract["ttl_seconds"] == 3600
    assert contract["credential_mode"] == "sts"
    assert "secret" not in str(res.json()).lower()
