from __future__ import annotations

import json
from typing import Any

from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

from app.config import get_settings
from app.db_models import ComputeSession, TrainingJob


def test_compute_market_quote_account_and_session_lifecycle(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    account = client.get("/api/compute/account", headers=auth_headers)
    assert account.status_code == 200
    assert account.json()["data"]["balance_cents"] == 10000
    assert account.json()["data"]["available_cents"] == 10000

    quote = client.post(
        "/api/compute/quote",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=1024),
            "provider": "autodl",
            "chip": "RTX 4090",
            "max_hours": 2,
        },
    )
    assert quote.status_code == 200
    quote_data = quote.json()["data"]
    assert quote_data["selected_sku"]["id"] == "autodl-rtx-4090"
    assert quote_data["runtime_plan"]["min_vram_gb"] >= 24
    assert quote_data["estimated_cost_cents"] == 440
    assert quote_data["enough_balance"] is True

    created = client.post(
        "/api/compute/sessions",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=1024),
            "sku_id": "autodl-rtx-4090",
            "max_hours": 2,
        },
    )
    assert created.status_code == 200
    session = created.json()["data"]
    assert session["status"] == "running"
    assert session["estimated_hold_cents"] == 440
    assert session["provider_payload"]["mode"] == "simulation"

    after_create = client.get("/api/compute/account", headers=auth_headers).json()[
        "data"
    ]
    assert after_create["frozen_cents"] == 440
    assert after_create["available_cents"] == 9560

    stopped = client.post(
        f"/api/compute/sessions/{session['id']}/stop",
        headers=auth_headers,
    )
    assert stopped.status_code == 200
    stopped_data = stopped.json()["data"]
    assert stopped_data["status"] == "stopped"
    assert stopped_data["actual_cost_cents"] >= 1

    after_stop = client.get("/api/compute/account", headers=auth_headers).json()["data"]
    assert after_stop["frozen_cents"] == 0
    assert after_stop["balance_cents"] < 10000


def test_compute_market_returns_alternatives_when_chip_has_no_inventory(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.post(
        "/api/compute/quote",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=640),
            "provider": "autodl",
            "chip": "RTX 5090D",
            "max_hours": 1,
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["selected_sku"] is None
    assert data["alternatives"]
    assert any("没有满足条件的空闲实例" in item for item in data["warnings"])


def test_compute_market_includes_aliyun_cloud_skus(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    skus = client.get(
        "/api/compute/skus?provider=aliyun_cloud",
        headers=auth_headers,
    )
    assert skus.status_code == 200
    data = skus.json()["data"]
    assert data
    assert {item["provider"] for item in data} == {"aliyun_cloud"}
    assert any(item["id"] == "aliyun-rtx-4090" for item in data)

    quote = client.post(
        "/api/compute/quote",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=1024),
            "provider": "aliyun_cloud",
            "chip": "RTX 4090",
            "max_hours": 2,
        },
    )
    assert quote.status_code == 200
    quote_data = quote.json()["data"]
    assert quote_data["selected_sku"]["id"] == "aliyun-rtx-4090"
    assert quote_data["selected_sku"]["provider_label"] == "阿里云"


def test_huawei_skus_and_create_follow_current_principal_flavors(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setattr(
        "app.routers.compute._current_modelarts_flavor_map",
        lambda settings: {"V100": "modelarts.p3.large.public"},
    )
    get_settings.cache_clear()
    try:
        response = client.get(
            "/api/compute/skus?provider=huawei_cloud",
            headers=auth_headers,
        )
        assert response.status_code == 200
        rows = {row["chip"]: row for row in response.json()["data"]}
        assert rows["V100"]["available_count"] > 0
        assert rows["V100"]["enabled"] is True
        assert rows["A100"]["available_count"] == 0
        assert rows["A100"]["enabled"] is False

        rejected = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "huawei-modelarts-a100",
                "max_hours": 1,
            },
        )
        assert rejected.status_code == 409
        assert "A100 is not available" in rejected.json()["detail"]
        assert "Visible accelerators: V100" in rejected.json()["detail"]
    finally:
        get_settings.cache_clear()


