from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.config import get_settings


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
    assert set(data["providers"]) == {"autodl", "huawei_cloud", "aliyun_cloud"}
    assert "AUTODL_TOKEN" in data["providers"]["autodl"]["missing"]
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
        assert readiness["missing"] == []
        assert "MODELARTS_RUNTIME" in readiness["required"]
    finally:
        get_settings.cache_clear()


def test_modelarts_artifact_listing_uses_frontend_shape(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.routers.compute.list_bucket_objects",
        lambda bucket, prefix, region=None: [
            {"key": f"{prefix}/", "size": 0},
            {"key": f"{prefix}/result.csv", "size": 42},
        ],
    )
    from app.routers.compute import _artifact_listing_from_uri

    artifacts = _artifact_listing_from_uri(
        "obs://artifact-bucket/wave/jobs/test/output/"
    )

    assert artifacts == [
        {
            "key": "wave/jobs/test/output/result.csv",
            "size": 42,
            "name": "result.csv",
            "path": "obs://artifact-bucket/wave/jobs/test/output/result.csv",
            "uri": "obs://artifact-bucket/wave/jobs/test/output/result.csv",
        }
    ]


def test_aliyun_artifact_listing_uses_frontend_shape(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.routers.compute.list_oss_objects",
        lambda uri: [{"key": "wave/jobs/test/result.csv", "size": 21}],
    )
    from app.routers.compute import _artifact_listing_from_uri

    artifacts = _artifact_listing_from_uri("oss://artifact-bucket/wave/jobs/test/")

    assert artifacts == [
        {
            "key": "wave/jobs/test/result.csv",
            "size": 21,
            "name": "result.csv",
            "path": "oss://artifact-bucket/wave/jobs/test/result.csv",
            "uri": "oss://artifact-bucket/wave/jobs/test/result.csv",
        }
    ]


def test_aliyun_session_lifecycle_exposes_logs_events_and_artifacts(
    client: TestClient, auth_headers: dict[str, str], monkeypatch, tmp_path
) -> None:
    from app.services.autodl_project_training import PreparedAutoDLDataset
    from app.services.compute_providers.provider_registry import ProviderResult

    values = {
        "WAVE_COMPUTE_PROVIDER_MODE": "live",
        "ALIYUN_ENABLE_REAL_CREATE": "true",
        "ALIYUN_PROJECT_TRAINING_ENABLED": "true",
        "ALIYUN_REGION": "cn-hangzhou",
        "ALIYUN_ACCESS_KEY_ID": "test-ak",
        "ALIYUN_ACCESS_KEY_SECRET": "test-sk",
        "ALIYUN_PAI_WORKSPACE_ID": "workspace-1",
        "ALIYUN_PAI_ECS_SPEC_MAP": ('{"RTX 4090":"ecs.gn7i-c8g1.2xlarge"}'),
        "ALIYUN_OSS_DATA_URI": "oss://data-bucket/wave/data/",
        "ALIYUN_OSS_ARTIFACT_URI": "oss://artifact-bucket/wave/output/",
        "ALIYUN_ACR_IMAGE": "registry.example.com/wave/train:test",
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("ALIYUN_PAI_ECS_SPEC", raising=False)
    submitted: list[dict[str, Any]] = []
    archive = tmp_path / "dataset.zip"
    archive.write_bytes(b"test-archive")
    monkeypatch.setattr(
        "app.routers.compute.prepare_autodl_yolo_dataset",
        lambda *args, **kwargs: PreparedAutoDLDataset(
            archive_path=str(archive),
            dataset_id="dataset-1",
            image_count=2,
            box_count=2,
            class_names=["object"],
            archive_bytes=archive.stat().st_size,
        ),
    )
    monkeypatch.setattr(
        "app.routers.compute.upload_oss_file",
        lambda local_path, destination_uri, **kwargs: destination_uri,
    )

    def fake_submit(provider, payload, settings=None):
        submitted.append(payload)
        return ProviderResult(
            ok=True,
            provider=provider,
            mode="live",
            remote_job_id="dlc-job-1",
            status="queued",
        )

    monkeypatch.setattr("app.routers.compute.submit_job", fake_submit)
    monkeypatch.setattr(
        "app.routers.compute.query_job_status",
        lambda provider, job_id: ProviderResult(
            ok=True,
            provider=provider,
            mode="live",
            remote_job_id=job_id,
            status="succeeded",
            data={
                "raw_status": "Succeeded",
                "aliyun_events": ["job running", "job succeeded"],
                "aliyun_logs": ["epoch=1 loss=0.5", "training complete"],
            },
        ),
    )
    monkeypatch.setattr(
        "app.routers.compute.list_oss_objects",
        lambda uri: [{"key": "wave/output/wave-detect/result.csv", "size": 21}],
    )
    get_settings.cache_clear()
    try:
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "aliyun-rtx-4090",
                "max_hours": 1,
            },
        )
        assert created.status_code == 200
        assert submitted[0]["JobSpecs"][0]["EcsSpec"] == ("ecs.gn7i-c8g1.2xlarge")
        assert submitted[0]["DataSources"][0]["Uri"].startswith(
            "oss://data-bucket/wave/data/wave-detect-"
        )
        assert "--data /tmp/wave-dataset/dataset" in submitted[0]["UserCommand"]

        refreshed = client.get(
            f"/api/compute/sessions/{created.json()['data']['id']}",
            headers=auth_headers,
        )

        assert refreshed.status_code == 200
        data = refreshed.json()["data"]
        assert data["status"] == "succeeded"
        training = data["provider_payload"]["training"]
        assert training["message"] == "PAI-DLC status: Succeeded"
        assert training["events"] == ["job running", "job succeeded"]
        assert training["log_tail"].endswith("training complete")
        assert training["artifacts"][0]["uri"].startswith("oss://artifact-bucket/")
    finally:
        get_settings.cache_clear()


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
        "HUAWEI_OBS_DATA_BUCKET": "data-bucket",
        "HUAWEI_OBS_ARTIFACT_BUCKET": "artifact-bucket",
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
        lambda provider, job_id: ProviderResult(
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
        lambda bucket, prefix, region=None: [
            {"key": f"{prefix}/", "size": 0},
            {"key": f"{prefix}/result.csv", "size": 42},
        ],
    )
    get_settings.cache_clear()
    try:
        created = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": _detect_spec(imgsz=640),
                "sku_id": "huawei-rtx-3080",
                "max_hours": 1,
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
        assert training["artifacts"] == [
            {
                "key": "wave/jobs/wave-detect/output/result.csv",
                "size": 42,
                "name": "result.csv",
                "path": (
                    "obs://artifact-bucket/wave/jobs/wave-detect/output/result.csv"
                ),
                "uri": (
                    "obs://artifact-bucket/wave/jobs/wave-detect/output/result.csv"
                ),
            }
        ]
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
        assert instances.json()["data"]["data"]["list"][0]["jupyter_token"] == "***"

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
