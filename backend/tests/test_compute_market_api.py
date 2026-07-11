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
        assert "autodl-secret-token" not in str(data)
        assert created_payloads[0]["image_uuid"] == "image-task-selected"
        assert created_payloads[0]["gpu_spec_uuid"] == "v-48g"
        assert "coco8.yaml" in created_payloads[0]["start_command"]
        assert "trainstudio-smoke.log" in created_payloads[0]["start_command"]
        assert "ultralytics" in created_payloads[0]["start_command"]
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
