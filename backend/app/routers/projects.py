from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import (
    FolderPermission,
    Project,
    ProjectCollaborator,
    ProjectFolder,
    User,
)
from app.dependencies import (
    get_current_user,
    require_project_admin,
    require_project_read,
    require_project_write,
)
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_admin,
    require_workspace_member,
    unique_slug_in_workspace,
    user_brief,
)
from app.schemas.workspace import (
    CollaboratorSet,
    FolderCreate,
    FolderPermissionsBatch,
    FolderUpdate,
    ProjectCreate,
    ProjectMove,
    ProjectUpdate,
)
from app.services.permission_resolver import (
    get_workspace_member,
    perm_at_least,
    resolve_project_permission,
)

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
    base = normalize_slug(body.slug or body.name)
    slug = unique_slug_in_workspace(db, Project, ws.id, base)
    if body.folder_id:
        folder = db.get(ProjectFolder, body.folder_id)
        if not folder or folder.workspace_id != ws.id:
            raise HTTPException(status_code=400, detail="文件夹不存在")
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
    folder: Annotated[int | None, Query()] = None,
    type: Annotated[str | None, Query(alias="type")] = None,
    search: Annotated[str | None, Query()] = None,
    include_archived: Annotated[bool, Query()] = False,
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    q = select(Project).where(Project.workspace_id == ws.id)
    if not include_archived:
        q = q.where(Project.archived_at.is_(None))
    if folder is not None:
        q = q.where(Project.folder_id == folder)
    if type:
        q = q.where(Project.project_type == type)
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
    folders = db.execute(
        select(ProjectFolder)
        .where(ProjectFolder.workspace_id == ws.id)
        .order_by(ProjectFolder.position, ProjectFolder.name)
    ).scalars().all()
    out = [
        {
            "id": f.id,
            "name": f.name,
            "description": f.description,
            "position": f.position,
        }
        for f in folders
    ]
    return {"ok": True, "data": out}


@router.post("/folders")
def create_folder(
    workspace_slug: str,
    body: FolderCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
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


@router.put("/folders/{folder_id}")
def update_folder(
    workspace_slug: str,
    folder_id: int,
    body: FolderUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    folder = db.get(ProjectFolder, folder_id)
    if not folder or folder.workspace_id != ws.id:
        raise HTTPException(status_code=404, detail="文件夹不存在")
    if body.name is not None:
        folder.name = body.name.strip()
    if body.description is not None:
        folder.description = body.description
    if body.position is not None:
        folder.position = body.position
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


@router.delete("/folders/{folder_id}")
def delete_folder(
    workspace_slug: str,
    folder_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    folder = db.get(ProjectFolder, folder_id)
    if not folder or folder.workspace_id != ws.id:
        raise HTTPException(status_code=404, detail="文件夹不存在")
    for p in db.execute(
        select(Project).where(Project.folder_id == folder_id)
    ).scalars().all():
        p.folder_id = None
        db.add(p)
    db.delete(folder)
    db.commit()
    return {"ok": True, "data": {"deleted": folder_id}}


@router.get("/folders/{folder_id}/permissions")
def list_folder_permissions(
    workspace_slug: str,
    folder_id: int,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    folder = db.get(ProjectFolder, folder_id)
    if not folder or folder.workspace_id != ws.id:
        raise HTTPException(status_code=404, detail="文件夹不存在")
    rows = db.execute(
        select(FolderPermission).where(FolderPermission.folder_id == folder_id)
    ).scalars().all()
    out = [
        {
            "subject_type": r.subject_type,
            "subject_id": r.subject_id,
            "permission": r.permission,
        }
        for r in rows
    ]
    return {"ok": True, "data": out}


@router.put("/folders/{folder_id}/permissions")
def set_folder_permissions(
    workspace_slug: str,
    folder_id: int,
    body: FolderPermissionsBatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_admin(db, ws, user.id)
    folder = db.get(ProjectFolder, folder_id)
    if not folder or folder.workspace_id != ws.id:
        raise HTTPException(status_code=404, detail="文件夹不存在")
    for entry in body.permissions:
        if entry.subject_type not in ("user", "team"):
            raise HTTPException(status_code=400, detail="无效 subject_type")
        if entry.permission not in ("read", "write", "admin", "none"):
            raise HTTPException(status_code=400, detail="无效权限")
        row = db.execute(
            select(FolderPermission).where(
                FolderPermission.folder_id == folder_id,
                FolderPermission.subject_type == entry.subject_type,
                FolderPermission.subject_id == entry.subject_id,
            )
        ).scalar_one_or_none()
        if entry.permission == "none":
            if row:
                db.delete(row)
            continue
        if row:
            row.permission = entry.permission
            db.add(row)
        else:
            db.add(
                FolderPermission(
                    folder_id=folder_id,
                    subject_type=entry.subject_type,
                    subject_id=entry.subject_id,
                    permission=entry.permission,
                )
            )
    db.commit()
    return {"ok": True, "data": {"updated": len(body.permissions)}}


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
    project: Annotated[Project, Depends(require_project_admin)],
) -> dict:
    if body.name is not None:
        project.name = body.name.strip()
    if body.description is not None:
        project.description = body.description
    if body.visibility is not None:
        project.visibility = body.visibility
    if body.project_type is not None:
        project.project_type = body.project_type
    if body.default_branch is not None:
        project.default_branch = body.default_branch
    if body.has_git is not None:
        project.has_git = body.has_git
    db.add(project)
    db.commit()
    db.refresh(project)
    return {"ok": True, "data": _project_dict(project)}


@router.delete("/{project_slug}")
def delete_project(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_admin)],
) -> dict:
    db.delete(project)
    db.commit()
    return {"ok": True, "data": {"deleted": project.slug}}


@router.post("/{project_slug}/archive")
def archive_project(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_admin)],
) -> dict:
    project.archived_at = datetime.now(UTC)
    db.add(project)
    db.commit()
    return {"ok": True, "data": _project_dict(project)}


