from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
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
    unique_slug_in_workspace,
    user_brief,
    workspace_counts,
)
from app.schemas.workspace import (
    InviteCreate,
    MemberRoleUpdate,
    WorkspaceCreate,
    WorkspaceUpdate,
)
from app.services.permission_resolver import get_workspace_member, is_workspace_admin

router = APIRouter()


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
    db.add(
        WorkspaceMember(
            workspace_id=ws.id,
            user_id=user.id,
            role="owner",
        )
    )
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
        out.append(
            _workspace_dict(
                ws,
                {"my_role": role, **workspace_counts(db, ws.id)},
            )
        )
    return {"ok": True, "data": out}


@router.get("/{slug}")
def get_workspace(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    return {
        "ok": True,
        "data": _workspace_dict(ws, workspace_counts(db, ws.id)),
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
    db.add(ws)
    db.commit()
    db.refresh(ws)
    return {"ok": True, "data": _workspace_dict(ws)}


@router.delete("/{slug}")
def delete_workspace(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    if ws.owner_id != user.id:
        raise HTTPException(status_code=403, detail="仅工作区创建者可删除")
    db.delete(ws)
    db.commit()
    return {"ok": True, "data": {"deleted": True}}


@router.get("/{slug}/members")
def list_members(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    role: Annotated[str | None, Query()] = None,
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    q = select(WorkspaceMember).where(WorkspaceMember.workspace_id == ws.id)
    if role:
        q = q.where(WorkspaceMember.role == role)
    members = db.execute(q.order_by(WorkspaceMember.joined_at)).scalars().all()
    out = []
    for m in members:
        out.append(
            {
                "user": user_brief(db, m.user_id),
                "role": m.role,
                "custom_role_id": m.custom_role_id,
                "joined_at": m.joined_at.isoformat() if m.joined_at else None,
            }
        )
    return {"ok": True, "data": out}


@router.put("/{slug}/members/{user_id}/role")
def update_member_role(
    slug: str,
    user_id: int,
    body: MemberRoleUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    if user_id == ws.owner_id:
        raise HTTPException(status_code=400, detail="不能修改工作区创建者角色")
    m = get_workspace_member(db, ws.id, user_id)
    if not m:
        raise HTTPException(status_code=404, detail="成员不存在")
    if body.role == "owner" and user_id != ws.owner_id:
        raise HTTPException(status_code=400, detail="不能授予 owner 角色")
    m.role = body.role
    m.custom_role_id = body.custom_role_id
    db.add(m)
    db.commit()
    return {"ok": True, "data": {"user_id": user_id, "role": m.role}}


@router.delete("/{slug}/members/{user_id}")
def remove_member(
    slug: str,
    user_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    if user_id == ws.owner_id:
        raise HTTPException(status_code=400, detail="不能移除工作区创建者")
    m = get_workspace_member(db, ws.id, user_id)
    if not m:
        raise HTTPException(status_code=404, detail="成员不存在")
    db.delete(m)
    db.commit()
    return {"ok": True, "data": {"removed": user_id}}


@router.post("/{slug}/invites")
def create_invite(
    slug: str,
    body: InviteCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    expires_at = None
    if body.expires_in_hours:
        expires_at = datetime.now(UTC) + timedelta(hours=body.expires_in_hours)
    token = secrets.token_urlsafe(32)
    inv = WorkspaceInvite(
        workspace_id=ws.id,
        email=body.email,
        token=token,
        role=body.role,
        created_by=user.id,
        expires_at=expires_at,
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return {
        "ok": True,
        "data": {
            "token": token,
            "role": inv.role,
            "email": inv.email,
            "expires_at": inv.expires_at.isoformat() if inv.expires_at else None,
        },
    }


@router.get("/{slug}/invites")
def list_invites(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    rows = db.execute(
        select(WorkspaceInvite)
        .where(
            WorkspaceInvite.workspace_id == ws.id,
            WorkspaceInvite.used_at.is_(None),
        )
        .order_by(WorkspaceInvite.created_at.desc())
    ).scalars().all()
    out = [
        {
            "token": i.token,
            "email": i.email,
            "role": i.role,
            "expires_at": i.expires_at.isoformat() if i.expires_at else None,
            "created_at": i.created_at.isoformat() if i.created_at else None,
        }
        for i in rows
    ]
    return {"ok": True, "data": out}


@router.delete("/{slug}/invites/{token}")
def revoke_invite(
    slug: str,
    token: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    inv = db.execute(
        select(WorkspaceInvite).where(
            WorkspaceInvite.workspace_id == ws.id,
            WorkspaceInvite.token == token,
        )
    ).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="邀请不存在")
    db.delete(inv)
    db.commit()
    return {"ok": True, "data": {"revoked": token}}


@router.post("/join/{token}")
def join_workspace(
    token: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    inv = db.execute(
        select(WorkspaceInvite).where(WorkspaceInvite.token == token)
    ).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="邀请无效")
    if inv.used_at is not None:
        raise HTTPException(status_code=400, detail="邀请已使用")
    if inv.expires_at:
        exp = inv.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=UTC)
        if exp < datetime.now(UTC):
            raise HTTPException(status_code=400, detail="邀请已过期")
    if inv.email and user.email and inv.email.lower() != user.email.lower():
        raise HTTPException(status_code=403, detail="邀请邮箱不匹配")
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
    db.add(inv)
    db.commit()
    return {"ok": True, "data": _workspace_dict(ws)}
