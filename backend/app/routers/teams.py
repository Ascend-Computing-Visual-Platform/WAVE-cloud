from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import (
    Team,
    TeamMember,
    TeamProjectPermission,
    User,
    Workspace,
)
from app.dependencies import get_current_user
from app.routers._workspace_utils import (
    get_project_in_workspace,
    get_team_in_workspace,
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_admin,
    require_workspace_member,
    unique_slug_in_workspace,
    user_brief,
)
from app.schemas.workspace import (
    TeamCreate,
    TeamMemberAdd,
    TeamMemberRoleUpdate,
    TeamProjectPermissionSet,
    TeamUpdate,
)
from app.services.permission_resolver import (
    can_see_secret_team,
    get_workspace_member,
    is_workspace_admin,
)

router = APIRouter()


def _team_dict(t: Team, extra: dict[str, Any] | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": t.id,
        "name": t.name,
        "slug": t.slug,
        "description": t.description,
        "visibility": t.visibility,
        "workspace_id": t.workspace_id,
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }
    if extra:
        out.update(extra)
    return out


def _is_team_maintainer(db: Session, team_id: int, user_id: int) -> bool:
    m = db.execute(
        select(TeamMember).where(
            TeamMember.team_id == team_id,
            TeamMember.user_id == user_id,
            TeamMember.role == "maintainer",
        )
    ).scalar_one_or_none()
    return m is not None


def _require_team_maintainer_or_ws_admin(
    db: Session, ws: Workspace, team: Team, user: User
) -> None:
    if is_workspace_admin(db, ws, user.id) or _is_team_maintainer(db, team.id, user.id):
        return
    raise HTTPException(status_code=403, detail="需要团队维护者或工作区管理员权限")