def test_compute_market_dev_grant_adds_mock_balance(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.post(
        "/api/compute/account/dev-grant",
        headers=auth_headers,
        json={"amount_cny": 25},
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["balance_cents"] == 12500
    assert data["mock"] is True


def test_compute_market_mock_grant_is_integer_and_idempotent(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    payload = {"amount_cents": 2501, "idempotency_key": "harmony-test-grant-0001"}
    first = client.post(
        "/api/compute/account/mock-grant", headers=auth_headers, json=payload
    )
    assert first.status_code == 200
    first_data = first.json()["data"]
    assert first_data["amount_cents"] == 2501
    assert first_data["balance_before_cents"] == 10000
    assert first_data["balance_after_cents"] == 12501
    assert first_data["idempotent_replay"] is False
    assert first_data["mock"] is True

    replay = client.post(
        "/api/compute/account/mock-grant", headers=auth_headers, json=payload
    )
    assert replay.status_code == 200
    replay_data = replay.json()["data"]
    assert replay_data["ledger_id"] == first_data["ledger_id"]
    assert replay_data["idempotent_replay"] is True
    assert replay_data["account"]["balance_cents"] == 12501

    conflict = client.post(
        "/api/compute/account/mock-grant",
        headers=auth_headers,
        json={"amount_cents": 1, "idempotency_key": payload["idempotency_key"]},
    )
    assert conflict.status_code == 409

    ledger = client.get("/api/compute/account/ledger", headers=auth_headers)
    assert ledger.status_code == 200
    matching = [
        row for row in ledger.json()["data"] if row["id"] == first_data["ledger_id"]
    ]
    assert len(matching) == 1
    assert matching[0]["mock"] is True


def test_compute_market_mock_grant_requires_auth_and_switch(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    payload = {"amount_cents": 100, "idempotency_key": "harmony-switch-test"}
    assert (
        client.post("/api/compute/account/mock-grant", json=payload).status_code == 401
    )

    monkeypatch.setenv("COMPUTE_MOCK_GRANT_ENABLED", "false")
    get_settings.cache_clear()
    try:
        disabled = client.post(
            "/api/compute/account/mock-grant", headers=auth_headers, json=payload
        )
        assert disabled.status_code == 403
        assert "仅可在本地开发环境" in disabled.json()["detail"]
    finally:
        get_settings.cache_clear()


def test_autodl_wallet_returns_normalized_real_balance(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    class FakeAutoDLClient:
        def __init__(self, settings):
            self.settings = settings

        def wallet_balance(self):
            return {
                "code": "Success",
                "data": {
                    "assets": 7350,
                    "accumulate": 7650,
                    "voucher_balance": 500,
                },
                "msg": "",
            }

    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setattr("app.routers.compute.AutoDLClient", FakeAutoDLClient)
    get_settings.cache_clear()
    try:
        response = client.get("/api/compute/autodl/wallet", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()["data"]
        assert data["cash_balance_milli_cny"] == 7350
        assert data["voucher_balance_milli_cny"] == 500
        assert data["available_milli_cny"] == 7850
        assert data["accumulate_milli_cny"] == 7650
        assert data["source"] == "autodl"
        assert data["recharge_url"].startswith("https://www.autodl.com/")
        assert "autodl-secret-token" not in str(data)
    finally:
        get_settings.cache_clear()


def test_autodl_wallet_preserves_negative_cash_balance(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    created_payloads: list[dict[str, Any]] = []

    class FakeAutoDLClient:
        def __init__(self, settings):
            self.settings = settings

        def wallet_balance(self):
            return {
                "code": "Success",
                "data": {
                    "assets": -1650,
                    "accumulate": 7650,
                    "voucher_balance": 0,
                },
                "msg": "",
            }

        def create_instance(self, payload):
            created_payloads.append(payload)
            return {"code": "Success", "data": "pro-should-not-exist", "msg": ""}

    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "true")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "image-test")
    monkeypatch.setenv("AUTODL_GPU_SPEC_UUID_RTX_4090", "v-48g")
    monkeypatch.setattr("app.routers.compute.AutoDLClient", FakeAutoDLClient)
    get_settings.cache_clear()
    try:
        response = client.get("/api/compute/autodl/wallet", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()["data"]
        assert data["cash_balance_milli_cny"] == -1650
        assert data["available_milli_cny"] == -1650

        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "autodl-rtx-4090",
                "max_hours": 1,
            },
        )
        assert created.status_code == 409
        assert "余额不足" in created.json()["detail"]
        assert created_payloads == []
    finally:
        get_settings.cache_clear()


def test_live_autodl_quote_uses_real_wallet_balance(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    class FakeAutoDLClient:
        def __init__(self, settings):
            self.settings = settings

        def wallet_balance(self):
            return {
                "code": "Success",
                "data": {
                    "assets": 7350,
                    "accumulate": 7650,
                    "voucher_balance": 0,
                },
                "msg": "",
            }

    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "true")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setattr("app.routers.compute.AutoDLClient", FakeAutoDLClient)
    get_settings.cache_clear()
    try:
        response = client.post(
            "/api/compute/quote",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=1024),
                "provider": "autodl",
                "chip": "RTX 4090",
                "max_hours": 2,
            },
        )

        assert response.status_code == 200
        data = response.json()["data"]
        assert data["enough_balance"] is True
        assert any("余额为官方实时数据" in item for item in data["warnings"])
        assert all("模拟余额" not in item for item in data["warnings"])
    finally:
        get_settings.cache_clear()


def test_compute_provider_status_reports_missing_live_config_without_secrets(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.get("/api/compute/providers/status", headers=auth_headers)

    assert res.status_code == 200
    data = res.json()["data"]
    assert data["mode"] == "simulation"
    assert data["live_execution_enabled"] is False
    assert data["job_sync"]["strategy"] in {"embedded", "external"}
    assert set(data["providers"]) == {"autodl", "huawei_cloud", "aliyun_cloud"}
    assert "AUTODL_TOKEN" in data["providers"]["autodl"]["missing"]
    assert data["providers"]["autodl"]["ready_for_training"] is False
    assert "autodl-secret-token" not in str(data)


def test_huawei_provider_status_accepts_preset_engine_runtime(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    values = {
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
        "HW_AK": "test-ak",
        "HW_SK": "test-sk",
        "HUAWEI_OBS_DATA_BUCKET": "data-bucket",
        "HUAWEI_OBS_ARTIFACT_BUCKET": "artifact-bucket",
        "MODELARTS_PROJECT_ID": "project-id",
        "MODELARTS_ENDPOINT": "https://modelarts.example.com",
        "MODELARTS_ENGINE_ID": "pytorch-engine",
        "HUAWEI_OBS_CODE_URI": "obs://data-bucket/wave/code/",
        "MODELARTS_FLAVOR_ID": "modelarts.test.flavor",
        "MODELARTS_FLAVOR_MAP": '{"V100":"modelarts.test.flavor"}',
        "MODELARTS_PROJECT_TRAINING_ENABLED": "true",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("HUAWEI_SWR_IMAGE", raising=False)
    get_settings.cache_clear()
    try:
        response = client.get(
            "/api/compute/providers/status",
            headers=auth_headers,
        )

        assert response.status_code == 200
        readiness = response.json()["data"]["providers"]["huawei_cloud"]
        assert readiness["configured"] is True
        assert readiness["execution_enabled"] is True
        assert readiness["ready_for_training"] is True
        assert readiness["missing"] == []
        assert "MODELARTS_RUNTIME" in readiness["required"]
    finally:
        get_settings.cache_clear()


def test_modelarts_artifact_listing_uses_frontend_shape(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.routers.compute.list_bucket_objects",
        lambda bucket, prefix, region=None, settings=None: [
            {"key": f"{prefix}/", "size": 0},
            {"key": f"{prefix}/results.csv", "size": 42},
            {"key": f"{prefix}/modelarts-yolo/results.csv", "size": 41},
            {"key": f"{prefix}/modelarts-yolo/weights/best.pt", "size": 99},
            {"key": f"{prefix}/best.pt", "size": 100},
        ],
    )
    from app.routers.compute import _artifact_listing_from_uri

    artifacts = _artifact_listing_from_uri(
        "obs://artifact-bucket/wave/jobs/test/output/"
    )

    assert artifacts == [
        {
            "key": "wave/jobs/test/output/results.csv",
            "size": 42,
            "name": "results.csv",
            "path": "obs://artifact-bucket/wave/jobs/test/output/results.csv",
            "uri": "obs://artifact-bucket/wave/jobs/test/output/results.csv",
        },
        {
            "key": "wave/jobs/test/output/best.pt",
            "size": 100,
            "name": "best.pt",
            "path": "obs://artifact-bucket/wave/jobs/test/output/best.pt",
            "uri": "obs://artifact-bucket/wave/jobs/test/output/best.pt",
        },
    ]


def test_modelarts_session_refresh_exposes_logs_and_artifacts_to_frontend(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    from app.services.compute_providers.provider_registry import ProviderResult

    values = {
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
        "HW_AK": "test-ak",
        "HW_SK": "test-sk",
        "MODELARTS_PROJECT_ID": "project-id",
        "MODELARTS_ENDPOINT": "https://modelarts.example.com",
        "MODELARTS_FLAVOR_ID": "modelarts.test.flavor",
        "MODELARTS_FLAVOR_MAP": '{"V100":"modelarts.test.flavor"}',
        "HUAWEI_OBS_DATA_BUCKET": "data-bucket",
        "HUAWEI_OBS_ARTIFACT_BUCKET": "artifact-bucket",
        "HUAWEI_OBS_CODE_URI": "obs://data-bucket/wave/code/yolo/",
        "HUAWEI_SWR_IMAGE": "swr.example.com/wave/train:test",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(
        "app.routers.compute.submit_job",
        lambda provider, payload, settings=None: ProviderResult(
            ok=True,
            provider=provider,
            mode="live",
            remote_job_id="modelarts-job-1",
            status="queued",
        ),
    )
    monkeypatch.setattr(
        "app.routers.compute.query_job_status",
        lambda provider, job_id, settings=None: ProviderResult(
            ok=True,
            provider=provider,
            mode="live",
            remote_job_id=job_id,
            status="succeeded",
            data={
                "raw_status": "Completed",
                "task_id": "worker-0",
                "modelarts_logs": {"content": "epoch=1 loss=0.5"},
            },
        ),
    )
    monkeypatch.setattr(
        "app.routers.compute.list_bucket_objects",
        lambda bucket, prefix, region=None, settings=None: [
            {"key": f"{prefix}/", "size": 0},
            {"key": f"{prefix}/result.csv", "size": 42},
        ],
    )
    monkeypatch.setattr(
        "app.routers.compute.presign_bucket_get_url",
        lambda bucket, key, expires, region=None, settings=None: (
            f"https://download.example/{bucket}/{key}?expires={expires}"
        ),
    )
    get_settings.cache_clear()
    try:
        linked_job = client.post(
            "/api/jobs",
            headers=auth_headers,
            json={"name": "linked-modelarts-job"},
        )
        assert linked_job.status_code == 200
        linked_job_id = linked_job.json()["data"]["id"]
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "huawei-modelarts-v100",
                "max_hours": 1,
                "job_id": linked_job_id,
            },
        )
        assert created.status_code == 200

        refreshed = client.get(
            f"/api/compute/sessions/{created.json()['data']['id']}",
            headers=auth_headers,
        )

        assert refreshed.status_code == 200
        data = refreshed.json()["data"]
        assert data["status"] == "succeeded"
        training = data["provider_payload"]["training"]
        assert training["log_tail"] == "epoch=1 loss=0.5"
        assert len(training["artifacts"]) == 1
        artifact = training["artifacts"][0]
        assert artifact["key"].startswith("wave/jobs/wave-detect-")
        assert artifact["key"].endswith("/output/result.csv")
        assert artifact["size"] == 42
        assert artifact["name"] == "result.csv"
        assert artifact["path"] == f"obs://artifact-bucket/{artifact['key']}"
        assert artifact["uri"] == artifact["path"]
        assert artifact["integrity"] == {"status": "unavailable"}
        assert artifact["provenance"]["provider"] == "huawei_modelarts"
        assert artifact["provenance"]["remote_job_id"] == "modelarts-job-1"
        assert artifact["provenance"]["training_job_id"] == linked_job_id

        synced_job = client.get(f"/api/jobs/{linked_job_id}", headers=auth_headers)
        assert synced_job.status_code == 200
        synced_job_data = synced_job.json()["data"]
        assert synced_job_data["mode"] == "cloud"
        assert synced_job_data["status"] == "succeeded"
        assert synced_job_data["remote_job_id"] == "modelarts-job-1"

        download = client.post(
            f"/api/compute/sessions/{data['id']}/artifacts/download",
            headers=auth_headers,
            json={"artifact_uri": artifact["uri"]},
        )
        assert download.status_code == 200
        assert download.json()["data"]["url"].startswith(
            "https://download.example/artifact-bucket/"
        )

        rejected = client.post(
            f"/api/compute/sessions/{data['id']}/artifacts/download",
            headers=auth_headers,
            json={"artifact_uri": "obs://artifact-bucket/not-listed.pt"},
        )
        assert rejected.status_code == 404
    finally:
        get_settings.cache_clear()


def test_failed_cloud_submission_marks_linked_training_job_failed(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    from app.services.compute_providers.provider_registry import ProviderResult

    values = {
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
        "HW_AK": "test-ak",
        "HW_SK": "test-sk",
        "MODELARTS_PROJECT_ID": "project-id",
        "MODELARTS_ENDPOINT": "https://modelarts.example.com",
        "MODELARTS_FLAVOR_ID": "modelarts.test.flavor",
        "MODELARTS_FLAVOR_MAP": '{"V100":"modelarts.test.flavor"}',
        "HUAWEI_OBS_DATA_BUCKET": "data-bucket",
        "HUAWEI_OBS_ARTIFACT_BUCKET": "artifact-bucket",
        "HUAWEI_OBS_CODE_URI": "obs://data-bucket/wave/code/yolo/",
        "MODELARTS_PROJECT_TRAINING_ENABLED": "false",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(
        "app.routers.compute.submit_job",
        lambda provider, payload, settings=None: ProviderResult(
            ok=False,
            provider=provider,
            mode="live",
            status="failed",
            errors=["ModelArts rejected the selected flavor"],
        ),
    )
    get_settings.cache_clear()
    try:
        linked_job = client.post(
            "/api/jobs",
            headers=auth_headers,
            json={"name": "failed-modelarts-submission"},
        )
        assert linked_job.status_code == 200
        linked_job_id = linked_job.json()["data"]["id"]

        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "huawei-modelarts-v100",
                "max_hours": 1,
                "job_id": linked_job_id,
            },
        )

        assert created.status_code == 502
        refreshed = client.get(f"/api/jobs/{linked_job_id}", headers=auth_headers)
        assert refreshed.status_code == 200
        data = refreshed.json()["data"]
        assert data["status"] == "failed"
        assert data["metrics_summary"]["cloud_submission"] == {
            "status": "failed",
            "error": "ModelArts rejected the selected flavor",
        }
        sessions = client.get(
            f"/api/compute/sessions?job_id={linked_job_id}",
            headers=auth_headers,
        )
        assert sessions.status_code == 200
        assert sessions.json()["data"] == []
    finally:
        get_settings.cache_clear()


def test_live_preflight_payload_is_redacted_and_non_executing(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "image-test")
    monkeypatch.setenv("AUTODL_GPU_SPEC_UUID_RTX_4090", "v-48g")
    get_settings.cache_clear()
    try:
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=1024),
                "sku_id": "autodl-rtx-4090",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200
        payload = created.json()["data"]["provider_payload"]
        assert payload["mode"] == "live_preflight_ready"
        assert payload["live_ready"] is True
        assert payload["request_preview"]["headers"]["Authorization"] == "***"
        assert "autodl-secret-token" not in str(payload)
        assert payload["request_preview"]["body"]["gpu_spec_uuid"] == "v-48g"
    finally:
        get_settings.cache_clear()


def test_autodl_real_create_uses_server_token_and_task_image(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    created_payloads: list[dict[str, Any]] = []

    class FakeAutoDLClient:
        def __init__(self, settings):
            self.settings = settings

        def wallet_balance(self):
            return {
                "code": "Success",
                "data": {
                    "assets": 1_000_000,
                    "accumulate": 0,
                    "voucher_balance": 0,
                },
                "msg": "",
            }

        def create_instance(self, payload):
            created_payloads.append(payload)
            return {
                "code": "Success",
                "data": "pro-test-instance",
                "msg": "",
                "request_id": "req-test",
            }

    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "true")
    monkeypatch.setenv("AUTODL_SMOKE_TRAINING", "true")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "")
    monkeypatch.setenv("AUTODL_GPU_SPEC_UUID_RTX_4090", "v-48g")
    monkeypatch.setattr("app.routers.compute.AutoDLClient", FakeAutoDLClient)
    get_settings.cache_clear()
    try:
        spec = _detect_spec(imgsz=1024)
        spec["compute"]["image_id"] = "image-task-selected"
        spec["compute"]["image_label"] = "Task selected image"
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": spec,
                "sku_id": "autodl-rtx-4090",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200
        data = created.json()["data"]
        assert data["status"] == "starting"
        assert data["instance_id"] == "pro-test-instance"
        assert data["provider_payload"]["mode"] == "live_create_submitted"
        assert data["provider_payload"]["autodl_instance_uuid"] == "pro-test-instance"
        assert data["provider_payload"]["billing"] == {
            "source": "autodl_wallet",
            "local_mock_hold_applied": False,
        }
        assert "autodl-secret-token" not in str(data)
        assert created_payloads[0]["image_uuid"] == "image-task-selected"
        assert created_payloads[0]["gpu_spec_uuid"] == "v-48g"
        assert "coco8.yaml" in created_payloads[0]["start_command"]
        assert "trainstudio-smoke.log" in created_payloads[0]["start_command"]
        assert "ultralytics" in created_payloads[0]["start_command"]
        account = client.get("/api/compute/account", headers=auth_headers).json()[
            "data"
        ]
        assert account["frozen_cents"] == 0
    finally:
        get_settings.cache_clear()


def test_autodl_preflight_uses_selected_gpu_spec(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "false")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "image-test")
    monkeypatch.setenv("AUTODL_GPU_SPEC_UUID_RTX_4080", "v-32g-test")
    monkeypatch.delenv("AUTODL_GPU_SPEC_UUID_RTX_4090", raising=False)
    get_settings.cache_clear()
    try:
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "autodl-rtx-4080",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200
        payload = created.json()["data"]["provider_payload"]
        assert payload["mode"] == "live_preflight_ready"
        assert payload["live_ready"] is True
        assert payload["missing"] == []
        assert payload["request_preview"]["body"]["gpu_spec_uuid"] == "v-32g-test"
        assert "AUTODL_GPU_SPEC_UUID_RTX_4090" not in str(payload)
    finally:
        get_settings.cache_clear()


def test_real_compute_session_power_off_then_release(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    calls: list[tuple[str, str]] = []
    provider_states = iter(["running", "running", "shutdown", "shutdown"])

    class FakeAutoDLClient:
        def __init__(self, settings):
            self.settings = settings

        def wallet_balance(self):
            return {
                "code": "Success",
                "data": {
                    "assets": 1_000_000,
                    "accumulate": 0,
                    "voucher_balance": 0,
                },
                "msg": "",
            }

        def create_instance(self, payload):
            calls.append(("create", payload["gpu_spec_uuid"]))
            return {"code": "Success", "data": "pro-lifecycle-test", "msg": ""}

        def status(self, instance_uuid):
            calls.append(("status", instance_uuid))
            return {"code": "Success", "data": next(provider_states)}

        def power_off(self, instance_uuid):
            calls.append(("power_off", instance_uuid))
            return {"code": "Success", "data": instance_uuid}

        def release(self, instance_uuid):
            calls.append(("release", instance_uuid))
            return {"code": "Success", "data": instance_uuid}

    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "true")
    monkeypatch.setenv("AUTODL_SMOKE_TRAINING", "true")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "image-test")
    monkeypatch.setenv("AUTODL_GPU_SPEC_UUID_RTX_4090", "v-48g")
    monkeypatch.setattr("app.routers.compute.AutoDLClient", FakeAutoDLClient)
    get_settings.cache_clear()
    try:
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "autodl-rtx-4090",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200
        session_id = created.json()["data"]["id"]

        release_while_running = client.post(
            f"/api/compute/sessions/{session_id}/release",
            headers=auth_headers,
        )
        assert release_while_running.status_code == 409
        assert "先关闭" in release_while_running.json()["detail"]

        powered_off = client.post(
            f"/api/compute/sessions/{session_id}/power-off",
            headers=auth_headers,
        )
        assert powered_off.status_code == 200
        stopped = powered_off.json()["data"]
        assert stopped["status"] == "stopped"
        assert stopped["provider_payload"]["lifecycle"]["power_off"]["state"] == (
            "completed"
        )
        assert ("power_off", "pro-lifecycle-test") in calls

        released = client.post(
            f"/api/compute/sessions/{session_id}/release",
            headers=auth_headers,
        )
        assert released.status_code == 200
        released_data = released.json()["data"]
        assert released_data["status"] == "released"
        assert released_data["provider_payload"]["lifecycle"]["release"]["state"] == (
            "completed"
        )
        assert calls.count(("release", "pro-lifecycle-test")) == 1

        released_again = client.post(
            f"/api/compute/sessions/{session_id}/release",
            headers=auth_headers,
        )
        assert released_again.status_code == 200
        assert released_again.json()["data"]["status"] == "released"
        assert calls.count(("release", "pro-lifecycle-test")) == 1
    finally:
        get_settings.cache_clear()


def test_real_lifecycle_rejects_simulation_session(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/compute/sessions",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=640),
            "sku_id": "autodl-rtx-4090",
            "max_hours": 1,
        },
    )
    assert created.status_code == 200
    session_id = created.json()["data"]["id"]

    powered_off = client.post(
        f"/api/compute/sessions/{session_id}/power-off",
        headers=auth_headers,
    )
    assert powered_off.status_code == 409


