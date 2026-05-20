from __future__ import annotations

<<<<<<< Updated upstream


import re

from typing import Annotated



from fastapi import APIRouter, Depends, HTTPException

from pydantic import BaseModel

from sqlalchemy import func, select

from sqlalchemy.orm import Session



from app.database import get_db

from app.db_models import User, Workspace, WorkspaceMember

from app.dependencies import get_current_user

from app.services import workspaces as ws_service


=======
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User, Workspace, WorkspaceInvite, WorkspaceMember
from app.dependencies import get_current_user
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_admin,
    require_workspace_member,
    workspace_counts,
)
from app.schemas.workspace import InviteCreate, MemberRoleUpdate, WorkspaceCreate, WorkspaceUpdate
from app.services.permission_resolver import get_workspace_member, is_workspace_admin
>>>>>>> Stashed changes

router = APIRouter()


<<<<<<< Updated upstream



class WorkspaceCreate(BaseModel):

    name: str





class MemberInvite(BaseModel):

    username: str

    role: str = "member"





def _slugify(name: str) -> str:

    s = re.sub(r"[^a-zA-Z0-9]+", "-", name.strip().lower()).strip("-")

    return s or "workspace"





@router.get("/")

def list_workspaces(

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    rows = db.execute(

        select(Workspace)

        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)

        .where(WorkspaceMember.user_id == user.id)

    ).scalars().all()

    if not rows:

        ws = Workspace(

            name=f"{user.username}'s Workspace",

            slug=_slugify(user.username),

            owner_id=user.id,

            plan="free",

        )

        db.add(ws)

        db.flush()

        db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))

        db.commit()

        db.refresh(ws)

        rows = [ws]

    out = [ws_service.workspace_summary(db, w) for w in rows]

    return {"ok": True, "data": out}





@router.post("/")

def create_workspace(

    body: WorkspaceCreate,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    base = _slugify(body.name)

    slug = base

    n = 0

    while db.scalar(select(Workspace.id).where(Workspace.slug == slug)):

        n += 1

        slug = f"{base}-{n}"

    ws = Workspace(name=body.name.strip(), slug=slug, owner_id=user.id, plan="free")

    db.add(ws)

    db.flush()

    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))

    db.commit()

    db.refresh(ws)

    return {"ok": True, "data": ws_service.workspace_summary(db, ws)}





@router.get("/{workspace_id}")

def get_workspace(

    workspace_id: str,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    ws_service.ensure_member(db, user.id, workspace_id)

    ws = ws_service.get_workspace_or_404(db, workspace_id)

    return {"ok": True, "data": ws_service.workspace_summary(db, ws)}





@router.get("/{workspace_id}/usage")

def get_workspace_usage(

    workspace_id: str,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    ws_service.ensure_member(db, user.id, workspace_id)

    ws = ws_service.get_workspace_or_404(db, workspace_id)

    return {"ok": True, "data": ws_service.workspace_usage(db, ws, user.id)}





@router.get("/{workspace_id}/members")

def list_workspace_members(

    workspace_id: str,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    ws_service.ensure_member(db, user.id, workspace_id)

    return {"ok": True, "data": ws_service.list_members(db, workspace_id)}





@router.post("/{workspace_id}/members")

def invite_workspace_member(

    workspace_id: str,

    body: MemberInvite,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    member = ws_service.ensure_member(db, user.id, workspace_id)

    if member.role not in ("owner", "admin"):

        from fastapi import HTTPException



        raise HTTPException(status_code=403, detail="仅工作区管理员可邀请成员")

    data = ws_service.add_member_by_username(

        db, workspace_id, body.username, role=body.role

    )

    return {"ok": True, "data": data}


=======
def _workspace_dict(ws: Workspace, extra: dict[str, Any] | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": ws.id,
        "slug": ws.slug,
        "display_name": ws.display_name,
        "description": ws.description,
        "avatar_url": ws.avatar_url,
        "visibility": ws.visibility,
        "owner_id": ws.owner_id,
        "created_at": ws.created_at.isoformat() if ws.created_at else None,
        "updated_at": ws.updated_at.isoformat() if ws.updated_at else None,
    }
    if extra:
        out.update(extra)
    return out


@router.post("/")
def create_workspace(
    body: WorkspaceCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    slug = normalize_slug(body.slug or body.display_name)
    n = 0
    base = slug
    while db.execute(select(Workspace).where(Workspace.slug == slug)).scalar_one_or_none():
        n += 1
        slug = f"{base}-{n}"
    ws = Workspace(
        slug=slug,
        display_name=body.display_name.strip(),
        description=body.description,
        visibility=body.visibility,
        owner_id=user.id,
    )
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
    db.commit()
    db.refresh(ws)
    return {"ok": True, "data": _workspace_dict(ws)}


@router.get("/")
def list_workspaces(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    rows = db.execute(
        select(Workspace, WorkspaceMember.role)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user.id)
        .order_by(Workspace.display_name)
    ).all()
    out = []
    for ws, role in rows:
        out.append(_workspace_dict(ws, {"my_role": role, **workspace_counts(db, ws.id)}))
    return {"ok": True, "data": out}


@router.get("/{slug}")
def get_workspace(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    m = get_workspace_member(db, ws.id, user.id)
    return {
        "ok": True,
        "data": _workspace_dict(
            ws,
            {"my_role": m.role if m else "owner", **workspace_counts(db, ws.id)},
        ),
    }


@router.put("/{slug}")
def update_workspace(
    slug: str,
    body: WorkspaceUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    if body.display_name is not None:
        ws.display_name = body.display_name.strip()
    if body.description is not None:
        ws.description = body.description
    if body.visibility is not None:
        ws.visibility = body.visibility
    if body.avatar_url is not None:
        ws.avatar_url = body.avatar_url
    db.commit()
    db.refresh(ws)
    return {"ok": True, "data": _workspace_dict(ws)}


@router.get("/{slug}/members")
def list_members(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    from app.routers._workspace_utils import user_brief

    rows = db.execute(
        select(WorkspaceMember).where(WorkspaceMember.workspace_id == ws.id)
    ).scalars().all()
    out = [
        {
            "user": user_brief(db, m.user_id),
            "role": m.role,
            "custom_role_id": m.custom_role_id,
            "joined_at": m.joined_at.isoformat() if m.joined_at else None,
        }
        for m in rows
    ]
    return {"ok": True, "data": out}


@router.post("/join/{token}")
def join_workspace(
    token: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    inv = db.execute(
        select(WorkspaceInvite).where(WorkspaceInvite.token == token)
    ).scalar_one_or_none()
    if not inv or inv.used_at:
        raise HTTPException(status_code=400, detail="邀请无效")
    if inv.expires_at and inv.expires_at < datetime.now(UTC):
        raise HTTPException(status_code=400, detail="邀请已过期")
    existing = get_workspace_member(db, inv.workspace_id, user.id)
    if existing:
        raise HTTPException(status_code=400, detail="已是工作区成员")
    ws = db.get(Workspace, inv.workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="工作区不存在")
    db.add(
        WorkspaceMember(
            workspace_id=ws.id,
            user_id=user.id,
            role=inv.role,
            invited_by=inv.created_by,
        )
    )
    inv.used_at = datetime.now(UTC)
    inv.used_by = user.id
    db.commit()
    return {"ok": True, "data": _workspace_dict(ws)}
>>>>>>> Stashed changes
