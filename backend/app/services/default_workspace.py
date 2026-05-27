"""Ensure every user has a personal default workspace."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import User, Workspace, WorkspaceMember
from app.routers._workspace_utils import normalize_slug
from app.services.workspace_tier import ensure_tier_config


def default_workspace_display_name(user: User) -> str:
    label = (user.display_name or user.username).strip()
    return f"{label} 的工作区"


def _unique_workspace_slug(db: Session, base: str) -> str:
    slug = normalize_slug(base)
    n = 0
    candidate = slug
    while db.execute(
        select(Workspace).where(Workspace.slug == candidate)
    ).scalar_one_or_none():
        n += 1
        candidate = f"{slug}-{n}"
    return candidate


def user_has_workspace(db: Session, user_id: int) -> bool:
    return (
        db.execute(
            select(WorkspaceMember.id)
            .where(WorkspaceMember.user_id == user_id)
            .limit(1)
        ).scalar_one_or_none()
        is not None
    )


def ensure_default_workspace(db: Session, user: User) -> Workspace | None:
    """Create a default workspace when the user has none."""
    if user_has_workspace(db, user.id):
        return None

    display_name = default_workspace_display_name(user)
    slug = _unique_workspace_slug(db, display_name)
    ws = Workspace(
        slug=slug,
        display_name=display_name,
        description=None,
        visibility="public",
        owner_id=user.id,
    )
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
    ensure_tier_config(db, ws)
    db.commit()
    db.refresh(ws)
    return ws


def visibility_to_plan(visibility: str | None) -> str:
    if (visibility or "").strip().lower() == "public":
        return "Public Plan"
    return "Free"
