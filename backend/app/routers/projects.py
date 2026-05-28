from __future__ import annotations

import logging
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.auth_utils import create_media_token
from app.database import get_db
from app.db_models import Project, ProjectCollaborator, ProjectFolder, User
from app.dependencies import (
    get_current_user,
    require_project_read,
    require_project_write,
)
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    normalize_slug,
    require_workspace_member,
    unique_slug_in_workspace,
)
from app.schemas.workspace import FolderCreate, ProjectCreate, ProjectUpdate
from app.services import obs as obs_service
from app.services.permission_resolver import perm_at_least, resolve_project_permission

logger = logging.getLogger(__name__)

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


@router.post("")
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


@router.get("")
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
    project: Annotated[Project, Depends(require_project_write)],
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


@router.post("/{project_slug}/archive")
def archive_project(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    if project.archived_at is not None:
        raise HTTPException(status_code=400, detail="项目已在回收站中")
    project.archived_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "data": {"archived": True, "id": project.id}}


# ---------------------------------------------------------------------------
# Project Preview: Template + Image endpoints
# ---------------------------------------------------------------------------

_DEFAULT_TEMPLATE_XML = """\
<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image">
    <Label value="Airbus" background="blue"/>
    <Label value="Boeing" background="red"/>
  </PolygonLabels>
</View>"""


def _parse_template_xml(xml_text: str) -> dict[str, Any]:
    """Parse Label Studio template XML and extract preview-relevant data."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise HTTPException(status_code=400, detail=f"XML 解析失败: {exc}")

    title = "标注预览"
    labels: list[dict[str, str]] = []
    image_name = "image"
    image_value = "$image"
    labels_name = "label"

    for elem in root.iter():
        tag = elem.tag.split("}")[-1] if "}" in elem.tag else elem.tag
        if tag == "Header":
            header_val = elem.get("value", "")
            if header_val:
                title = header_val
        if tag in (
            "PolygonLabels",
            "RectangleLabels",
            "BrushLabels",
            "EllipseLabels",
            "KeyPointLabels",
            "Choices",
        ):
            name = elem.get("name", "")
            if name:
                labels_name = name
                if title == "标注预览":
                    title = f"配置 {name}"
        if tag in (
            "Label",
            "PolygonLabel",
            "RectangleLabel",
            "BrushLabel",
            "EllipseLabel",
            "KeyPointLabel",
            "Choice",
        ):
            value = elem.get("value", "")
            bg = elem.get("background", elem.get("color", "#3b82f6"))
            if value:
                labels.append({"value": value, "background": bg})
        if tag == "Image":
            image_name = elem.get("name", image_name)
            image_value = elem.get("value", image_value)

    return {
        "title": title,
        "labels": labels,
        "labels_name": labels_name,
        "image_name": image_name,
        "image_value": image_value,
    }


class TemplateUpdateBody(BaseModel):
    label_config_xml: str


class PreviewEventBody(BaseModel):
    event: str  # template_loaded | image_loaded | image_error | image_timeout
    detail: str | None = None
    timestamp: str | None = None


@router.get("/{project_slug}/preview/template")
def get_preview_template(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    xml_text = project.label_config_xml or _DEFAULT_TEMPLATE_XML
    parsed = _parse_template_xml(xml_text)
    return {
        "ok": True,
        "data": {
            "label_config_xml": xml_text,
            "parsed": parsed,
            "updated_at": (
                project.updated_at.isoformat() if project.updated_at else None
            ),
        },
    }


@router.put("/{project_slug}/preview/template")
def update_preview_template(
    workspace_slug: str,
    body: TemplateUpdateBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    parsed = _parse_template_xml(body.label_config_xml)
    project.label_config_xml = body.label_config_xml
    db.commit()
    db.refresh(project)
    return {
        "ok": True,
        "data": {
            "label_config_xml": body.label_config_xml,
            "parsed": parsed,
            "updated_at": (
                project.updated_at.isoformat() if project.updated_at else None
            ),
        },
    }


@router.get("/{project_slug}/preview/image")
def get_preview_image(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    key = project.preview_default_image_key
    if key:
        url = obs_service.presign_get_url(key, 3600)
        exp = obs_service.expires_at_iso(3600)
        if url:
            return {
                "ok": True,
                "data": {"url": url, "expires_at": exp, "source": "obs"},
            }
        tk = create_media_token(key, 3600)
        return {
            "ok": True,
            "data": {
                "url": f"/api/media/dataset-image?tk={tk}",
                "expires_at": exp,
                "source": "local",
            },
        }
    return {
        "ok": True,
        "data": {
            "url": None,
            "expires_at": None,
            "source": "default",
            "default_url": (
                "https://images.unsplash.com/photo-1436491865332-7a61a109cc05"
                "?auto=format&fit=crop&w=996&h=668&q=80"
            ),
        },
    }


@router.post("/{project_slug}/preview/events")
def log_preview_event(
    workspace_slug: str,
    body: PreviewEventBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    logger.info(
        "preview_event",
        project_id=project.id,
        project_slug=project.slug,
        user_id=user.id,
        event=body.event,
        detail=body.detail,
        timestamp=body.timestamp or datetime.now(timezone.utc).isoformat(),
    )
    return {"ok": True, "data": {"logged": True}}


@router.get("/{project_slug}/preview/health")
def preview_health(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    has_template = bool(project.label_config_xml)
    has_image = bool(project.preview_default_image_key)
    return {
        "ok": True,
        "data": {
            "status": "ready",
            "has_custom_template": has_template,
            "has_custom_image": has_image,
            "template_source": "custom" if has_template else "default",
            "image_source": "custom" if has_image else "default",
            "checked_at": datetime.now(timezone.utc).isoformat(),
        },
    }
