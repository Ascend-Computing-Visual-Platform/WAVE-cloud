from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User
from app.dependencies import get_current_user
from app.services.dataset_audit import compute_dataset_audit
from app.services.resource_access import require_dataset_read

from .datasets import _resolve_dataset

router = APIRouter()


@router.get("/{dataset_id}/analytics")
def get_dataset_analytics(
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project_slug: str | None = Query(None),
) -> dict:
    """Return shared live dataset analytics for REST and Agent consumers."""

    dataset = _resolve_dataset(
        db, dataset_id=dataset_id, project_slug=project_slug, user=user
    )
    require_dataset_read(db, user, dataset)
    return {"ok": True, "data": compute_dataset_audit(db, dataset)}