def test_autodl_lifecycle_routes_use_server_token_and_redact(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    calls: list[tuple[str, tuple[Any, ...]]] = []

    class FakeAutoDLClient:
        def __init__(self, settings):
            self.settings = settings

        def list_instances(self, page_index=1, page_size=10):
            calls.append(("list", (page_index, page_size, self.settings.autodl_token)))
            return {
                "code": "Success",
                "data": {
                    "list": [
                        {
                            "uuid": "pro-test-instance",
                            "jupyter_token": "jupyter-secret",
                        }
                    ]
                },
            }

        def list_private_images(self, page_index=1, page_size=10):
            calls.append(("images", (page_index, page_size)))
            return {
                "code": "Success",
                "data": {"list": [{"image_uuid": "image-test", "name": "wave"}]},
            }

        def status(self, instance_uuid):
            calls.append(("status", (instance_uuid,)))
            return {"code": "Success", "data": "running"}

        def snapshot(self, instance_uuid):
            calls.append(("snapshot", (instance_uuid,)))
            return {
                "code": "Success",
                "data": {
                    "instance_uuid": instance_uuid,
                    "ssh_command": "ssh root@test",
                    "root_password": "root-secret",
                    "nested": {"api_token": "nested-secret"},
                },
            }

        def power_on(self, instance_uuid, *, start_command=None):
            calls.append(("power_on", (instance_uuid, start_command)))
            return {
                "code": "Success",
                "data": {
                    "instance_uuid": instance_uuid,
                    "start_command": start_command,
                    "temporary_secret": "power-secret",
                },
            }

        def power_off(self, instance_uuid):
            calls.append(("power_off", (instance_uuid,)))
            return {"code": "Success", "data": instance_uuid}

        def release(self, instance_uuid):
            calls.append(("release", (instance_uuid,)))
            return {"code": "Success", "data": instance_uuid}

    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "true")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setattr("app.routers.compute.AutoDLClient", FakeAutoDLClient)
    get_settings.cache_clear()
    try:
        instances = client.get(
            "/api/compute/autodl/instances",
            headers=auth_headers,
        )
        assert instances.status_code == 200
        assert instances.json()["data"] == [
            {
                "uuid": "pro-test-instance",
                "jupyter_token": "***",
            }
        ]

        images = client.get(
            "/api/compute/autodl/images/private",
            headers=auth_headers,
        )
        assert images.status_code == 200
        assert images.json()["data"]["data"]["list"][0]["image_uuid"] == "image-test"

        status = client.get(
            "/api/compute/autodl/instances/pro-test-instance/status",
            headers=auth_headers,
        )
        assert status.status_code == 200
        assert status.json()["data"]["data"] == "running"

        snapshot = client.get(
            "/api/compute/autodl/instances/pro-test-instance/snapshot",
            headers=auth_headers,
        )
        assert snapshot.status_code == 200
        snapshot_data = snapshot.json()["data"]["data"]
        assert snapshot_data["root_password"] == "***"
        assert snapshot_data["nested"]["api_token"] == "***"

        powered_on = client.post(
            "/api/compute/autodl/instances/pro-test-instance/power-on",
            headers=auth_headers,
            json={"start_command": "nvidia-smi && sleep 600"},
        )
        assert powered_on.status_code == 200
        assert powered_on.json()["data"]["data"]["temporary_secret"] == "***"

        powered_off = client.post(
            "/api/compute/autodl/instances/pro-test-instance/power-off",
            headers=auth_headers,
        )
        assert powered_off.status_code == 200

        released = client.post(
            "/api/compute/autodl/instances/pro-test-instance/release",
            headers=auth_headers,
        )
        assert released.status_code == 200

        assert ("power_on", ("pro-test-instance", "nvidia-smi && sleep 600")) in calls
        assert "autodl-secret-token" not in str(instances.json())
        assert "root-secret" not in str(snapshot.json())
        assert "jupyter-secret" not in str(instances.json())
        assert "power-secret" not in str(powered_on.json())
    finally:
        get_settings.cache_clear()


