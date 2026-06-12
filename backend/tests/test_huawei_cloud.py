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

    assert set(data) == {"obs", "modelarts", "swr", "functiongraph"}
    assert data["modelarts"]["required"] == [
        "MODELARTS_PROJECT_ID",
        "MODELARTS_ENDPOINT",
    ]
    assert data["swr"]["required"] == ["SWR_ENDPOINT", "SWR_NAMESPACE"]
    assert data["functiongraph"]["required"] == [
        "FUNCTIONGRAPH_ENDPOINT",
        "FUNCTIONGRAPH_URN",
    ]
