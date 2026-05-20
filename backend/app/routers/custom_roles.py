from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import CustomRole, User, WorkspaceMember
from app.dependencies import get_current_user
from app.routers._workspace_utils import get_workspace_by_slug, require_workspace_admin
from app.schemas.workspace import CustomRoleCreate, CustomRoleUpdate

router = APIRouter()

DEFAULT_PERMISSIONS: dict[str, Any] = {
    "workspace": {
        "manage_members": False,
        "manage_billing": False,
        "manage_integrations": False,
    },
    "project": {
        "view": True,
        "upload_data": False,
        "annotate": False,
        "manage_versions": False,
        "train_model": False,
        "deploy_model": False,
        "manage_collaborators": False,
        "delete": False,
    },
    "team": {"view": True, "manage_members": False},
}


def _role_dict(r: CustomRole) -> dict[str, Any]:
    return {
        "id": r.id,
        "name": r.name,
        "description": r.description,
        "permissions": r.permissions,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


@router.get("/")
def list_custom_roles(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    rows = db.execute(
        select(CustomRole)
        .where(CustomRole.workspace_id == ws.id)
        .order_by(CustomRole.name)
    ).scalars().all()
    return {"ok": True, "data": [_role_dict(r) for r in rows]}


@router.post("/")
def create_custom_role(
    workspace_slug: str,
    body: CustomRoleCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    perms = body.permissions if body.permissions is not None else DEFAULT_PERMISSIONS
    role = CustomRole(
        workspace_id=ws.id,
        name=body.name.strip(),
        description=body.description,
        permissions=perms,
        created_by=user.id,
    )
    db.add(role)
    db.commit()
    db.refresh(role)
    return {"ok": True, "data": _role_dict(role)}


@router.put("/{role_id}")
def update_custom_role(
    workspace_slug: str,
    role_id: int,
    body: CustomRoleUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    role = db.get(CustomRole, role_id)
    if not role or role.workspace_id != ws.id:
        raise HTTPException(status_code=404, detail="角色不存在")
    if body.name is not None:
        role.name = body.name.strip()
    if body.description is not None:
        role.description = body.description
    if body.permissions is not None:
        role.permissions = body.permissions
    db.add(role)
    db.commit()
    db.refresh(role)
    return {"ok": True, "data": _role_dict(role)}


@router.delete("/{role_id}")
def delete_custom_role(
    workspace_slug: str,
    role_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    role = db.get(CustomRole, role_id)
    if not role or role.workspace_id != ws.id:
        raise HTTPException(status_code=404, detail="角色不存在")
    in_use = db.execute(
        select(func.count())
        .select_from(WorkspaceMember)
        .where(WorkspaceMember.custom_role_id == role_id)
    ).scalar_one()
    if int(in_use or 0) > 0:
        raise HTTPException(status_code=400, detail="角色正在使用中，无法删除")
    db.delete(role)
    db.commit()
    return {"ok": True, "data": {"deleted": role_id}}
