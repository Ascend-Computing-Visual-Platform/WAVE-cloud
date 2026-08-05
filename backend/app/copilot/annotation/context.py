"""Build the compact, authenticated annotation context supplied to the model."""

from __future__ import annotations

import json
import xml.etree.ElementTree as ET

from sqlalchemy.orm import Session

from app.copilot.annotation.contracts import (
    AnnotationCapabilities,
    AnnotationContextCapsule,
    AnnotationContextHint,
    AnnotationDataContext,
    AnnotationEditorContext,
    AnnotationIdentity,
    AnnotationSchemaContext,
    AnnotationTaskContext,
    ReadinessCheck,
)
from app.db_models import Dataset, Project, User, Workspace
from app.services.annotation_grounding import (
    get_annotation_progress,
    resolve_annotation_scope,
)
from app.services.permission_resolver import is_workspace_admin

_READ_TOOLS = [
    "resolve_annotation_scope",
    "read_annotation_progress",
    "read_label_schema",
    "read_annotation_template",
]
_WRITE_TOOLS = [
    "create_project",
    "apply_label_schema",
    "update_annotation_template",
    "transition_annotation_batch",
    "save_annotation",
]


def _label_names(dataset: Dataset | None) -> list[str]:
    if dataset is None:
        return []
    try:
        config = json.loads(dataset.label_config_json or "{}")
    except (TypeError, json.JSONDecodeError):
        return []
    raw_labels = config.get("labels") if isinstance(config, dict) else None
    if not isinstance(raw_labels, list):
        return []
    names: list[str] = []
    for item in raw_labels:
        if isinstance(item, str) and item.strip():
            names.append(item.strip())
        elif isinstance(item, dict):
            for key in ("value", "name", "label"):
                value = item.get(key)
                if isinstance(value, str) and value.strip():
                    names.append(value.strip())
                    break
    return list(dict.fromkeys(names))


def _template_schema(project: Project | None) -> tuple[bool, list[str]]:
    if project is None or not project.label_config_xml:
        return False, []
    try:
        root = ET.fromstring(project.label_config_xml)
    except ET.ParseError:
        return False, []
    geometry_map = {
        "RectangleLabels": "rectangle",
        "PolygonLabels": "polygon",
        "KeyPointLabels": "keypoint",
        "BrushLabels": "brush",
    }
    geometries = [
        geometry
        for element in root.iter()
        if (geometry := geometry_map.get(element.tag)) is not None
    ]
    return True, list(dict.fromkeys(geometries))


def build_annotation_context_capsule(
    db: Session,
    user: User,
    hint: AnnotationContextHint,
    goal: str,
) -> AnnotationContextCapsule:
    """Build a minimal model payload from server-authoritative state only."""
    scope = resolve_annotation_scope(db, user, hint)
    dataset = db.get(Dataset, scope.dataset_id) if scope.dataset_id else None
    project = db.get(Project, scope.project_id) if scope.project_id else None
    progress = get_annotation_progress(db, user, scope)
    template_valid, geometry_types = _template_schema(project)
    allowed_write_tools: list[str] = []
    if scope.user_role in {"write", "admin"}:
        allowed_write_tools = list(_WRITE_TOOLS)
    elif scope.workspace_id is not None:
        workspace = db.get(Workspace, scope.workspace_id)
        if workspace is not None and is_workspace_admin(db, workspace, user.id):
            # Workspace-only scopes may create a project, but cannot mutate an
            # unknown project, dataset, batch, or annotation.
            allowed_write_tools = ["create_project"]

    return AnnotationContextCapsule(
        identity=AnnotationIdentity(
            user_id=user.id,
            user_role=scope.user_role,
            workspace_id=scope.workspace_id,
        ),
        scope=scope,
        task=AnnotationTaskContext(
            task_type=project.project_type if project else None,
            user_goal=goal,
        ),
        data=AnnotationDataContext(
            image_count=progress.image_count,
            annotation_counts=progress,
            batch_status=progress.batch_status,
        ),
        schema=AnnotationSchemaContext(
            label_names=_label_names(dataset),
            geometry_types=geometry_types,
            template_valid=template_valid,
        ),
        editor=AnnotationEditorContext(
            current_route=hint.current_route,
            has_unsaved_changes=hint.has_unsaved_changes,
            active_tool=hint.active_tool,
        ),
        capabilities=AnnotationCapabilities(
            allowed_read_tools=list(_READ_TOOLS),
            allowed_write_tools=allowed_write_tools,
            image_input_available=False,
        ),
    )


def evaluate_annotation_readiness(
    capsule: AnnotationContextCapsule,
) -> list[ReadinessCheck]:
    """Return ordered, deterministic blockers; no LLM judgement is involved."""
    scope_ready = bool(capsule.scope.project_id and capsule.scope.dataset_id)
    images_ready = capsule.data.image_count > 0
    labels_ready = bool(capsule.schema.label_names)
    template_ready = capsule.schema.template_valid
    batch_ready = capsule.scope.batch_id is not None
    editor_ready = not capsule.editor.has_unsaved_changes
    return [
        ReadinessCheck(
            code="scope_resolved",
            passed=scope_ready,
            blocking=not scope_ready,
            message="已解析项目与数据集范围" if scope_ready else "需要选择项目和数据集",
            evidence={
                "project_slug": capsule.scope.project_slug,
                "dataset_id": capsule.scope.dataset_id,
            },
        ),
        ReadinessCheck(
            code="images_available",
            passed=images_ready,
            blocking=not images_ready,
            message="数据集已有可标注图片" if images_ready else "数据集没有可标注图片",
            evidence={"image_count": capsule.data.image_count},
        ),
        ReadinessCheck(
            code="label_schema_ready",
            passed=labels_ready,
            blocking=not labels_ready,
            message="标签 schema 已配置" if labels_ready else "需要先配置标签 schema",
            evidence={"label_names": capsule.schema.label_names},
        ),
        ReadinessCheck(
            code="template_valid",
            passed=template_ready,
            blocking=not template_ready,
            message="标注模板有效" if template_ready else "标注模板无效或缺失",
            evidence={"geometry_types": capsule.schema.geometry_types},
        ),
        ReadinessCheck(
            code="batch_assigned",
            passed=batch_ready,
            blocking=not batch_ready,
            message="已选择标注批次" if batch_ready else "需要选择标注批次",
            evidence={"batch_id": capsule.scope.batch_id},
        ),
        ReadinessCheck(
            code="editor_changes_saved",
            passed=editor_ready,
            blocking=not editor_ready,
            message="编辑器修改已保存" if editor_ready else "请先保存、丢弃或合并编辑器修改",
            evidence={"has_unsaved_changes": capsule.editor.has_unsaved_changes},
        ),
    ]
