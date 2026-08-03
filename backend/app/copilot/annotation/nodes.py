"""Bounded nodes for grounded annotation conversation turns."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from langgraph.types import interrupt

from app.copilot.annotation.context import (
    build_annotation_context_capsule,
)
from app.copilot.annotation.actions import (
    apply_annotation_action,
    validate_annotation_action,
    verify_annotation_action,
)
from app.copilot.annotation.contracts import (
    AnnotationActionDraft,
    AnnotationContextHint,
    ApplyResult,
    VerificationResult,
)
from app.copilot.annotation.mission import reduce_annotation_mission
from app.copilot.annotation.planner import plan_annotation_actions
from app.copilot.context import emit_event, get_run_context
from app.copilot.state import CopilotGraphState
from app.services.annotation_grounding import resolve_annotation_scope

MAX_ANNOTATION_STEPS = 8
_STEP_LIMIT_ERROR = "标注助手已达到本轮步骤上限，请补充更具体的范围后继续。"


def _advance(state: CopilotGraphState, **updates: Any) -> dict[str, Any]:
    """Record a bounded subgraph step and forward events to the existing sink."""
    count = int(state.get("annotation_step_count") or 0) + 1
    events = list(updates.pop("events", []))
    for event in events:
        emit_event(event)
    return {**updates, "annotation_step_count": count, "events": events}


def _hint(state: CopilotGraphState) -> AnnotationContextHint:
    value = state.get("annotation_hint") or get_run_context().annotation_hint
    if isinstance(value, AnnotationContextHint):
        return value
    if isinstance(value, dict):
        try:
            return AnnotationContextHint.model_validate(value)
        except ValueError:
            pass
    return AnnotationContextHint()


def _action(state: CopilotGraphState) -> AnnotationActionDraft | None:
    plan = state.get("annotation_plan")
    if plan and plan.proposed_actions:
        return plan.proposed_actions[0]
    return None


def annotation_scope(state: CopilotGraphState) -> dict[str, Any]:
    ctx = get_run_context()
    hint = _hint(state)
    try:
        scope = resolve_annotation_scope(ctx.db, ctx.user, hint)
        return _advance(state, annotation_hint=hint, annotation_resolved_scope=scope)
    except HTTPException as exc:
        return _advance(
            state,
            annotation_hint=hint,
            error=exc.detail,
            annotation_route="coach",
            events=[{"type": "error", "message": exc.detail}],
        )


def annotation_context(state: CopilotGraphState) -> dict[str, Any]:
    if state.get("error"):
        return _advance(state, annotation_route="coach")
    ctx = get_run_context()
    try:
        capsule = build_annotation_context_capsule(
            ctx.db,
            ctx.user,
            _hint(state),
            str(state.get("goal") or state.get("user_message") or ""),
        )
    except HTTPException as exc:
        return _advance(
            state,
            error=exc.detail,
            annotation_route="coach",
            events=[{"type": "error", "message": exc.detail}],
        )
    return _advance(
        state,
        annotation_capsule=capsule,
        annotation_resolved_scope=capsule.scope,
        events=[{"type": "context", "scope": capsule.scope.model_dump()}],
    )


def annotation_readiness(state: CopilotGraphState) -> dict[str, Any]:
    capsule = state.get("annotation_capsule")
    if capsule is None:
        return _advance(state, annotation_route="coach")
    mission = reduce_annotation_mission(state.get("annotation_mission"), capsule)
    return _advance(
        state,
        annotation_mission=mission,
        events=[
            {
                "type": "mission",
                "mission": mission.model_dump(),
                "readiness": [item.model_dump() for item in mission.readiness_checks],
            }
        ],
    )


def annotation_planner(state: CopilotGraphState) -> dict[str, Any]:
    capsule = state.get("annotation_capsule")
    if capsule is None:
        return _advance(state, annotation_route="coach")
    plan = plan_annotation_actions(capsule)
    mission = reduce_annotation_mission(state.get("annotation_mission"), capsule, plan=plan)
    return _advance(state, annotation_plan=plan, annotation_mission=mission)


def annotation_policy(state: CopilotGraphState) -> dict[str, Any]:
    capsule = state.get("annotation_capsule")
    plan = state.get("annotation_plan")
    if capsule is None or plan is None:
        return _advance(state, annotation_route="coach")
    if not capsule.scope.project_id or not capsule.scope.dataset_id:
        return _advance(
            state,
            annotation_route="review",
            annotation_review_kind="clarification",
            events=[
                {
                    "type": "clarification_required",
                    "question": "请先选择项目和数据集。",
                    "expected_answer_field": "project_slug",
                }
            ],
        )
    if plan.navigation is not None:
        emit_event({"type": "navigation", **plan.navigation})
    action = _action(state)
    if action is None:
        return _advance(state, annotation_route="coach")
    if action.action_type == "navigate":
        return _advance(state, annotation_route="coach")
    return _advance(
        state,
        annotation_route="review",
        annotation_review_kind="approval",
        events=[{"type": "action_proposed", "action": action.model_dump()}],
    )


def annotation_review(state: CopilotGraphState) -> dict[str, Any]:
    kind = state.get("annotation_review_kind")
    if kind == "clarification":
        response = interrupt(
            {
                "review_kind": "clarification",
                "question": "请先选择项目和数据集。",
                "expected_answer_field": "project_slug",
                "scope": state.get("annotation_capsule").scope.model_dump(),
            }
        )
        return _advance(
            state,
            annotation_review_outcome="clarified" if response else "cancelled",
            annotation_route="scope" if response else "coach",
            error=None if response else "标注范围未补全",
        )

    action = _action(state)
    if action is None:
        return _advance(state, annotation_route="coach")
    payload = {
        "review_kind": "approval",
        "tool_name": f"annotation:{action.action_type}",
        "arguments": action.arguments,
        "risk": "medium",
        "summary": f"请确认执行标注操作：{action.action_type}",
        "action": action.model_dump(),
        "scope": action.scope.model_dump(),
        "preview": {"before": action.before, "after": action.after},
        "editor": {"has_unsaved_changes": state.get("annotation_capsule").editor.has_unsaved_changes},
    }
    response = interrupt(payload)
    approved = isinstance(response, dict) and bool(response.get("approved"))
    updated_plan = state.get("annotation_plan")
    if approved and isinstance(response, dict) and isinstance(response.get("action"), dict):
        updated_action = AnnotationActionDraft.model_validate(response["action"])
        if updated_plan is not None:
            updated_plan = updated_plan.model_copy(
                update={"proposed_actions": [updated_action]}
            )
    return _advance(
        state,
        annotation_plan=updated_plan,
        annotation_review_outcome="approved" if approved else "rejected",
        annotation_route="apply" if approved else "coach",
        error=None,
    )


def annotation_apply(state: CopilotGraphState) -> dict[str, Any]:
    action = _action(state)
    capsule = state.get("annotation_capsule")
    if action is None or capsule is None:
        return _advance(state, annotation_route="coach")
    try:
        ctx = get_run_context()
        validate_annotation_action(ctx.db, ctx.user, action, capsule)
        result = apply_annotation_action(ctx.db, ctx.user, action)
        error = None
    except (ValueError, HTTPException) as exc:
        detail = exc.detail if isinstance(exc, HTTPException) else str(exc)
        result = ApplyResult(
            action_type=action.action_type, changed=False, detail={"error": detail}
        )
        error = str(detail)
    return _advance(
        state,
        annotation_apply_result=result,
        error=error,
        events=[{"type": "action_result", "result": result.model_dump()}],
    )


def annotation_verify(state: CopilotGraphState) -> dict[str, Any]:
    action = _action(state)
    applied = state.get("annotation_apply_result")
    if action is None or applied is None:
        return _advance(state, annotation_route="coach")
    try:
        ctx = get_run_context()
        result = verify_annotation_action(ctx.db, ctx.user, action, applied)
    except (ValueError, HTTPException) as exc:
        detail = exc.detail if isinstance(exc, HTTPException) else str(exc)
        result = VerificationResult(
            action_type=action.action_type,
            verified=False,
            evidence=[{"reason": detail}],
        )
    return _advance(
        state,
        annotation_verification=result,
        error=None if result.verified else "标注操作未通过独立验证",
        events=[{"type": "verification", "verification": result.model_dump()}],
    )


def annotation_coach(state: CopilotGraphState) -> dict[str, Any]:
    capsule = state.get("annotation_capsule")
    plan = state.get("annotation_plan")
    verification = state.get("annotation_verification")
    verified_write = bool(verification and verification.verified)
    limit_reached = (
        int(state.get("annotation_step_count") or 0) >= MAX_ANNOTATION_STEPS
        and not verified_write
    )
    if capsule is None:
        return _advance(
            state,
            status="failed",
            error=_STEP_LIMIT_ERROR if limit_reached else "无法解析标注上下文，请重新选择项目和数据集。",
            plan_summary=(
                _STEP_LIMIT_ERROR
                if limit_reached
                else "无法解析标注上下文，请重新选择项目和数据集。"
            ),
            events=[{"type": "error", "message": _STEP_LIMIT_ERROR}]
            if limit_reached
            else [],
        )
    mission = reduce_annotation_mission(
        state.get("annotation_mission"),
        capsule,
        plan=plan,
        verification=verification,
    )
    error = _STEP_LIMIT_ERROR if limit_reached else state.get("error")
    summary = plan.reply if plan is not None else "已读取标注上下文。"
    if error:
        summary = f"{summary} {error}"
    return _advance(
        state,
        annotation_mission=mission,
        status="failed" if error else "completed",
        plan_summary=summary,
        events=[
            *([{"type": "error", "message": _STEP_LIMIT_ERROR}] if limit_reached else []),
            {"type": "mission", "mission": mission.model_dump()},
        ],
    )