@router.post("/")
def create_team(
    workspace_slug: str,
    body: TeamCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    base = normalize_slug(body.slug or body.name)
    slug = unique_slug_in_workspace(db, Team, ws.id, base)
    team = Team(
        workspace_id=ws.id,
        name=body.name.strip(),
        slug=slug,
        description=body.description,
        visibility=body.visibility,
        created_by=user.id,
    )
    db.add(team)
    db.flush()
    db.add(
        TeamMember(team_id=team.id, user_id=user.id, role="maintainer", added_by=user.id)
    )
    db.commit()
    db.refresh(team)
    return {"ok": True, "data": _team_dict(team)}


@router.get("/")
def list_teams(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    teams = db.execute(select(Team).where(Team.workspace_id == ws.id)).scalars().all()
    out = []
    for t in teams:
        if t.visibility == "secret" and not can_see_secret_team(db, t.id, user.id):
            if not is_workspace_admin(db, ws, user.id):
                continue
        out.append(_team_dict(t))
    return {"ok": True, "data": out}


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
    if team.visibility == "secret" and not can_see_secret_team(db, team.id, user.id):
        if not is_workspace_admin(db, ws, user.id):
            raise HTTPException(status_code=404, detail="团队不存在")
    return {"ok": True, "data": _team_dict(team)}


@router.put("/{team_slug}")
def update_team(
    workspace_slug: str,
    team_slug: str,
    body: TeamUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    team = get_team_in_workspace(db, ws.id, team_slug)
    _require_team_maintainer_or_ws_admin(db, ws, team, user)
    if body.name is not None:
        team.name = body.name.strip()
    if body.description is not None:
        team.description = body.description
    if body.visibility is not None:
        team.visibility = body.visibility
    db.add(team)
    db.commit()
    db.refresh(team)
    return {"ok": True, "data": _team_dict(team)}


@router.delete("/{team_slug}")
def delete_team(
    workspace_slug: str,
    team_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    team = get_team_in_workspace(db, ws.id, team_slug)
    db.delete(team)
    db.commit()
    return {"ok": True, "data": {"deleted": team.slug}}


@router.get("/{team_slug}/members")
def list_team_members(
    workspace_slug: str,
    team_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    team = get_team_in_workspace(db, ws.id, team_slug)
    if team.visibility == "secret" and not can_see_secret_team(db, team.id, user.id):
        if not is_workspace_admin(db, ws, user.id):
            raise HTTPException(status_code=404, detail="团队不存在")
    members = db.execute(
        select(TeamMember).where(TeamMember.team_id == team.id)
    ).scalars().all()
    out = [
        {
            "user": user_brief(db, m.user_id),
            "role": m.role,
            "added_at": m.added_at.isoformat() if m.added_at else None,
        }
        for m in members
    ]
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
    team = get_team_in_workspace(db, ws.id, team_slug)
    _require_team_maintainer_or_ws_admin(db, ws, team, user)
    if not get_workspace_member(db, ws.id, body.user_id):
        raise HTTPException(status_code=400, detail="用户不是工作区成员")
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
            role=body.role,
            added_by=user.id,
        )
    )
    db.commit()
    return {"ok": True, "data": {"user_id": body.user_id, "role": body.role}}


@router.put("/{team_slug}/members/{member_user_id}/role")
def update_team_member_role(
    workspace_slug: str,
    team_slug: str,
    member_user_id: int,
    body: TeamMemberRoleUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    team = get_team_in_workspace(db, ws.id, team_slug)
    _require_team_maintainer_or_ws_admin(db, ws, team, user)
    m = db.execute(
        select(TeamMember).where(
            TeamMember.team_id == team.id,
            TeamMember.user_id == member_user_id,
        )
    ).scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="成员不存在")
    m.role = body.role
    db.add(m)
    db.commit()
    return {"ok": True, "data": {"user_id": member_user_id, "role": m.role}}


@router.delete("/{team_slug}/members/{member_user_id}")
def remove_team_member(
    workspace_slug: str,
    team_slug: str,
    member_user_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    team = get_team_in_workspace(db, ws.id, team_slug)
    _require_team_maintainer_or_ws_admin(db, ws, team, user)
    m = db.execute(
        select(TeamMember).where(
            TeamMember.team_id == team.id,
            TeamMember.user_id == member_user_id,
        )
    ).scalar_one_or_none()
    if not m:
        raise HTTPException(status_code=404, detail="成员不存在")
    db.delete(m)
    db.commit()
    return {"ok": True, "data": {"removed": member_user_id}}


@router.get("/{team_slug}/projects")
def list_team_projects(
    workspace_slug: str,
    team_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    team = get_team_in_workspace(db, ws.id, team_slug)
    require_workspace_member(db, ws, user.id)
    rows = db.execute(
        select(TeamProjectPermission).where(TeamProjectPermission.team_id == team.id)
    ).scalars().all()
    from app.db_models import Project

    out = []
    for row in rows:
        p = db.get(Project, row.project_id)
        if p:
            out.append(
                {
                    "project_slug": p.slug,
                    "project_name": p.name,
                    "permission": row.permission,
                }
            )
    return {"ok": True, "data": out}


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
    project = get_project_in_workspace(db, ws.id, project_slug)
    if body.permission not in ("read", "write", "admin", "none"):
        raise HTTPException(status_code=400, detail="无效权限")
    row = db.execute(
        select(TeamProjectPermission).where(
            TeamProjectPermission.team_id == team.id,
            TeamProjectPermission.project_id == project.id,
        )
    ).scalar_one_or_none()
    if body.permission == "none":
        if row:
            db.delete(row)
        db.commit()
        return {"ok": True, "data": {"permission": "none"}}
    if row:
        row.permission = body.permission
        db.add(row)
    else:
        db.add(
            TeamProjectPermission(
                team_id=team.id,
                project_id=project.id,
                permission=body.permission,
            )
        )
    db.commit()
    return {"ok": True, "data": {"permission": body.permission}}


@router.delete("/{team_slug}/projects/{project_slug}")
def remove_team_project_permission(
    workspace_slug: str,
    team_slug: str,
    project_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    team = get_team_in_workspace(db, ws.id, team_slug)
    project = get_project_in_workspace(db, ws.id, project_slug)
    row = db.execute(
        select(TeamProjectPermission).where(
            TeamProjectPermission.team_id == team.id,
            TeamProjectPermission.project_id == project.id,
        )
    ).scalar_one_or_none()
    if row:
        db.delete(row)
        db.commit()
    return {"ok": True, "data": {"removed": project_slug}}
