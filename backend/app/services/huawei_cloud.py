from __future__ import annotations

import re
from typing import Any
from urllib.parse import quote, urlparse

import httpx

from app.config import Settings
from app.config import get_settings
from app.services import obs as obs_service
from app.services.compute_providers.huawei_modelarts import (
    _sign_request,
    resolve_credentials,
    resolve_project_id,
)
from app.services.huawei_cce import cce_readiness
from app.services.huawei_signed_http import HuaweiHttpError, request_signed_json


_SWR_REPOSITORY_RE = re.compile(r"^[a-z0-9]+(?:[._/-][a-z0-9]+)*$")
_SWR_TAG_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$")


class HuaweiCloudAdapterError(RuntimeError):
    pass


def _configured(*values: str | None) -> bool:
    return all(bool(v and v.strip()) for v in values)


def integration_status() -> dict:
    """Return non-secret Huawei Cloud integration readiness.

    This is intentionally configuration-only. It helps the team confirm whether
    local, staging, or demo environments are ready without exposing AK/SK or
    other credentials in API responses or logs.
    """

    settings = get_settings()
    obs_ready = obs_service.obs_configured()
    obs_bucket = obs_service.obs_bucket_name() if obs_ready else None
    return {
        "obs": {
            "configured": obs_ready,
            "bucket": obs_bucket,
            "storage": "obs" if obs_ready else "local",
            "required": ["HW_AK", "HW_SK", "OBS_URL"],
        },
        "sts": {
            "configured": True,
            "adapter": "owner_scoped_authenticated_proxy",
            "credential_mode": "authenticated_proxy",
            "policy_scope": "users/{owner}/wave/jobs/{job_id}/checkpoints/",
            "ttl_seconds": 900,
            "required": ["AUTHENTICATED_USER"],
        },
        "modelarts": {
            "configured": _configured(
                settings.modelarts_project_id,
                settings.modelarts_endpoint,
            ),
            "adapter": "contract",
            "supported_actions": ["create_training_job", "get_training_job"],
            "project_id_set": bool(settings.modelarts_project_id),
            "endpoint_set": bool(settings.modelarts_endpoint),
            "required": ["MODELARTS_PROJECT_ID", "MODELARTS_ENDPOINT"],
        },
        "swr": {
            "configured": _configured(
                settings.swr_endpoint,
                settings.swr_namespace,
            )
            and bool(resolve_credentials(settings)),
            "adapter": "signed_read_only",
            "image_uri_template": (
                f"{settings.swr_endpoint}/{settings.swr_namespace}/{{repository}}:{{tag}}"
                if _configured(settings.swr_endpoint, settings.swr_namespace)
                else None
            ),
            "endpoint_set": bool(settings.swr_endpoint),
            "namespace_set": bool(settings.swr_namespace),
            "supported_actions": ["image_metadata", "verify_tag_digest"],
            "required": ["HW_AK", "HW_SK", "SWR_ENDPOINT", "SWR_NAMESPACE"],
        },
        "functiongraph": {
            "configured": _configured(
                settings.functiongraph_endpoint,
                settings.functiongraph_urn,
            )
            and bool(resolve_credentials(settings))
            and bool(_project_id(settings)),
            "adapter": "signed_async_invoke",
            "supported_actions": ["invoke_async", "training_event"],
            "endpoint_set": bool(settings.functiongraph_endpoint),
            "urn_set": bool(settings.functiongraph_urn),
            "required": [
                "HW_AK",
                "HW_SK",
                "HUAWEI_PROJECT_ID",
                "FUNCTIONGRAPH_ENDPOINT",
                "FUNCTIONGRAPH_URN",
            ],
        },
    }


