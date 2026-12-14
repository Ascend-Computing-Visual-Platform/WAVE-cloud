from __future__ import annotations

import httpx

from app.config import Settings, get_settings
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

    # These integrations are required; additional adapters may extend the catalog.
    assert {"obs", "sts", "modelarts", "swr", "functiongraph"}.issubset(data)
    for integration in data.values():
        assert isinstance(integration["configured"], bool)
        assert isinstance(integration["required"], list)
    assert data["sts"]["required"] == ["AUTHENTICATED_USER"]
    assert data["sts"]["policy_scope"] == (
        "users/{owner}/wave/jobs/{job_id}/checkpoints/"
    )
    assert data["sts"]["adapter"] == "owner_scoped_authenticated_proxy"
    assert data["modelarts"]["required"] == [
        "MODELARTS_PROJECT_ID",
        "MODELARTS_ENDPOINT",
    ]
    assert data["modelarts"]["adapter"] == "contract"
    assert data["modelarts"]["supported_actions"] == [
        "create_training_job",
        "get_training_job",
    ]
    assert data["swr"]["required"] == [
        "HW_AK",
        "HW_SK",
        "SWR_ENDPOINT",
        "SWR_NAMESPACE",
    ]
    assert data["swr"]["adapter"] == "signed_read_only"
    assert data["functiongraph"]["required"] == [
        "HW_AK",
        "HW_SK",
        "HUAWEI_PROJECT_ID",
        "FUNCTIONGRAPH_ENDPOINT",
        "FUNCTIONGRAPH_URN",
    ]
    assert data["functiongraph"]["adapter"] == "signed_async_invoke"


def test_cloud_sts_contract_is_owner_scoped_proxy(client, auth_headers) -> None:
    job = client.post(
        "/api/jobs", headers=auth_headers, json={"name": "proxy-upload-job"}
    )
    assert job.status_code == 200
    job_id = job.json()["data"]["id"]
    res = client.post(
        "/api/deploy/cloud/sts",
        headers=auth_headers,
        json={"job_id": job_id, "expires_seconds": 7200},
    )

    assert res.status_code == 200
    data = res.json()["data"]
    contract = data
    assert contract["object_prefix"].startswith("users/testuser-")
    assert contract["object_prefix"].endswith(f"wave/jobs/{job_id}/checkpoints/")
    assert contract["ttl_seconds"] == 7200
    assert contract["credential_mode"] == "authenticated_proxy"
    assert contract["upload"]["url"] == "/api/storage/objects"
    assert "secret" not in str(res.json()).lower()


def test_cloud_sts_contract_rejects_unknown_job(client, auth_headers) -> None:
    res = client.post(
        "/api/deploy/cloud/sts",
        headers=auth_headers,
        json={"job_id": "not-owned", "expires_seconds": 900},
    )

    assert res.status_code == 404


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


def test_functiongraph_client_invokes_async_without_exposing_secret() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(202, json={"request_id": "fg-request-1"})

    client = huawei_cloud.HuaweiFunctionGraphClient(
        Settings(
            hw_ak="test-ak",
            hw_sk="test-secret-key",
            hw_region="cn-east-3",
            huawei_project_id="project-1",
            functiongraph_endpoint="https://functiongraph.example.com",
            functiongraph_urn="urn:fss:cn-east-3:project-1:function:default:wave:latest",
        ),
        client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    result = client.invoke_async(
        {"event_type": "training.completed", "job_id": "job-1", "payload": {}}
    )

    assert result == {
        "provider": "huawei_functiongraph",
        "status": "accepted",
        "status_code": 202,
        "request_id": "fg-request-1",
    }
    assert len(requests) == 1
    assert requests[0].url.path.endswith("/invocations-async")
    assert "Access=test-ak" in requests[0].headers["Authorization"]
    assert "test-secret-key" not in str(result)


def test_swr_client_verifies_nested_repository_digest() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(
            200,
            headers={"X-Request-Id": "swr-request-1"},
            json={
                "digest": "sha256:abc123",
                "size": 2048,
                "is_trusted": True,
                "scanned": True,
                "created": "2026-08-03T00:00:00Z",
                "updated": "2026-08-03T01:00:00Z",
            },
        )

    client = huawei_cloud.HuaweiSwrClient(
        Settings(
            hw_ak="test-ak",
            hw_sk="test-secret-key",
            swr_endpoint="swr.cn-east-3.myhuaweicloud.com",
            swr_namespace="wave",
        ),
        client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    result = client.verify_tag("training/yolo", "v1")

    assert result["verified"] is True
    assert result["digest"] == "sha256:abc123"
    assert result["image_uri"] == (
        "swr.cn-east-3.myhuaweicloud.com/wave/training/yolo:v1"
    )
    assert result["scanned"] is True
    assert result["is_trusted"] is True
    assert result["request_id"] == "swr-request-1"
    assert requests[0].url.host == "swr-api.cn-east-3.myhuaweicloud.com"
    assert "/repos/training%24yolo/tags/v1" in str(requests[0].url)
    assert requests[0].content == b""


def test_signed_huawei_request_retries_transient_status() -> None:
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(503, json={"error_msg": "temporarily unavailable"})
        return httpx.Response(202, json={"request_id": "request-after-retry"})

    client = huawei_cloud.HuaweiFunctionGraphClient(
        Settings(
            hw_ak="test-ak",
            hw_sk="test-sk",
            huawei_project_id="project-1",
            functiongraph_endpoint="https://functiongraph.example.com",
            functiongraph_urn="urn:fss:region:project:function:default:wave:latest",
        ),
        client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    result = client.invoke_async({"event_type": "retry.test"})

    assert attempts == 2
    assert result["request_id"] == "request-after-retry"


def test_functiongraph_route_invokes_only_in_live_mode(
    client, auth_headers, monkeypatch
) -> None:
    values = {
        "HW_AK": "test-ak",
        "HW_SK": "test-sk",
        "HUAWEI_PROJECT_ID": "project-1",
        "FUNCTIONGRAPH_ENDPOINT": "https://functiongraph.example.com",
        "FUNCTIONGRAPH_URN": "urn:fss:region:project:function:default:wave:latest",
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)

    class FakeClient:
        def invoke_async(self, event):
            assert event["job_id"] == "job-1"
            return {
                "provider": "huawei_functiongraph",
                "status": "accepted",
                "status_code": 202,
                "request_id": "route-request-1",
            }

    monkeypatch.setattr("app.routers.deploy.HuaweiFunctionGraphClient", FakeClient)
    get_settings.cache_clear()
    response = client.post(
        "/api/deploy/cloud/functiongraph/triggers",
        headers=auth_headers,
        json={"event_type": "training.completed", "job_id": "job-1"},
    )

    assert response.status_code == 200
    assert response.json()["data"]["status"] == "accepted"
    assert response.json()["data"]["request_id"] == "route-request-1"
