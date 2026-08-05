from __future__ import annotations

import pytest
from sqlalchemy.orm import Session

from app.copilot.annotation.actions import (
    apply_annotation_action,
    validate_annotation_action,
    verify_annotation_action,
)
from app.copilot.annotation.context import build_annotation_context_capsule
from app.copilot.annotation.contracts import (
    AnnotationActionDraft,
    AnnotationCapabilities,
    AnnotationContextCapsule,
    AnnotationContextHint,
    AnnotationDataContext,
    AnnotationEditorContext,
    AnnotationIdentity,
    AnnotationSchemaContext,
    AnnotationScope,
    AnnotationTaskContext,
)
from app.db_models import (
    Dataset,
    DatasetImage,
    Project,
    ProjectCollaborator,
    User,
    Workspace,
    WorkspaceMember,
)
from app.copilot.annotation.mission import reduce_annotation_mission
from app.copilot.annotation.contracts import VerificationResult
from app.db_models import CopilotSession
from app.services.copilot_session import (
    create_annotation_pending_action,
    pending_action_to_dict,
)


def _capsule(
    user: User,
    scope: AnnotationScope,
    *,
    allowed_write_tools: list[str],
    dirty: bool = False,
) -> AnnotationContextCapsule:
    return AnnotationContextCapsule(
        identity=AnnotationIdentity(user_id=user.id, user_role="admin"),
        scope=scope,
        task=AnnotationTaskContext(task_type="object_detection", user_goal="标注"),
        data=AnnotationDataContext(),
        schema=AnnotationSchemaContext(template_valid=True),
        editor=AnnotationEditorContext(has_unsaved_changes=dirty),
        capabilities=AnnotationCapabilities(allowed_write_tools=allowed_write_tools),
    )


def _workspace(db: Session, user: User) -> Workspace:
    workspace = Workspace(slug="actions-workspace", display_name="Actions", owner_id=user.id)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    db.commit()
    return workspace


def test_workspace_only_create_project_is_authorized_and_verifiable(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)
    capsule = _capsule(
        user,
        AnnotationScope(workspace_id=workspace.id, workspace_slug=workspace.slug),
        allowed_write_tools=["create_project"],
    )
    action = AnnotationActionDraft(
        action_type="create_project",
        arguments={"workspace_id": workspace.id, "name": "新项目", "project_type": "object_detection"},
        before={},
        after={},
        scope=AnnotationScope(workspace_id=workspace.id, workspace_slug=workspace.slug),
        requires_approval=True,
    )

    validate_annotation_action(db, user, action, capsule)
    result = apply_annotation_action(db, user, action)
    verified = verify_annotation_action(db, user, action, result)

    assert result.changed is True
    assert verified.verified is True
    assert db.get(Project, result.detail["project_id"]).workspace_id == workspace.id


def test_template_update_revalidates_scope_and_verifies_exact_xml(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)
    project = Project(
        workspace_id=workspace.id,
        slug="actions-project",
        name="Actions project",
        project_type="object_detection",
        created_by=user.id,
        label_config_xml="<View/>",
    )
    db.add(project)
    db.commit()
    capsule = _capsule(
        user,
        AnnotationScope(workspace_id=workspace.id, project_id=project.id, project_slug=project.slug),
        allowed_write_tools=["update_annotation_template"],
    )
    action = AnnotationActionDraft(
        action_type="update_annotation_template",
        arguments={"project_id": project.id, "template": "<View><Image/></View>"},
        before={},
        after={},
        scope=capsule.scope,
        requires_approval=True,
    )

    validate_annotation_action(db, user, action, capsule)
    result = apply_annotation_action(db, user, action)

    assert verify_annotation_action(db, user, action, result).verified is True


def test_write_collaborator_can_validate_apply_and_verify_template_update(
    db: Session, auth_headers: dict[str, str]
) -> None:
    owner = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, owner)
    project = Project(
        workspace_id=workspace.id,
        slug="collaborator-project",
        name="Collaborator project",
        project_type="object_detection",
        created_by=owner.id,
        label_config_xml="<View/>",
    )
    collaborator = User(username="template-writer", password_hash="test")
    db.add_all([
        project,
        collaborator,
    ])
    db.flush()
    db.add_all([
        WorkspaceMember(workspace_id=workspace.id, user_id=collaborator.id, role="member"),
        ProjectCollaborator(
            project_id=project.id,
            user_id=collaborator.id,
            permission="write",
            added_by=owner.id,
        ),
    ])
    db.commit()
    scope = AnnotationScope(
        workspace_id=workspace.id,
        project_id=project.id,
        project_slug=project.slug,
    )
    action = AnnotationActionDraft(
        action_type="update_annotation_template",
        arguments={"project_id": project.id, "template": "<View><Image/></View>"},
        before={},
        after={},
        scope=scope,
        requires_approval=True,
    )

    validate_annotation_action(
        db, collaborator, action,
        _capsule(collaborator, scope, allowed_write_tools=["update_annotation_template"]),
    )
    result = apply_annotation_action(db, collaborator, action)

    assert result.changed is True
    assert verify_annotation_action(db, collaborator, action, result).verified is True


