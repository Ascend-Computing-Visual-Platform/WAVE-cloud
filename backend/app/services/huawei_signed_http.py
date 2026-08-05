from __future__ import annotations

import json
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import httpx


RETRYABLE_STATUS_CODES = frozenset({429, 500, 502, 503, 504})


@dataclass(frozen=True)
class HuaweiHttpResult:
    data: dict[str, Any]
    status_code: int
    request_id: str | None


class HuaweiHttpError(RuntimeError):
    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        request_id: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.request_id = request_id


def request_signed_json(
    method: str,
    url: str,
    *,
    payload: dict[str, Any],
    sign: Callable[[str, str, str], dict[str, str]],
    expected_statuses: set[int] | frozenset[int],
    client: httpx.Client | None = None,
    max_attempts: int = 3,
    backoff_seconds: float = 0.25,
    sleep: Callable[[float], None] = time.sleep,
) -> HuaweiHttpResult:
    """Send one signed Huawei API request with bounded transient retries."""
    attempts = max(1, min(max_attempts, 5))
    body = (
        ""
        if method.upper() == "GET"
        else json.dumps(payload, ensure_ascii=False, separators=(",", ":"), default=str)
    )
    owned_client = client is None
    active_client = client or httpx.Client(timeout=60.0)
    try:
        for attempt in range(attempts):
            headers = sign(method, url, body)
            try:
                response = active_client.request(
                    method,
                    url,
                    headers=headers,
                    content=body or None,
                )
            except httpx.TransportError as exc:
                if attempt + 1 < attempts:
                    sleep(backoff_seconds * (2**attempt))
                    continue
                raise HuaweiHttpError(f"Huawei Cloud request failed: {exc}") from exc

            request_id = _request_id(response)
            if response.status_code in expected_statuses:
                return HuaweiHttpResult(
                    data=_response_dict(response),
                    status_code=response.status_code,
                    request_id=request_id,
                )
            if (
                response.status_code in RETRYABLE_STATUS_CODES
                and attempt + 1 < attempts
            ):
                sleep(backoff_seconds * (2**attempt))
                continue
            detail = _response_detail(response)
            raise HuaweiHttpError(
                f"Huawei Cloud request failed ({response.status_code}): {detail}",
                status_code=response.status_code,
                request_id=request_id,
            )
    finally:
        if owned_client:
            active_client.close()

    raise HuaweiHttpError("Huawei Cloud request failed after retries")


def _request_id(response: httpx.Response) -> str | None:
    return response.headers.get("X-Request-Id") or response.headers.get(
        "X-Openstack-Request-Id"
    )


def _response_dict(response: httpx.Response) -> dict[str, Any]:
    if not response.content:
        return {}
    try:
        value = response.json()
    except ValueError:
        return {"message": response.text[:2000]}
    return value if isinstance(value, dict) else {"data": value}


def _response_detail(response: httpx.Response) -> str:
    try:
        value = response.json()
    except ValueError:
        return response.text[:2000]
    return json.dumps(value, ensure_ascii=False, default=str)[:2000]
