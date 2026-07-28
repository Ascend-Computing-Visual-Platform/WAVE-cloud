"""Team collaboration — assign/review annotations, share training jobs.

Provides:
  - AnnotationTask assignment to team members
  - Review workflow (approve/reject/request changes)
  - Team workload stats
  - Training job sharing with teams
  - Dataset sharing with teams
  - Team activity feed
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db_models import (
    AnnotationTask,
    Dataset,
    DatasetImage,
    TeamMember,
    TrainingJob,
    User,
)


# ---------------------------------------------------------------------------
# Annotation assignment
# ---------------------------------------------------------------------------


def assign_annotation_task(
    db: Session,
    *,
    task_id: str,
    assigned_to_user_id: int,
    assigned_by_user_id: int,
    team_id: int | None = None,
) -> dict[str, Any]:
    """Assign an annotation task to a team member."""
    task = db.get(AnnotationTask, task_id)
    if not task:
        raise ValueError(f"Annotation task {task_id} not found")

    # Verify assignee is in the team (if team_id provided)
    if team_id:
        member = db.execute(
            select(TeamMember).where(
                TeamMember.team_id == team_id,
                TeamMember.user_id == assigned_to_user_id,
            )
        ).scalar_one_or_none()
        if not member:
            raise ValueError("Assignee is not a member of the specified team")

    task.assigned_to = assigned_to_user_id
    task.assigned_by = assigned_by_user_id
    task.assigned_at = datetime.now(timezone.utc)
    if task.status == "pending":
        task.status = "in_progress"
    db.flush()

    return _task_to_dict(task, db)


def bulk_assign_tasks(
    db: Session,
    *,
    dataset_id: str,
    task_ids: list[str],
    assigned_to_user_id: int,
    assigned_by_user_id: int,
) -> dict[str, Any]:
    """Bulk-assign annotation tasks — distributes among team members."""
    assigned = 0
    for tid in task_ids:
        try:
            assign_annotation_task(
                db,
                task_id=tid,
                assigned_to_user_id=assigned_to_user_id,
                assigned_by_user_id=assigned_by_user_id,
            )
            assigned += 1
        except ValueError:
            continue
    db.commit()
    return {"assigned_count": assigned, "total": len(task_ids)}


def auto_distribute_tasks(
    db: Session,
    *,
    dataset_id: str,
    team_id: int,
    assigned_by_user_id: int,
) -> dict[str, Any]:
    """Auto-distribute unassigned annotation tasks evenly among team members."""
    # Get team members
    members = (
        db.execute(select(TeamMember.user_id).where(TeamMember.team_id == team_id))
        .scalars()
        .all()
    )
    if not members:
        return {"assigned_count": 0, "error": "No team members found"}

    # Get unassigned tasks
    tasks = (
        db.execute(
            select(AnnotationTask).where(
                AnnotationTask.dataset_id == dataset_id,
                AnnotationTask.assigned_to.is_(None),
                AnnotationTask.status.in_(["pending", "skipped"]),
            )
        )
        .scalars()
        .all()
    )

    member_ids = list(members)
    assigned = 0
    for i, task in enumerate(tasks):
        assignee = member_ids[i % len(member_ids)]
        try:
            task.assigned_to = assignee
            task.assigned_by = assigned_by_user_id
            task.assigned_at = datetime.now(timezone.utc)
            if task.status == "pending":
                task.status = "in_progress"
            assigned += 1
        except Exception:
            continue

    db.commit()
    return {
        "assigned_count": assigned,
        "total_unassigned": len(tasks),
        "member_count": len(member_ids),
    }


def get_my_annotation_tasks(
    db: Session,
    *,
    user_id: int,
    dataset_id: str | None = None,
    status: str | None = None,
) -> list[dict[str, Any]]:
    """Get annotation tasks assigned to a user."""
    conditions = [AnnotationTask.assigned_to == user_id]
    if dataset_id:
        conditions.append(AnnotationTask.dataset_id == dataset_id)
    if status:
        conditions.append(AnnotationTask.status == status)

    tasks = (
        db.execute(
            select(AnnotationTask)
            .where(*conditions)
            .order_by(AnnotationTask.assigned_at.desc())
        )
        .scalars()
        .all()
    )
    return [_task_to_dict(t, db) for t in tasks]


# ---------------------------------------------------------------------------
# Review workflow
# ---------------------------------------------------------------------------


def submit_for_review(
    db: Session,
    *,
    task_id: str,
    reviewer_id: int,
    submitter_id: int,
) -> dict[str, Any]:
    """Submit a completed annotation for review."""
    task = db.get(AnnotationTask, task_id)
    if not task:
        raise ValueError(f"Task {task_id} not found")
    if task.assigned_to != submitter_id:
        raise ValueError("Only the assignee can submit for review")

    task.reviewer_id = reviewer_id
    task.review_status = "pending_review"
    db.flush()
    return _task_to_dict(task, db)


def review_annotation(
    db: Session,
    *,
    task_id: str,
    reviewer_id: int,
    decision: str,  # approved | rejected | changes_requested
    notes: str = "",
) -> dict[str, Any]:
    """Review an annotation — approve, reject, or request changes."""
    if decision not in ("approved", "rejected", "changes_requested"):
        raise ValueError(f"Invalid review decision: {decision}")

    task = db.get(AnnotationTask, task_id)
    if not task:
        raise ValueError(f"Task {task_id} not found")
    if task.reviewer_id != reviewer_id:
        raise ValueError("Only the assigned reviewer can review this task")

    task.review_status = decision
    task.review_notes = notes or None
    task.reviewed_at = datetime.now(timezone.utc)

    # Update annotation status based on review
    if decision == "approved":
        task.status = "completed"
    elif decision == "rejected":
        task.status = "pending"
        task.assigned_to = None  # release for reassignment
    elif decision == "changes_requested":
        task.status = "in_progress"  # back to annotator

    db.flush()
    return _task_to_dict(task, db)


def get_review_queue(
    db: Session,
    *,
    reviewer_id: int,
    dataset_id: str | None = None,
) -> list[dict[str, Any]]:
    """Get tasks pending review by a specific reviewer."""
    conditions = [
        AnnotationTask.reviewer_id == reviewer_id,
        AnnotationTask.review_status == "pending_review",
    ]
    if dataset_id:
        conditions.append(AnnotationTask.dataset_id == dataset_id)

    tasks = (
        db.execute(
            select(AnnotationTask)
            .where(*conditions)
            .order_by(AnnotationTask.updated_at.asc())
        )
        .scalars()
        .all()
    )
    return [_task_to_dict(t, db) for t in tasks]


# ---------------------------------------------------------------------------
# Team workload stats
# ---------------------------------------------------------------------------


def get_team_workload(
    db: Session,
    *,
    team_id: int,
) -> dict[str, Any]:
    """Get annotation workload stats per team member."""
    members = (
        db.execute(select(TeamMember).where(TeamMember.team_id == team_id))
        .scalars()
        .all()
    )

    workload: list[dict[str, Any]] = []
    for m in members:
        user = db.get(User, m.user_id)
        pending = int(
            db.scalar(
                select(func.count())
                .select_from(AnnotationTask)
                .where(
                    AnnotationTask.assigned_to == m.user_id,
                    AnnotationTask.status.in_(["pending", "in_progress"]),
                )
            )
            or 0
        )
        completed = int(
            db.scalar(
                select(func.count())
                .select_from(AnnotationTask)
                .where(
                    AnnotationTask.assigned_to == m.user_id,
                    AnnotationTask.status == "completed",
                )
            )
            or 0
        )
        review_pending = int(
            db.scalar(
                select(func.count())
                .select_from(AnnotationTask)
                .where(
                    AnnotationTask.reviewer_id == m.user_id,
                    AnnotationTask.review_status == "pending_review",
                )
            )
            or 0
        )
        workload.append(
            {
                "user_id": m.user_id,
                "username": user.username if user else str(m.user_id),
                "role": m.role,
                "tasks_pending": pending,
                "tasks_completed": completed,
                "reviews_pending": review_pending,
            }
        )

    return {"team_id": team_id, "members": workload}


# ---------------------------------------------------------------------------
# Training job sharing
# ---------------------------------------------------------------------------


def share_training_with_team(
    db: Session,
    *,
    job_id: str,
    team_id: int,
    user_id: int,
) -> dict[str, Any]:
    """Share a training job with a team."""
    job = db.get(TrainingJob, job_id)
    if not job:
        raise ValueError(f"Training job {job_id} not found")
    if job.owner_id != user_id:
        raise ValueError("Only the job owner can share it with a team")

    job.team_id = team_id
    db.flush()
    return _job_to_dict(job)


def get_team_training_jobs(
    db: Session,
    *,
    team_id: int,
    status: str | None = None,
) -> list[dict[str, Any]]:
    """Get all training jobs shared with a team."""
    conditions = [TrainingJob.team_id == team_id]
    if status:
        conditions.append(TrainingJob.status == status)

    jobs = (
        db.execute(
            select(TrainingJob)
            .where(*conditions)
            .order_by(TrainingJob.updated_at.desc())
        )
        .scalars()
        .all()
    )
    return [_job_to_dict(j) for j in jobs]


# ---------------------------------------------------------------------------
# Dataset sharing
# ---------------------------------------------------------------------------


def share_dataset_with_team(
    db: Session,
    *,
    dataset_id: str,
    team_id: int,
    user_id: int,
) -> dict[str, Any]:
    """Share a dataset with a team."""
    ds = db.get(Dataset, dataset_id)
    if not ds:
        raise ValueError(f"Dataset {dataset_id} not found")
    if ds.owner_id != user_id:
        raise ValueError("Only the dataset owner can share it with a team")

    ds.team_id = team_id
    db.flush()
    return _dataset_to_dict(ds)


def get_team_datasets(
    db: Session,
    *,
    team_id: int,
) -> list[dict[str, Any]]:
    """Get datasets shared with a team."""
    datasets = (
        db.execute(
            select(Dataset)
            .where(Dataset.team_id == team_id)
            .order_by(Dataset.updated_at.desc())
        )
        .scalars()
        .all()
    )
    return [_dataset_to_dict(d) for d in datasets]


# ---------------------------------------------------------------------------
# Team activity feed
# ---------------------------------------------------------------------------


def get_team_activity(
    db: Session,
    *,
    team_id: int,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """Get recent team activity — annotation submissions, reviews, training updates."""
    members = (
        db.execute(select(TeamMember.user_id).where(TeamMember.team_id == team_id))
        .scalars()
        .all()
    )
    member_ids = list(members)

    activities: list[dict[str, Any]] = []

    # Recent annotation submissions
    recent_tasks = (
        db.execute(
            select(AnnotationTask)
            .where(
                AnnotationTask.assigned_to.in_(member_ids) if member_ids else False,
                AnnotationTask.review_status == "pending_review",
            )
            .order_by(AnnotationTask.updated_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    for t in recent_tasks:
        activities.append(
            {
                "type": "annotation_submitted",
                "task_id": t.id,
                "dataset_id": t.dataset_id,
                "user_id": t.assigned_to,
                "timestamp": t.updated_at.isoformat() if t.updated_at else None,
            }
        )

    # Recent training jobs
    recent_jobs = (
        db.execute(
            select(TrainingJob)
            .where(TrainingJob.team_id == team_id)
            .order_by(TrainingJob.updated_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    for j in recent_jobs:
        activities.append(
            {
                "type": "training_updated",
                "job_id": j.id,
                "job_name": j.name,
                "status": j.status,
                "user_id": j.owner_id,
                "timestamp": j.updated_at.isoformat() if j.updated_at else None,
            }
        )

    activities.sort(key=lambda a: a.get("timestamp", ""), reverse=True)
    return activities[:limit]


# ---------------------------------------------------------------------------
# Serialization helpers
# ---------------------------------------------------------------------------


def _task_to_dict(task: AnnotationTask, db: Session | None = None) -> dict[str, Any]:
    image_filename = None
    if db and task.image_id:
        img = db.get(DatasetImage, task.image_id)
        if img:
            image_filename = img.filename

    return {
        "id": task.id,
        "dataset_id": task.dataset_id,
        "image_id": task.image_id,
        "image_filename": image_filename,
        "status": task.status,
        "assigned_to": task.assigned_to,
        "assigned_by": task.assigned_by,
        "assigned_at": task.assigned_at.isoformat() if task.assigned_at else None,
        "reviewer_id": task.reviewer_id,
        "review_status": task.review_status,
        "review_notes": task.review_notes,
        "reviewed_at": task.reviewed_at.isoformat() if task.reviewed_at else None,
        "updated_at": task.updated_at.isoformat() if task.updated_at else None,
    }


def _job_to_dict(job: TrainingJob) -> dict[str, Any]:
    return {
        "id": job.id,
        "name": job.name,
        "owner_id": job.owner_id,
        "status": job.status,
        "mode": job.mode,
        "team_id": job.team_id,
        "wave_project_id": job.wave_project_id,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "updated_at": job.updated_at.isoformat() if job.updated_at else None,
    }


def _dataset_to_dict(ds: Dataset) -> dict[str, Any]:
    return {
        "id": ds.id,
        "name": ds.name,
        "owner_id": ds.owner_id,
        "team_id": ds.team_id,
        "wave_project_id": ds.wave_project_id,
        "created_at": ds.created_at.isoformat() if ds.created_at else None,
    }