def test_action_policy_rejects_foreign_scope_and_dirty_editor(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)
    capsule = _capsule(
        user,
        AnnotationScope(workspace_id=workspace.id, workspace_slug=workspace.slug),
        allowed_write_tools=["create_project"],
        dirty=True,
    )
    action = AnnotationActionDraft(
        action_type="create_project",
        arguments={"workspace_id": workspace.id, "name": "新项目", "project_type": "object_detection"},
        before={},
        after={},
        scope=AnnotationScope(workspace_id=workspace.id + 1),
        requires_approval=True,
    )

    with pytest.raises(ValueError):
        validate_annotation_action(db, user, action, capsule)


def test_action_policy_rejects_unknown_edited_argument_alias(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)
    project = Project(
        workspace_id=workspace.id,
        slug="alias-project",
        name="Alias project",
        created_by=user.id,
    )
    db.add(project)
    db.commit()
    capsule = _capsule(
        user,
        AnnotationScope(workspace_id=workspace.id, project_id=project.id, project_slug=project.slug),
        allowed_write_tools=["update_annotation_template"],
    )
    action = AnnotationActionDraft(
        action_type="update_annotation_template",
        arguments={
            "project_id": project.id,
            "template": "<View/>",
            "target_project_id": project.id + 1,
        },
        before={},
        after={},
        scope=capsule.scope,
        requires_approval=True,
    )

    with pytest.raises(ValueError):
        validate_annotation_action(db, user, action, capsule)


def test_workspace_owner_gets_only_explicit_create_project_capability(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)

    capsule = build_annotation_context_capsule(
        db,
        user,
        AnnotationContextHint(workspace_slug=workspace.slug),
        "创建标注项目",
    )

    assert capsule.scope.project_id is None
    assert capsule.capabilities.allowed_write_tools == ["create_project"]


def test_annotation_pending_action_projects_typed_envelope(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)
    capsule = _capsule(
        user,
        AnnotationScope(workspace_id=workspace.id, workspace_slug=workspace.slug),
        allowed_write_tools=["create_project"],
    )
    action = AnnotationActionDraft(
        action_type="create_project",
        arguments={"workspace_id": workspace.id, "name": "新项目", "project_type": "object_detection"},
        before={"project_count": 0},
        after={"project_count": 1},
        scope=capsule.scope,
        requires_approval=True,
    )
    session = CopilotSession(owner_id=user.id, status="active", goal_text="创建项目")
    db.add(session)
    db.commit()

    pending = create_annotation_pending_action(db, session.id, action, capsule)
    payload = pending_action_to_dict(pending)

    assert payload["review_kind"] == "approval"
    assert payload["arguments"] == action.arguments
    assert payload["scope"]["workspace_id"] == workspace.id
    assert payload["preview"]["after"] == action.after


def test_label_batch_and_save_actions_apply_then_verify(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)
    project = Project(workspace_id=workspace.id, slug="real-actions", name="Real", created_by=user.id)
    db.add(project)
    db.flush()
    dataset = Dataset(owner_id=user.id, name="Real data", wave_project_id=project.id)
    db.add(dataset)
    db.flush()
    image = DatasetImage(dataset_id=dataset.id, filename="a.jpg", storage_key="a.jpg")
    db.add(image)
    project.workflow_json = '{"batches":[{"id":"b1","status":"pending"}]}'
    db.commit()
    scope = AnnotationScope(
        workspace_id=workspace.id,
        project_id=project.id,
        project_slug=project.slug,
        dataset_id=dataset.id,
        batch_id="b1",
        image_id=image.id,
    )
    for action in (
        AnnotationActionDraft(
            action_type="apply_label_schema",
            arguments={"dataset_id": dataset.id, "label_names": ["helmet"]},
            before={},
            after={},
            scope=scope,
            requires_approval=True,
        ),
        AnnotationActionDraft(
            action_type="transition_annotation_batch",
            arguments={"batch_id": "b1", "status": "annotating"},
            before={},
            after={},
            scope=scope,
            requires_approval=True,
        ),
        AnnotationActionDraft(
            action_type="save_annotation",
            arguments={
                "image_id": image.id,
                "width": 10,
                "height": 10,
                "boxes": [],
                "polygons": [],
            },
            before={},
            after={},
            scope=scope,
            requires_approval=True,
        ),
    ):
        capsule = _capsule(user, scope, allowed_write_tools=[action.action_type])
        validate_annotation_action(db, user, action, capsule)
        assert verify_annotation_action(db, user, action, apply_annotation_action(db, user, action)).verified


def test_dirty_editor_alone_rejects_a_grounded_action(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = _workspace(db, user)
    scope = AnnotationScope(workspace_id=workspace.id, workspace_slug=workspace.slug)
    action = AnnotationActionDraft(
        action_type="create_project",
        arguments={
            "workspace_id": workspace.id,
            "name": "Dirty",
            "project_type": "object_detection",
        },
        before={},
        after={},
        scope=scope,
        requires_approval=True,
    )
    with pytest.raises(ValueError, match="保存"):
        validate_annotation_action(
            db,
            user,
            action,
            _capsule(user, scope, allowed_write_tools=["create_project"], dirty=True),
        )


def test_failed_verification_blocks_mission(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    capsule = _capsule(user, AnnotationScope(), allowed_write_tools=[])
    mission = reduce_annotation_mission(
        None,
        capsule,
        verification=VerificationResult(
            action_type="save_annotation",
            verified=False,
            evidence=[{"reason": "mismatch"}],
        ),
    )
    assert mission.status == "blocked"
    assert "mismatch" in mission.blockers
