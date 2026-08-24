"""Copilot session persistence helpers."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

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

    return {
        "id": sess.id,
        "status": sess.status,
        "goal_text": sess.goal_text,
        "workspace_id": sess.workspace_id,
        "project_id": sess.project_id,
        "job_id": sess.job_id,
        "graph_thread_id": sess.graph_thread_id,
        "current_step": sess.current_step,
        "llm_provider": sess.llm_provider,
        "llm_model": sess.llm_model,
        "selected_skill": sess.selected_skill,
        "degraded_mode": sess.degraded_mode,
        "pipeline_config": pipeline.model_dump(),
        "pending_action": pending_dict,
        "messages": [message_to_dict(m) for m in msg_list],
        "created_at": sess.created_at.isoformat() if sess.created_at else None,
        "updated_at": sess.updated_at.isoformat() if sess.updated_at else None,
    }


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
        args = json.loads(pa.arguments_json)
    except json.JSONDecodeError:
        args = {}
    return {
        "id": pa.id,
        "tool_name": pa.tool_name,
        "arguments": args,
        "risk": pa.risk,
        "risk_tier": pa.risk_tier,
        "summary": pa.summary,
        "decision": pa.decision,
        "comment": pa.comment,
        "request_source": pa.request_source,
        "approval_required": pa.risk_tier >= 2,
        "created_at": pa.created_at.isoformat() if pa.created_at else None,
    }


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
        "workspace_id": sess.workspace_id,
        "project_id": sess.project_id,
        "job_id": sess.job_id,
        "selected_skill": sess.selected_skill,
        "degraded_mode": sess.degraded_mode,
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
            "workspace_id": s.workspace_id,
            "project_id": s.project_id,
            "job_id": s.job_id,
            "selected_skill": s.selected_skill,
            "degraded_mode": s.degraded_mode,
            "updated_at": s.updated_at.isoformat() if s.updated_at else None,
        }
        for s in rows
    ]
