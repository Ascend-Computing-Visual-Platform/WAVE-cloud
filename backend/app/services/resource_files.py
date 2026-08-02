from __future__ import annotations

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import ResourceFile, User
from app.services import obs as obs_service
from app.storage_local import delete_local_file, local_path_for_key


def storage_backend() -> str:
    return "obs" if obs_service.obs_configured() else "local"


def record_resource_file(
    db: Session,
    *,
    owner: User,
    resource_type: str,
    resource_id: str,
    storage_key: str,
    filename: str | None = None,
    content_type: str | None = None,
    size_bytes: int = 0,
) -> ResourceFile:
    row = ResourceFile(
        owner_id=owner.id,
        resource_type=resource_type,
        resource_id=resource_id,
        storage_backend=storage_backend(),
        storage_key=storage_key,
        filename=filename,
        content_type=content_type,
        size_bytes=size_bytes,
    )
    db.add(row)
    return row


def list_resource_files(
    db: Session,
    *,
    owner: User,
    resource_type: str | None = None,
    resource_id: str | None = None,
) -> list[ResourceFile]:
    stmt = select(ResourceFile).where(ResourceFile.owner_id == owner.id)
    if resource_type:
        stmt = stmt.where(ResourceFile.resource_type == resource_type)
    if resource_id:
        stmt = stmt.where(ResourceFile.resource_id == resource_id)
    return list(
        db.execute(stmt.order_by(ResourceFile.created_at.desc())).scalars().all()
    )


def delete_storage_key(storage_key: str, backend: str) -> bool:
    if backend == "obs":
        return obs_service.delete_object(storage_key)
    try:
        return delete_local_file(storage_key)
    except (ValueError, OSError):
        return False


def read_storage_key(storage_key: str, backend: str | None = None) -> bytes:
    resolved_backend = backend or storage_backend()
    if resolved_backend == "obs":
        url = obs_service.presign_get_url(storage_key, 600)
        if not url:
            raise FileNotFoundError(f"OBS object is unavailable: {storage_key}")
        response = httpx.get(url, timeout=60.0)
        response.raise_for_status()
        return response.content
    path = local_path_for_key(storage_key)
    if not path.is_file():
        raise FileNotFoundError(f"Local object is unavailable: {storage_key}")
    return path.read_bytes()


def delete_resource_file_row(db: Session, row: ResourceFile) -> bool:
    deleted = delete_storage_key(row.storage_key, row.storage_backend)
    db.delete(row)
    return deleted


def delete_resource_files(
    db: Session,
    *,
    owner: User | None = None,
    resource_type: str,
    resource_id: str,
) -> int:
    stmt = select(ResourceFile).where(
        ResourceFile.resource_type == resource_type,
        ResourceFile.resource_id == resource_id,
    )
    if owner is not None:
        stmt = stmt.where(ResourceFile.owner_id == owner.id)
    rows = list(db.execute(stmt).scalars().all())
    for row in rows:
        delete_resource_file_row(db, row)
    return len(rows)
