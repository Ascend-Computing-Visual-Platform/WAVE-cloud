from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.auth_utils import create_media_token
from app.config import get_settings
from app.database import get_db
from app.db_models import (
    Dataset,
    DatasetImage,
    Project,
    ProjectCollaborator,
    ProjectFolder,
    User,
)
from app.dependencies import (
    get_current_user,
    require_project_read,
    require_project_write,
)
from app.routers._workspace_utils import (
    get_workspace_by_slug,
    require_workspace_member,
)
from app.slug_utils import unique_project_slug
from app.schemas.workspace import (
    FolderCreate,
    FolderDelete,
    ProjectCreate,
    ProjectUpdate,
)
from app.services import obs as obs_service
from app.services import projects as project_service
from app.services.annotations import rectangle_label, upsert_annotation
from app.logging import get_logger
from app.services.permission_resolver import perm_at_least, resolve_project_permission

logger = get_logger(__name__)

router = APIRouter()


@router.post("")
def create_project(
    workspace_slug: str,
    body: ProjectCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    slug = unique_project_slug(db, Project, ws.id, body.slug or body.name)
    folder_id = body.folder_id
    if body.folder_slug and not folder_id:
        folder = db.execute(
            select(ProjectFolder).where(
                ProjectFolder.slug == body.folder_slug,
                ProjectFolder.workspace_id == ws.id,
            )
        ).scalar_one_or_none()
        if folder:
            folder_id = folder.id
    if project_service.name_taken_at_level(
        db,
        ws.id,
        body.name,
        parent_folder_id=folder_id,
    ):
        raise HTTPException(
            status_code=409,
            detail="此目录下已存在同名的文件夹或项目",
        )
    project = Project(
        workspace_id=ws.id,
        folder_id=folder_id,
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
    return {"ok": True, "data": project_service.project_dict(project)}


@router.get("")
def list_projects(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    search: Annotated[str | None, Query()] = None,
    group: Annotated[str | None, Query()] = None,
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    q = select(Project).where(
        Project.workspace_id == ws.id,
        Project.archived_at.is_(None),
    )
    if search:
        like = f"%{search.strip()}%"
        q = q.where(or_(Project.name.ilike(like), Project.slug.ilike(like)))
    if group:
        folder = db.execute(
            select(ProjectFolder).where(
                ProjectFolder.slug == group,
                ProjectFolder.workspace_id == ws.id,
            )
        ).scalar_one_or_none()
        if folder:
            q = q.where(Project.folder_id == folder.id)
        else:
            return {"ok": True, "data": []}
    else:
        # 只返回根级项目（不属于任何文件夹的项目）
        q = q.where(Project.folder_id.is_(None))
    projects = db.execute(q.order_by(Project.updated_at.desc())).scalars().all()
    out = []
    for p in projects:
        perm = resolve_project_permission(db, user.id, p.id)
        if perm_at_least(perm, "read"):
            out.append(project_service.project_dict(p, {"permission": perm}))
    return {"ok": True, "data": out}


@router.get("/folders")
def list_folders(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    parent: Annotated[str | None, Query()] = None,
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    return {
        "ok": True,
        "data": project_service.list_folders(db, ws.id, parent_slug=parent),
    }


@router.get("/folders/{folder_slug}")
def get_folder(
    workspace_slug: str,
    folder_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    folder = project_service.get_folder(db, ws.id, folder_slug)
    return {"ok": True, "data": project_service.folder_dict(db, folder)}


@router.post("/folders")
def create_folder(
    workspace_slug: str,
    body: FolderCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    return {
        "ok": True,
        "data": project_service.create_folder(db, ws.id, user.id, body),
    }


@router.put("/folders/{folder_slug}")
def update_folder(
    workspace_slug: str,
    folder_slug: str,
    body: FolderCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    return {
        "ok": True,
        "data": project_service.update_folder(db, ws.id, folder_slug, body),
    }


@router.delete("/folders/{folder_slug}")
def delete_folder(
    workspace_slug: str,
    folder_slug: str,
    body: FolderDelete,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws = get_workspace_by_slug(db, workspace_slug)
    require_workspace_member(db, ws, user.id)
    return {
        "ok": True,
        "data": project_service.delete_folder(
            db,
            ws.id,
            folder_slug,
            project_action=body.project_action,
        ),
    }


@router.get("/{project_slug}")
def get_project(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    perm = resolve_project_permission(db, user.id, project.id)
    return {
        "ok": True,
        "data": project_service.project_dict(project, {"permission": perm}),
    }


@router.put("/{project_slug}")
def update_project(
    workspace_slug: str,
    body: ProjectUpdate,
    db: Annotated[Session, Depends(get_db)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    if body.name is not None:
        next_name = body.name.strip()
        if project_service.name_taken_at_level(
            db,
            project.workspace_id,
            next_name,
            parent_folder_id=project.folder_id,
            exclude_project_id=project.id,
        ):
            raise HTTPException(
                status_code=409,
                detail="此目录下已存在同名的文件夹或项目",
            )
        project.name = next_name
    if body.description is not None:
        project.description = body.description
    if body.visibility is not None:
        project.visibility = body.visibility
    if body.project_type is not None:
        project.project_type = body.project_type
    db.commit()
    db.refresh(project)
    return {"ok": True, "data": project_service.project_dict(project)}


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


class TemplateUpdateBody(BaseModel):
    label_config_xml: str


class PreviewEventBody(BaseModel):
    event: str
    detail: str | None = None
    timestamp: str | None = None


@router.get("/{project_slug}/preview/template")
def get_preview_template(
    workspace_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    xml_text = project.label_config_xml or project_service.DEFAULT_TEMPLATE_XML
    parsed = project_service.parse_template_xml(xml_text)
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
    parsed = project_service.parse_template_xml(body.label_config_xml)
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
                "data:image/svg+xml,"
                + "%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='600'"
                " viewBox='0 0 800 600'%3E"
                "%3Crect width='800' height='600' fill='%231e1e2e'/%3E"
                "%3Ctext x='400' y='300' text-anchor='middle' dominant-baseline='middle'"
                " font-family='system-ui,sans-serif' font-size='20' fill='%236c6c8a'%3E"
                "图片加载中..."
                "%3C/text%3E%3C/svg%3E"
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
    ts = body.timestamp or datetime.now(timezone.utc).isoformat()
    logger.info(
        "preview_event project_id=%s project_slug=%s user_id=%s event=%s detail=%s timestamp=%s"
        % (project.id, project.slug, user.id, body.event, body.detail, ts)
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


# ---------------------------------------------------------------------------
# Project Workflow (annotate batches + dataset jobs)
# ---------------------------------------------------------------------------


class WorkflowUpdateBody(BaseModel):
    data: dict[str, Any]


@router.get("/{project_slug}/workflow")
def get_workflow(
    workspace_slug: str,
    project_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_read)],
) -> dict:
    """Return persisted workflow JSON (batches + datasetJobs)."""
    data: dict[str, Any] | None = None
    if project.workflow_json:
        try:
            data = json.loads(project.workflow_json)
        except (json.JSONDecodeError, TypeError):
            data = None
    return {"ok": True, "data": data}


@router.put("/{project_slug}/workflow")
def update_workflow(
    workspace_slug: str,
    project_slug: str,
    body: WorkflowUpdateBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    """Persist workflow JSON (batches + datasetJobs) to the project."""
    project.workflow_json = json.dumps(body.data, ensure_ascii=False)
    db.commit()
    db.refresh(project)
    return {"ok": True, "data": body.data}


# ---------------------------------------------------------------------------
# Auto-annotation (GPU service)
# ---------------------------------------------------------------------------


class AutoAnnotateBody(BaseModel):
    """请求对项目中若干图像执行自动标注。"""

    image_ids: list[str]
    model_id: str | None = None
    confidence_threshold: float = 0.5


def _persist_auto_annotations(
    db: Session,
    dataset_id: str,
    grouped: dict[str, list[dict[str, Any]]],
    sizes: dict[str, Any],
    image_ids: list[str],
) -> int:
    """把 GPU 检测框落库，使自动标注结果可被导出。

    导出只读 AnnotationTask.annotation_json，而自动标注此前只把结果返回给浏览器、
    存在前端内存 store 里，所以模型标注过的图导出 JSON/XML 是空的。这里只做
    GPU 结果 → shape 的映射，真正的写入复用 services.annotations（与人工
    save_annotations 同一条链路、同一种文档格式）。
    """
    saved = 0
    for image_id in image_ids:
        boxes = grouped.get(image_id) or []
        if not boxes:
            # 未检测到目标：保留该图已有标注，不因模型空结果而清空人工标注。
            continue

        size = sizes.get(image_id) or {}
        result = [
            rectangle_label(
                box.get("class"),
                box["x"],
                box["y"],
                float(box["x"]) + float(box["w"]),
                float(box["y"]) + float(box["h"]),
                id=f"auto-{image_id}-{idx}",
                confidence=box.get("confidence"),
            )
            for idx, box in enumerate(boxes)
        ]
        upsert_annotation(
            db,
            dataset_id=dataset_id,
            image_id=image_id,
            width=size.get("width"),
            height=size.get("height"),
            result=result,
        )
        saved += 1

    if saved:
        db.commit()
    return saved


@router.post("/{project_slug}/auto-annotate")
def auto_annotate_project_images(
    workspace_slug: str,
    project_slug: str,
    body: AutoAnnotateBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    project: Annotated[Project, Depends(require_project_write)],
) -> dict:
    """对项目数据集中的一批图像运行 GPU 自动标注。

    返回每张图像的原始尺寸与像素坐标检测框，前端负责转换为标注结果。
    """
    settings = get_settings()
    if not settings.wave_annotator_url:
        raise HTTPException(status_code=503, detail="自动标注服务未配置")

    if not body.image_ids:
        raise HTTPException(status_code=400, detail="未选择任何图像")

    dataset = db.scalar(select(Dataset).where(Dataset.wave_project_id == project.id))
    if not dataset:
        raise HTTPException(status_code=404, detail="项目暂无数据集")

    rows = db.scalars(
        select(DatasetImage).where(
            DatasetImage.dataset_id == dataset.id,
            DatasetImage.id.in_(body.image_ids),
        )
    ).all()
    owned = {row.id for row in rows}
    missing = [iid for iid in body.image_ids if iid not in owned]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"部分图像不属于该项目: {', '.join(missing[:5])}",
        )

    from app.services.auto_annotation_client import run_auto_annotation

    model_id = body.model_id or settings.wave_annotator_default_model
    try:
        result = run_auto_annotation(
            images=[{"id": image_id} for image_id in body.image_ids],
            model_id=str(model_id),
            confidence_threshold=body.confidence_threshold,
            task="detect",
            db=db,
        )
    except Exception as exc:
        logger.error("auto_annotate_project_images failed: %s", exc)
        raise HTTPException(
            status_code=502, detail=f"自动标注服务调用失败: {exc}"
        ) from exc

    grouped: dict[str, list[dict[str, Any]]] = {}
    for ann in result.get("annotations", []):
        grouped.setdefault(str(ann.get("image_id")), []).append(
            {
                "class": ann["class"],
                "confidence": ann["confidence"],
                "x": ann["x"],
                "y": ann["y"],
                "w": ann["w"],
                "h": ann["h"],
            }
        )

    sizes = result.get("image_sizes") or {}
    images = []
    for image_id in body.image_ids:
        size = sizes.get(image_id) or {}
        images.append(
            {
                "image_id": image_id,
                "width": size.get("width", 0),
                "height": size.get("height", 0),
                "annotations": grouped.get(image_id, []),
            }
        )

    # 落库，否则模型标注的图像在导出 JSON/XML 时是空的（导出只读 AnnotationTask）。
    persisted = _persist_auto_annotations(
        db, dataset.id, grouped, sizes, body.image_ids
    )

    return {
        "ok": True,
        "data": {
            "images": images,
            "annotated_count": result.get("annotated_count", 0),
            "annotation_total": len(result.get("annotations", [])),
            "persisted_count": persisted,
            "review_queue": result.get("review_queue", []),
        },
    }