def test_autodl_power_on_requires_real_create_switch(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "false")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    get_settings.cache_clear()
    try:
        res = client.post(
            "/api/compute/autodl/instances/pro-test-instance/power-on",
            headers=auth_headers,
            json={"start_command": "sleep 600"},
        )
        assert res.status_code == 409
        assert "AUTODL_ENABLE_REAL_CREATE" in res.json()["detail"]
    finally:
        get_settings.cache_clear()


def test_huawei_zero_bss_balance_does_not_block_modelarts_submission(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    from app.services.compute_providers.provider_registry import ProviderResult
    from app.services.modelarts_project_training import PreparedModelArtsDataset

    submitted_payloads: list[dict[str, Any]] = []

    class FakeHuaweiBillingClient:
        def __init__(self, settings):
            self.settings = settings

        @property
        def configured(self) -> bool:
            return True

        def account_balance(self) -> dict[str, Any]:
            return {
                "currency": "CNY",
                "account_balances": [],
                "debt_amount": "0",
            }

    values = {
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
        "HUAWEI_BILLING_ENABLED": "true",
        "MODELARTS_PROJECT_TRAINING_ENABLED": "true",
        "HW_AK": "test-ak",
        "HW_SK": "test-sk",
        "MODELARTS_PROJECT_ID": "project-id",
        "MODELARTS_ENDPOINT": "https://modelarts.example.com",
        "MODELARTS_FLAVOR_ID": "modelarts.test.flavor",
        "MODELARTS_FLAVOR_MAP": '{"V100":"modelarts.test.flavor"}',
        "HUAWEI_OBS_DATA_BUCKET": "data-bucket",
        "HUAWEI_OBS_ARTIFACT_BUCKET": "artifact-bucket",
        "HUAWEI_OBS_CODE_URI": "obs://data-bucket/wave/code/yolo",
        "HUAWEI_SWR_IMAGE": "swr.example.com/wave/train:test",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(
        "app.routers.compute.HuaweiBillingClient", FakeHuaweiBillingClient
    )

    monkeypatch.setattr(
        "app.routers.compute.prepare_modelarts_yolo_training",
        lambda db, owner_id, task_spec, run_key, settings: PreparedModelArtsDataset(
            dataset_id=task_spec.dataset.id,
            image_count=8,
            box_count=8,
            class_names=["drone"],
            archive_bytes=4096,
            object_count=17,
            data_uri="obs://data-bucket/wave/datasets/project/v1/",
            code_uri="obs://data-bucket/wave/code/yolo/",
            boot_file="modelarts_yolo_train.py",
        ),
    )

    def fake_submit(provider, payload, settings=None):
        from copy import deepcopy

        _ = settings
        submitted_payloads.append(deepcopy(payload))
        return ProviderResult(
            ok=True,
            provider=provider,
            mode="live",
            remote_job_id="modelarts-zero-balance-job",
            status="queued",
        )

    monkeypatch.setattr(
        "app.routers.compute.submit_job",
        fake_submit,
    )
    get_settings.cache_clear()
    try:
        quote = client.post(
            "/api/compute/quote",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "provider": "huawei_cloud",
                "chip": "V100",
                "max_hours": 1,
            },
        )
        assert quote.status_code == 200
        assert quote.json()["data"]["enough_balance"] is None

        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "huawei-modelarts-v100",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200, created.text
        assert created.json()["data"]["instance_id"] == "modelarts-zero-balance-job"
        submitted_payload = submitted_payloads[-1]
        assert submitted_payload["algorithm"]["boot_file"].endswith(
            "/modelarts_yolo_train.py"
        )
        assert (
            submitted_payload["algorithm"]["inputs"][0]["remote"]["obs"]["obs_url"]
            == "obs://data-bucket/wave/datasets/project/v1/"
        )
    finally:
        get_settings.cache_clear()


def test_huawei_session_uses_current_users_encrypted_credentials(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    from app.services.compute_providers.provider_registry import ProviderResult
    from app.services.modelarts_project_training import PreparedModelArtsDataset

    expected_ak = "user-ak-1234"
    expected_sk = "user-secret-key-123456"
    observed: dict[str, tuple[str | None, str | None]] = {}

    class FakeHuaweiBillingClient:
        def __init__(self, settings):
            observed["billing"] = (settings.hw_ak, settings.hw_sk)

        @property
        def configured(self) -> bool:
            return True

        def account_balance(self) -> dict[str, Any]:
            return {"currency": "CNY", "account_balances": [], "debt_amount": "0"}

    values = {
        "CREDENTIAL_ENCRYPTION_KEY": Fernet.generate_key().decode(),
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
        "HUAWEI_BILLING_ENABLED": "true",
        "MODELARTS_PROJECT_TRAINING_ENABLED": "true",
        "MODELARTS_PROJECT_ID": "project-id",
        "MODELARTS_ENDPOINT": "https://modelarts.example.com",
        "MODELARTS_FLAVOR_ID": "modelarts.test.flavor",
        "MODELARTS_FLAVOR_MAP": '{"V100":"modelarts.test.flavor"}',
        "MODELARTS_ENGINE_ID": "engine-id",
        "HUAWEI_OBS_DATA_BUCKET": "data-bucket",
        "HUAWEI_OBS_ARTIFACT_BUCKET": "artifact-bucket",
        "HUAWEI_OBS_CODE_URI": "obs://data-bucket/wave/code/yolo",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("HW_AK", raising=False)
    monkeypatch.delenv("HW_SK", raising=False)
    monkeypatch.setattr(
        "app.routers.compute.HuaweiBillingClient", FakeHuaweiBillingClient
    )

    def fake_prepare(db, owner_id, task_spec, run_key, settings):
        _ = db, owner_id, run_key
        observed["prepare"] = (settings.hw_ak, settings.hw_sk)
        return PreparedModelArtsDataset(
            dataset_id=task_spec.dataset.id,
            image_count=8,
            box_count=8,
            class_names=["drone"],
            archive_bytes=4096,
            object_count=17,
            data_uri="obs://data-bucket/wave/datasets/project/v1/",
            code_uri="obs://data-bucket/wave/code/yolo/",
            boot_file="modelarts_yolo_train.py",
        )

    def fake_submit(provider, payload, settings=None):
        _ = provider, payload
        observed["submit"] = (settings.hw_ak, settings.hw_sk)
        return ProviderResult(
            ok=True,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id="modelarts-user-credential-job",
            status="queued",
        )

    monkeypatch.setattr(
        "app.routers.compute.prepare_modelarts_yolo_training", fake_prepare
    )
    monkeypatch.setattr("app.routers.compute.submit_job", fake_submit)
    get_settings.cache_clear()
    try:
        saved = client.put(
            "/api/storage/huawei",
            headers=auth_headers,
            json={"access_key": expected_ak, "secret_key": expected_sk},
        )
        assert saved.status_code == 200, saved.text
        assert expected_ak not in saved.text
        assert expected_sk not in saved.text

        status = client.get("/api/compute/providers/status", headers=auth_headers)
        assert status.status_code == 200
        assert status.json()["data"]["providers"]["huawei_cloud"]["configured"]

        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "huawei-modelarts-v100",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200, created.text
        assert created.json()["data"]["instance_id"] == (
            "modelarts-user-credential-job"
        )
        assert observed == {
            "billing": (expected_ak, expected_sk),
            "prepare": (expected_ak, expected_sk),
            "submit": (expected_ak, expected_sk),
        }
    finally:
        get_settings.cache_clear()


def test_aliyun_project_training_submits_uploaded_dataset_and_output_mounts(
    client: TestClient, auth_headers: dict[str, str], monkeypatch
) -> None:
    from copy import deepcopy

    from app.services.aliyun_project_training import PreparedAliyunDataset
    from app.services.compute_providers.provider_registry import ProviderResult

    submitted_payloads: list[dict[str, Any]] = []
    values = {
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
        "ALIYUN_PROJECT_TRAINING_ENABLED": "true",
        "ALIYUN_ACCESS_KEY_ID": "test-ak",
        "ALIYUN_ACCESS_KEY_SECRET": "test-sk",
        "ALIYUN_REGION": "cn-hangzhou",
        "ALIYUN_PAI_WORKSPACE_ID": "ws-test",
        "ALIYUN_PAI_ECS_SPEC": "ecs.gn7i-c8g1.2xlarge",
        "ALIYUN_OSS_DATA_URI": "oss://data-bucket/base/",
        "ALIYUN_OSS_ARTIFACT_URI": "oss://artifact-bucket/base/",
        "ALIYUN_ACR_IMAGE": "registry.example.com/wave/yolo:test",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(
        "app.routers.compute.prepare_aliyun_yolo_training",
        lambda db, owner_id, task_spec, run_key, settings: PreparedAliyunDataset(
            dataset_id=task_spec.dataset.id,
            image_count=8,
            box_count=8,
            class_names=["drone"],
            archive_bytes=4096,
            object_count=19,
            data_uri=(
                "oss://data-bucket.oss-cn-hangzhou-internal.aliyuncs.com/"
                "wave/datasets/project/v1/"
            ),
            artifact_uri=(
                "oss://artifact-bucket.oss-cn-hangzhou-internal.aliyuncs.com/"
                "wave/jobs/wave-detect-run/output/"
            ),
            command="python /mnt/data/code/aliyun_yolo_train.py --output /mnt/output",
        ),
    )

    def fake_submit(provider, payload, settings=None):
        _ = settings
        submitted_payloads.append(deepcopy(payload))
        return ProviderResult(
            ok=True,
            provider=provider,
            mode="live",
            remote_job_id="pai-yolo-job",
            status="queued",
        )

    monkeypatch.setattr("app.routers.compute.submit_job", fake_submit)
    get_settings.cache_clear()
    try:
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=320),
                "sku_id": "aliyun-rtx-3090",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200, created.text
        data = created.json()["data"]
        assert data["instance_id"] == "pai-yolo-job"
        assert data["provider_payload"]["training"]["mode"] == ("project_dataset_yolo")
        payload = submitted_payloads[-1]
        assert payload["UserCommand"].startswith(
            "python /mnt/data/code/aliyun_yolo_train.py"
        )
        assert payload["DataSources"][0]["MountPath"] == "/mnt/data"
        assert payload["DataSources"][1]["MountPath"] == "/mnt/output"
        assert payload["DataSources"][1]["MountAccess"] == "RW"
    finally:
        get_settings.cache_clear()


def test_failed_provider_log_tail_preserves_python_error_context() -> None:
    from app.routers.compute import _provider_log_tail

    logs = (
        ("startup line\n" * 1200)
        + "Traceback (most recent call last):\n"
        + "  File wave_train.py, line 1\n"
        + "NotImplementedError: Optimizer adamw not implemented.\n"
        + ("provider cleanup line\n" * 1200)
    )

    result = _provider_log_tail(logs, "failed")

    assert len(result) <= 12000
    assert "NotImplementedError: Optimizer adamw not implemented." in result
    assert "provider terminal tail" in result


def test_linked_compute_session_creation_is_idempotent(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    job = client.post(
        "/api/jobs", headers=auth_headers, json={"name": "idempotent-compute-job"}
    )
    assert job.status_code == 200
    payload = {
        "task_spec": _detect_spec(imgsz=640),
        "sku_id": "huawei-modelarts-v100",
        "max_hours": 1,
        "job_id": job.json()["data"]["id"],
    }

    first = client.post("/api/compute/sessions", headers=auth_headers, json=payload)
    replay = client.post("/api/compute/sessions", headers=auth_headers, json=payload)

    assert first.status_code == 200
    assert replay.status_code == 200
    assert first.json()["data"]["id"] == replay.json()["data"]["id"]
    assert first.json()["data"]["idempotent_replay"] is False
    assert replay.json()["data"]["idempotent_replay"] is True

    changed = {**payload, "task_spec": _detect_spec(imgsz=320)}
    conflict = client.post("/api/compute/sessions", headers=auth_headers, json=changed)
    assert conflict.status_code == 409


def test_compute_sessions_can_be_recovered_by_linked_job(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    first_job = client.post(
        "/api/jobs", headers=auth_headers, json={"name": "recover-first"}
    ).json()["data"]
    second_job = client.post(
        "/api/jobs", headers=auth_headers, json={"name": "recover-second"}
    ).json()["data"]
    first = client.post(
        "/api/compute/sessions",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=640),
            "sku_id": "huawei-modelarts-v100",
            "max_hours": 1,
            "job_id": first_job["id"],
        },
    ).json()["data"]
    client.post(
        "/api/compute/sessions",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=320),
            "sku_id": "huawei-modelarts-v100",
            "max_hours": 1,
            "job_id": second_job["id"],
        },
    )

    response = client.get(
        "/api/compute/sessions",
        headers=auth_headers,
        params={"job_id": first_job["id"], "limit": 1},
    )

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["data"]] == [first["id"]]


