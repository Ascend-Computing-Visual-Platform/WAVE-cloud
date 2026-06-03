"""工作区回收站路由 — 归档项目与删除工作流的恢复/永久删除。"""

from __future__ import annotations

from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, or_, select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import (
    Dataset,
    Project,
    ProjectCollaborator,
    ProjectFolder,
    SavedWorkflow,
    TeamProjectPermission,
    TrainingJob,
    User,
)
from app.dependencies import get_current_user
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    require_workspace_member,
)

router = APIRouter()


def _as_utc_aware(dt: datetime | None) -> datetime | None:
    """SQLite 可能返回 naive datetime，与 aware 的 now(UTC) 比较前需统一。"""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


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


def _ensure_folder_path(db: Session, workspace_id: int, path: str) -> int | None:
    """确保文件夹路径存在，返回最终文件夹ID。如 /设计项目/2024/Q1"""
    parts = [p for p in path.strip("/").split("/") if p]
    if not parts:
        return None
    from app.slug_utils import unique_folder_slug

    parent_id = None
    for part in parts:
        folder = db.scalar(
            select(ProjectFolder).where(
                ProjectFolder.workspace_id == workspace_id,
                ProjectFolder.name == part,
                ProjectFolder.parent_id == parent_id,
            )
        )
        if not folder:
            folder = ProjectFolder(
                workspace_id=workspace_id,
                name=part,
                slug=unique_folder_slug(db, ProjectFolder),
                parent_id=parent_id,
            )
            db.add(folder)
            db.flush()
        parent_id = folder.id
    return parent_id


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

    folder_groups: dict[str, list[Project]] = defaultdict(list)
    root_projects: list[Project] = []
    for p in archived_projects:
        if p.original_folder_path:
            folder_groups[p.original_folder_path].append(p)
        else:
            root_projects.append(p)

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

    for folder_path, projects in folder_groups.items():
        folder_name = folder_path.split("/")[-1] if "/" in folder_path else folder_path
        latest_deleted_at = max(
            (p.archived_at for p in projects if p.archived_at),
            default=None,
        )
        items.append(
            {
                "type": "folder",
                "id": folder_path,
                "name": folder_name,
                "full_path": folder_path,
                "deleted_at": latest_deleted_at.isoformat()
                if latest_deleted_at
                else None,
                "deleted_by_email": _user_email(db, projects[0].created_by)
                if projects
                else None,
                "days_remaining": _trash_days_remaining(latest_deleted_at),
                "children": [
                    {"id": str(p.id), "slug": p.slug, "name": p.name} for p in projects
                ],
            }
        )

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
        for p in root_projects
    )
    items.sort(key=lambda x: x.get("deleted_at") or "", reverse=True)
    return {"ok": True, "data": {"items": items, "count": len(items)}}


@router.post("/{slug}/trash/{item_type}/restore")
def restore_trash_item(
    slug: str,
    item_type: str,
    item_id: Annotated[str, Query(alias="item_id")],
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
        project.original_folder_path = None
        db.commit()
        return {
            "ok": True,
            "data": {"restored": True, "type": item_type, "id": item_id},
        }
    if item_type == "folder":
        folder_path = item_id
        projects = db.scalars(
            select(Project).where(
                Project.workspace_id == ws.id,
                Project.archived_at.isnot(None),
                Project.original_folder_path == folder_path,
            )
        ).all()
        if not projects:
            raise HTTPException(status_code=404, detail="回收站中未找到该文件夹")
        folder_id = _ensure_folder_path(db, ws.id, folder_path)
        for p in projects:
            p.archived_at = None
            p.folder_id = folder_id
            p.original_folder_path = None
        db.commit()
        return {
            "ok": True,
            "data": {"restored": True, "type": item_type, "id": item_id},
        }
    raise HTTPException(status_code=400, detail="不支持的资源类型")


@router.delete("/{slug}/trash/{item_type}")
def purge_trash_item(
    slug: str,
    item_type: str,
    item_id: Annotated[str, Query(alias="item_id")],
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
    if item_type == "folder":
        folder_path = item_id
        projects = db.scalars(
            select(Project).where(
                Project.workspace_id == ws.id,
                Project.archived_at.isnot(None),
                Project.original_folder_path == folder_path,
            )
        ).all()
        if not projects:
            raise HTTPException(status_code=404, detail="回收站中未找到该文件夹")
        for p in projects:
            _purge_archived_project(db, p)
        db.commit()
        return {"ok": True, "data": {"purged": True, "type": item_type, "id": item_id}}
    raise HTTPException(status_code=400, detail="不支持的资源类型")
