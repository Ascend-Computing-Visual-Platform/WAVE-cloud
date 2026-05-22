from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import Project, ProjectCollaborator, ProjectFolder, User
from app.dependencies import get_current_user, require_project_read
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_member,
    unique_slug_in_workspace,
)
from app.schemas.workspace import FolderCreate, ProjectCreate, ProjectUpdate
from app.services.permission_resolver import perm_at_least, resolve_project_permission

router = APIRouter()


def _project_dict(p: Project, extra: dict[str, Any] | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": p.id,
        "slug": p.slug,
        "name": p.name,
        "description": p.description,
        "visibility": p.visibility,
        "project_type": p.project_type,
        "folder_id": p.folder_id,
        "default_branch": p.default_branch,
        "has_git": p.has_git,
        "archived_at": p.archived_at.isoformat() if p.archived_at else None,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }
    if extra:
        out.update(extra)
    return out


@router.post("/")
def create_project(
    workspace_slug: str,
    body: ProjectCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    slug = unique_slug_in_workspace(
        db, Project, ws.id, normalize_slug(body.slug or body.name)
    )
    project = Project(
        workspace_id=ws.id,
        folder_id=body.folder_id,
        name=body.name.strip(),
        slug=slug,
        description=body.description,
        visibility=body.visibility,
        project_type=body.project_type,
        default_branch=body.default_branch,
        has_git=body.has_git,
        created_by=user.id,
    )
    db.add(project)
    db.flush()
    db.add(
        ProjectCollaborator(
            project_id=project.id,
            user_id=user.id,
            permission="admin",
            added_by=user.id,
        )
    )
    db.commit()
    db.refresh(project)
    return {"ok": True, "data": _project_dict(project)}


@router.get("/")
def list_projects(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    search: Annotated[str | None, Query()] = None,
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    q = select(Project).where(
        Project.workspace_id == ws.id,
        Project.archived_at.is_(None),
    )
    if search:
        like = f"%{search.strip()}%"
        q = q.where(or_(Project.name.ilike(like), Project.slug.ilike(like)))
    projects = db.execute(q.order_by(Project.updated_at.desc())).scalars().all()
    out = []
    for p in projects:
        perm = resolve_project_permission(db, user.id, p.id)
        if perm_at_least(perm, "read"):
            out.append(_project_dict(p, {"permission": perm}))
    return {"ok": True, "data": out}


@router.get("/folders")
def list_folders(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    folders = (
        db.execute(
            select(ProjectFolder)
            .where(ProjectFolder.workspace_id == ws.id)
            .order_by(ProjectFolder.position, ProjectFolder.name)
        )
        .scalars()
        .all()
    )
    return {
        "ok": True,
        "data": [
            {
                "id": f.id,
                "name": f.name,
                "description": f.description,
                "position": f.position,
            }
            for f in folders
        ],
    }


@router.post("/folders")
def create_folder(
    workspace_slug: str,
    body: FolderCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    folder = ProjectFolder(
        workspace_id=ws.id,
        name=body.name.strip(),
        description=body.description,
        position=body.position,
        created_by=user.id,
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return {
        "ok": True,
        "data": {
            "id": folder.id,
            "name": folder.name,
            "description": folder.description,
            "position": folder.position,
        },
    }


@router.get("/{project_slug}")
def get_project(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    perm = resolve_project_permission(db, user.id, project.id)
    return {"ok": True, "data": _project_dict(project, {"permission": perm})}


@router.put("/{project_slug}")
def update_project(
    workspace_slug: str,
    body: ProjectUpdate,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    if body.name is not None:
        project.name = body.name.strip()
    if body.description is not None:
        project.description = body.description
    if body.visibility is not None:
        project.visibility = body.visibility
    if body.project_type is not None:
        project.project_type = body.project_type
    db.commit()
    db.refresh(project)
    return {"ok": True, "data": _project_dict(project)}
