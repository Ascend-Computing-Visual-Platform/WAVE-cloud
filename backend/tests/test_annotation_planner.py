from __future__ import annotations

from app.copilot.annotation.contracts import (
    AnnotationCapabilities,
    AnnotationContextCapsule,
    AnnotationDataContext,
    AnnotationEditorContext,
    AnnotationIdentity,
    AnnotationSchemaContext,
    AnnotationScope,
    AnnotationTaskContext,
)
from app.copilot.annotation.planner import (
    parse_annotation_plan,
    plan_annotation_actions,
)


def _capsule() -> AnnotationContextCapsule:
    return AnnotationContextCapsule(
        identity=AnnotationIdentity(user_id=7, user_role="admin", workspace_id=3),
        scope=AnnotationScope(
            workspace_id=3,
            workspace_slug="ws",
            project_id=11,
            project_slug="helmets",
            dataset_id="dataset-1",
            batch_id="batch-1",
            image_id="image-1",
            user_role="admin",
        ),
        task=AnnotationTaskContext(task_type="object_detection", user_goal="标注安全帽"),
        data=AnnotationDataContext(image_count=1),
        schema=AnnotationSchemaContext(
            label_names=["helmet"], geometry_types=["polygon"], template_valid=True
        ),
        editor=AnnotationEditorContext(),
        capabilities=AnnotationCapabilities(
            allowed_read_tools=["resolve_annotation_scope"],
            allowed_write_tools=["save_annotation"],
        ),
    )


def _valid_plan() -> dict:
    return {
        "intent": "annotation_setup",
        "reply": "可以开始标注。",
        "mission_update": {"next_recommended_step": "continue_annotation"},
        "proposed_actions": [
            {
                "action_type": "save_annotation",
                "arguments": {"image_id": "image-1"},
                "before": {},
                "after": {},
                "scope": {
                    "project_id": 11,
                    "dataset_id": "dataset-1",
                    "batch_id": "batch-1",
                    "image_id": "image-1",
                },
                "requires_approval": True,
            }
        ],
        "navigation": {"path": "/projects/helmets/annotate"},
    }


def _valid_navigation_plan() -> dict:
    raw = _valid_plan()
    raw["proposed_actions"] = [
        {
            "action_type": "navigate",
            "arguments": {"path": "/projects/helmets/annotate"},
            "before": {},
            "after": {},
            "scope": {},
            "requires_approval": False,
        }
    ]
    return raw


def test_parse_accepts_a_scoped_annotation_setup_plan() -> None:
    plan = parse_annotation_plan(_valid_navigation_plan(), _capsule())

    assert plan.intent == "annotation_setup"
    assert len(plan.proposed_actions) == 1
    assert plan.navigation == {"path": "/projects/helmets/annotate"}


def test_save_annotation_proposal_returns_deterministic_no_action_plan() -> None:
    assert parse_annotation_plan(_valid_plan(), _capsule()).proposed_actions == []


def test_malformed_model_json_returns_deterministic_no_action_plan() -> None:
    plan = parse_annotation_plan("{not-json", _capsule())

    assert plan.proposed_actions == []
    assert plan.intent == "annotation_setup"


def test_unsupported_action_returns_no_action_plan() -> None:
    raw = _valid_plan()
    raw["proposed_actions"][0]["action_type"] = "delete_dataset"

    assert parse_annotation_plan(raw, _capsule()).proposed_actions == []


def test_unrecognized_action_field_returns_no_action_plan() -> None:
    raw = _valid_plan()
    raw["proposed_actions"][0]["surprise"] = True

    assert parse_annotation_plan(raw, _capsule()).proposed_actions == []


def test_out_of_scope_action_returns_no_action_plan() -> None:
    raw = _valid_plan()
    raw["proposed_actions"][0]["scope"]["dataset_id"] = "foreign-dataset"

    assert parse_annotation_plan(raw, _capsule()).proposed_actions == []


def test_write_action_without_required_approval_returns_no_action_plan() -> None:
    raw = _valid_plan()
    raw["proposed_actions"][0]["requires_approval"] = False

    assert parse_annotation_plan(raw, _capsule()).proposed_actions == []


def test_unknown_resource_id_alias_returns_no_action_plan() -> None:
    raw = _valid_plan()
    raw["proposed_actions"][0]["arguments"]["target_dataset_id"] = "foreign-dataset"

    assert parse_annotation_plan(raw, _capsule()).proposed_actions == []


def test_nested_foreign_resource_identifier_returns_no_action_plan() -> None:
    raw = _valid_plan()
    raw["proposed_actions"][0]["arguments"]["annotation"] = {
        "image_id": "foreign-image"
    }

    assert parse_annotation_plan(raw, _capsule()).proposed_actions == []


def test_invalid_navigation_returns_no_action_plan() -> None:
    raw = _valid_plan()
    raw["navigation"] = {"path": "https://attacker.invalid"}

    assert parse_annotation_plan(raw, _capsule()).proposed_actions == []


def test_unavailable_model_uses_readiness_fallback(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.copilot.annotation.planner.invoke_llm_prompt", lambda _prompt: None
    )

    plan = plan_annotation_actions(_capsule())

    assert plan.proposed_actions == []
    assert "继续" in plan.reply
