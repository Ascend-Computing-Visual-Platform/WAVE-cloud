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

    def status(self, instance_uuid: str) -> dict[str, Any]:
        return self._request(
            "GET",
            "/api/v1/dev/instance/pro/status",
            json={"instance_uuid": instance_uuid},
        )

    def snapshot(self, instance_uuid: str) -> dict[str, Any]:
        return self._request(
            "GET",
            "/api/v1/dev/instance/pro/snapshot",
            json={"instance_uuid": instance_uuid},
        )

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

    def _request(
        self, method: str, path: str, *, json: dict[str, Any]
    ) -> dict[str, Any]:
        token = self.settings.autodl_token
        if not token:
            raise AutoDLError("AUTODL_TOKEN is not configured")
        url = f"{self.settings.autodl_api_base.rstrip('/')}{path}"
        headers = {"Authorization": token}
        client = self._client or httpx.Client(timeout=30.0)
        close_client = self._client is None
        try:
            response = client.request(method, url, headers=headers, json=json)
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
    data = dict(snapshot.get("data") or {})
    for key in ("root_password", "jupyter_token"):
        if key in data:
            data[key] = "***"
    return {**snapshot, "data": data}
