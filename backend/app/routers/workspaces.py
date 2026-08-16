"""工作区 CRUD、套餐、成员与邀请路由。"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import (
    SystemLog,
    User,
    Workspace,
    WorkspaceDataSource,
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
    MemberRoleUpdate,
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
    usage = workspace_service.workspace_usage(db, ws, user.id)
    return {"ok": True, "data": usage}


# ---------------------------------------------------------------------------
# Billing — subscriptions, prepaid packs, invoices
# ---------------------------------------------------------------------------


@router.get("/{slug}/billing/subscription")
def get_subscription(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    from app.services.billing import get_subscription_status

    return {"ok": True, "data": get_subscription_status(db, ws)}


@router.post("/{slug}/billing/subscription/upgrade")
def upgrade_subscription(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    from app.services.billing import upgrade_subscription

    result = upgrade_subscription(db, ws, "business")
    if not result.get("ok"):
        raise HTTPException(
            status_code=402, detail=result.get("error", "Payment failed")
        )
    return {"ok": True, "data": result}


@router.post("/{slug}/billing/subscription/cancel")
def cancel_subscription(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    from app.services.billing import cancel_subscription

    result = cancel_subscription(db, ws, at_period_end=True)
    return {"ok": True, "data": result}


@router.get("/{slug}/billing/packs")
def list_prepaid_packs(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    from app.services.billing import get_pack_catalog, list_packs

    return {
        "ok": True,
        "data": {
            "catalog": get_pack_catalog(),
            "purchased": list_packs(db, ws.id),
        },
    }


@router.post("/{slug}/billing/packs/purchase")
def purchase_pack(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    pack_type: str = "starter",
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)

    from app.services.billing import purchase_pack as purchase

    result = purchase(db, ws, pack_type, user_id=user.id)
    if not result.get("ok"):
        raise HTTPException(
            status_code=402, detail=result.get("error", "Payment failed")
        )
    return {"ok": True, "data": result}


@router.get("/{slug}/billing/invoices")
def list_invoices(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    from app.services.billing import list_invoices

    return {"ok": True, "data": list_invoices(db, ws.id)}


@router.get("/{slug}/billing/invoices/{invoice_id}")
def get_invoice(
    slug: str,
    invoice_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    from app.services.billing import get_invoice

    inv = get_invoice(db, invoice_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return {"ok": True, "data": inv}


# ---------------------------------------------------------------------------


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


@router.patch("/{slug}/members/{user_id}")
def update_member_role(
    slug: str,
    user_id: int,
    body: MemberRoleUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    result = workspace_service.update_member_role(db, ws.id, user_id, body.role)
    return {"ok": True, "data": result}


@router.delete("/{slug}/members/{user_id}")
def remove_member(
    slug: str,
    user_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, slug)
    require_workspace_admin(db, ws, user.id)
    if user_id == user.id:
        raise HTTPException(
            status_code=400, detail="不能移除自己，请使用离开工作区功能"
        )
    workspace_service.remove_member(db, ws.id, user_id)
    return {"ok": True, "data": {"removed": True, "user_id": user_id}}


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


@router.get("/{slug}/audit-logs")
def get_workspace_audit_logs(
    slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Return recent audit-relevant activity for this workspace member."""
    ws = get_workspace_by_slug(db, slug)
    require_workspace_member(db, ws, user.id)
    rows = (
        db.execute(
            select(SystemLog)
            .where(SystemLog.user_id == user.id)
            .order_by(SystemLog.created_at.desc())
            .limit(50)
        )
        .scalars()
        .all()
    )
    logs = []
    for r in rows:
        category = "api"
        if r.request_path:
            p = r.request_path.lower()
            if "/workspace" in p or "/plan" in p:
                category = "workspace"
            elif "/project" in p:
                category = "project"
            elif "/member" in p or "/invite" in p:
                category = "member"
        logs.append(
            {
                "id": f"al-{r.id}",
                "action": r.event or r.message[:80],
                "actor": user.username,
                "target": r.request_path or "",
                "timestamp": r.created_at.isoformat() if r.created_at else None,
                "category": category,
            }
        )
    return {"ok": True, "data": logs}


# ---------------------------------------------------------------------------
# 工作区数据源（Workspace Data Sources）
# ---------------------------------------------------------------------------


def _data_source_dict(ds: WorkspaceDataSource) -> dict[str, Any]:
    return {
        "id": ds.id,
        "name": ds.name,
        "provider": ds.provider,
        "status": ds.status,
        "last_sync_at": ds.last_sync_at.isoformat() if ds.last_sync_at else None,
        "dataset_count": ds.dataset_count,
    }


@router.get("/{workspace_slug}/data-sources")
def list_workspace_data_sources(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """列出工作区绑定的外部数据源。"""
    workspace = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, workspace, user.id)
    rows = (
        db.execute(
            select(WorkspaceDataSource)
            .where(WorkspaceDataSource.workspace_id == workspace.id)
            .order_by(WorkspaceDataSource.created_at.desc())
        )
        .scalars()
        .all()
    )
    return {"ok": True, "data": {"sources": [_data_source_dict(d) for d in rows]}}


@router.post("/{workspace_slug}/data-sources")
def create_workspace_data_source(
    workspace_slug: str,
    body: dict,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """创建工作区数据源（provider/name）。"""
    workspace = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, workspace, user.id)
    import uuid

    ds = WorkspaceDataSource(
        id=f"ds-{uuid.uuid4().hex[:12]}",
        workspace_id=workspace.id,
        name=str(body.get("name") or "未命名数据源").strip(),
        provider=str(body.get("provider") or "custom").strip(),
        status="pending",
    )
    db.add(ds)
    db.commit()
    db.refresh(ds)
    return {"ok": True, "data": _data_source_dict(ds)}


@router.post("/{workspace_slug}/data-sources/{source_id}/sync")
def sync_workspace_data_source(
    workspace_slug: str,
    source_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """触发数据源同步（当前为占位，标记为已同步）。"""
    workspace = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, workspace, user.id)
    ds = db.get(WorkspaceDataSource, source_id)
    if not ds or ds.workspace_id != workspace.id:
        raise HTTPException(status_code=404, detail="数据源不存在")
    ds.status = "connected"
    ds.last_sync_at = datetime.now(UTC)
    db.commit()
    db.refresh(ds)
    return {"ok": True, "data": _data_source_dict(ds)}


@router.delete("/{workspace_slug}/data-sources/{source_id}")
def delete_workspace_data_source(
    workspace_slug: str,
    source_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """删除工作区数据源。"""
    workspace = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, workspace, user.id)
    ds = db.get(WorkspaceDataSource, source_id)
    if not ds or ds.workspace_id != workspace.id:
        raise HTTPException(status_code=404, detail="数据源不存在")
    db.execute(delete(WorkspaceDataSource).where(WorkspaceDataSource.id == source_id))
    db.commit()
    return {"ok": True, "data": {"deleted": True}}
