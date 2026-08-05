"""Copilot session persistence helpers."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.copilot.annotation.contracts import (
    AnnotationActionDraft,
    AnnotationContextCapsule,
    AnnotationMission,
    AnnotationScope,
    ReadinessCheck,
    VerificationResult,
)
from app.db_models import CopilotMessage, CopilotPendingAction, CopilotSession, User
from app.services.pipeline_config import PipelineConfig


def session_to_dict(
    sess: CopilotSession,
    *,
    messages: list[CopilotMessage] | None = None,
    pending: CopilotPendingAction | None = None,
) -> dict[str, Any]:
    pipeline = PipelineConfig.from_json(sess.pipeline_config_json)
    pending_dict: dict[str, Any] | None = None
    if pending and pending.decision == "pending":
        pending_dict = pending_action_to_dict(pending)
    elif pending is None:
        for pa in sess.pending_actions:
            if pa.decision == "pending":
                pending_dict = pending_action_to_dict(pa)
                break

    msg_list = messages
    if msg_list is None:
        msg_list = sorted(sess.messages, key=lambda m: m.created_at)

    annotation_state = _latest_annotation_state(msg_list)

    return {
        "id": sess.id,
        "status": sess.status,
        "goal_text": sess.goal_text,
        "job_id": sess.job_id,
        "graph_thread_id": sess.graph_thread_id,
        "current_step": sess.current_step,
        "pipeline_config": pipeline.model_dump(),
        "pending_action": pending_dict,
        "messages": [message_to_dict(m) for m in msg_list],
        "annotation_state": annotation_state,
        "created_at": sess.created_at.isoformat() if sess.created_at else None,
        "updated_at": sess.updated_at.isoformat() if sess.updated_at else None,
    }


def annotation_assistant_content(
    assistant_text: str,
    collected: list[dict[str, Any]],
    mission: AnnotationMission,
    capsule: AnnotationContextCapsule,
    action: AnnotationActionDraft | None = None,
    verification: VerificationResult | None = None,
) -> dict[str, Any]:
    """Serialise durable Mission facts into structured assistant content."""

    return {
        "text": assistant_text,
        "events": collected,
        "annotation_state": {
            "mission": mission.model_dump(),
            "scope": capsule.scope.model_dump(),
            "readiness": [item.model_dump() for item in mission.readiness_checks],
            "latest_action": action.model_dump() if action else None,
            "verification": verification.model_dump() if verification else None,
        },
    }


def _latest_annotation_state(messages: list[CopilotMessage]) -> dict[str, Any] | None:
    """Use only structured assistant JSON; assistant text is never parsed."""

    for message in sorted(messages, key=lambda item: item.created_at, reverse=True):
        if message.role != "assistant":
            continue
        try:
            content = json.loads(message.content_json)
        except (TypeError, json.JSONDecodeError):
            continue
        if not isinstance(content, dict) or not isinstance(
            content.get("annotation_state"), dict
        ):
            continue
        state = content["annotation_state"]
        try:
            mission = AnnotationMission.model_validate(state.get("mission"))
            scope = AnnotationScope.model_validate(state.get("scope"))
            readiness = [
                ReadinessCheck.model_validate(value)
                for value in state.get("readiness", [])
            ]
            action_value = state.get("latest_action")
            action = (
                AnnotationActionDraft.model_validate(action_value)
                if action_value is not None
                else None
            )
            verification_value = state.get("verification")
            verification = (
                VerificationResult.model_validate(verification_value)
                if verification_value is not None
                else None
            )
        except (TypeError, ValueError):
            continue
        return {
            "mission": mission.model_dump(),
            "scope": scope.model_dump(),
            "readiness": [item.model_dump() for item in readiness],
            "latest_action": action.model_dump() if action else None,
            "verification": verification.model_dump() if verification else None,
        }
    return None


def message_to_dict(m: CopilotMessage) -> dict[str, Any]:
    try:
        content = json.loads(m.content_json)
    except json.JSONDecodeError:
        content = {"text": m.content_json}
    return {
        "id": m.id,
        "role": m.role,
        "content": content,
        "created_at": m.created_at.isoformat() if m.created_at else None,
    }


def pending_action_to_dict(pa: CopilotPendingAction) -> dict[str, Any]:
    try:
        stored = json.loads(pa.arguments_json)
    except json.JSONDecodeError:
        stored = {}
    envelope = stored if isinstance(stored, dict) else {}
    action = envelope.get("action") if isinstance(envelope.get("action"), dict) else {}
    args = action.get("arguments", {}) if action else stored
    result = {
        "id": pa.id,
        "tool_name": pa.tool_name,
        "arguments": args,
        "risk": pa.risk,
        "summary": pa.summary,
        "decision": pa.decision,
        "comment": pa.comment,
        "approved_by_user_id": pa.approved_by_user_id,
        "decided_at": pa.decided_at.isoformat() if pa.decided_at else None,
        "created_at": pa.created_at.isoformat() if pa.created_at else None,
    }
    if envelope.get("review_kind"):
        result.update(
            {
                "review_kind": envelope.get("review_kind"),
                "question": envelope.get("question"),
                "scope": envelope.get("scope"),
                "preview": envelope.get("preview"),
                "editor": envelope.get("editor"),
            }
        )
    return result


def annotation_pending_envelope(
    action: AnnotationActionDraft, capsule: AnnotationContextCapsule
) -> dict[str, Any]:
    """Persist only the reviewed action draft and server-derived scope facts."""

    return {
        "review_kind": "approval",
        "action": {
            "action_type": action.action_type,
            "arguments": action.arguments,
        },
        "scope": action.scope.model_dump(),
        "preview": {"before": action.before, "after": action.after},
        "editor": {"has_unsaved_changes": capsule.editor.has_unsaved_changes},
    }


def create_annotation_pending_action(
    db: Session,
    session_id: str,
    action: AnnotationActionDraft,
    capsule: AnnotationContextCapsule,
) -> CopilotPendingAction:
    return create_pending_action(
        db,
        session_id,
        f"annotation:{action.action_type}",
        annotation_pending_envelope(action, capsule),
        "medium",
        f"请确认执行标注操作：{action.action_type}",
    )


def create_annotation_clarification_pending_action(
    db: Session,
    session_id: str,
    question: str,
    expected_answer_field: str | None,
    scope: AnnotationScope,
) -> CopilotPendingAction:
    return create_pending_action(
        db,
        session_id,
        "annotation:clarification",
        {
            "review_kind": "clarification",
            "question": question,
            "expected_answer_field": expected_answer_field,
            "scope": scope.model_dump(),
        },
        "low",
        question,
    )


def pending_review_kind(pending: CopilotPendingAction) -> str | None:
    try:
        value = json.loads(pending.arguments_json)
    except json.JSONDecodeError:
        return None
    return value.get("review_kind") if isinstance(value, dict) else None


def add_message(
    db: Session,
    session_id: str,
    role: str,
    content: dict[str, Any],
) -> CopilotMessage:
    msg = CopilotMessage(
        session_id=session_id,
        role=role,
        content_json=json.dumps(content, ensure_ascii=False),
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


def get_pending_action(db: Session, session_id: str) -> CopilotPendingAction | None:
    return (
        db.execute(
            select(CopilotPendingAction)
            .where(
                CopilotPendingAction.session_id == session_id,
                CopilotPendingAction.decision == "pending",
            )
            .order_by(CopilotPendingAction.created_at.desc())
        )
        .scalars()
        .first()
    )


def create_pending_action(
    db: Session,
    session_id: str,
    tool_name: str,
    arguments: dict[str, Any],
    risk: str,
    summary: str,
) -> CopilotPendingAction:
    # Reject duplicate pending
    existing = get_pending_action(db, session_id)
    if existing:
        return existing

    pa = CopilotPendingAction(
        session_id=session_id,
        tool_name=tool_name,
        arguments_json=json.dumps(arguments, ensure_ascii=False),
        risk=risk,
        summary=summary,
        decision="pending",
    )
    db.add(pa)
    sess = db.get(CopilotSession, session_id)
    if sess:
        sess.status = "waiting_approval"
    db.commit()
    db.refresh(pa)
    return pa


def session_summary_dict(sess: CopilotSession) -> dict[str, Any]:
    return {
        "id": sess.id,
        "status": sess.status,
        "goal_text": sess.goal_text,
        "job_id": sess.job_id,
        "updated_at": sess.updated_at.isoformat() if sess.updated_at else None,
    }


def list_sessions(db: Session, user: User) -> list[dict[str, Any]]:
    rows = (
        db.execute(
            select(CopilotSession)
            .where(CopilotSession.owner_id == user.id)
            .order_by(CopilotSession.updated_at.desc())
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": s.id,
            "status": s.status,
            "goal_text": s.goal_text,
            "job_id": s.job_id,
            "updated_at": s.updated_at.isoformat() if s.updated_at else None,
        }
        for s in rows
    ]
