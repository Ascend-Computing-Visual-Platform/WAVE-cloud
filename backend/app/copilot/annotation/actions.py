"""Authoritative annotation action policy, apply, and verification handlers."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.copilot.annotation.contracts import (
    AnnotationActionDraft,
    AnnotationContextCapsule,
    ApplyResult,
    VerificationResult,
)
from app.db_models import (
    AnnotationTask,
    Dataset,
    DatasetImage,
    Project,
    ProjectCollaborator,
    User,
    Workspace,
)
from app.services.annotation_grounding import transition_annotation_batch
from app.services.permission_resolver import (
    get_workspace_member,
    perm_at_least,
    resolve_project_permission,
)
from app.services.projects import name_taken_at_level
from app.services.resource_access import require_dataset_write
from app.slug_utils import unique_project_slug


_SCOPE_FIELDS = (
    "workspace_id",
    "workspace_slug",
    "project_id",
    "project_slug",
    "dataset_id",
    "batch_id",
    "image_id",
)

_ACTION_ARGUMENT_FIELDS: dict[str, set[str]] = {
    "create_project": {"workspace_id", "name", "project_type"},
    "apply_label_schema": {"dataset_id", "label_names"},
    "update_annotation_template": {"project_id", "template"},
    "transition_annotation_batch": {"batch_id", "status"},
    "save_annotation": {"image_id", "width", "height", "boxes", "polygons"},
}


def _xml_hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _scope_is_grounded(action: AnnotationActionDraft, capsule: AnnotationContextCapsule) -> bool:
    for field in _SCOPE_FIELDS:
        action_value = getattr(action.scope, field)
        if action_value is not None and action_value != getattr(capsule.scope, field):
            return False
    return True


def _workspace_create_allowed(db: Session, user: User, workspace_id: int) -> bool:
    workspace = db.get(Workspace, workspace_id)
    if workspace is None:
        return False
    if workspace.owner_id == user.id:
        return True
    member = get_workspace_member(db, workspace.id, user.id)
    return member is not None and member.role in {"owner", "admin"}


def _require_project_write(db: Session, user: User, project_id: int) -> Project:
    project = db.get(Project, project_id)
    if project is None or not perm_at_least(
        resolve_project_permission(db, user.id, project_id), "write"
    ):
        raise ValueError("没有项目写入权限")
    return project


def _required_int(arguments: dict[str, Any], field: str) -> int:
    value = arguments.get(field)
    if type(value) is not int:
        raise ValueError(f"缺少或无效的 {field}")
    return value


def _required_string(arguments: dict[str, Any], field: str) -> str:
    value = arguments.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"缺少或无效的 {field}")
    return value.strip()


def validate_annotation_action(
    db: Session,
    user: User,
    action: AnnotationActionDraft,
    capsule: AnnotationContextCapsule,
) -> None:
    """Validate current permissions, exact scope, editor safety, and arguments."""

    if action.action_type == "navigate":
        raise ValueError("导航不是数据库写操作")
    if not action.requires_approval:
        raise ValueError("标注写操作必须经过审批")
    if capsule.editor.has_unsaved_changes:
        raise ValueError("请先保存编辑器修改")
    if not _scope_is_grounded(action, capsule):
        raise ValueError("操作范围与当前授权范围不一致")
    if action.action_type not in capsule.capabilities.allowed_write_tools:
        raise ValueError("当前范围未启用该写操作")

    arguments = action.arguments
    allowed_fields = _ACTION_ARGUMENT_FIELDS.get(action.action_type)
    if allowed_fields is None:
        raise ValueError("不支持的标注操作")
    if set(arguments) - allowed_fields:
        raise ValueError("操作参数包含未允许字段")

    if action.action_type == "create_project":
        workspace_id = _required_int(arguments, "workspace_id")
        if action.scope.workspace_id != workspace_id or capsule.scope.workspace_id != workspace_id:
            raise ValueError("项目创建必须限定在当前工作区")
        if capsule.scope.project_id is not None or capsule.scope.dataset_id is not None:
            raise ValueError("创建项目只允许工作区范围")
        if not _workspace_create_allowed(db, user, workspace_id):
            raise ValueError("没有工作区创建项目权限")
        _required_string(arguments, "name")
        _required_string(arguments, "project_type")
        return

    if action.action_type == "apply_label_schema":
        dataset_id = _required_string(arguments, "dataset_id")
        if dataset_id != capsule.scope.dataset_id:
            raise ValueError("标签 schema 数据集范围不一致")
        labels = arguments.get("label_names")
        if not isinstance(labels, list) or not all(
            isinstance(label, str) and label.strip() for label in labels
        ):
            raise ValueError("标签 schema 无效")
        dataset = db.get(Dataset, dataset_id)
        if dataset is None:
            raise ValueError("数据集不存在")
        require_dataset_write(db, user, dataset)
        return

    if action.action_type == "update_annotation_template":
        project_id = _required_int(arguments, "project_id")
        if project_id != capsule.scope.project_id:
            raise ValueError("模板项目范围不一致")
        _required_string(arguments, "template")
        _require_project_write(db, user, project_id)
        return

    if action.action_type == "transition_annotation_batch":
        batch_id = _required_string(arguments, "batch_id")
        if batch_id != capsule.scope.batch_id:
            raise ValueError("批次范围不一致")
        _required_string(arguments, "status")
        if capsule.scope.project_id is None:
            raise ValueError("缺少项目范围")
        _require_project_write(db, user, capsule.scope.project_id)
        return

    if action.action_type == "save_annotation":
        image_id = _required_string(arguments, "image_id")
        if image_id != capsule.scope.image_id:
            raise ValueError("图片范围不一致")
        if capsule.scope.dataset_id is None:
            raise ValueError("缺少数据集范围")
        for field in ("width", "height"):
            _required_int(arguments, field)
        for field in ("boxes", "polygons"):
            if not isinstance(arguments.get(field, []), list):
                raise ValueError(f"无效的 {field}")
        dataset = db.get(Dataset, capsule.scope.dataset_id)
        if dataset is None:
            raise ValueError("数据集不存在")
        require_dataset_write(db, user, dataset)
        return

    raise ValueError("不支持的标注操作")


def apply_annotation_action(
    db: Session, user: User, action: AnnotationActionDraft
) -> ApplyResult:
    """Apply an already revalidated action using direct service/ORM operations."""

    arguments = action.arguments
    if action.action_type == "create_project":
        workspace_id = _required_int(arguments, "workspace_id")
        name = _required_string(arguments, "name")
        project_type = _required_string(arguments, "project_type")
        if not _workspace_create_allowed(db, user, workspace_id):
            raise ValueError("没有工作区创建项目权限")
        if name_taken_at_level(db, workspace_id, name, parent_folder_id=None):
            raise ValueError("工作区已存在同名项目")
        project = Project(
            workspace_id=workspace_id,
            slug=unique_project_slug(db, Project, workspace_id, name),
            name=name,
            project_type=project_type,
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
        return ApplyResult(
            action_type=action.action_type,
            changed=True,
            detail={"project_id": project.id, "project_slug": project.slug, "name": name},
        )

    if action.action_type == "apply_label_schema":
        dataset = db.get(Dataset, _required_string(arguments, "dataset_id"))
        if dataset is None:
            raise ValueError("数据集不存在")
        labels = [str(value).strip() for value in arguments["label_names"]]
        dataset.label_config_json = json.dumps({"labels": labels}, ensure_ascii=False)
        db.commit()
        return ApplyResult(
            action_type=action.action_type,
            changed=True,
            detail={"dataset_id": dataset.id, "labels": labels},
        )

    if action.action_type == "update_annotation_template":
        project = db.get(Project, _required_int(arguments, "project_id"))
        if project is None:
            raise ValueError("项目不存在")
        template = _required_string(arguments, "template")
        project.label_config_xml = template
        db.commit()
        return ApplyResult(
            action_type=action.action_type,
            changed=True,
            detail={"project_id": project.id, "xml_hash": _xml_hash(template)},
        )

    if action.action_type == "transition_annotation_batch":
        project = db.get(Project, action.scope.project_id)
        if project is None:
            raise ValueError("项目不存在")
        updated = transition_annotation_batch(
            db, user, project, _required_string(arguments, "batch_id"), _required_string(arguments, "status")
        )
        return ApplyResult(
            action_type=action.action_type,
            changed=True,
            detail={"batch_id": updated["id"], "status": updated["status"]},
        )

    if action.action_type == "save_annotation":
        dataset_id = action.scope.dataset_id
        image_id = _required_string(arguments, "image_id")
        if dataset_id is None:
            raise ValueError("缺少数据集范围")
        image = db.get(DatasetImage, image_id)
        if image is None or image.dataset_id != dataset_id:
            raise ValueError("图片不属于当前数据集")
        annotation = {
            "version": 1,
            "image_id": image_id,
            "width": _required_int(arguments, "width"),
            "height": _required_int(arguments, "height"),
            "result": [
                *[{"type": "rectanglelabels", "value": value} for value in arguments.get("boxes", [])],
                *[{"type": "polygonlabels", "value": value} for value in arguments.get("polygons", [])],
            ],
        }
        task = db.execute(select(AnnotationTask).where(AnnotationTask.image_id == image_id)).scalar_one_or_none()
        if task is None:
            task = AnnotationTask(dataset_id=dataset_id, image_id=image_id, status="completed")
            db.add(task)
        task.annotation_json = json.dumps(annotation, ensure_ascii=False, sort_keys=True)
        task.status = "completed"
        db.commit()
        return ApplyResult(
            action_type=action.action_type,
            changed=True,
            detail={
                "dataset_id": dataset_id,
                "image_id": image_id,
                "annotation_hash": _xml_hash(task.annotation_json),
            },
        )

    raise ValueError("不支持的标注操作")


def verify_annotation_action(
    db: Session, user: User, action: AnnotationActionDraft, result: ApplyResult
) -> VerificationResult:
    """Re-read persisted state and compare it to the exact applied expectation."""

    arguments = action.arguments
    verified = False
    expected: dict[str, Any] = {}
    actual: dict[str, Any] = {}
    if action.action_type == "create_project":
        project = db.get(Project, result.detail.get("project_id"))
        expected = {
            "workspace_id": _required_int(arguments, "workspace_id"),
            "name": _required_string(arguments, "name"),
        }
        actual = {"workspace_id": project.workspace_id, "name": project.name} if project else {}
        verified = actual == expected
    elif action.action_type == "apply_label_schema":
        dataset = db.get(Dataset, _required_string(arguments, "dataset_id"))
        expected = {"labels": [str(value).strip() for value in arguments["label_names"]]}
        try:
            actual = json.loads(dataset.label_config_json or "{}") if dataset else {}
        except json.JSONDecodeError:
            actual = {}
        verified = actual.get("labels") == expected["labels"]
    elif action.action_type == "update_annotation_template":
        project = db.get(Project, _required_int(arguments, "project_id"))
        expected = {"xml_hash": _xml_hash(_required_string(arguments, "template"))}
        actual = {"xml_hash": _xml_hash(project.label_config_xml or "")} if project else {}
        verified = actual == expected
    elif action.action_type == "transition_annotation_batch":
        project = db.get(Project, action.scope.project_id)
        try:
            workflow = json.loads(project.workflow_json or "{}") if project else {}
        except json.JSONDecodeError:
            workflow = {}
        batches = workflow.get("batches", []) if isinstance(workflow, dict) else []
        batch = next((value for value in batches if value.get("id") == arguments.get("batch_id")), None)
        expected = {"status": _required_string(arguments, "status")}
        actual = {"status": batch.get("status")} if isinstance(batch, dict) else {}
        verified = actual == expected
    elif action.action_type == "save_annotation":
        task = db.execute(
            select(AnnotationTask).where(
                AnnotationTask.image_id == arguments.get("image_id")
            )
        ).scalar_one_or_none()
        expected = {"annotation_hash": result.detail.get("annotation_hash")}
        actual = {"annotation_hash": _xml_hash(task.annotation_json)} if task and task.annotation_json else {}
        verified = actual == expected
    evidence = [{"applied": result.detail}]
    if not result.changed:
        evidence.insert(0, {"reason": str(result.detail.get("error") or "action did not change state")})
    return VerificationResult(
        action_type=action.action_type,
        verified=result.changed and verified,
        expected=expected,
        actual=actual,
        evidence=evidence,
    )