def modelarts_training_contract(payload: dict) -> dict:
    settings = get_settings()
    return {
        "provider": "huawei_modelarts",
        "configured": _configured(
            settings.modelarts_project_id,
            settings.modelarts_endpoint,
        ),
        "endpoint_set": bool(settings.modelarts_endpoint),
        "project_id_set": bool(settings.modelarts_project_id),
        "job_id": payload.get("job_id"),
        "name": payload.get("name") or "wave-training-job",
        "image_uri": payload.get("image_uri"),
        "code_dir": payload.get("code_dir"),
        "boot_file": payload.get("boot_file") or "train.py",
        "obs_output_dir": payload.get("obs_output_dir"),
        "spec_id": payload.get("spec_id"),
        "required": ["MODELARTS_PROJECT_ID", "MODELARTS_ENDPOINT"],
        "next_step": "wire Huawei ModelArts training job SDK or REST client",
    }


def swr_image_metadata(repository: str | None = None, tag: str | None = None) -> dict:
    settings = get_settings()
    configured = _configured(settings.swr_endpoint, settings.swr_namespace)
    repo = (repository or "{repository}").strip() or "{repository}"
    image_tag = (tag or "{tag}").strip() or "{tag}"
    image_uri = (
        f"{settings.swr_endpoint}/{settings.swr_namespace}/{repo}:{image_tag}"
        if configured
        else None
    )
    return {
        "provider": "huawei_swr",
        "configured": configured,
        "endpoint_set": bool(settings.swr_endpoint),
        "namespace_set": bool(settings.swr_namespace),
        "namespace": settings.swr_namespace if configured else None,
        "repository": repo,
        "tag": image_tag,
        "image_uri": image_uri,
        "required": ["HW_AK", "HW_SK", "SWR_ENDPOINT", "SWR_NAMESPACE"],
    }


def functiongraph_trigger_contract(payload: dict) -> dict:
    settings = get_settings()
    return {
        "provider": "huawei_functiongraph",
        "configured": _configured(
            settings.functiongraph_endpoint,
            settings.functiongraph_urn,
        )
        and bool(resolve_credentials(settings))
        and bool(_project_id(settings)),
        "endpoint_set": bool(settings.functiongraph_endpoint),
        "urn_set": bool(settings.functiongraph_urn),
        "urn": settings.functiongraph_urn if settings.functiongraph_urn else None,
        "event_type": payload.get("event_type") or "training_event",
        "job_id": payload.get("job_id"),
        "payload_keys": sorted((payload.get("payload") or {}).keys()),
        "required": [
            "HW_AK",
            "HW_SK",
            "HUAWEI_PROJECT_ID",
            "FUNCTIONGRAPH_ENDPOINT",
            "FUNCTIONGRAPH_URN",
        ],
        "execution_mode": settings.wave_compute_provider_mode.lower(),
    }


def _project_id(settings: Settings) -> str | None:
    return (settings.huawei_project_id or "").strip() or resolve_project_id(settings)


def _signed_request(
    settings: Settings,
    method: str,
    url: str,
    *,
    payload: dict[str, Any],
    service: str,
    expected_statuses: set[int] | frozenset[int],
    client: httpx.Client | None,
) -> dict[str, Any]:
    credentials = resolve_credentials(settings)
    if not credentials:
        raise HuaweiCloudAdapterError(
            "Huawei Cloud AK/SK credentials are not configured"
        )
    region = settings.hw_region or "cn-north-4"

    def sign(request_method: str, request_url: str, body: str) -> dict[str, str]:
        return _sign_request(
            request_method,
            request_url,
            body=body,
            ak=credentials.ak,
            sk=credentials.sk,
            region=region,
            service=service,
        )

    try:
        result = request_signed_json(
            method,
            url,
            payload=payload,
            sign=sign,
            expected_statuses=expected_statuses,
            client=client,
        )
    except HuaweiHttpError as exc:
        suffix = f"; request_id={exc.request_id}" if exc.request_id else ""
        raise HuaweiCloudAdapterError(f"{exc}{suffix}") from exc
    return {
        "payload": result.data,
        "status_code": result.status_code,
        "request_id": result.request_id,
    }


