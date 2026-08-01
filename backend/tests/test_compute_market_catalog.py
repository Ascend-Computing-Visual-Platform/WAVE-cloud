from fastapi.testclient import TestClient

from app.config import get_settings
from app.services.compute_market import get_sku
from app.services.compute_providers.autodl import AutoDLError


def test_autodl_3090_catalog_matches_pro_48g_specification() -> None:
    sku = get_sku("autodl-rtx-3090")

    assert sku is not None
    assert sku.chip == "RTX 3090"
    assert sku.gpu_memory_gb == 48


def test_autodl_catalog_covers_all_public_pro_specifications() -> None:
    expected = {
        "autodl-h800": ("H800", 80),
        "autodl-rtx-pro-6000": ("RTX PRO 6000", 96),
        "autodl-rtx-4080": ("RTX 4080", 32),
        "autodl-rtx-3090": ("RTX 3090", 48),
        "autodl-rtx-4090": ("RTX 4090", 48),
        "autodl-rtx-5090": ("RTX 5090", 32),
        "autodl-rtx-4090d": ("RTX 4090D", 24),
    }

    for sku_id, (chip, memory_gb) in expected.items():
        sku = get_sku(sku_id)
        assert sku is not None
        assert sku.chip == chip
        assert sku.gpu_memory_gb == memory_gb

    assert get_sku("autodl-rtx-3080") is None
    assert get_sku("autodl-rtx-5090d") is None


def test_provider_status_has_public_default_spec_for_each_supported_gpu(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    expected = {
        "H800": "AUTODL_GPU_SPEC_UUID_H800",
        "RTX PRO 6000": "AUTODL_GPU_SPEC_UUID_RTX_PRO_6000",
        "RTX 4080": "AUTODL_GPU_SPEC_UUID_RTX_4080",
        "RTX 3090": "AUTODL_GPU_SPEC_UUID_RTX_3090",
        "RTX 4090": "AUTODL_GPU_SPEC_UUID_RTX_4090",
        "RTX 5090": "AUTODL_GPU_SPEC_UUID_RTX_5090",
        "RTX 4090D": "AUTODL_GPU_SPEC_UUID_RTX_4090D",
    }
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "base-image-l2t43iu6uk")
    for env_name in expected.values():
        monkeypatch.delenv(env_name, raising=False)
    get_settings.cache_clear()
    try:
        for chip, env_name in expected.items():
            response = client.get(
                "/api/compute/providers/status",
                headers=auth_headers,
                params={"chip": chip},
            )
            assert response.status_code == 200
            readiness = response.json()["data"]["providers"]["autodl"]
            assert readiness["configured"] is True
            assert readiness["missing"] == []
            assert env_name in readiness["required"]
    finally:
        get_settings.cache_clear()


def test_provider_status_uses_selected_autodl_chip(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "base-image-l2t43iu6uk")
    monkeypatch.setenv("AUTODL_GPU_SPEC_UUID_RTX_3090", "v-48g-350w")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "true")
    monkeypatch.delenv("AUTODL_GPU_SPEC_UUID_RTX_4090", raising=False)
    get_settings.cache_clear()
    try:
        response = client.get(
            "/api/compute/providers/status",
            headers=auth_headers,
            params={"chip": "RTX 3090"},
        )

        assert response.status_code == 200
        data = response.json()["data"]
        readiness = data["providers"]["autodl"]
        assert data["autodl_real_create_enabled"] is True
        assert readiness["configured"] is True
        assert readiness["missing"] == []
        assert "AUTODL_GPU_SPEC_UUID_RTX_3090" in readiness["required"]
        assert "AUTODL_GPU_SPEC_UUID_RTX_4090" not in readiness["required"]
    finally:
        get_settings.cache_clear()


def test_autodl_no_stock_is_reported_as_conflict(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    class NoStockAutoDLClient:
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
            raise AutoDLError("当前算力规格暂无库存，请修改配置或稍后重试")

    monkeypatch.setenv("WAVE_COMPUTE_PROVIDER_MODE", "live")
    monkeypatch.setenv("AUTODL_ENABLE_REAL_CREATE", "true")
    monkeypatch.setenv("AUTODL_TOKEN", "autodl-secret-token")
    monkeypatch.setenv("AUTODL_IMAGE_UUID", "base-image-l2t43iu6uk")
    monkeypatch.setenv("AUTODL_GPU_SPEC_UUID_RTX_3090", "v-48g-350w")
    monkeypatch.setattr("app.routers.compute.AutoDLClient", NoStockAutoDLClient)
    get_settings.cache_clear()
    try:
        response = client.post(
            "/api/compute/sessions",
            headers=auth_headers,
            json={
                "task_spec": {},
                "sku_id": "autodl-rtx-3090",
                "max_hours": 1,
            },
        )

        assert response.status_code == 409
        assert "暂无库存" in response.json()["detail"]
    finally:
        get_settings.cache_clear()
