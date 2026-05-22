"""项目与工作区权限解析。"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import (
    CustomRole,
    FolderPermission,
    Project,
    ProjectCollaborator,
    TeamMember,
    TeamProjectPermission,
    Workspace,
    WorkspaceMember,
)

PERM_ORDER: dict[str, int] = {"none": 0, "read": 1, "write": 2, "admin": 3}
VALID_PERMS = frozenset(PERM_ORDER)


def max_perm(a: str, b: str) -> str:
    if PERM_ORDER.get(a, 0) >= PERM_ORDER.get(b, 0):
        return a if a in VALID_PERMS else "none"
    return b if b in VALID_PERMS else "none"


def perm_at_least(have: str, need: str) -> bool:
    return PERM_ORDER.get(have, 0) >= PERM_ORDER.get(need, 0)


def _min_perm_cap(current_cap: str, lower: str) -> str:
    if PERM_ORDER[current_cap] > PERM_ORDER[lower]:
        return lower
    return current_cap


def get_workspace_member(
    db: Session, workspace_id: int, user_id: int
) -> WorkspaceMember | None:
    return db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    ).scalar_one_or_none()


def get_workspace_member_role(
    db: Session, workspace_id: int, user_id: int
) -> str | None:
    m = get_workspace_member(db, workspace_id, user_id)
    return m.role if m else None


def is_workspace_admin(db: Session, workspace: Workspace, user_id: int) -> bool:
    if workspace.owner_id == user_id:
        return True
    m = get_workspace_member(db, workspace.id, user_id)
    return m is not None and m.role in ("owner", "admin")


def can_see_secret_team(db: Session, team_id: int, user_id: int) -> bool:
    return (
        db.execute(
            select(TeamMember.id).where(
                TeamMember.team_id == team_id,
                TeamMember.user_id == user_id,
            )
        ).scalar_one_or_none()
        is not None
    )


def _member_default_permission(role: str, visibility: str) -> str:
    if role == "member":
        if visibility in ("public", "internal"):
            return "read"
        return "none"
    if role == "viewer":
        if visibility == "public":
            return "read"
        return "none"
    return "none"


def apply_custom_role_cap(
    db: Session, member: WorkspaceMember | None, perm: str
) -> str:
    if not member or not member.custom_role_id:
        return perm
    role = db.get(CustomRole, member.custom_role_id)
    if not role or not role.permissions:
        return perm
    pp = role.permissions.get("project") or {}
    if not pp.get("view", True):
        return "none"
    cap = "admin"
    if not pp.get("manage_collaborators", False):
        cap = _min_perm_cap(cap, "write")
    if not pp.get("upload_data", False) and not pp.get("annotate", False):
        cap = _min_perm_cap(cap, "read")
    if PERM_ORDER[perm] > PERM_ORDER[cap]:
        return cap
    return perm


def resolve_project_permission(db: Session, user_id: int, project_id: int) -> str:
    project = db.get(Project, project_id)
    if not project:
        return "none"
    workspace = db.get(Workspace, project.workspace_id)
    if not workspace:
        return "none"

    if workspace.owner_id == user_id:
        return "admin"

    member = get_workspace_member(db, workspace.id, user_id)
    if member and member.role in ("owner", "admin"):
        return "admin"

    perm = "none"

    collab = db.execute(
        select(ProjectCollaborator.permission).where(
            ProjectCollaborator.project_id == project_id,
            ProjectCollaborator.user_id == user_id,
        )
    ).scalar_one_or_none()
    if collab:
        perm = max_perm(perm, collab)

    team_ids = [
        r[0]
        for r in db.execute(
            select(TeamMember.team_id).where(TeamMember.user_id == user_id)
        ).all()
    ]
    if team_ids:
        team_perms = (
            db.execute(
                select(TeamProjectPermission.permission).where(
                    TeamProjectPermission.project_id == project_id,
                    TeamProjectPermission.team_id.in_(team_ids),
                )
            )
            .scalars()
            .all()
        )
        for tp in team_perms:
            perm = max_perm(perm, tp)

    if member:
        default = _member_default_permission(member.role, project.visibility)
        perm = max_perm(perm, default)

    if project.folder_id:
        folder_perms: list[str] = []
        user_fp = db.execute(
            select(FolderPermission.permission).where(
                FolderPermission.folder_id == project.folder_id,
                FolderPermission.subject_type == "user",
                FolderPermission.subject_id == user_id,
            )
        ).scalar_one_or_none()
        if user_fp:
            folder_perms.append(user_fp)
        if team_ids:
            for tid in team_ids:
                tfp = db.execute(
                    select(FolderPermission.permission).where(
                        FolderPermission.folder_id == project.folder_id,
                        FolderPermission.subject_type == "team",
                        FolderPermission.subject_id == tid,
                    )
                ).scalar_one_or_none()
                if tfp:
                    folder_perms.append(tfp)
        if folder_perms:
            if any(fp == "none" for fp in folder_perms):
                perm = "none"
            else:
                cap = "admin"
                for fp in folder_perms:
                    if PERM_ORDER[fp] < PERM_ORDER[cap]:
                        cap = fp
                if PERM_ORDER[perm] > PERM_ORDER[cap]:
                    perm = cap

    return apply_custom_role_cap(db, member, perm)
