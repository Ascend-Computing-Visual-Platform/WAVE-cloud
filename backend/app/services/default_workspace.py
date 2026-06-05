"""Ensure every user has a personal default workspace."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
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


def _repair_owned_workspace_membership(db: Session, user: User) -> Workspace | None:
    """用户已是工作区 owner 但未写入成员表时补齐关系。"""
    owned = db.execute(
        select(Workspace).where(Workspace.owner_id == user.id).limit(1)
    ).scalar_one_or_none()
    if not owned:
        return None
    existing_member = db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == owned.id,
            WorkspaceMember.user_id == user.id,
        )
    ).scalar_one_or_none()
    if not existing_member:
        db.add(WorkspaceMember(workspace_id=owned.id, user_id=user.id, role="owner"))
        ensure_tier_config(db, owned)
        db.commit()
        db.refresh(owned)
    return owned


def ensure_default_workspace(db: Session, user: User) -> Workspace | None:
    """Create a default workspace when the user has none."""
    if user_has_workspace(db, user.id):
        return None

    repaired = _repair_owned_workspace_membership(db, user)
    if repaired:
        return repaired

    display_name = default_workspace_display_name(user)
    # 含 user.id，避免中文名称规范化后都得到 iam 等同名 slug
    slug_seed = f"{display_name}-u{user.id}"

    for attempt in range(8):
        slug = _unique_workspace_slug(
            db,
            slug_seed if attempt == 0 else f"{slug_seed}-{attempt}",
        )
        ws = Workspace(
            slug=slug,
            display_name=display_name,
            description=None,
            visibility="public",
            owner_id=user.id,
        )
        db.add(ws)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            continue
        db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
        ensure_tier_config(db, ws)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            continue
        db.refresh(ws)
        return ws

    return None


def visibility_to_plan(visibility: str | None) -> str:
    if (visibility or "").strip().lower() == "public":
        return "Public Plan"
    return "Free"
