from __future__ import annotations

import json
from datetime import datetime
from types import SimpleNamespace

from app.copilot.annotation.contracts import (
    AnnotationCapabilities,
    AnnotationContextCapsule,
    AnnotationDataContext,
    AnnotationEditorContext,
    AnnotationIdentity,
    AnnotationPlan,
    AnnotationProgress,
    AnnotationSchemaContext,
    AnnotationScope,
    AnnotationTaskContext,
    VerificationResult,
)
from app.copilot.annotation.mission import reduce_annotation_mission
from app.services.copilot_session import annotation_assistant_content, session_to_dict


def _capsule() -> AnnotationContextCapsule:
    return AnnotationContextCapsule(
        identity=AnnotationIdentity(user_id=7, user_role="admin", workspace_id=3),
        scope=AnnotationScope(
            project_id=11,
            project_slug="helmets",
            dataset_id="dataset-1",
            batch_id="batch-1",
        ),
        task=AnnotationTaskContext(task_type="object_detection", user_goal="真实目标"),
        data=AnnotationDataContext(
            image_count=3,
            annotation_counts=AnnotationProgress(
                image_count=3, completed_count=1, pending_count=2
            ),
        ),
        schema=AnnotationSchemaContext(label_names=["helmet"], template_valid=True),
        editor=AnnotationEditorContext(),
        capabilities=AnnotationCapabilities(),
    )


def test_mission_uses_capsule_not_model_progress_or_scope() -> None:
    capsule = _capsule()
    plan = AnnotationPlan(
        intent="annotation_setup",
        reply="ok",
        mission_update={
            "goal": "解释性目标",
            "progress": {"completed_count": 999},
            "scope": {"dataset_id": "foreign"},
            "blockers": ["fake"],
        },
        proposed_actions=[],
        navigation=None,
    )

    mission = reduce_annotation_mission(None, capsule, plan=plan)

    assert mission.goal == "解释性目标"
    assert mission.scope.dataset_id == "dataset-1"
    assert mission.progress.completed_count == 1
    assert "fake" not in mission.blockers


def test_mission_uses_verification_evidence_not_model_evidence() -> None:
    capsule = _capsule()
    plan = AnnotationPlan(
        intent="annotation_setup",
        reply="ok",
        mission_update={"latest_evidence": [{"fake": True}]},
        proposed_actions=[],
        navigation=None,
    )
    verification = VerificationResult(
        action_type="save_annotation", verified=True, evidence=[{"saved": True}]
    )

    mission = reduce_annotation_mission(None, capsule, plan=plan, verification=verification)

    assert mission.latest_evidence == [{"saved": True}]
    assert mission.status == "ready"


def test_annotation_assistant_content_projects_structured_state() -> None:
    capsule = _capsule()
    mission = reduce_annotation_mission(None, capsule)

    content = annotation_assistant_content("已读取状态", [{"type": "done"}], mission, capsule)

    assert content["text"] == "已读取状态"
    assert content["annotation_state"]["mission"]["scope"]["dataset_id"] == "dataset-1"


def test_session_projects_newest_valid_structured_annotation_state() -> None:
    capsule = _capsule()
    mission = reduce_annotation_mission(None, capsule)
    content = annotation_assistant_content("已读取状态", [], mission, capsule)
    timestamp = datetime(2026, 8, 3)
    session = SimpleNamespace(
        id="session-1",
        status="active",
        goal_text="真实目标",
        job_id=None,
        graph_thread_id="thread-1",
        current_step=0,
        pipeline_config_json=None,
        pending_actions=[],
        created_at=timestamp,
        updated_at=timestamp,
    )
    messages = [
        SimpleNamespace(
            id="message-1",
            role="assistant",
            content_json="not structured JSON",
            created_at=timestamp,
        ),
        SimpleNamespace(
            id="message-2",
            role="assistant",
            content_json=json.dumps(content),
            created_at=timestamp,
        ),
    ]

    result = session_to_dict(session, messages=messages)

    assert result["annotation_state"]["scope"]["dataset_id"] == "dataset-1"