class HuaweiFunctionGraphClient:
    def __init__(
        self,
        settings: Settings | None = None,
        *,
        client: httpx.Client | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._client = client

    @property
    def configured(self) -> bool:
        return bool(
            resolve_credentials(self.settings)
            and _project_id(self.settings)
            and (self.settings.functiongraph_endpoint or "").strip()
            and (self.settings.functiongraph_urn or "").strip()
        )

    def invoke_async(self, event: dict[str, Any]) -> dict[str, Any]:
        if not self.configured:
            raise HuaweiCloudAdapterError("FunctionGraph is not fully configured")
        endpoint = str(self.settings.functiongraph_endpoint).strip().rstrip("/")
        project_id = quote(str(_project_id(self.settings)), safe="")
        function_urn = quote(str(self.settings.functiongraph_urn).strip(), safe="")
        url = (
            f"{endpoint}/v2/{project_id}/fgs/functions/{function_urn}/invocations-async"
        )
        result = _signed_request(
            self.settings,
            "POST",
            url,
            payload=event,
            service="functiongraph",
            expected_statuses=frozenset({202}),
            client=self._client,
        )
        response = result["payload"]
        return {
            "provider": "huawei_functiongraph",
            "status": "accepted",
            "status_code": result["status_code"],
            "request_id": response.get("request_id") or result["request_id"],
        }


class HuaweiSwrClient:
    def __init__(
        self,
        settings: Settings | None = None,
        *,
        client: httpx.Client | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._client = client

    @property
    def configured(self) -> bool:
        return bool(
            resolve_credentials(self.settings)
            and (self.settings.swr_endpoint or "").strip()
            and (self.settings.swr_namespace or "").strip()
        )

    def verify_tag(self, repository: str, tag: str) -> dict[str, Any]:
        repo = repository.strip().lower()
        image_tag = tag.strip()
        if not _SWR_REPOSITORY_RE.fullmatch(repo) or len(repo) > 255:
            raise HuaweiCloudAdapterError("Invalid SWR repository name")
        if not _SWR_TAG_RE.fullmatch(image_tag):
            raise HuaweiCloudAdapterError("Invalid SWR image tag")
        if not self.configured:
            raise HuaweiCloudAdapterError("SWR is not fully configured")

        namespace = str(self.settings.swr_namespace).strip()
        api_endpoint = _swr_api_endpoint(str(self.settings.swr_endpoint))
        encoded_repo = quote(repo.replace("/", "$"), safe="")
        url = (
            f"{api_endpoint}/v2/manage/namespaces/{quote(namespace, safe='')}"
            f"/repos/{encoded_repo}/tags/{quote(image_tag, safe='')}"
        )
        result = _signed_request(
            self.settings,
            "GET",
            url,
            payload={},
            service="swr",
            expected_statuses=frozenset({200}),
            client=self._client,
        )
        response = result["payload"]
        registry_endpoint = str(self.settings.swr_endpoint).strip().rstrip("/")
        if "://" in registry_endpoint:
            registry_endpoint = urlparse(registry_endpoint).netloc
        if registry_endpoint.startswith("swr-api."):
            registry_endpoint = f"swr.{registry_endpoint[8:]}"
        return {
            "provider": "huawei_swr",
            "configured": True,
            "endpoint_set": True,
            "namespace_set": True,
            "namespace": namespace,
            "repository": repo,
            "tag": image_tag,
            "image_uri": f"{registry_endpoint}/{namespace}/{repo}:{image_tag}",
            "required": ["HW_AK", "HW_SK", "SWR_ENDPOINT", "SWR_NAMESPACE"],
            "verified": True,
            "digest": response.get("digest"),
            "size": response.get("size"),
            "is_trusted": bool(response.get("is_trusted", False)),
            "scanned": bool(response.get("scanned", False)),
            "created": response.get("created"),
            "updated": response.get("updated"),
            "request_id": result["request_id"],
        }


def _swr_api_endpoint(value: str) -> str:
    endpoint = value.strip().rstrip("/")
    if "://" not in endpoint:
        endpoint = f"https://{endpoint}"
    parsed = urlparse(endpoint)
    host = parsed.netloc
    if host.startswith("swr."):
        host = f"swr-api.{host[4:]}"
    return f"{parsed.scheme}://{host}"
