from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import CustomRole, User
from app.dependencies import get_current_user
from app.routers._workspace_utils import get_workspace_by_slug, require_workspace_admin
from app.schemas.workspace import CustomRoleCreate

router = APIRouter()

DEFAULT_PERMISSIONS: dict[str, Any] = {
    "workspace": {"manage_members": False},
    "project": {"view": True, "annotate": True},
    "team": {"view": True},
}


@router.get("/")
def list_custom_roles(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    rows = (
        db.execute(select(CustomRole).where(CustomRole.workspace_id == ws.id))
        .scalars()
        .all()
    )
    return {
        "ok": True,
        "data": [
            {
                "id": r.id,
                "name": r.name,
                "description": r.description,
                "permissions": r.permissions or DEFAULT_PERMISSIONS,
            }
            for r in rows
        ],
    }


@router.post("/")
def create_custom_role(
    workspace_slug: str,
    body: CustomRoleCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    role = CustomRole(
        workspace_id=ws.id,
        name=body.name.strip(),
        description=body.description,
        permissions=body.permissions or DEFAULT_PERMISSIONS,
    )
    db.add(role)
    db.commit()
    db.refresh(role)
    return {
        "ok": True,
        "data": {
            "id": role.id,
            "name": role.name,
            "description": role.description,
            "permissions": role.permissions,
        },
    }
