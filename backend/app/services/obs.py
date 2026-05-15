from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.config import get_settings


def obs_configured() -> bool:
    s = get_settings()
    return bool(s.hw_ak and s.hw_sk and s.obs_bucket)


def presign_get_url(storage_key: str, expires_seconds: int = 3600) -> str | None:
    """Return HTTPS URL for GET object, or None to use local proxy."""
    if not obs_configured():
        return None
    try:
        from obs import ObsClient  # type: ignore[import-untyped]
    except ImportError:
        return None
    s = get_settings()
    server = s.obs_endpoint or f"https://obs.{s.hw_region}.myhuaweicloud.com"
    client = ObsClient(access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=server)
    bucket = s.obs_bucket
    assert bucket
    resp = client.createSignedUrl("GET", bucket, storage_key, expires=expires_seconds)
    if resp.status < 300 and isinstance(resp.body, dict):
        return str(resp.body.get("signedUrl") or resp.body.get("url"))
    return None


def presign_put_url(storage_key: str, expires_seconds: int = 3600) -> str | None:
    if not obs_configured():
        return None
    try:
        from obs import ObsClient  # type: ignore[import-untyped]
    except ImportError:
        return None
    s = get_settings()
    server = s.obs_endpoint or f"https://obs.{s.hw_region}.myhuaweicloud.com"
    client = ObsClient(access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=server)
    bucket = s.obs_bucket
    assert bucket
    resp = client.createSignedUrl("PUT", bucket, storage_key, expires=expires_seconds)
    if resp.status < 300 and isinstance(resp.body, dict):
        return str(resp.body.get("signedUrl") or resp.body.get("url"))
    return None


def put_object_bytes(storage_key: str, data: bytes, content_type: str | None) -> None:
    if not obs_configured():
        raise RuntimeError("OBS not configured")
    from obs import ObsClient  # type: ignore[import-untyped]

    s = get_settings()
    server = s.obs_endpoint or f"https://obs.{s.hw_region}.myhuaweicloud.com"
    client = ObsClient(access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=server)
    headers: dict[str, str] = {}
    if content_type:
        headers["Content-Type"] = content_type
    resp = client.putObject(s.obs_bucket, storage_key, data, headers=headers)
    if resp.status >= 300:
        raise RuntimeError(
            f"OBS putObject failed: {resp.status} {getattr(resp, 'errorMessage', '')}"
        )


def expires_at_iso(seconds: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()
