"""Authoritative project, dataset and batch reads for annotation Copilot."""

from __future__ import annotations

import copy
import json
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.copilot.annotation.contracts import (
    AnnotationContextHint,
    AnnotationProgress,
    AnnotationScope,
)
from app.db_models import AnnotationTask, Dataset, DatasetImage, Project, User, Workspace
from app.services.permission_resolver import (
    get_workspace_member,
    perm_at_least,
    resolve_project_permission,
)
from app.services.resource_access import require_dataset_read


def load_project_annotation_workflow(project: Project) -> dict[str, Any]:
    """Return a safe workflow document for reads; malformed values mean no batches."""
    try:
        parsed = json.loads(project.workflow_json or "{}")
    except (TypeError, json.JSONDecodeError):
        return {}
    return parsed if isinstance(parsed, dict) else {}


def find_annotation_batch(
    workflow: dict[str, Any], batch_id: str | None
) -> dict[str, Any] | None:
    if not batch_id:
        return None
    batches = workflow.get("batches")
    if not isinstance(batches, list):
        return None
    for batch in batches:
        if isinstance(batch, dict) and batch.get("id") == batch_id:
            return copy.deepcopy(batch)
    return None


def _get_workspace(db: Session, slug: str) -> Workspace:
    workspace = db.execute(select(Workspace).where(Workspace.slug == slug)).scalar_one_or_none()
    if workspace is None:
        raise HTTPException(status_code=404, detail="工作区不存在")
    return workspace


def _get_project(
    db: Session, *, project_slug: str, workspace_id: int | None
) -> Project:
    query = select(Project).where(Project.slug == project_slug)
    if workspace_id is not None:
        query = query.where(Project.workspace_id == workspace_id)
    project = db.execute(query).scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return project


def _project_dataset(db: Session, project_id: int) -> Dataset | None:
    return db.execute(
        select(Dataset)
        .where(Dataset.wave_project_id == project_id)
        .order_by(Dataset.updated_at.desc())
        .limit(1)
    ).scalar_one_or_none()


def resolve_annotation_scope(
    db: Session, user: User, hint: AnnotationContextHint
) -> AnnotationScope:
    """Resolve untrusted identifiers through current authenticated ORM permissions."""
    workspace: Workspace | None = None
    project: Project | None = None
    dataset: Dataset | None = None
    role: str | None = None

    if hint.workspace_slug:
        workspace = _get_workspace(db, hint.workspace_slug)
        if workspace.owner_id != user.id and get_workspace_member(db, workspace.id, user.id) is None:
            raise HTTPException(status_code=403, detail="没有工作区访问权限")

    if hint.project_slug:
        project = _get_project(
            db,
            project_slug=hint.project_slug,
            workspace_id=workspace.id if workspace else None,
        )
        workspace = db.get(Workspace, project.workspace_id)
        role = resolve_project_permission(db, user.id, project.id)
        if not perm_at_least(role, "read"):
            raise HTTPException(status_code=403, detail="没有项目读取权限")

    if hint.dataset_id:
        dataset = db.get(Dataset, hint.dataset_id)
        if dataset is None:
            raise HTTPException(status_code=404, detail="数据集不存在")
        if project is not None and dataset.wave_project_id != project.id:
            raise HTTPException(status_code=400, detail="数据集不属于当前项目")
        if project is None and dataset.wave_project_id is not None:
            project = db.get(Project, dataset.wave_project_id)
            if project is not None:
                workspace = db.get(Workspace, project.workspace_id)
                role = resolve_project_permission(db, user.id, project.id)
                if not perm_at_least(role, "read"):
                    raise HTTPException(status_code=403, detail="没有项目读取权限")
        require_dataset_read(db, user, dataset)
    elif project is not None:
        dataset = _project_dataset(db, project.id)

    workflow = load_project_annotation_workflow(project) if project else {}
    batch = find_annotation_batch(workflow, hint.batch_id)
    if hint.batch_id and batch is None:
        raise HTTPException(status_code=404, detail="标注批次不存在")

    if hint.image_id:
        image = db.get(DatasetImage, hint.image_id)
        if image is None or dataset is None or image.dataset_id != dataset.id:
            raise HTTPException(status_code=404, detail="图片不属于当前数据集")
        image_ids = batch.get("imageIds") if batch else None
        if isinstance(image_ids, list) and hint.image_id not in image_ids:
            raise HTTPException(status_code=400, detail="图片不属于当前标注批次")

    return AnnotationScope(
        workspace_id=workspace.id if workspace else None,
        workspace_slug=workspace.slug if workspace else None,
        project_id=project.id if project else None,
        project_slug=project.slug if project else None,
        dataset_id=dataset.id if dataset else None,
        batch_id=hint.batch_id if batch else None,
        image_id=hint.image_id,
        user_role=role,
    )


