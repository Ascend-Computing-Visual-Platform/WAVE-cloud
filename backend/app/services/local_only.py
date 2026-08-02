from __future__ import annotations

from urllib.parse import urlparse

from fastapi import HTTPException

from app.config import get_settings

LOCAL_COMPUTE_PROVIDERS = frozenset({"local_gpu_agent", "local_docker"})
_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})


def local_only_enabled() -> bool:
    return get_settings().wave_local_only


def require_local_compute_provider(provider: str | None) -> None:
    if not local_only_enabled():
        return
    if (provider or "").strip().lower() not in LOCAL_COMPUTE_PROVIDERS:
        raise HTTPException(status_code=403, detail="WAVE-client 仅允许使用本机算力")


def require_cloud_operation_allowed() -> None:
    if local_only_enabled():
        raise HTTPException(
            status_code=403,
            detail="WAVE-client 已永久禁用云端和远程操作",
        )


def is_loopback_url(raw: str) -> bool:
    try:
        parsed = urlparse(raw)
    except ValueError:
        return False
    return parsed.scheme in {"http", "https"} and parsed.hostname in _LOOPBACK_HOSTS
