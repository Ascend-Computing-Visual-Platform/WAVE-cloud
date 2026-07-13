from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User
from app.dependencies import get_current_user
from app.services.resource_files import list_resource_files

router = APIRouter()


@router.get("")
def list_my_resource_files(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    resource_type: Annotated[str | None, Query()] = None,
    resource_id: Annotated[str | None, Query()] = None,
) -> dict:
    rows = list_resource_files(
        db,
        owner=user,
        resource_type=resource_type,
        resource_id=resource_id,
    )
    return {
        "ok": True,
        "data": [
            {
                "id": row.id,
                "resource_type": row.resource_type,
                "resource_id": row.resource_id,
                "storage_backend": row.storage_backend,
                "storage_key": row.storage_key,
                "filename": row.filename,
                "content_type": row.content_type,
                "size_bytes": row.size_bytes,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ],
    }
