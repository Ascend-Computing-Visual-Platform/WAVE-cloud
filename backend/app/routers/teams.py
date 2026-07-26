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


# ---------------------------------------------------------------------------
# Team collaboration — annotation assignment, review, sharing
# ---------------------------------------------------------------------------


class AssignTasksBody(BaseModel):
    task_ids: list[str]
    assigned_to_user_id: int


class BulkAssignBody(BaseModel):
    dataset_id: str
    task_ids: list[str]
    assigned_to_user_id: int


class ReviewBody(BaseModel):
    decision: str  # approved | rejected | changes_requested
    notes: str = ""


class ShareBody(BaseModel):
    team_id: int


@router.post("/{team_id}/collaboration/tasks/assign")
def assign_annotation_tasks(
    team_id: int,
    body: AssignTasksBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Assign annotation tasks to a team member."""
    from app.services.team_collaboration import bulk_assign_tasks

    result = bulk_assign_tasks(
        db,
        dataset_id="",
        task_ids=body.task_ids,
        assigned_to_user_id=body.assigned_to_user_id,
        assigned_by_user_id=user.id,
    )
    return {"ok": True, "data": result}


@router.post("/{team_id}/collaboration/tasks/auto-distribute")
def auto_distribute_annotation_tasks(
    team_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    dataset_id: str = "",
) -> dict:
    """Auto-distribute unassigned annotation tasks evenly among team members."""
    from app.services.team_collaboration import auto_distribute_tasks

    result = auto_distribute_tasks(
        db,
        dataset_id=dataset_id,
        team_id=team_id,
        assigned_by_user_id=user.id,
    )
    return {"ok": True, "data": result}


@router.get("/{team_id}/collaboration/tasks/my")
def get_my_annotation_tasks(
    team_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    dataset_id: str | None = None,
    status: str | None = None,
) -> dict:
    """Get annotation tasks assigned to me."""
    from app.services.team_collaboration import get_my_annotation_tasks

    tasks = get_my_annotation_tasks(
        db, user_id=user.id, dataset_id=dataset_id, status=status
    )
    return {"ok": True, "data": tasks}


@router.post("/{team_id}/collaboration/tasks/{task_id}/submit-review")
def submit_for_review(
    team_id: int,
    task_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    reviewer_id: int,
) -> dict:
    """Submit a completed annotation for team review."""
    from app.services.team_collaboration import submit_for_review

    task = submit_for_review(
        db, task_id=task_id, reviewer_id=reviewer_id, submitter_id=user.id
    )
    return {"ok": True, "data": task}


@router.post("/{team_id}/collaboration/tasks/{task_id}/review")
def review_annotation_task(
    team_id: int,
    task_id: str,
    body: ReviewBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Review an annotation — approve, reject, or request changes."""
    from app.services.team_collaboration import review_annotation

    task = review_annotation(
        db,
        task_id=task_id,
        reviewer_id=user.id,
        decision=body.decision,
        notes=body.notes,
    )
    return {"ok": True, "data": task}


@router.get("/{team_id}/collaboration/tasks/review-queue")
def get_review_queue(
    team_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    dataset_id: str | None = None,
) -> dict:
    """Get annotation tasks waiting for my review."""
    from app.services.team_collaboration import get_review_queue

    tasks = get_review_queue(db, reviewer_id=user.id, dataset_id=dataset_id)
    return {"ok": True, "data": tasks}


@router.get("/{team_id}/collaboration/workload")
def get_team_workload(
    team_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Get annotation workload stats per team member."""
    from app.services.team_collaboration import get_team_workload

    return {"ok": True, "data": get_team_workload(db, team_id=team_id)}


@router.get("/{team_id}/collaboration/activity")
def get_team_activity(
    team_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    limit: int = 20,
) -> dict:
    """Get recent team activity feed."""
    from app.services.team_collaboration import get_team_activity

    return {"ok": True, "data": get_team_activity(db, team_id=team_id, limit=limit)}


@router.post("/{team_id}/collaboration/training/{job_id}/share")
def share_training_with_team(
    team_id: int,
    job_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Share a training job with a team."""
    from app.services.team_collaboration import share_training_with_team

    result = share_training_with_team(
        db, job_id=job_id, team_id=team_id, user_id=user.id
    )
    return {"ok": True, "data": result}


@router.get("/{team_id}/collaboration/training")
def get_team_training_jobs(
    team_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    status: str | None = None,
) -> dict:
    """Get training jobs shared with a team."""
    from app.services.team_collaboration import get_team_training_jobs

    jobs = get_team_training_jobs(db, team_id=team_id, status=status)
    return {"ok": True, "data": jobs}


@router.post("/{team_id}/collaboration/datasets/{dataset_id}/share")
def share_dataset_with_team(
    team_id: int,
    dataset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Share a dataset with a team."""
    from app.services.team_collaboration import share_dataset_with_team

    result = share_dataset_with_team(
        db, dataset_id=dataset_id, team_id=team_id, user_id=user.id
    )
    return {"ok": True, "data": result}


@router.get("/{team_id}/collaboration/datasets")
def get_team_datasets(
    team_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Get datasets shared with a team."""
    from app.services.team_collaboration import get_team_datasets

    datasets = get_team_datasets(db, team_id=team_id)
    return {"ok": True, "data": datasets}
