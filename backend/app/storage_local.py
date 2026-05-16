from __future__ import annotations

import uuid
from pathlib import Path

from app.config import get_settings


def ensure_data_dirs() -> None:
    settings = get_settings()
    Path(settings.data_dir).mkdir(parents=True, exist_ok=True)
    if settings.database_url.startswith("sqlite:///"):
        raw = settings.database_url.replace("sqlite:///", "", 1)
        Path(raw).parent.mkdir(parents=True, exist_ok=True)


def local_path_for_key(storage_key: str) -> Path:
    settings = get_settings()
    base = Path(settings.data_dir).resolve()
    # prevent path traversal
    key = storage_key.lstrip("/").replace("..", "")
    resolved = (base / key).resolve()
    try:
        resolved.relative_to(base)
    except ValueError as err:
        raise ValueError("invalid storage key") from err
    return resolved


def write_local_file(rel_key: str, data: bytes, content_type: str | None) -> str:
    ensure_data_dirs()
    path = local_path_for_key(rel_key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return rel_key


def new_storage_key(prefix: str, filename: str) -> str:
    safe = "".join(c for c in filename if c.isalnum() or c in "._-")[:200] or "file"
    uid = uuid.uuid4().hex[:12]
    return f"{prefix}/{uid}_{safe}"
