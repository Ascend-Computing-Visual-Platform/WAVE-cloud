"""Project folder helpers and template preview parsing."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import HTTPException
from sqlalchemy import delete, func as sa_func, select, update
from sqlalchemy.orm import Session

from app.db_models import FolderPermission, Project, ProjectFolder
from app.schemas.workspace import FolderCreate
from app.slug_utils import unique_folder_slug

DEFAULT_TEMPLATE_XML = """\
<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image">
    <Label value="Airbus" background="blue"/>
    <Label value="Boeing" background="red"/>
  </PolygonLabels>
</View>"""


def generate_folder_slug(db: Session) -> str:
    """生成类似 Roboflow 的随机文件夹 ID，如 FEFOciGcmClrSVtv2YOu"""
    return unique_folder_slug(db, ProjectFolder)


def folder_dict(db: Session, folder: ProjectFolder) -> dict[str, Any]:
    """构建文件夹响应字典，包含项目数量"""
    project_count = (
        db.scalar(
            select(sa_func.count(Project.id)).where(
                Project.folder_id == folder.id,
                Project.archived_at.is_(None),
            )
        )
        or 0
    )
    parent_slug: str | None = None
    if folder.parent_id:
        parent = db.get(ProjectFolder, folder.parent_id)
        if parent:
            parent_slug = parent.slug
    return {
        "id": folder.id,
        "slug": folder.slug,
        "name": folder.name,
        "description": folder.description,
        "position": folder.position,
        "parent_id": folder.parent_id,
        "parent_slug": parent_slug,
        "project_count": project_count,
        "created_at": folder.created_at.isoformat() if folder.created_at else None,
        "updated_at": folder.created_at.isoformat() if folder.created_at else None,
    }


def resolve_folder_parent_id(
    db: Session,
    workspace_id: int,
    *,
    parent_id: int | None = None,
    parent_slug: str | None = None,
) -> int | None:
    if parent_id is not None:
        folder = db.execute(
            select(ProjectFolder).where(
                ProjectFolder.id == parent_id,
                ProjectFolder.workspace_id == workspace_id,
            )
        ).scalar_one_or_none()
        if not folder:
            raise HTTPException(status_code=404, detail="父文件夹不存在")
        return folder.id
    if parent_slug:
        folder = db.execute(
            select(ProjectFolder).where(
                ProjectFolder.slug == parent_slug,
                ProjectFolder.workspace_id == workspace_id,
            )
        ).scalar_one_or_none()
        if not folder:
            raise HTTPException(status_code=404, detail="父文件夹不存在")
        return folder.id
    return None


def name_taken_at_level(
    db: Session,
    workspace_id: int,
    name: str,
    *,
    parent_folder_id: int | None,
    exclude_folder_id: int | None = None,
    exclude_project_id: int | None = None,
) -> bool:
    normalized = name.strip().casefold()
    if not normalized:
        return False

    folder_q = select(ProjectFolder).where(ProjectFolder.workspace_id == workspace_id)
    if parent_folder_id is None:
        folder_q = folder_q.where(ProjectFolder.parent_id.is_(None))
    else:
        folder_q = folder_q.where(ProjectFolder.parent_id == parent_folder_id)
    if exclude_folder_id is not None:
        folder_q = folder_q.where(ProjectFolder.id != exclude_folder_id)

    for folder in db.execute(folder_q).scalars():
        if folder.name.strip().casefold() == normalized:
            return True

    project_q = select(Project).where(
        Project.workspace_id == workspace_id,
        Project.archived_at.is_(None),
    )
    if parent_folder_id is None:
        project_q = project_q.where(Project.folder_id.is_(None))
    else:
        project_q = project_q.where(Project.folder_id == parent_folder_id)
    if exclude_project_id is not None:
        project_q = project_q.where(Project.id != exclude_project_id)

    for project in db.execute(project_q).scalars():
        if project.name.strip().casefold() == normalized:
            return True

    return False


def project_dict(p: Project, extra: dict[str, Any] | None = None) -> dict[str, Any]:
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


def list_folders(
    db: Session,
    workspace_id: int,
    *,
    parent_slug: str | None = None,
) -> list[dict[str, Any]]:
    q = select(ProjectFolder).where(ProjectFolder.workspace_id == workspace_id)
    if parent_slug:
        parent_folder = db.execute(
            select(ProjectFolder).where(
                ProjectFolder.slug == parent_slug,
                ProjectFolder.workspace_id == workspace_id,
            )
        ).scalar_one_or_none()
        if not parent_folder:
            return []
        q = q.where(ProjectFolder.parent_id == parent_folder.id)
    else:
        q = q.where(ProjectFolder.parent_id.is_(None))
    folders = (
        db.execute(q.order_by(ProjectFolder.position, ProjectFolder.name))
        .scalars()
        .all()
    )
    return [folder_dict(db, f) for f in folders]


def get_folder(
    db: Session,
    workspace_id: int,
    folder_slug: str,
) -> ProjectFolder:
    folder = db.execute(
        select(ProjectFolder).where(
            ProjectFolder.slug == folder_slug,
            ProjectFolder.workspace_id == workspace_id,
        )
    ).scalar_one_or_none()
    if not folder:
        raise HTTPException(status_code=404, detail="文件夹不存在")
    return folder


def create_folder(
    db: Session,
    workspace_id: int,
    user_id: int,
    body: FolderCreate,
) -> dict[str, Any]:
    parent_id = resolve_folder_parent_id(
        db,
        workspace_id,
        parent_id=body.parent_id,
        parent_slug=body.parent_slug,
    )
    if name_taken_at_level(
        db,
        workspace_id,
        body.name,
        parent_folder_id=parent_id,
    ):
        raise HTTPException(
            status_code=409,
            detail="此目录下已存在同名的文件夹或项目",
        )
    slug = generate_folder_slug(db)
    folder = ProjectFolder(
        workspace_id=workspace_id,
        parent_id=parent_id,
        slug=slug,
        name=body.name.strip(),
        description=body.description,
        position=body.position,
        created_by=user_id,
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder_dict(db, folder)


def update_folder(
    db: Session,
    workspace_id: int,
    folder_slug: str,
    body: FolderCreate,
) -> dict[str, Any]:
    folder = get_folder(db, workspace_id, folder_slug)
    if body.name is not None:
        next_name = body.name.strip()
        if name_taken_at_level(
            db,
            workspace_id,
            next_name,
            parent_folder_id=folder.parent_id,
            exclude_folder_id=folder.id,
        ):
            raise HTTPException(
                status_code=409,
                detail="此目录下已存在同名的文件夹或项目",
            )
        folder.name = next_name
    if body.description is not None:
        folder.description = body.description
    if body.position is not None:
        folder.position = body.position
    db.commit()
    db.refresh(folder)
    return folder_dict(db, folder)


def _folder_tree_postorder(db: Session, root_id: int) -> list[int]:
    """子树内文件夹 id，深度优先，子节点在前、根节点在后。"""
    order: list[int] = []

    def walk(folder_id: int) -> None:
        for child_id in db.execute(
            select(ProjectFolder.id).where(ProjectFolder.parent_id == folder_id)
        ).scalars():
            walk(child_id)
        order.append(folder_id)

    walk(root_id)
    return order


def _purge_folder_permissions(db: Session, folder_ids: list[int]) -> None:
    if not folder_ids:
        return
    db.execute(
        delete(FolderPermission).where(FolderPermission.folder_id.in_(folder_ids))
    )


def _build_folder_path(db: Session, folder_id: int) -> str:
    """构建文件夹的完整路径，如 /设计项目/2024/Q1"""
    parts: list[str] = []
    current = db.get(ProjectFolder, folder_id)
    while current:
        parts.append(current.name)
        current = (
            db.get(ProjectFolder, current.parent_id) if current.parent_id else None
        )
    return "/" + "/".join(reversed(parts))


def _detach_projects_from_folders(
    db: Session,
    folder_ids: list[int],
    *,
    folder_paths: dict[int, str] | None = None,
) -> int:
    """Clear project.folder_id for any project still referencing these folders."""
    if not folder_ids:
        return 0
    count = 0
    for p in (
        db.execute(select(Project).where(Project.folder_id.in_(folder_ids)))
        .scalars()
        .all()
    ):
        if folder_paths and p.original_folder_path is None and p.folder_id is not None:
            p.original_folder_path = folder_paths.get(p.folder_id)
        p.folder_id = None
        count += 1
    if count:
        db.flush()
    return count


def _break_folder_parent_links(db: Session, folder_ids: list[int]) -> None:
    """Detach self-references so folder rows can be hard-deleted under SQLite FK."""
    if not folder_ids:
        return
    db.execute(
        update(ProjectFolder)
        .where(ProjectFolder.parent_id.in_(folder_ids))
        .values(parent_id=None)
    )
    db.execute(
        update(ProjectFolder)
        .where(ProjectFolder.id.in_(folder_ids))
        .values(parent_id=None)
    )
    db.flush()


def _delete_folder_rows(db: Session, folder_ids: list[int]) -> int:
    if not folder_ids:
        return 0
    db.execute(delete(ProjectFolder).where(ProjectFolder.id.in_(folder_ids)))
    db.flush()
    return len(folder_ids)


def delete_folder(
    db: Session,
    workspace_id: int,
    folder_slug: str,
    *,
    project_action: Literal["move_to_parent", "archive"] = "move_to_parent",
) -> dict[str, Any]:
    folder = get_folder(db, workspace_id, folder_slug)
    projects_moved = 0
    projects_archived = 0
    folders_deleted = 0
    now = datetime.now(timezone.utc)

    if project_action == "archive":
        tree_ids = _folder_tree_postorder(db, folder.id)
        # 构建文件夹路径映射
        folder_paths: dict[int, str] = {}
        for fid in tree_ids:
            folder_paths[fid] = _build_folder_path(db, fid)
        for p in (
            db.execute(
                select(Project).where(
                    Project.folder_id.in_(tree_ids),
                    Project.archived_at.is_(None),
                )
            )
            .scalars()
            .all()
        ):
            p.archived_at = now
            p.original_folder_path = folder_paths.get(p.folder_id)
            p.folder_id = None
            projects_archived += 1
        if projects_archived:
            db.flush()
        _detach_projects_from_folders(db, tree_ids, folder_paths=folder_paths)
        _purge_folder_permissions(db, tree_ids)
        db.flush()
        _break_folder_parent_links(db, tree_ids)
        folders_deleted = _delete_folder_rows(db, tree_ids)
    else:
        projects = (
            db.execute(select(Project).where(Project.folder_id == folder.id))
            .scalars()
            .all()
        )
        for p in projects:
            if p.archived_at is None:
                p.folder_id = folder.parent_id
                projects_moved += 1
            else:
                if p.original_folder_path is None:
                    p.original_folder_path = _build_folder_path(db, folder.id)
                p.folder_id = None
        if projects_moved or projects:
            db.flush()
        for child in (
            db.execute(
                select(ProjectFolder).where(ProjectFolder.parent_id == folder.id)
            )
            .scalars()
            .all()
        ):
            child.parent_id = folder.parent_id
        _purge_folder_permissions(db, [folder.id])
        db.flush()
        _break_folder_parent_links(db, [folder.id])
        folders_deleted = _delete_folder_rows(db, [folder.id])

    db.commit()
    return {
        "deleted": True,
        "slug": folder_slug,
        "project_action": project_action,
        "projects_moved": projects_moved,
        "projects_archived": projects_archived,
        "folders_deleted": folders_deleted,
    }


def parse_template_xml(xml_text: str) -> dict[str, Any]:
    """Parse Label Studio template XML and extract preview-relevant data."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise HTTPException(status_code=400, detail=f"XML 解析失败: {exc}") from exc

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