def test_job_sync_worker_updates_linked_session_without_browser_polling(
    client: TestClient,
    auth_headers: dict[str, str],
    db,
    monkeypatch,
) -> None:
    from app.config import Settings
    from app.services.compute_providers.provider_registry import ProviderResult
    from app.tasks.job_sync_worker import JobSyncWorker

    job_data = client.post(
        "/api/jobs", headers=auth_headers, json={"name": "background-sync"}
    ).json()["data"]
    session_data = client.post(
        "/api/compute/sessions",
        headers=auth_headers,
        json={
            "task_spec": _detect_spec(imgsz=640),
            "sku_id": "huawei-modelarts-v100",
            "max_hours": 1,
            "job_id": job_data["id"],
        },
    ).json()["data"]
    job = db.get(TrainingJob, job_data["id"])
    session = db.get(ComputeSession, session_data["id"])
    assert job is not None and session is not None
    job.mode = "cloud"
    job.status = "running"
    job.remote_job_id = "modelarts-background-job"
    job.config_json = json.dumps(
        {"task_spec": {"compute": {"provider": "huawei_modelarts"}}}
    )
    session.status = "running"
    session.instance_id = job.remote_job_id
    db.commit()

    settings = Settings(wave_compute_provider_mode="live")
    monkeypatch.setattr(
        "app.tasks.job_sync_worker.settings_with_user_huawei_credentials",
        lambda *_args, **_kwargs: settings,
    )
    monkeypatch.setattr(
        "app.services.compute_providers.provider_registry.get_mode",
        lambda: "live",
    )
    monkeypatch.setattr(
        "app.services.compute_providers.provider_registry.query_job_status",
        lambda *_args, **_kwargs: ProviderResult(
            ok=True,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id="modelarts-background-job",
            status="succeeded",
            data={"raw_status": "Completed", "modelarts_logs": {"content": "done"}},
        ),
    )
    monkeypatch.setattr(
        "app.routers.compute._artifact_listing_from_uri",
        lambda *_args, **_kwargs: [],
    )

    JobSyncWorker(interval_seconds=999).run_once()

    db.expire_all()
    updated_job = db.get(TrainingJob, job.id)
    updated_session = db.get(ComputeSession, session.id)
    assert updated_job is not None and updated_session is not None
    assert updated_job.status == "succeeded"
    assert updated_session.status == "succeeded"
    snapshot = json.loads(updated_job.metrics_snapshot_json or "{}")
    assert snapshot["deployment_ready"] is False
    assert "ONNX" in snapshot["deployment_blocker"]


def _detect_spec(imgsz: int) -> dict[str, Any]:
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
            "imgsz": imgsz,
            "optimizer": "adamw",
            "lr": 0.001,
            "workers": 2,
            "seed": 42,
        },
        "compression": {
            "distill": {"enabled": False, "teacher_model": None},
            "prune": {
                "enabled": False,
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
