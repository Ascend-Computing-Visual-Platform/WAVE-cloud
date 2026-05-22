from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import Team, User
from app.dependencies import get_current_user
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_member,
    unique_slug_in_workspace,
)
from app.services.permission_resolver import can_see_secret_team, is_workspace_admin
from app.schemas.workspace import TeamCreate

router = APIRouter()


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
    return {
        "ok": True,
        "data": [
            {
                "id": t.id,
                "name": t.name,
                "slug": t.slug,
                "description": t.description,
                "visibility": t.visibility,
            }
            for t in visible
        ],
    }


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
    return {
        "ok": True,
        "data": {
            "id": team.id,
            "name": team.name,
            "slug": team.slug,
            "visibility": team.visibility,
        },
    }
