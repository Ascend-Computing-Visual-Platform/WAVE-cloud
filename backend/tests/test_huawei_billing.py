from __future__ import annotations

import httpx
from fastapi.testclient import TestClient

from app.config import Settings
from app.services.compute_providers.huawei_billing import HuaweiBillingClient


def test_huawei_billing_client_signs_and_returns_balance() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "GET"
        assert request.url.path == "/v2/accounts/customer-accounts/balances"
        authorization = request.headers["Authorization"]
        assert "Access=test-ak" in authorization
        assert "test-sk" not in authorization
        return httpx.Response(
            200,
            json={
                "account_balances": [
                    {"account_type": 1, "amount": "100.125", "currency": "CNY"},
                    {"account_type": 5, "amount": "20", "currency": "CNY"},
                ],
                "debt_amount": "5.125",
                "currency": "CNY",
                "measure_id": 1,
            },
        )

    settings = Settings(
        hw_ak="test-ak",
        hw_sk="test-sk",
        huawei_bss_endpoint="https://bss.example.com",
    )
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        result = HuaweiBillingClient(settings, client=client).account_balance()
    assert result["currency"] == "CNY"
    assert len(result["account_balances"]) == 2


def test_huawei_wallet_endpoint_returns_real_bss_shape(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    monkeypatch.setattr(
        "app.routers.compute._huawei_billing_call",
        lambda settings=None: {
            "account_balances": [
                {"account_type": 1, "amount": "100.125"},
                {"account_type": 2, "amount": "50"},
                {"account_type": 5, "amount": "20"},
                {"account_type": 7, "amount": "2"},
            ],
            "debt_amount": "5.125",
            "currency": "CNY",
        },
    )
    response = client.get("/api/compute/huawei/wallet", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["source"] == "huawei_bss"
    assert data["cash_balance_milli_cny"] == 100125
    assert data["bonus_balance_milli_cny"] == 20000
    assert data["deposit_balance_milli_cny"] == 2000
    assert data["credit_limit_milli_cny"] == 50000
    assert data["debt_milli_cny"] == 5125
    assert data["available_milli_cny"] == 117000
    assert "test-ak" not in str(data)
    assert "test-sk" not in str(data)


def test_huawei_wallet_endpoint_reports_missing_credentials_as_configuration_error(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
) -> None:
    # Empty overrides prevent Settings from falling back to local .env secrets.
    monkeypatch.setenv("HW_AK", "")
    monkeypatch.setenv("HW_SK", "")
    from app.config import get_settings

    get_settings.cache_clear()
    try:
        response = client.get("/api/compute/huawei/wallet", headers=auth_headers)

        assert response.status_code == 409
        assert "HW_AK and HW_SK" in response.json()["detail"]
    finally:
        get_settings.cache_clear()
