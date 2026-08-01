from __future__ import annotations

import json

import pytest
from sqlalchemy.orm import Session

from app.db_models import (
    AnnotationTask,
    Dataset,
    DatasetImage,
    Project,
    User,
    Workspace,
    WorkspaceMember,
)
from app.services.workflow_engine import (
    _handle_bbox_annotation,
    _handle_dataset_import,
    execute_workflow,
)


def _ensure_project(db: Session, *, owner_id: int, project_id: int = 444) -> Project:
    user = db.get(User, owner_id)
    if user is None:
        user = User(id=owner_id, username=f"workflow-user-{owner_id}")
        db.add(user)
        db.flush()

    workspace = (
        db.query(Workspace)
        .filter(Workspace.slug == f"workflow-workspace-{owner_id}")
        .one_or_none()
    )
    if workspace is None:
        workspace = Workspace(
            slug=f"workflow-workspace-{owner_id}",
            display_name=f"Workflow Workspace {owner_id}",
            owner_id=user.id,
        )
        db.add(workspace)
        db.flush()
        db.add(
            WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner")
        )
        db.flush()

    project = db.get(Project, project_id)
    if project is None:
        project = Project(
            id=project_id,
            workspace_id=workspace.id,
            slug=f"workflow-project-{project_id}",
            name=f"Workflow Project {project_id}",
            project_type="object_detection",
            created_by=user.id,
        )
        db.add(project)
        db.flush()
    return project


def _dataset_with_images(db: Session, *, owner_id: int = 7) -> Dataset:
    project = _ensure_project(db, owner_id=owner_id)
    dataset = Dataset(
        owner_id=owner_id, name="Workflow dataset", wave_project_id=project.id
    )
    db.add(dataset)
    db.flush()
    db.add_all(
        [
            DatasetImage(
                dataset_id=dataset.id,
                filename="train.jpg",
                storage_key=f"datasets/{dataset.id}/train.jpg",
                content_type="image/jpeg",
                split="train",
            ),
            DatasetImage(
                dataset_id=dataset.id,
                filename="test.jpg",
                storage_key=f"datasets/{dataset.id}/test.jpg",
                content_type="image/jpeg",
                split="test",
            ),
        ]
    )
    db.commit()
    return dataset


def test_dataset_import_reads_real_project_images(db: Session) -> None:
    dataset = _dataset_with_images(db)
    output = _handle_dataset_import(
        {},
        {"project_id": "444", "split": "train", "scope": "all", "_user_id": 7},
        _db=db,
    )
    assert output["dataset"]["id"] == dataset.id
    assert output["dataset"]["count"] == 1
    assert output["images"][0]["filename"] == "train.jpg"
    assert output["images"][0]["dataset_id"] == dataset.id


def test_dataset_import_unannotated_scope_excludes_existing_tasks(db: Session) -> None:
    dataset = _dataset_with_images(db)
    first_image = dataset.images[0]
    db.add(
        AnnotationTask(dataset_id=dataset.id, image_id=first_image.id, status="pending")
    )
    db.commit()
    output = _handle_dataset_import(
        {},
        {"project_id": "444", "split": "all", "scope": "unannotated", "_user_id": 7},
        _db=db,
    )
    assert [image["filename"] for image in output["images"]] == ["test.jpg"]


def test_bbox_annotation_creates_idempotent_tasks_and_merges_labels(
    db: Session,
) -> None:
    dataset = _dataset_with_images(db)
    imported = _handle_dataset_import(
        {}, {"project_id": "444", "split": "all", "scope": "all", "_user_id": 7}, _db=db
    )
    inputs = {
        "images": imported["images"],
        "label_classes": "person, car, person",
        "_user_id": 7,
    }
    first = _handle_bbox_annotation({}, inputs, _db=db)
    second = _handle_bbox_annotation({}, inputs, _db=db)
    assert first["annotations"]["created"] == 2
    assert first["annotations"]["reused"] == 0
    assert second["annotations"]["created"] == 0
    assert second["annotations"]["reused"] == 2
    assert db.query(AnnotationTask).count() == 2
    assert json.loads(dataset.label_config_json or "{}")["labels"] == ["person", "car"]


def test_dataset_import_rejects_other_owner(db: Session) -> None:
    _dataset_with_images(db, owner_id=8)
    with pytest.raises(PermissionError, match="access"):
        _handle_dataset_import({}, {"project_id": "444", "_user_id": 7}, _db=db)


def test_execute_workflow_propagates_user_and_creates_tasks(db: Session) -> None:
    dataset = _dataset_with_images(db)
    spec = {
        "steps": [
            {
                "name": "dataset_import",
                "type": "wave/dataset_import@v1",
                "inputs": {
                    "project_id": "444",
                    "split": "all",
                    "scope": "all",
                },
            },
            {
                "name": "bbox_annotation",
                "type": "wave/bounding_box_annotation@v1",
                "inputs": {
                    "images": "$steps.dataset_import.images",
                    "label_classes": "person, car",
                },
            },
        ]
    }

    result = execute_workflow(spec, {"_user_id": 7}, db=db)

    assert result.status == "completed"
    assert result.final_outputs["annotations"]["created"] == 2
    assert result.final_outputs["dataset"]["ids"] == [dataset.id]
    assert db.query(AnnotationTask).count() == 2
