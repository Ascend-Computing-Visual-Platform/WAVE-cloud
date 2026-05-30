from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, or_, select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import (
    Dataset,
    Project,
    ProjectCollaborator,
    SavedWorkflow,
    TeamProjectPermission,
    TrainingJob,
    User,
    Workspace,
    WorkspaceInvite,
    WorkspaceMember,
)
from app.dependencies import get_current_user
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_admin,
    require_workspace_member,
    require_workspace_owner,
    workspace_counts,
)
from app.schemas.workspace import (
    InviteCreate,
    MemberAdd,
    WorkspaceCreate,
    WorkspaceDelete,
    WorkspaceUpdate,
)
from app.schemas.workspace_tier import WorkspaceTierConfigUpdate, WorkspaceTierUpdate
from app.services import workspaces as workspace_service
from app.services.default_workspace import ensure_default_workspace, visibility_to_plan
from app.services.permission_resolver import get_workspace_member
from app.services.tier_errors import TierDowngradeBlockedError
from app.services.workspace_tier import (
    ensure_tier_config,
    set_workspace_tier,
    tier_summary,
    update_tier_config,
)

router = APIRouter()


def _as_utc_aware(dt: datetime | None) -> datetime | None:
    """SQLite 可能返回 naive datetime，与 aware 的 now(UTC) 比较前需统一。"""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _workspace_dict(
    ws: Workspace, extra: dict[str, Any] | None = None
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": ws.id,
        "slug": ws.slug,
        "display_name": ws.display_name,
        "name": ws.display_name,
        "description": ws.description,
        "avatar_url": ws.avatar_url,
        "visibility": ws.visibility,
        "plan": visibility_to_plan(ws.visibility),
        "plan_tier": getattr(ws, "plan_tier", None) or "standard",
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
    while db.execute(
        select(Workspace).where(Workspace.slug == slug)
    ).scalar_one_or_none():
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
    ensure_tier_config(db, ws)
    db.commit()
    db.refresh(ws)
    return {"ok": True, "data": _workspace_dict(ws)}


@router.get("/")
def list_workspaces(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ensure_default_workspace(db, user)
    rows = db.execute(
        select(Workspace, WorkspaceMember.role)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user.id)
        .order_by(Workspace.display_name)
    ).all()
    out = []
    for ws, role in rows:
        out.append(
            _workspace_dict(ws, {"my_role": role, **workspace_counts(db, ws.id)})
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


@router.delete("/{slug}")
def delete_workspace_route(
    slug: str,
    body: WorkspaceDelete,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_owner(db, ws, user.id)
    if workspace_service.count_user_workspaces(db, user.id) <= 1:
        raise HTTPException(status_code=400, detail="无法删除您唯一的工作区")
    confirmed = body.confirm_name.strip().casefold()
    if not confirmed or confirmed != ws.display_name.strip().casefold():
        raise HTTPException(status_code=400, detail="工作区名称不匹配，请重新输入")
    workspace_service.delete_workspace(db, ws)
    db.commit()
    return {"ok": True, "data": {"deleted": True, "slug": slug}}


@router.get("/{slug}/tier")
def get_workspace_tier(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    return {"ok": True, "data": tier_summary(db, ws)}


@router.patch("/{slug}/tier")
def patch_workspace_tier(
    slug: str,
    body: WorkspaceTierUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    try:
        set_workspace_tier(db, ws, body.plan_tier)
    except TierDowngradeBlockedError:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    db.commit()
    db.refresh(ws)
    return {"ok": True, "data": tier_summary(db, ws)}


@router.patch("/{slug}/tier/config")
def patch_workspace_tier_config(
    slug: str,
    body: WorkspaceTierConfigUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    ensure_tier_config(db, ws)
    updates = body.model_dump(exclude_unset=True)
    try:
        update_tier_config(db, ws, updates)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    db.commit()
    db.refresh(ws)
    return {"ok": True, "data": tier_summary(db, ws)}


@router.get("/{slug}/usage")
def get_workspace_usage(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    return {
        "ok": True,
        "data": {
            "workspace_id": ws.id,
            "used": 0,
            "limit": 15,
            "reset_at": None,
            "reset_label": "每月 1 日重置",
        },
    }


@router.get("/{slug}/members")
def list_members(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    meta = workspace_service.workspace_member_meta(db, ws)
    return {
        "ok": True,
        "data": {
            "members": workspace_service.list_members(db, ws.id),
            **meta,
        },
    }


@router.post("/{slug}/members")
def add_member(
    slug: str,
    body: MemberAdd,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    meta = workspace_service.workspace_member_meta(db, ws)
    if meta["seats_available"] <= 0:
        raise HTTPException(status_code=400, detail="工作区席位已满")
    role = body.role if body.role in ("owner", "admin", "member") else "member"
    added: list[dict] = []
    if body.username and body.username.strip():
        added.append(
            workspace_service.add_member_by_username(
                db, ws.id, body.username.strip(), role=role
            )
        )
    if body.emails and body.emails.strip():
        for part in body.emails.split(","):
            email = part.strip()
            if not email:
                continue
            if "@" in email:
                added.append(
                    workspace_service.add_member_by_email(db, ws.id, email, role=role)
                )
            else:
                added.append(
                    workspace_service.add_member_by_username(
                        db, ws.id, email, role=role
                    )
                )
    if not added:
        raise HTTPException(status_code=400, detail="请提供用户名或邮箱")
    return {"ok": True, "data": added}


@router.get("/{slug}/invites")
def get_invite_link(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    inv = workspace_service.get_active_workspace_invite(db, ws.id)
    if not inv:
        return {"ok": True, "data": None}
    return {"ok": True, "data": inv}


@router.post("/{slug}/invites")
def create_invite_link(
    slug: str,
    body: InviteCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    role = body.role if body.role in ("owner", "admin", "member") else "member"
    hours = body.expires_in_hours if body.expires_in_hours else 168
    inv = workspace_service.create_workspace_invite(
        db,
        ws.id,
        user.id,
        role=role,
        email=body.email,
        expires_in_hours=hours,
    )
    return {"ok": True, "data": inv}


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
    if inv.expires_at and _as_utc_aware(inv.expires_at) < datetime.now(UTC):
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


def _workspace_project_ids(db: Session, workspace_id: int) -> list[int]:
    rows = (
        db.execute(select(Project.id).where(Project.workspace_id == workspace_id))
        .scalars()
        .all()
    )
    return list(rows)


def _trash_days_remaining(deleted_at: datetime | None) -> int | None:
    aware = _as_utc_aware(deleted_at)
    if not aware:
        return None
    expires = aware + timedelta(days=30)
    return max(0, (expires - datetime.now(UTC)).days)


def _user_email(db: Session, user_id: int | None) -> str | None:
    if user_id is None:
        return None
    user = db.get(User, user_id)
    return user.email if user else None


def _purge_archived_project(db: Session, project: Project) -> None:
    pid = project.id
    db.execute(
        update(Dataset)
        .where(Dataset.wave_project_id == pid)
        .values(wave_project_id=None)
    )
    db.execute(
        update(TrainingJob)
        .where(TrainingJob.wave_project_id == pid)
        .values(wave_project_id=None)
    )
    db.execute(delete(SavedWorkflow).where(SavedWorkflow.project_id == pid))
    db.execute(
        delete(TeamProjectPermission).where(TeamProjectPermission.project_id == pid)
    )
    db.execute(delete(ProjectCollaborator).where(ProjectCollaborator.project_id == pid))
    db.delete(project)


@router.get("/{slug}/trash")
def list_workspace_trash(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    project_ids = _workspace_project_ids(db, ws.id)
    scope = [SavedWorkflow.project_id.is_(None)]
    if project_ids:
        scope.append(SavedWorkflow.project_id.in_(project_ids))
    rows = db.scalars(
        select(SavedWorkflow)
        .where(
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.isnot(None),
            or_(*scope),
        )
        .order_by(SavedWorkflow.deleted_at.desc())
    ).all()
    archived_projects = db.scalars(
        select(Project)
        .where(
            Project.workspace_id == ws.id,
            Project.archived_at.isnot(None),
        )
        .order_by(Project.archived_at.desc())
    ).all()
    items = [
        {
            "type": "workflow",
            "id": r.id,
            "url_slug": r.url_slug,
            "name": r.name,
            "deleted_at": r.deleted_at.isoformat() if r.deleted_at else None,
            "days_remaining": _trash_days_remaining(r.deleted_at),
        }
        for r in rows
    ]
    items.extend(
        {
            "type": "project",
            "id": str(p.id),
            "slug": p.slug,
            "name": p.name,
            "deleted_at": p.archived_at.isoformat() if p.archived_at else None,
            "deleted_by_email": _user_email(db, p.created_by),
            "days_remaining": _trash_days_remaining(p.archived_at),
        }
        for p in archived_projects
    )
    items.sort(key=lambda x: x.get("deleted_at") or "", reverse=True)
    return {"ok": True, "data": {"items": items, "count": len(items)}}


@router.post("/{slug}/trash/{item_type}/{item_id}/restore")
def restore_trash_item(
    slug: str,
    item_type: str,
    item_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    if item_type == "workflow":
        row = db.scalar(
            select(SavedWorkflow).where(
                SavedWorkflow.id == item_id,
                SavedWorkflow.owner_id == user.id,
                SavedWorkflow.deleted_at.isnot(None),
            )
        )
        if not row:
            raise HTTPException(status_code=404, detail="回收站中未找到该项")
        project_ids = _workspace_project_ids(db, ws.id)
        scope = row.project_id is None or row.project_id in project_ids
        if not scope:
            raise HTTPException(status_code=403, detail="无权恢复该项")
        row.deleted_at = None
        db.commit()
        return {
            "ok": True,
            "data": {"restored": True, "type": item_type, "id": item_id},
        }
    if item_type == "project":
        project = db.scalar(
            select(Project).where(
                Project.id == int(item_id),
                Project.workspace_id == ws.id,
                Project.archived_at.isnot(None),
            )
        )
        if not project:
            raise HTTPException(status_code=404, detail="回收站中未找到该项目")
        project.archived_at = None
        db.commit()
        return {
            "ok": True,
            "data": {"restored": True, "type": item_type, "id": item_id},
        }
    raise HTTPException(status_code=400, detail="不支持的资源类型")


@router.delete("/{slug}/trash/{item_type}/{item_id}")
def purge_trash_item(
    slug: str,
    item_type: str,
    item_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    if item_type == "workflow":
        row = db.scalar(
            select(SavedWorkflow).where(
                SavedWorkflow.id == item_id,
                SavedWorkflow.owner_id == user.id,
                SavedWorkflow.deleted_at.isnot(None),
            )
        )
        if not row:
            raise HTTPException(status_code=404, detail="回收站中未找到该项")
        project_ids = _workspace_project_ids(db, ws.id)
        scope = row.project_id is None or row.project_id in project_ids
        if not scope:
            raise HTTPException(status_code=403, detail="无权删除该项")
        db.delete(row)
        db.commit()
        return {"ok": True, "data": {"purged": True, "type": item_type, "id": item_id}}
    if item_type == "project":
        project = db.scalar(
            select(Project).where(
                Project.id == int(item_id),
                Project.workspace_id == ws.id,
                Project.archived_at.isnot(None),
            )
        )
        if not project:
            raise HTTPException(status_code=404, detail="回收站中未找到该项目")
        _purge_archived_project(db, project)
        db.commit()
        return {"ok": True, "data": {"purged": True, "type": item_type, "id": item_id}}
    raise HTTPException(status_code=400, detail="不支持的资源类型")
