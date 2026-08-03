from __future__ import annotations

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import ResourceFile, User
from app.services import obs as obs_service
from app.services.obs import UserObsClient
from app.services.user_cloud_credentials import get_user_obs_credentials
from app.storage_local import delete_local_file, local_path_for_key


def _user_obs_client(db: Session, owner: User | None) -> UserObsClient:
    credentials = get_user_obs_credentials(db, owner) if owner is not None else None
    return UserObsClient(credentials)


def storage_backend(db: Session, owner: User) -> str:
    if _user_obs_client(db, owner).configured() or obs_service.obs_configured():
        return "obs"
    return "local"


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
    storage_backend_override: str | None = None,
) -> ResourceFile:
    row = ResourceFile(
        owner_id=owner.id,
        resource_type=resource_type,
        resource_id=resource_id,
        storage_backend=storage_backend_override or storage_backend(db, owner),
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


def delete_storage_key(
    db: Session,
    owner: User | None,
    storage_key: str,
    backend: str,
) -> bool:
    if backend == "obs":
        client = _user_obs_client(db, owner)
        if client.configured():
            return client.delete_object(storage_key)
        return obs_service.delete_object(storage_key)
    try:
        return delete_local_file(storage_key)
    except (ValueError, OSError):
        return False


def read_storage_key(
    db: Session,
    owner: User | None,
    storage_key: str,
    backend: str | None = None,
) -> bytes:
    """Read a resource through its owning user's configured storage backend."""
    resolved_backend = backend
    if not resolved_backend:
        resolved_backend = (
            storage_backend(db, owner)
            if owner is not None
            else ("obs" if obs_service.obs_configured() else "local")
        )
    if resolved_backend == "obs":
        client = _user_obs_client(db, owner)
        url = (
            client.presign_get_url(storage_key, 900)
            if client.configured()
            else obs_service.presign_get_url(storage_key, 900)
        )
        if not url:
            raise FileNotFoundError(
                f"OBS object is unavailable for storage key: {storage_key}"
            )
        response = httpx.get(url, timeout=120.0)
        response.raise_for_status()
        return response.content
    path = local_path_for_key(storage_key)
    if not path.is_file():
        raise FileNotFoundError(f"Local file is unavailable: {storage_key}")
    return path.read_bytes()


def delete_resource_file_row(db: Session, row: ResourceFile) -> bool:
    owner = db.get(User, row.owner_id)
    deleted = delete_storage_key(db, owner, row.storage_key, row.storage_backend)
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
