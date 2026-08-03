from __future__ import annotations

import re
from dataclasses import dataclass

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
        normalized = key.lstrip("/")
        safe_username = re.sub(r"[^\w.-]+", "-", self.user.username).strip("-._")
        user_segment = f"{safe_username or 'user'}-{self.user.id}"
        prefix = f"users/{user_segment}/"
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
        return self.obs_client.presign_get_url(key, expires_seconds)

    def delete(self, key: str, backend: str | None = None) -> bool:
        selected_backend = backend or self.backend
        if selected_backend == "obs":
            return self.obs_client.delete_object(key)
        try:
            return delete_local_file(key)
        except (ValueError, OSError):
            return False
