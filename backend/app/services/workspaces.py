"""Workspace helpers — membership, usage credits, serialization."""

from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.db_models import (
    ComputeSession,
    CopilotMessage,
    CopilotSession,
    CustomRole,
    Dataset,
    FolderPermission,
    Project,
    ProjectCollaborator,
    ProjectFolder,
    SavedWorkflow,
    Team,
    TeamMember,
    TeamProjectPermission,
    TrainingJob,
    User,
    Workspace,
    WorkspaceInvite,
    WorkspaceMember,
)

PLAN_CREDIT_LIMITS: dict[str, int] = {
    "free": 15,
    "public": 15,
    "public plan": 15,
    "pro": 100,
    "enterprise": 500,
}


def ensure_member(db: Session, user_id: int, workspace_id: int) -> WorkspaceMember:
    m = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    if not m:
        raise HTTPException(status_code=403, detail="无权访问该工作区")
    return m


def get_workspace_or_404(db: Session, workspace_id: int) -> Workspace:
    ws = db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="工作区不存在")
    return ws


def workspace_summary(db: Session, ws: Workspace) -> dict[str, Any]:
    cnt = db.scalar(
        select(func.count())
        .select_from(WorkspaceMember)
        .where(WorkspaceMember.workspace_id == ws.id)
    )
    return {
        "id": ws.id,
        "display_name": ws.display_name,
        "slug": ws.slug,
        "plan_tier": ws.plan_tier,
        "member_count": int(cnt or 1),
    }


def _month_start_utc() -> datetime:
    now = datetime.now(timezone.utc)
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _next_month_start_utc() -> datetime:
    now = datetime.now(timezone.utc)
    if now.month == 12:
        return now.replace(
            year=now.year + 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0
        )
    return now.replace(
        month=now.month + 1, day=1, hour=0, minute=0, second=0, microsecond=0
    )


def workspace_usage(db: Session, ws: Workspace, owner_id: int) -> dict[str, Any]:
    """Credits usage for workspace settings page — counts all usage categories this month."""
    plan_key = (ws.plan_tier or "free").strip().lower()
    limit = PLAN_CREDIT_LIMITS.get(plan_key, 15)
    month_start = _month_start_utc()

    # ── Inference (Copilot sessions + messages) ──
    inference_sessions = int(
        db.scalar(
            select(func.count())
            .select_from(CopilotSession)
            .where(
                CopilotSession.owner_id == owner_id,
                CopilotSession.created_at >= month_start,
            )
        )
        or 0
    )
    inference_calls = int(
        db.scalar(
            select(func.count())
            .select_from(CopilotMessage)
            .join(CopilotSession, CopilotMessage.session_id == CopilotSession.id)
            .where(
                CopilotSession.owner_id == owner_id,
                CopilotMessage.created_at >= month_start,
            )
        )
        or 0
    )
    inference_credits = inference_sessions  # 1 credit per session

    # ── Training jobs ──
    training_jobs = int(
        db.scalar(
            select(func.count())
            .select_from(TrainingJob)
            .where(
                TrainingJob.owner_id == owner_id,
                TrainingJob.created_at >= month_start,
            )
        )
        or 0
    )
    training_credits = training_jobs  # 1 credit per job

    # ── Deployment hours (ComputeSession) ──
    deployment_sessions = int(
        db.scalar(
            select(func.count())
            .select_from(ComputeSession)
            .where(
                ComputeSession.owner_id == owner_id,
                ComputeSession.created_at >= month_start,
            )
        )
        or 0
    )
    # Estimate deployment hours from max_hours of non-stopped or recently-stopped sessions
    deployment_hours = (
        db.scalar(
            select(func.coalesce(func.sum(ComputeSession.max_hours), 0))
            .select_from(ComputeSession)
            .where(
                ComputeSession.owner_id == owner_id,
                ComputeSession.created_at >= month_start,
            )
        )
        or 0.0
    )
    deployment_credits = deployment_sessions  # 1 credit per deploy session

    # ── Storage (datasets count as proxy) ──
    storage_datasets = int(
        db.scalar(
            select(func.count())
            .select_from(Dataset)
            .where(
                Dataset.owner_id == owner_id,
                Dataset.created_at >= month_start,
            )
        )
        or 0
    )
    storage_used_gb = round(storage_datasets * 0.3, 1)  # estimate ~300 MB per dataset
    storage_limit_gb = 50
    storage_credits = 1 if storage_datasets > 0 else 0

    # ── Totals ──
    used = inference_credits + training_credits + deployment_credits + storage_credits
    reset_at = _next_month_start_utc()
    reset_label = f"每月 {reset_at.month} 月 {reset_at.day} 日重置"

    return {
        "workspace_id": ws.id,
        "used": min(used, limit),
        "limit": limit,
        "reset_at": reset_at.isoformat(),
        "reset_label": reset_label,
        "api_calls": inference_calls,
        "storage_used_gb": storage_used_gb,
        "storage_limit_gb": storage_limit_gb,
        "deployment_hours": round(deployment_hours, 1),
        "breakdown": {
            "inference": {
                "label": "推理",
                "usage": f"{inference_calls:,} calls",
                "credits": str(inference_credits),
            },
            "training": {
                "label": "训练",
                "usage": f"{training_jobs} jobs",
                "credits": str(training_credits),
            },
            "deployment": {
                "label": "部署",
                "usage": f"{round(deployment_hours, 1)} hours",
                "credits": str(deployment_credits),
            },
            "storage": {
                "label": "存储",
                "usage": f"{storage_used_gb} GB",
                "credits": str(storage_credits),
            },
        },
    }


