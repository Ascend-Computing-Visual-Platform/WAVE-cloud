from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from urllib.parse import urlparse

from app.config import get_settings

# https://<bucket>.obs.<region>.myhuaweicloud.com
_BUCKET_VHOST = re.compile(
    r"^(?P<bucket>[a-z0-9][a-z0-9-]{0,61}[a-z0-9])\.obs\.(?P<region>[a-z0-9-]+)\.myhuaweicloud\.com$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class ObsCredentials:
    access_key: str
    secret_key: str
    obs_url: str


def parse_obs_url(raw: str) -> tuple[str, str]:
    """Parse OBS_URL into (server, bucket) for ObsClient."""
    url = raw.strip().rstrip("/")
    if not url:
        raise ValueError("OBS_URL is empty")
    if "://" not in url:
        url = f"https://{url}"
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError(f"Invalid OBS_URL: {raw!r}")

    host = parsed.hostname.lower()
    scheme = parsed.scheme
    port_suffix = ""
    if parsed.port and parsed.port not in (80, 443):
        port_suffix = f":{parsed.port}"

    m = _BUCKET_VHOST.match(host)
    if m:
        bucket = m.group("bucket")
        region = m.group("region")
        server = f"{scheme}://obs.{region}.myhuaweicloud.com"
        return server, bucket

    path_bucket = parsed.path.strip("/").split("/")[0] if parsed.path else ""
    if path_bucket:
        server = f"{scheme}://{host}{port_suffix}"
        return server, path_bucket

    raise ValueError(
        "OBS_URL must be bucket access domain "
        "(https://<bucket>.obs.<region>.myhuaweicloud.com) "
        "or endpoint with bucket path "
        "(https://obs.<region>.myhuaweicloud.com/<bucket> or VPC URL/<bucket>)"
    )


@lru_cache
def _obs_target(obs_url: str) -> tuple[str, str]:
    return parse_obs_url(obs_url)


def _obs_server() -> str:
    url = get_settings().obs_url
    if not url:
        raise RuntimeError("OBS_URL is not configured")
    return _obs_target(url.strip())[0]


def _obs_bucket() -> str:
    url = get_settings().obs_url
    if not url:
        raise RuntimeError("OBS_URL is not configured")
    return _obs_target(url.strip())[1]


def obs_bucket_name() -> str:
    return _obs_bucket()


def storage_uri(storage_key: str) -> str:
    """Logical URI for a storage key (OBS bucket or local fallback)."""
    if obs_configured():
        return f"obs://{obs_bucket_name()}/{storage_key}"
    return f"local://{storage_key}"


def obs_configured() -> bool:
    s = get_settings()
    if s.wave_local_only:
        return False
    if not s.obs_enabled or not (s.hw_ak and s.hw_sk and s.obs_url):
        return False
    try:
        _obs_target(s.obs_url.strip())
        return True
    except ValueError:
        return False


def _response_status(response: object) -> int | None:
    status = getattr(response, "status", None)
    return status if isinstance(status, int) else None


def _signed_url_from_response(response: object) -> str | None:
    """Handle both mapping-style and body-style OBS SDK responses."""
    status = _response_status(response)
    if status is not None and status >= 300:
        return None

    body = getattr(response, "body", None)
    for container in (response, body):
        if container is None:
            continue
        for key in ("signedUrl", "url"):
            if isinstance(container, dict):
                value = container.get(key)
            else:
                value = getattr(container, key, None)
            if isinstance(value, str) and value:
                return value
    return None


class UserObsClient:
    """OBS operations bound to one authenticated application user."""

    def __init__(self, credentials: ObsCredentials | None):
        self.credentials = credentials

    def configured(self) -> bool:
        if self.credentials is None:
            return False
        try:
            parse_obs_url(self.credentials.obs_url)
            return bool(self.credentials.access_key and self.credentials.secret_key)
        except ValueError:
            return False

    def _target(self) -> tuple[str, str]:
        if self.credentials is None:
            raise RuntimeError("User OBS credentials are not configured")
        return _obs_target(self.credentials.obs_url.strip())

    def _client(self):
        if self.credentials is None:
            raise RuntimeError("User OBS credentials are not configured")
        from obs import ObsClient  # type: ignore[import-untyped]

        server, _ = self._target()
        return ObsClient(
            access_key_id=self.credentials.access_key,
            secret_access_key=self.credentials.secret_key,
            server=server,
        )

    def presign_get_url(
        self, storage_key: str, expires_seconds: int = 3600
    ) -> str | None:
        if not self.configured():
            return None
        try:
            client = self._client()
        except ImportError:
            return None
        _, bucket = self._target()
        response = client.createSignedUrl(
            "GET", bucket, storage_key, expires=expires_seconds
        )
        return _signed_url_from_response(response)

    def put_object_bytes(
        self, storage_key: str, data: bytes, content_type: str | None
    ) -> None:
        if not self.configured():
            raise RuntimeError("User OBS credentials are not configured")
        client = self._client()
        _, bucket = self._target()
        headers: dict[str, str] = {}
        if content_type:
            headers["Content-Type"] = content_type
        response = client.putObject(bucket, storage_key, data, headers=headers)
        if response.status >= 300:
            raise RuntimeError(
                "OBS putObject failed: "
                f"{response.status} {getattr(response, 'errorMessage', '')}"
            )

    def delete_object(self, storage_key: str) -> bool:
        if not self.configured():
            return False
        try:
            client = self._client()
        except ImportError:
            return False
        _, bucket = self._target()
        response = client.deleteObject(bucket, storage_key)
        status = _response_status(response)
        return bool(status is not None and (status < 300 or status == 404))

    def verify_access(self) -> dict[str, str | int | bool]:
        """Verify credentials by listing at most one object without exposing keys."""
        if not self.configured():
            raise RuntimeError("User OBS credentials are not configured")
        client = self._client()
        server, bucket = self._target()
        response = client.listObjects(bucket, max_keys=1)
        status = _response_status(response)
        if status is None or status >= 300:
            code = getattr(response, "errorCode", None) or "OBS_ERROR"
            raise RuntimeError(f"OBS verification failed: status={status}, code={code}")
        return {
            "configured": True,
            "reachable": True,
            "bucket": bucket,
            "endpoint": server,
            "status_code": status,
        }


def presign_get_url(storage_key: str, expires_seconds: int = 3600) -> str | None:
    """Return HTTPS URL for GET object, or None to use local proxy."""
    if not obs_configured():
        return None
    try:
        from obs import ObsClient  # type: ignore[import-untyped]
    except ImportError:
        return None
    s = get_settings()
    client = ObsClient(
        access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=_obs_server()
    )
    bucket = _obs_bucket()
    resp = client.createSignedUrl("GET", bucket, storage_key, expires=expires_seconds)
    return _signed_url_from_response(resp)


def presign_put_url(storage_key: str, expires_seconds: int = 3600) -> str | None:
    if not obs_configured():
        return None
    try:
        from obs import ObsClient  # type: ignore[import-untyped]
    except ImportError:
        return None
    s = get_settings()
    client = ObsClient(
        access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=_obs_server()
    )
    bucket = _obs_bucket()
    resp = client.createSignedUrl("PUT", bucket, storage_key, expires=expires_seconds)
    return _signed_url_from_response(resp)


def put_object_bytes(storage_key: str, data: bytes, content_type: str | None) -> None:
    if not obs_configured():
        raise RuntimeError("OBS not configured")
    from obs import ObsClient  # type: ignore[import-untyped]

    s = get_settings()
    client = ObsClient(
        access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=_obs_server()
    )
    headers: dict[str, str] = {}
    if content_type:
        headers["Content-Type"] = content_type
    resp = client.putObject(_obs_bucket(), storage_key, data, headers=headers)
    status = _response_status(resp)
    if status is None or status >= 300:
        raise RuntimeError(
            f"OBS putObject failed: {status} {getattr(resp, 'errorMessage', '')}"
        )


def delete_object(storage_key: str) -> bool:
    if not obs_configured():
        return False
    try:
        from obs import ObsClient  # type: ignore[import-untyped]
    except ImportError:
        return False

    s = get_settings()
    client = ObsClient(
        access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=_obs_server()
    )
    resp = client.deleteObject(_obs_bucket(), storage_key)
    status = _response_status(resp)
    return bool(status is not None and (status < 300 or status == 404))


def _object_to_dict(obj: object) -> dict:
    key = getattr(obj, "key", None) or getattr(obj, "objectKey", None)
    size = getattr(obj, "size", None)
    last_modified = getattr(obj, "lastModified", None)
    etag = getattr(obj, "etag", None) or getattr(obj, "eTag", None)
    return {
        "key": str(key or ""),
        "size": int(size or 0),
        "last_modified": str(last_modified) if last_modified else None,
        "etag": str(etag).strip('"') if etag else None,
    }


def list_objects(prefix: str) -> list[dict] | None:
    """List OBS objects for a prefix, or None when OBS SDK/config is unavailable."""
    if not obs_configured():
        return None
    try:
        from obs import ObsClient  # type: ignore[import-untyped]
    except ImportError:
        return None

    s = get_settings()
    client = ObsClient(
        access_key_id=s.hw_ak, secret_access_key=s.hw_sk, server=_obs_server()
    )
    resp = client.listObjects(_obs_bucket(), prefix=prefix.rstrip("/") + "/")
    status = _response_status(resp)
    if status is None or status >= 300:
        raise RuntimeError(
            f"OBS listObjects failed: {status} {getattr(resp, 'errorMessage', '')}"
        )

    body = getattr(resp, "body", None)
    contents = getattr(body, "contents", None) or getattr(body, "Contents", None) or []
    objects = [_object_to_dict(obj) for obj in contents]
    return [obj for obj in objects if obj["key"]]


def _bucket_client(bucket: str, region: str | None = None):
    """Create an OBS client for a bucket without changing global OBS_URL."""
    from obs import ObsClient  # type: ignore[import-untyped]

    s = get_settings()
    if not (s.hw_ak and s.hw_sk):
        raise RuntimeError("HW_AK/HW_SK are required for bucket-specific OBS access")
    target_region = (region or s.hw_region or "cn-north-4").strip()
    return ObsClient(
        access_key_id=s.hw_ak,
        secret_access_key=s.hw_sk,
        server=f"https://obs.{target_region}.myhuaweicloud.com",
    )


def put_bucket_object_bytes(
    bucket: str,
    storage_key: str,
    data: bytes,
    content_type: str | None = None,
    *,
    region: str | None = None,
) -> None:
    """Upload bytes to a configured Huawei OBS bucket."""
    client = _bucket_client(bucket, region)
    headers: dict[str, str] = {}
    if content_type:
        headers["Content-Type"] = content_type
    resp = client.putObject(bucket, storage_key, data, headers=headers)
    status = _response_status(resp)
    if status is None or status >= 300:
        raise RuntimeError(
            f"OBS putObject failed: {status} {getattr(resp, 'errorMessage', '')}"
        )


def list_bucket_objects(
    bucket: str,
    prefix: str = "",
    *,
    region: str | None = None,
) -> list[dict] | None:
    """List objects from a bucket used by ModelArts artifacts."""
    try:
        client = _bucket_client(bucket, region)
    except (ImportError, RuntimeError):
        return None
    resp = client.listObjects(bucket, prefix=prefix.rstrip("/") + "/" if prefix else "")
    status = _response_status(resp)
    if status is None or status >= 300:
        raise RuntimeError(
            f"OBS listObjects failed: {status} {getattr(resp, 'errorMessage', '')}"
        )
    body = getattr(resp, "body", None)
    contents = getattr(body, "contents", None) or getattr(body, "Contents", None) or []
    objects = [_object_to_dict(obj) for obj in contents]
    return [obj for obj in objects if obj["key"]]


def presign_bucket_get_url(
    bucket: str,
    storage_key: str,
    expires_seconds: int = 3600,
    *,
    region: str | None = None,
) -> str | None:
    try:
        client = _bucket_client(bucket, region)
    except (ImportError, RuntimeError):
        return None
    resp = client.createSignedUrl("GET", bucket, storage_key, expires=expires_seconds)
    return _signed_url_from_response(resp)


def expires_at_iso(seconds: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()
