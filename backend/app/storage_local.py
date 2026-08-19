from __future__ import annotations

import re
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


def delete_local_file(rel_key: str) -> bool:
    path = local_path_for_key(rel_key)
    if not path.exists():
        return False
    if path.is_dir():
        return False
    path.unlink()
    return True


def list_local_files(prefix: str) -> list[dict]:
    ensure_data_dirs()
    base_path = local_path_for_key(prefix)
    if not base_path.exists():
        return []
    if base_path.is_file():
        files = [base_path]
    else:
        files = [p for p in base_path.rglob("*") if p.is_file()]

    settings = get_settings()
    base = Path(settings.data_dir).resolve()
    rows: list[dict] = []
    for path in sorted(files, key=lambda p: p.stat().st_mtime, reverse=True):
        stat = path.stat()
        storage_key = path.resolve().relative_to(base).as_posix()
        rows.append(
            {
                "key": storage_key,
                "size": stat.st_size,
                "last_modified": stat.st_mtime,
            }
        )
    return rows


def new_storage_key(prefix: str, filename: str) -> str:
    safe = "".join(c for c in filename if c.isalnum() or c in "._-")[:200] or "file"
    uid = uuid.uuid4().hex[:12]
    return f"{prefix}/{uid}_{safe}"


def new_folder_storage_key(prefix: str, relative_path: str) -> tuple[str, str]:
    normalized = relative_path.strip().replace("\\", "/")
    if (
        not normalized
        or normalized.startswith("/")
        or re.match(r"^[A-Za-z]:/", normalized)
        or any(ord(char) < 32 for char in normalized)
    ):
        raise ValueError("invalid relative path")
    parts = normalized.split("/")
    if any(not part or part in {".", ".."} for part in parts):
        raise ValueError("invalid relative path")

    safe_parts: list[str] = []
    for part in parts:
        safe = "".join(c for c in part if c.isalnum() or c in "._-").strip("._-")
        if not safe:
            raise ValueError("invalid relative path")
        safe_parts.append(safe[:200])

    uid = uuid.uuid4().hex[:12]
    filename = safe_parts[-1]
    return f"{prefix}/{uid}/{'/'.join(safe_parts)}", filename


def storage_path_segment(value: str, fallback: str = "project") -> str:
    safe = "".join(c for c in value.strip() if c.isalnum() or c in "._-")
    safe = safe.strip("._-")
    return safe[:200] or fallback