def _seat_limit_for_workspace(ws: Workspace) -> int:
    vis = (ws.visibility or "private").lower()
    if vis in ("public", "free"):
        return 3
    return 10


def list_members(db: Session, workspace_id: int) -> list[dict[str, Any]]:
    rows = db.execute(
        select(WorkspaceMember, User)
        .join(User, User.id == WorkspaceMember.user_id)
        .where(WorkspaceMember.workspace_id == workspace_id)
        .order_by(WorkspaceMember.role.desc(), User.username)
    ).all()
    out: list[dict[str, Any]] = []
    for member, user in rows:
        out.append(
            {
                "id": member.id,
                "workspace_id": workspace_id,
                "user_id": user.id,
                "username": user.username,
                "display_name": user.display_name or user.username,
                "email": user.email,
                "avatar_url": user.avatar_url,
                "role": member.role,
            }
        )
    return out


def workspace_member_meta(db: Session, ws: Workspace) -> dict[str, Any]:
    members = list_members(db, ws.id)
    limit = _seat_limit_for_workspace(ws)
    return {
        "member_count": len(members),
        "seat_limit": limit,
        "seats_available": max(0, limit - len(members)),
    }


def add_member_by_username(
    db: Session,
    workspace_id: int,
    username: str,
    *,
    role: str = "member",
    invited_by: int | None = None,
) -> dict[str, Any]:
    user = db.scalar(select(User).where(User.username == username.strip()))
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    existing = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user.id,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="用户已是工作区成员")
    m = WorkspaceMember(
        workspace_id=workspace_id,
        user_id=user.id,
        role=role,
        invited_by=invited_by,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return {
        "type": "added",
        "id": m.id,
        "workspace_id": workspace_id,
        "user_id": user.id,
        "username": user.username,
        "display_name": user.display_name or user.username,
        "email": user.email,
        "avatar_url": user.avatar_url,
        "role": m.role,
    }


def add_member_by_email(
    db: Session,
    workspace_id: int,
    email: str,
    *,
    role: str = "member",
    invited_by: int | None = None,
) -> dict[str, Any]:
    """通过邮箱添加成员。如果用户不存在则创建待接受邀请。"""
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if not user:
        # 用户尚未注册 — 创建邀请记录，待用户注册后通过 /join/{token} 接受
        return _create_email_invite(
            db, workspace_id, email, role=role, created_by=invited_by
        )
    return add_member_by_username(
        db, workspace_id, user.username, role=role, invited_by=invited_by
    )


def _create_email_invite(
    db: Session,
    workspace_id: int,
    email: str,
    *,
    role: str = "member",
    created_by: int | None = None,
    expires_in_hours: int = 168,
) -> dict[str, Any]:
    """为尚未注册的邮箱创建邀请。"""
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(UTC) + timedelta(hours=expires_in_hours)
    inv = WorkspaceInvite(
        workspace_id=workspace_id,
        email=email.strip().lower(),
        token=token,
        role=role,
        created_by=created_by or 0,
        expires_at=expires_at,
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return {
        "type": "invited",
        "id": f"inv-{inv.id}",
        "workspace_id": workspace_id,
        "user_id": None,
        "username": email.strip().lower(),
        "display_name": email.strip().lower(),
        "email": email.strip().lower(),
        "avatar_url": None,
        "role": role,
        "token": token,
        "expires_at": inv.expires_at.isoformat() if inv.expires_at else None,
        "message": f"邀请已发送至 {email}，用户注册后可通过链接加入",
    }


def create_workspace_invite(
    db: Session,
    workspace_id: int,
    created_by: int,
    *,
    role: str = "member",
    email: str | None = None,
    expires_in_hours: int = 168,
) -> dict[str, Any]:
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(UTC) + timedelta(hours=expires_in_hours)
    inv = WorkspaceInvite(
        workspace_id=workspace_id,
        email=email,
        token=token,
        role=role,
        created_by=created_by,
        expires_at=expires_at,
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return {
        "token": token,
        "role": role,
        "expires_at": inv.expires_at.isoformat() if inv.expires_at else None,
    }


def get_active_workspace_invite(
    db: Session, workspace_id: int
) -> dict[str, Any] | None:
    now = datetime.now(UTC)
    inv = db.scalar(
        select(WorkspaceInvite)
        .where(
            WorkspaceInvite.workspace_id == workspace_id,
            WorkspaceInvite.used_at.is_(None),
        )
        .order_by(WorkspaceInvite.created_at.desc())
    )
    if not inv:
        return None
    if inv.expires_at and inv.expires_at.replace(tzinfo=UTC) < now:
        return None
    return {
        "token": inv.token,
        "role": inv.role,
        "expires_at": inv.expires_at.isoformat() if inv.expires_at else None,
    }


def remove_member(db: Session, workspace_id: int, user_id: int) -> None:
    """Remove a member from a workspace. Owner cannot be removed."""
    member = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    if not member:
        raise HTTPException(status_code=404, detail="成员不存在")
    if member.role == "owner":
        raise HTTPException(status_code=400, detail="无法移除工作区所有者")
    db.delete(member)
    db.commit()


def update_member_role(
    db: Session,
    workspace_id: int,
    user_id: int,
    new_role: str,
) -> dict[str, Any]:
    """Update a member's role. Cannot demote the owner."""
    member = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    if not member:
        raise HTTPException(status_code=404, detail="成员不存在")
    if member.role == "owner":
        raise HTTPException(status_code=400, detail="无法更改所有者的角色")
    if new_role not in ("owner", "admin", "member"):
        raise HTTPException(status_code=400, detail=f"无效的角色: {new_role}")
    member.role = new_role
    db.commit()
    db.refresh(member)
    user = db.get(User, user_id)
    return {
        "id": member.id,
        "workspace_id": workspace_id,
        "user_id": user_id,
        "username": user.username if user else str(user_id),
        "display_name": (user.display_name or user.username) if user else str(user_id),
        "email": user.email if user else None,
        "avatar_url": user.avatar_url if user else None,
        "role": member.role,
    }


def count_user_workspaces(db: Session, user_id: int) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(WorkspaceMember)
            .where(WorkspaceMember.user_id == user_id)
        )
        or 0
    )


def delete_workspace(db: Session, workspace: Workspace) -> None:
    """Permanently delete a workspace and its scoped resources."""
    ws_id = workspace.id
    project_ids = list(
        db.scalars(select(Project.id).where(Project.workspace_id == ws_id)).all()
    )
    team_ids = list(db.scalars(select(Team.id).where(Team.workspace_id == ws_id)).all())
    folder_ids = list(
        db.scalars(
            select(ProjectFolder.id).where(ProjectFolder.workspace_id == ws_id)
        ).all()
    )

    if project_ids:
        db.execute(
            update(Dataset)
            .where(Dataset.wave_project_id.in_(project_ids))
            .values(wave_project_id=None)
        )
        db.execute(
            update(TrainingJob)
            .where(TrainingJob.wave_project_id.in_(project_ids))
            .values(wave_project_id=None)
        )
        db.execute(
            delete(SavedWorkflow).where(SavedWorkflow.project_id.in_(project_ids))
        )
        db.execute(
            delete(TeamProjectPermission).where(
                TeamProjectPermission.project_id.in_(project_ids)
            )
        )
        db.execute(
            delete(ProjectCollaborator).where(
                ProjectCollaborator.project_id.in_(project_ids)
            )
        )

    if team_ids:
        db.execute(
            delete(TeamProjectPermission).where(
                TeamProjectPermission.team_id.in_(team_ids)
            )
        )
        db.execute(delete(TeamMember).where(TeamMember.team_id.in_(team_ids)))
        db.execute(delete(Team).where(Team.workspace_id == ws_id))

    if folder_ids:
        db.execute(
            delete(FolderPermission).where(FolderPermission.folder_id.in_(folder_ids))
        )

    db.execute(delete(Project).where(Project.workspace_id == ws_id))

    if folder_ids:
        db.execute(
            update(ProjectFolder)
            .where(ProjectFolder.workspace_id == ws_id)
            .values(parent_id=None)
        )
        db.execute(delete(ProjectFolder).where(ProjectFolder.workspace_id == ws_id))

    db.execute(delete(CustomRole).where(CustomRole.workspace_id == ws_id))
    db.execute(delete(WorkspaceInvite).where(WorkspaceInvite.workspace_id == ws_id))
    db.execute(
        update(WorkspaceMember)
        .where(WorkspaceMember.workspace_id == ws_id)
        .values(custom_role_id=None)
    )
    db.execute(delete(WorkspaceMember).where(WorkspaceMember.workspace_id == ws_id))
    db.delete(workspace)
