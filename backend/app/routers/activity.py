"""Activity feed API — jobs + Copilot sessions for shell."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User
from app.dependencies import get_current_user
from app.services import activity as activity_service

router = APIRouter()


@router.get("/")
def list_activity(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> dict:
    items = activity_service.build_activity_feed(db, user, limit=limit)
    return {"ok": True, "data": {"items": items}}
