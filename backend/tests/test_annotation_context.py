from __future__ import annotations

import json

from sqlalchemy.orm import Session

from app.db_models import Dataset, DatasetImage, Project, User, Workspace, WorkspaceMember
from app.copilot.annotation.context import (
    build_annotation_context_capsule,
    evaluate_annotation_readiness,
)
from app.copilot.annotation.contracts import AnnotationContextHint


def _context_fixture(
    db: Session,
    *,
    image_count: int = 1,
    template_xml: str | None = None,
) -> tuple[User, Workspace, Project, Dataset]:
    user = User(username=f"context-user-{image_count}-{template_xml is None}")
    db.add(user)
    db.flush()
    workspace = Workspace(
        slug=f"context-workspace-{user.id}",
        display_name="Context workspace",
        owner_id=user.id,
    )
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    project = Project(
        workspace_id=workspace.id,
        slug=f"context-project-{user.id}",
        name="Context project",
        project_type="object_detection",
        created_by=user.id,
        label_config_xml=template_xml
        or (
            '<View><Image name="image" value="$image"/>'
            '<PolygonLabels name="label" toName="image">'
            '<Label value="helmet"/></PolygonLabels></View>'
        ),
    )
    db.add(project)
    db.flush()
    dataset = Dataset(
        owner_id=user.id,
        name="Context data",
        wave_project_id=project.id,
        label_config_json=json.dumps({"labels": ["helmet"]}),
    )
    db.add(dataset)
    db.flush()
    images = [
        DatasetImage(
            dataset_id=dataset.id,
            filename=f"context-{index}.jpg",
            storage_key=f"private-storage/{index}.jpg",
        )
        for index in range(image_count)
    ]
    db.add_all(images)
    db.flush()
    project.workflow_json = json.dumps(
        {
            "batches": [
                {
                    "id": "context-batch",
                    "imageIds": [image.id for image in images],
                    "status": "annotating",
                }
            ],
            "datasetJobs": [],
        }
    )
    db.commit()
    return user, workspace, project, dataset


def test_context_capsule_contains_grounded_fields_and_excludes_secrets(
    db: Session, monkeypatch
) -> None:
    user, workspace, project, dataset = _context_fixture(db)
    monkeypatch.setenv("OPENAI_API_KEY", "must-not-appear")

    capsule = build_annotation_context_capsule(
        db,
        user,
        AnnotationContextHint(
            workspace_slug=workspace.slug,
            project_slug=project.slug,
            dataset_id=dataset.id,
            batch_id="context-batch",
            current_route="/projects/context-project/annotate",
        ),
        "我要做安全帽检测",
    )

    dumped = capsule.model_dump_json()
    assert capsule.identity.user_id == user.id
    assert capsule.identity.user_role == "admin"
    assert capsule.scope.dataset_id == dataset.id
    assert capsule.data.image_count == 1
    assert capsule.schema.label_names == ["helmet"]
    assert capsule.schema.geometry_types == ["polygon"]
    assert capsule.editor.current_route == "/projects/context-project/annotate"
    assert "must-not-appear" not in dumped
    assert "private-storage" not in dumped
    assert "allowed_read_tools" in dumped


def test_readiness_reports_required_codes_in_fixed_order(db: Session) -> None:
    user, workspace, project, dataset = _context_fixture(db)
    capsule = build_annotation_context_capsule(
        db,
        user,
        AnnotationContextHint(
            workspace_slug=workspace.slug,
            project_slug=project.slug,
            dataset_id=dataset.id,
            batch_id="context-batch",
        ),
        "标注安全帽",
    )

    checks = evaluate_annotation_readiness(capsule)

    assert [check.code for check in checks] == [
        "scope_resolved",
        "images_available",
        "label_schema_ready",
        "template_valid",
        "batch_assigned",
        "editor_changes_saved",
    ]
    assert all(check.passed for check in checks)


def test_readiness_blocks_zero_images_malformed_template_and_unsaved_changes(
    db: Session,
) -> None:
    user, workspace, project, dataset = _context_fixture(
        db,
        image_count=0,
        template_xml="<View><broken>",
    )
    capsule = build_annotation_context_capsule(
        db,
        user,
        AnnotationContextHint(
            workspace_slug=workspace.slug,
            project_slug=project.slug,
            dataset_id=dataset.id,
            batch_id="context-batch",
            has_unsaved_changes=True,
        ),
        "标注安全帽",
    )

    checks = {check.code: check for check in evaluate_annotation_readiness(capsule)}

    assert checks["images_available"].passed is False
    assert checks["images_available"].blocking is True
    assert checks["template_valid"].passed is False
    assert checks["template_valid"].blocking is True
    assert checks["editor_changes_saved"].passed is False
    assert checks["editor_changes_saved"].blocking is True
