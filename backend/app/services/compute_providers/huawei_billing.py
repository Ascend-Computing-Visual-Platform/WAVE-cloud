"""Huawei Cloud BSS account balance client.

Credentials are resolved only on the backend and never returned to callers.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.config import Settings, get_settings
from app.services.compute_providers.huawei_modelarts import (
    _sign_request,
    resolve_credentials,
)


class HuaweiBillingError(RuntimeError):
    pass


class HuaweiBillingClient:
    def __init__(
        self,
        settings: Settings | None = None,
        *,
        client: httpx.Client | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._client = client

    @property
    def endpoint(self) -> str:
        return self.settings.huawei_bss_endpoint.strip().rstrip("/")

    @property
    def configured(self) -> bool:
        return bool(resolve_credentials(self.settings) and self.endpoint)

    def account_balance(self) -> dict[str, Any]:
        credentials = resolve_credentials(self.settings)
        if not credentials:
            raise HuaweiBillingError("HW_AK and HW_SK are required")
        if not self.endpoint:
            raise HuaweiBillingError("HUAWEI_BSS_ENDPOINT is required")

        url = f"{self.endpoint}/v2/accounts/customer-accounts/balances"
        headers = _sign_request(
            "GET",
            url,
            body="",
            ak=credentials.ak,
            sk=credentials.sk,
            region=self.settings.hw_region,
            service="bss",
        )
        client = self._client or httpx.Client(timeout=30.0)
        close_client = self._client is None
        try:
            response = client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPStatusError as exc:
            try:
                detail = exc.response.json()
            except ValueError:
                detail = exc.response.text[:500]
            raise HuaweiBillingError(
                f"Huawei BSS request failed ({exc.response.status_code}): {detail}"
            ) from exc
        except (httpx.HTTPError, ValueError) as exc:
            raise HuaweiBillingError(f"Huawei BSS request failed: {exc}") from exc
        finally:
            if close_client:
                client.close()

        if not isinstance(data, dict):
            raise HuaweiBillingError("Huawei BSS returned an invalid response")
        if data.get("error_code"):
            raise HuaweiBillingError(
                f"Huawei BSS error [{data['error_code']}]: "
                f"{data.get('error_msg', 'unknown')}"
            )
        if not isinstance(data.get("account_balances"), list):
            raise HuaweiBillingError("Huawei BSS response has no account_balances")
        return data
