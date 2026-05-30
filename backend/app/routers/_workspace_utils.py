"""工作区/项目/团队路由共享工具。"""

from __future__ import annotations

import re

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db_models import Project, Team, Workspace, WorkspaceMember
from app.services.permission_resolver import get_workspace_member, is_workspace_admin

_SLUG_RE = re.compile(r"[^a-z0-9]+")


def normalize_slug(name: str) -> str:
    s = name.strip().lower()
    s = _SLUG_RE.sub("-", s).strip("-")
    return s[:120] or "item"


def unique_slug_in_workspace(
    db: Session,
    model,
    workspace_id: int,
    base: str,
    slug_field: str = "slug",
) -> str:
    slug = base
    n = 0
    while True:
        q = select(model).where(
            model.workspace_id == workspace_id,
            getattr(model, slug_field) == slug,
        )
        if db.execute(q).scalar_one_or_none() is None:
            return slug
        n += 1
        slug = f"{base}-{n}"


def get_workspace_by_slug(db: Session, slug: str) -> Workspace:
    ws = db.execute(
        select(Workspace).where(Workspace.slug == slug)
    ).scalar_one_or_none()
    if not ws:
        raise HTTPException(status_code=404, detail="工作区不存在")
    return ws


def require_workspace_member(
    db: Session, workspace: Workspace, user_id: int
) -> WorkspaceMember:
    m = get_workspace_member(db, workspace.id, user_id)
    if not m and workspace.owner_id != user_id:
        raise HTTPException(status_code=403, detail="不是工作区成员")
    if not m:
        raise HTTPException(status_code=403, detail="不是工作区成员")
    return m


def require_workspace_admin(db: Session, workspace: Workspace, user_id: int) -> None:
    if not is_workspace_admin(db, workspace, user_id):
        raise HTTPException(status_code=403, detail="需要工作区管理员权限")


def require_workspace_owner(db: Session, workspace: Workspace, user_id: int) -> None:
    if workspace.owner_id == user_id:
        return
    m = get_workspace_member(db, workspace.id, user_id)
    if m and m.role == "owner":
        return
    raise HTTPException(status_code=403, detail="只有工作区所有者可以删除工作区")


def get_project_in_workspace(
    db: Session, workspace_id: int, project_slug: str
) -> Project:
    p = db.execute(
        select(Project).where(
            Project.workspace_id == workspace_id,
            Project.slug == project_slug,
        )
    ).scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="项目不存在")
    return p


def get_team_in_workspace(db: Session, workspace_id: int, team_slug: str) -> Team:
    t = db.execute(
        select(Team).where(Team.workspace_id == workspace_id, Team.slug == team_slug)
    ).scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=404, detail="团队不存在")
    return t


def workspace_counts(db: Session, workspace_id: int) -> dict[str, int]:
    project_count = db.execute(
        select(func.count())
        .select_from(Project)
        .where(
            Project.workspace_id == workspace_id,
            Project.archived_at.is_(None),
        )
    ).scalar_one()
    member_count = db.execute(
        select(func.count())
        .select_from(WorkspaceMember)
        .where(WorkspaceMember.workspace_id == workspace_id)
    ).scalar_one()
    return {
        "project_count": int(project_count or 0),
        "member_count": int(member_count or 0),
    }


def user_brief(db: Session, user_id: int) -> dict:
    from app.db_models import User

    u = db.get(User, user_id)
    if not u:
        return {"id": user_id, "username": "?", "display_name": None}
    return {
        "id": u.id,
        "username": u.username,
        "display_name": u.display_name,
        "email": u.email,
        "avatar_url": u.avatar_url,
    }
