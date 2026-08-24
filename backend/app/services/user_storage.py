from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import PurePosixPath

from sqlalchemy.orm import Session

from app.models.user import User
from app.services.obs import UserObsClient
from app.services.user_cloud_credentials import get_user_obs_credentials
from app.storage_local import delete_local_file, write_local_file


@dataclass(frozen=True)
class StoredObject:
    key: str
    backend: str


class UserStorage:
    """Store user-owned objects in that user's OBS account or local fallback."""

    def __init__(self, db: Session, user: User):
        self.user = user
        self.obs_client = UserObsClient(get_user_obs_credentials(db, user))

    @property
    def backend(self) -> str:
        return "obs" if self.obs_client.configured() else "local"

    def scoped_key(self, key: str) -> str:
        if "\\" in key:
            raise ValueError("Storage keys must use forward slashes")
        normalized = key.strip().lstrip("/")
        parts = PurePosixPath(normalized).parts
        if not normalized or any(part in {"", ".", ".."} for part in parts):
            raise ValueError("Storage key contains an unsafe path segment")
        safe_username = re.sub(r"[^\w.-]+", "-", self.user.username).strip("-._")
        user_segment = f"{safe_username or 'user'}-{self.user.id}"
        prefix = f"users/{user_segment}/"
        if normalized.startswith("users/") and not normalized.startswith(prefix):
            raise ValueError("Storage key belongs to another user")
        return normalized if normalized.startswith(prefix) else f"{prefix}{normalized}"

    def put_bytes(
        self, key: str, data: bytes, content_type: str | None = None
    ) -> StoredObject:
        scoped_key = self.scoped_key(key)
        if self.backend == "obs":
            self.obs_client.put_object_bytes(scoped_key, data, content_type)
        else:
            write_local_file(scoped_key, data, content_type)
        return StoredObject(key=scoped_key, backend=self.backend)

    def presign_get_url(self, key: str, expires_seconds: int = 3600) -> str | None:
        if self.backend != "obs":
            return None
        return self.obs_client.presign_get_url(self.scoped_key(key), expires_seconds)

    def delete(self, key: str, backend: str | None = None) -> bool:
        scoped_key = self.scoped_key(key)
        selected_backend = backend or self.backend
        if selected_backend == "obs":
            return self.obs_client.delete_object(scoped_key)
        try:
            return delete_local_file(scoped_key)
        except (ValueError, OSError):
            return False
