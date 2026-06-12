from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import Project, Team, TeamMember, TeamProjectPermission, User
from app.dependencies import get_current_user
from app.routers._workspace_utils import (
    get_project_in_workspace,
    get_team_in_workspace,
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_admin,
    require_workspace_member,
    unique_slug_in_workspace,
)
from app.services.permission_resolver import can_see_secret_team, is_workspace_admin
from app.schemas.workspace import TeamCreate

router = APIRouter()


class TeamMemberAdd(BaseModel):
    user_id: int


class TeamProjectPermissionSet(BaseModel):
    permission: str


def _team_dict(t: Team) -> dict:
    return {
        "id": t.id,
        "name": t.name,
        "slug": t.slug,
        "description": t.description,
        "visibility": t.visibility,
    }


@router.get("/")
def list_teams(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    teams = db.execute(select(Team).where(Team.workspace_id == ws.id)).scalars().all()
    admin = is_workspace_admin(db, ws, user.id)
    visible = [
        t
        for t in teams
        if t.visibility != "secret" or admin or can_see_secret_team(db, t.id, user.id)
    ]
    return {"ok": True, "data": [_team_dict(t) for t in visible]}


@router.post("/")
def create_team(
    workspace_slug: str,
    body: TeamCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    slug = unique_slug_in_workspace(
        db, Team, ws.id, normalize_slug(body.slug or body.name)
    )
    team = Team(
        workspace_id=ws.id,
        name=body.name.strip(),
        slug=slug,
        description=body.description,
        visibility=body.visibility,
        created_by=user.id,
    )
    db.add(team)
    db.commit()
    db.refresh(team)
    db.add(
        TeamMember(
            team_id=team.id,
            user_id=user.id,
            role="admin",
            added_by=user.id,
        )
    )
    db.commit()
    return {"ok": True, "data": _team_dict(team)}


@router.get("/{team_slug}")
def get_team(
    workspace_slug: str,
    team_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    team = get_team_in_workspace(db, ws.id, team_slug)
    admin = is_workspace_admin(db, ws, user.id)
    if team.visibility == "secret" and not (
        admin or can_see_secret_team(db, team.id, user.id)
    ):
        raise HTTPException(status_code=404, detail="团队不存在")
    return {"ok": True, "data": _team_dict(team)}


@router.get("/{team_slug}/members")
def list_team_members(
    workspace_slug: str,
    team_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    team = get_team_in_workspace(db, ws.id, team_slug)
    rows = (
        db.execute(select(TeamMember).where(TeamMember.team_id == team.id))
        .scalars()
        .all()
    )
    out = []
    for m in rows:
        u = db.get(User, m.user_id)
        if not u:
            continue
        out.append(
            {
                "user": {"id": u.id, "username": u.username},
                "role": m.role,
            }
        )
    return {"ok": True, "data": out}


@router.post("/{team_slug}/members")
def add_team_member(
    workspace_slug: str,
    team_slug: str,
    body: TeamMemberAdd,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    team = get_team_in_workspace(db, ws.id, team_slug)
    target = db.get(User, body.user_id)
    if not target:
        raise HTTPException(status_code=404, detail="用户不存在")
    existing = db.execute(
        select(TeamMember).where(
            TeamMember.team_id == team.id,
            TeamMember.user_id == body.user_id,
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="用户已在团队中")
    db.add(
        TeamMember(
            team_id=team.id,
            user_id=body.user_id,
            role="member",
            added_by=user.id,
        )
    )
    db.commit()
    return {"ok": True, "data": {"added": True}}


@router.get("/{team_slug}/projects")
def list_team_projects(
    workspace_slug: str,
    team_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    team = get_team_in_workspace(db, ws.id, team_slug)
    rows = db.execute(
        select(TeamProjectPermission, Project)
        .join(Project, Project.id == TeamProjectPermission.project_id)
        .where(TeamProjectPermission.team_id == team.id)
    ).all()
    return {
        "ok": True,
        "data": [
            {
                "project_slug": proj.slug,
                "project_name": proj.name,
                "permission": perm.permission,
            }
            for perm, proj in rows
        ],
    }


@router.put("/{team_slug}/projects/{project_slug}")
def set_team_project_permission(
    workspace_slug: str,
    team_slug: str,
    project_slug: str,
    body: TeamProjectPermissionSet,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    team = get_team_in_workspace(db, ws.id, team_slug)
    proj = get_project_in_workspace(db, ws.id, project_slug)
    perm_val = (body.permission or "none").strip().lower()
    if perm_val not in ("none", "read", "write", "admin"):
        raise HTTPException(status_code=400, detail="无效的权限级别")
    row = db.execute(
        select(TeamProjectPermission).where(
            TeamProjectPermission.team_id == team.id,
            TeamProjectPermission.project_id == proj.id,
        )
    ).scalar_one_or_none()
    if perm_val == "none":
        if row:
            db.delete(row)
        db.commit()
        return {"ok": True, "data": {"permission": "none"}}
    if row:
        row.permission = perm_val
    else:
        db.add(
            TeamProjectPermission(
                team_id=team.id,
                project_id=proj.id,
                permission=perm_val,
            )
        )
    db.commit()
    return {"ok": True, "data": {"permission": perm_val}}