def _batch_image_ids(db: Session, scope: AnnotationScope) -> tuple[list[str], str | None]:
    if not scope.dataset_id:
        return [], None
    if not scope.batch_id:
        return list(
            db.execute(
                select(DatasetImage.id).where(DatasetImage.dataset_id == scope.dataset_id)
            ).scalars()
        ), None
    project = db.get(Project, scope.project_id) if scope.project_id else None
    batch = find_annotation_batch(
        load_project_annotation_workflow(project) if project else {}, scope.batch_id
    )
    if batch is None:
        return [], None
    raw_ids = batch.get("imageIds")
    ids = [image_id for image_id in raw_ids if isinstance(image_id, str)] if isinstance(raw_ids, list) else []
    actual_ids = (
        set(
            db.execute(
                select(DatasetImage.id).where(
                    DatasetImage.dataset_id == scope.dataset_id,
                    DatasetImage.id.in_(ids),
                )
            ).scalars()
        )
        if ids
        else set()
    )
    status = batch.get("status")
    return (
        [image_id for image_id in ids if image_id in actual_ids],
        status if isinstance(status, str) else None,
    )


def get_annotation_progress(
    db: Session, user: User, scope: AnnotationScope
) -> AnnotationProgress:
    if not scope.dataset_id:
        return AnnotationProgress()
    dataset = db.get(Dataset, scope.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="数据集不存在")
    require_dataset_read(db, user, dataset)
    image_ids, batch_status = _batch_image_ids(db, scope)
    if not image_ids:
        return AnnotationProgress(batch_status=batch_status)
    tasks = list(
        db.execute(
            select(AnnotationTask).where(
                AnnotationTask.dataset_id == dataset.id,
                AnnotationTask.image_id.in_(image_ids),
            )
        ).scalars()
    )
    task_by_image = {task.image_id: task for task in tasks}
    completed = 0
    in_progress = 0
    skipped = 0
    annotation_count = 0
    for image_id in image_ids:
        task = task_by_image.get(image_id)
        if task is None:
            continue
        if task.status == "completed":
            completed += 1
        elif task.status == "in_progress":
            in_progress += 1
        elif task.status == "skipped":
            skipped += 1
        if task.annotation_json:
            try:
                result = json.loads(task.annotation_json).get("result", [])
            except (TypeError, json.JSONDecodeError):
                result = []
            if isinstance(result, list):
                annotation_count += len(result)
    return AnnotationProgress(
        image_count=len(image_ids),
        completed_count=completed,
        in_progress_count=in_progress,
        pending_count=max(0, len(image_ids) - completed - in_progress - skipped),
        skipped_count=skipped,
        annotation_count=annotation_count,
        batch_status=batch_status,
    )


def transition_annotation_batch(
    db: Session,
    user: User,
    project: Project,
    batch_id: str,
    status: str,
) -> dict[str, Any]:
    """Persist exactly one batch status without discarding workflow extensions."""
    permission = resolve_project_permission(db, user.id, project.id)
    if not perm_at_least(permission, "write"):
        raise HTTPException(status_code=403, detail="没有项目写入权限")
    try:
        workflow = json.loads(project.workflow_json or "{}")
    except (TypeError, json.JSONDecodeError) as exc:
        raise ValueError("项目 workflow 配置损坏，修复后才能更新 batch") from exc
    if not isinstance(workflow, dict):
        raise ValueError("项目 workflow 配置损坏，修复后才能更新 batch")
    updated = copy.deepcopy(workflow)
    batches = updated.get("batches")
    if not isinstance(batches, list):
        raise ValueError("项目 workflow 缺少 batches")
    for batch in batches:
        if isinstance(batch, dict) and batch.get("id") == batch_id:
            batch["status"] = status
            project.workflow_json = json.dumps(updated, ensure_ascii=False)
            db.commit()
            db.refresh(project)
            return copy.deepcopy(batch)
    raise HTTPException(status_code=404, detail="标注批次不存在")
