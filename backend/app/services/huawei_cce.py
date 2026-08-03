from __future__ import annotations

from typing import Any
from urllib.parse import quote, urlparse

import httpx

from app.config import Settings, get_settings
from app.services.compute_providers.huawei_modelarts import (
    _sign_request,
    resolve_credentials,
    resolve_project_id,
)
from app.services.obs import ObsCredentials


class HuaweiCceError(RuntimeError):
    pass


def cce_readiness(
    settings: Settings | None = None,
    credentials: ObsCredentials | None = None,
) -> dict[str, Any]:
    s = settings or get_settings()
    project_id = (s.huawei_project_id or resolve_project_id(s) or "").strip()
    has_credentials = (
        bool(
            credentials
            and credentials.access_key.strip()
            and credentials.secret_key.strip()
        )
        or resolve_credentials(s) is not None
    )
    values = {
        "HW_AK/HW_SK": has_credentials,
        "HUAWEI_PROJECT_ID": bool(project_id),
        "CCE_CLUSTER_ID": bool((s.cce_cluster_id or "").strip()),
        "CCE_ENDPOINT": bool((s.cce_endpoint or "").strip()),
    }
    missing = [name for name, present in values.items() if not present]
    endpoint = (s.cce_endpoint or "").strip()
    return {
        "provider": "huawei_cce",
        "configured": not missing,
        "reachable": None,
        "cluster_id": s.cce_cluster_id if s.cce_cluster_id else None,
        "namespace": s.cce_namespace,
        "endpoint_host": urlparse(endpoint).hostname if endpoint else None,
        "missing": missing,
        "required": list(values),
    }


class HuaweiCceClient:
    def __init__(
        self,
        settings: Settings | None = None,
        *,
        credentials: ObsCredentials | None = None,
        client: httpx.Client | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.credentials = credentials
        self.client = client or httpx.Client(timeout=20.0)

    def verify_cluster(self) -> dict[str, Any]:
        readiness = cce_readiness(self.settings, self.credentials)
        if not readiness["configured"]:
            raise HuaweiCceError(
                "CCE configuration is incomplete: " + ", ".join(readiness["missing"])
            )
        resolved = resolve_credentials(self.settings)
        access_key = (
            self.credentials.access_key if self.credentials is not None else resolved.ak
        )
        secret_key = (
            self.credentials.secret_key if self.credentials is not None else resolved.sk
        )
        project_id = (
            self.settings.huawei_project_id or resolve_project_id(self.settings) or ""
        ).strip()
        cluster_id = (self.settings.cce_cluster_id or "").strip()
        endpoint = (self.settings.cce_endpoint or "").strip().rstrip("/")
        url = (
            f"{endpoint}/api/v3/projects/{quote(project_id, safe='')}"
            f"/clusters/{quote(cluster_id, safe='')}"
        )
        headers = _sign_request(
            "GET",
            url,
            body="",
            ak=access_key,
            sk=secret_key,
            region=self.settings.hw_region,
            service="cce",
        )
        try:
            response = self.client.get(url, headers=headers)
            response.raise_for_status()
            payload = response.json()
        except httpx.HTTPStatusError as exc:
            raise HuaweiCceError(
                f"CCE verification failed with HTTP {exc.response.status_code}"
            ) from exc
        except (httpx.HTTPError, ValueError) as exc:
            raise HuaweiCceError("CCE verification request failed") from exc

        metadata = payload.get("metadata") or {}
        status = payload.get("status") or {}
        return {
            **readiness,
            "reachable": True,
            "cluster_id": metadata.get("uid") or cluster_id,
            "cluster_name": metadata.get("name"),
            "phase": status.get("phase") or status.get("status"),
        }
