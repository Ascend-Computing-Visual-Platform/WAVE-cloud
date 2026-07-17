from __future__ import annotations

from typing import Any

import httpx

from app.config import Settings, get_settings


class AutoDLError(RuntimeError):
    pass


class AutoDLClient:
    def __init__(
        self,
        settings: Settings | None = None,
        *,
        client: httpx.Client | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._client = client

    def create_instance(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", "/api/v1/dev/instance/pro/create", json=payload)

    def wallet_balance(self) -> dict[str, Any]:
        return self._request("POST", "/api/v1/dev/wallet/balance")

    def list_instances(
        self, page_index: int = 1, page_size: int = 10
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/dev/instance/pro/list",
            json={"page_index": page_index, "page_size": page_size},
        )

    def status(self, instance_uuid: str) -> dict[str, Any]:
        return self._request(
            "GET",
            "/api/v1/dev/instance/pro/status",
            params={"instance_uuid": instance_uuid},
        )

    def snapshot(self, instance_uuid: str) -> dict[str, Any]:
        return self._request(
            "GET",
            "/api/v1/dev/instance/pro/snapshot",
            params={"instance_uuid": instance_uuid},
        )

    def power_on(
        self,
        instance_uuid: str,
        *,
        payload: str = "gpu",
        start_command: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"instance_uuid": instance_uuid, "payload": payload}
        if start_command:
            body["start_command"] = start_command
        return self._request("POST", "/api/v1/dev/instance/pro/power_on", json=body)

    def power_off(self, instance_uuid: str) -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/dev/instance/pro/power_off",
            json={"instance_uuid": instance_uuid},
        )

    def release(self, instance_uuid: str) -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/dev/instance/pro/release",
            json={"instance_uuid": instance_uuid},
        )

    def save_image(self, instance_uuid: str, image_name: str) -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/dev/instance/pro/image/save",
            json={"instance_uuid": instance_uuid, "image_name": image_name},
        )

    def list_private_images(
        self, page_index: int = 1, page_size: int = 10
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/dev/instance/pro/image/private/list",
            json={"page_index": page_index, "page_size": page_size},
        )

    def _request(
        self,
        method: str,
        path: str,
        *,
        json: dict[str, Any] | None = None,
        params: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        token = self.settings.autodl_token
        if not token:
            raise AutoDLError("AUTODL_TOKEN is not configured")
        url = f"{self.settings.autodl_api_base.rstrip('/')}{path}"
        headers = {"Authorization": token}
        client = self._client or httpx.Client(timeout=30.0)
        close_client = self._client is None
        try:
            response = client.request(
                method,
                url,
                headers=headers,
                json=json,
                params=params,
            )
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPError as exc:
            raise AutoDLError(f"AutoDL request failed: {exc}") from exc
        finally:
            if close_client:
                client.close()

        if data.get("code") != "Success":
            message = data.get("msg") or data.get("message") or "unknown AutoDL error"
            raise AutoDLError(str(message))
        return data


def redact_autodl_snapshot(snapshot: dict[str, Any]) -> dict[str, Any]:
    return _redact_sensitive(snapshot)


def _redact_sensitive(value: Any) -> Any:
    if isinstance(value, dict):
        redacted: dict[str, Any] = {}
        for key, item in value.items():
            lowered = str(key).lower()
            if any(
                word in lowered for word in ("password", "passwd", "token", "secret")
            ):
                redacted[key] = "***"
            else:
                redacted[key] = _redact_sensitive(item)
        return redacted
    if isinstance(value, list):
        return [_redact_sensitive(item) for item in value]
    return value
