from __future__ import annotations

import json

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db_models import (
    AnnotationTask,
    Dataset,
    DatasetImage,
    Project,
    ProjectCollaborator,
    User,
    Workspace,
    WorkspaceMember,
)
from app.copilot.annotation.contracts import AnnotationContextHint
from app.services.annotation_grounding import (
    find_annotation_batch,
    get_annotation_progress,
    load_project_annotation_workflow,
    resolve_annotation_scope,
    transition_annotation_batch,
)


def _project_dataset(
    db: Session,
    *,
    owner: User,
    workspace_slug: str = "annotation-workspace",
    project_slug: str = "helmet-project",
    image_count: int = 2,
) -> tuple[Workspace, Project, Dataset, list[DatasetImage]]:
    workspace = Workspace(
        slug=workspace_slug,
        display_name="Annotation workspace",
        owner_id=owner.id,
    )
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=owner.id, role="owner"))
    project = Project(
        workspace_id=workspace.id,
        slug=project_slug,
        name="Helmet project",
        project_type="object_detection",
        created_by=owner.id,
        label_config_xml=(
            '<View><Image name="image" value="$image"/>'
            '<RectangleLabels name="label" toName="image">'
            '<Label value="helmet"/></RectangleLabels></View>'
        ),
    )
    db.add(project)
    db.flush()
    dataset = Dataset(
        owner_id=owner.id,
        name="Helmet images",
        wave_project_id=project.id,
        label_config_json=json.dumps({"labels": ["helmet", "person"]}),
    )
    db.add(dataset)
    db.flush()
    images = [
        DatasetImage(
            dataset_id=dataset.id,
            filename=f"image-{index}.jpg",
            storage_key=f"datasets/helmet/image-{index}.jpg",
        )
        for index in range(image_count)
    ]
    db.add_all(images)
    db.flush()
    project.workflow_json = json.dumps(
        {
            "batches": [
                {
                    "id": "batch-1",
                    "name": "First batch",
                    "imageIds": [image.id for image in images],
                    "status": "annotating",
                }
            ],
            "datasetJobs": [{"batchId": "batch-1", "jobNumber": 1}],
            "futureKey": {"keep": True},
        }
    )
    db.commit()
    return workspace, project, dataset, images


def _user(db: Session, username: str) -> User:
    user = User(username=username)
    db.add(user)
    db.flush()
    return user


def test_scope_resolution_uses_authenticated_project_owner_and_dataset_relation(
    db: Session,
) -> None:
    owner = _user(db, "annotation-owner")
    workspace, project, dataset, images = _project_dataset(db, owner=owner)

    scope = resolve_annotation_scope(
        db,
        owner,
        AnnotationContextHint(
            workspace_slug=workspace.slug,
            project_slug=project.slug,
            dataset_id=dataset.id,
            batch_id="batch-1",
            image_id=images[0].id,
        ),
    )

    assert scope.workspace_slug == "annotation-workspace"
    assert scope.project_slug == "helmet-project"
    assert scope.dataset_id == dataset.id
    assert scope.batch_id == "batch-1"
    assert scope.image_id == images[0].id
    assert scope.user_role == "admin"


def test_scope_resolution_allows_read_collaborator(db: Session) -> None:
    owner = _user(db, "project-owner")
    collaborator = _user(db, "read-collaborator")
    workspace, project, dataset, _images = _project_dataset(db, owner=owner)
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=collaborator.id, role="member"))
    db.add(
        ProjectCollaborator(
            project_id=project.id,
            user_id=collaborator.id,
            permission="read",
            added_by=owner.id,
        )
    )
    db.commit()

    scope = resolve_annotation_scope(
        db,
        collaborator,
        AnnotationContextHint(
            workspace_slug=workspace.slug,
            project_slug=project.slug,
            dataset_id=dataset.id,
        ),
    )

    assert scope.user_role == "read"
    assert scope.dataset_id == dataset.id


def test_scope_resolution_rejects_foreign_workspace_without_project_hint(
    db: Session,
) -> None:
    owner = _user(db, "workspace-owner")
    outsider = _user(db, "workspace-outsider")
    workspace, _project, _dataset, _images = _project_dataset(db, owner=owner)

    with pytest.raises(HTTPException, match="没有工作区访问权限"):
        resolve_annotation_scope(
            db,
            outsider,
            AnnotationContextHint(workspace_slug=workspace.slug),
        )


def test_scope_resolution_rejects_dataset_from_another_project(db: Session) -> None:
    owner = _user(db, "scope-owner")
    workspace, project, _dataset, _images = _project_dataset(db, owner=owner)
    _other_workspace, _other_project, other_dataset, _other_images = _project_dataset(
        db,
        owner=owner,
        workspace_slug="other-workspace",
        project_slug="other-project",
    )

    with pytest.raises(HTTPException, match="数据集不属于当前项目"):
        resolve_annotation_scope(
            db,
            owner,
            AnnotationContextHint(
                workspace_slug=workspace.slug,
                project_slug=project.slug,
                dataset_id=other_dataset.id,
            ),
        )


def test_workflow_batch_read_progress_and_status_transition_preserve_other_keys(
    db: Session,
) -> None:
    owner = _user(db, "workflow-owner")
    _workspace, project, dataset, images = _project_dataset(db, owner=owner)
    db.add_all(
        [
            AnnotationTask(
                dataset_id=dataset.id,
                image_id=images[0].id,
                status="completed",
                annotation_json=json.dumps({"result": [{"id": "box-1"}]}),
            ),
            AnnotationTask(
                dataset_id=dataset.id,
                image_id=images[1].id,
                status="in_progress",
            ),
        ]
    )
    db.commit()

    workflow = load_project_annotation_workflow(project)
    batch = find_annotation_batch(workflow, "batch-1")
    assert batch is not None
    assert batch["imageIds"] == [image.id for image in images]

    scope = resolve_annotation_scope(
        db,
        owner,
        AnnotationContextHint(project_slug=project.slug, dataset_id=dataset.id, batch_id="batch-1"),
    )
    progress = get_annotation_progress(db, owner, scope)
    assert progress.image_count == 2
    assert progress.completed_count == 1
    assert progress.in_progress_count == 1
    assert progress.annotation_count == 1

    changed = transition_annotation_batch(db, owner, project, "batch-1", "completed")
    assert changed["status"] == "completed"
    persisted = json.loads(project.workflow_json or "{}")
    assert persisted["datasetJobs"] == [{"batchId": "batch-1", "jobNumber": 1}]
    assert persisted["futureKey"] == {"keep": True}


def test_transition_rejects_malformed_workflow_json(db: Session) -> None:
    owner = _user(db, "malformed-owner")
    _workspace, project, _dataset, _images = _project_dataset(db, owner=owner)
    project.workflow_json = "not json"
    db.commit()

    with pytest.raises(ValueError, match="workflow"):
        transition_annotation_batch(db, owner, project, "batch-1", "completed")
