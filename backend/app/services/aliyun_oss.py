"""Minimal Alibaba Cloud OSS helpers used by compute-session result sync."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from app.config import Settings, get_settings


def list_oss_objects(
    uri: str, *, settings: Settings | None = None, limit: int = 200
) -> list[dict[str, Any]]:
    s = settings or get_settings()
    bucket_name, endpoint, prefix = parse_oss_uri(uri, s)
    if not s.aliyun_access_key_id or not s.aliyun_access_key_secret:
        raise RuntimeError("Alibaba Cloud OSS credentials are not configured")
    try:
        import oss2
    except ImportError as exc:
        raise RuntimeError("oss2 is not installed") from exc

    bucket = oss2.Bucket(
        oss2.Auth(s.aliyun_access_key_id, s.aliyun_access_key_secret),
        endpoint,
        bucket_name,
    )
    objects: list[dict[str, Any]] = []
    for item in oss2.ObjectIteratorV2(bucket, prefix=prefix):
        objects.append(
            {
                "key": item.key,
                "size": item.size,
                "last_modified": item.last_modified,
                "etag": item.etag,
            }
        )
        if len(objects) >= limit:
            break
    return objects


def upload_oss_file(
    local_path: str,
    destination_uri: str,
    *,
    object_name: str,
    settings: Settings | None = None,
) -> str:
    s = settings or get_settings()
    bucket_name, endpoint, prefix = parse_oss_uri(destination_uri, s)
    if not s.aliyun_access_key_id or not s.aliyun_access_key_secret:
        raise RuntimeError("Alibaba Cloud OSS credentials are not configured")
    source = Path(local_path)
    if not source.is_file():
        raise RuntimeError(f"OSS upload source does not exist: {source}")
    try:
        import oss2
    except ImportError as exc:
        raise RuntimeError("oss2 is not installed") from exc

    key = "/".join(part for part in (prefix.rstrip("/"), object_name) if part)
    bucket = oss2.Bucket(
        oss2.Auth(s.aliyun_access_key_id, s.aliyun_access_key_secret),
        endpoint,
        bucket_name,
    )
    result = bucket.put_object_from_file(key, str(source))
    if not 200 <= int(result.status) < 300:
        raise RuntimeError(f"OSS upload failed with HTTP {result.status}")
    return f"{destination_uri.rstrip('/')}/"


def parse_oss_uri(uri: str, settings: Settings) -> tuple[str, str, str]:
    if not uri.startswith("oss://"):
        raise RuntimeError("OSS URI must start with oss://")
    authority, separator, prefix = uri[6:].partition("/")
    if not authority:
        raise RuntimeError("OSS URI does not contain a bucket")
    marker = ".oss-"
    if marker in authority:
        bucket_name = authority.split(marker, 1)[0]
        endpoint = f"https://{authority[len(bucket_name) + 1:]}"
    else:
        bucket_name = authority
        endpoint = settings.aliyun_oss_endpoint or (
            f"https://oss-{settings.aliyun_region}.aliyuncs.com"
        )
    return bucket_name, endpoint, prefix.rstrip("/") if separator else ""