@router.post("/{project_slug}/unarchive")
def unarchive_project(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_admin)],
) -> dict:
    project.archived_at = None
    db.add(project)
    db.commit()
    return {"ok": True, "data": _project_dict(project)}


@router.post("/{project_slug}/move")
def move_project(
    workspace_slug: str,
    body: ProjectMove,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    if body.folder_id is not None:
        folder = db.get(ProjectFolder, body.folder_id)
        if not folder or folder.workspace_id != ws.id:
            raise HTTPException(status_code=400, detail="文件夹不存在")
    project.folder_id = body.folder_id
    db.add(project)
    db.commit()
    db.refresh(project)
    return {"ok": True, "data": _project_dict(project)}


@router.get("/{project_slug}/collaborators")
def list_collaborators(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    rows = db.execute(
        select(ProjectCollaborator).where(
            ProjectCollaborator.project_id == project.id
        )
    ).scalars().all()
    out = [
        {
            "user": user_brief(db, c.user_id),
            "permission": c.permission,
            "added_at": c.added_at.isoformat() if c.added_at else None,
        }
        for c in rows
    ]
    return {"ok": True, "data": out}


@router.put("/{project_slug}/collaborators/{collab_user_id}")
def set_collaborator(
    workspace_slug: str,
    collab_user_id: int,
    body: CollaboratorSet,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_admin)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    if not get_workspace_member(db, ws.id, collab_user_id):
        raise HTTPException(status_code=400, detail="用户不是工作区成员")
    if body.permission not in ("read", "write", "admin"):
        raise HTTPException(status_code=400, detail="无效权限")
    row = db.execute(
        select(ProjectCollaborator).where(
            ProjectCollaborator.project_id == project.id,
            ProjectCollaborator.user_id == collab_user_id,
        )
    ).scalar_one_or_none()
    if row:
        row.permission = body.permission
        db.add(row)
    else:
        db.add(
            ProjectCollaborator(
                project_id=project.id,
                user_id=collab_user_id,
                permission=body.permission,
                added_by=user.id,
            )
        )
    db.commit()
    return {"ok": True, "data": {"user_id": collab_user_id, "permission": body.permission}}


@router.delete("/{project_slug}/collaborators/{collab_user_id}")
def remove_collaborator(
    workspace_slug: str,
    collab_user_id: int,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_admin)],
) -> dict:
    row = db.execute(
        select(ProjectCollaborator).where(
            ProjectCollaborator.project_id == project.id,
            ProjectCollaborator.user_id == collab_user_id,
        )
    ).scalar_one_or_none()
    if row:
        db.delete(row)
        db.commit()
    return {"ok": True, "data": {"removed": collab_user_id}}
