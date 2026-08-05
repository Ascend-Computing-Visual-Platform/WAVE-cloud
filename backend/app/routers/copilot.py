"""Copilot REST API — LangGraph workflow sessions."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.copilot.annotation.contracts import AnnotationContextHint
from app.database import get_db
from app.db_models import CopilotSession, User
from app.dependencies import get_current_user
from app.services import copilot_session as sess_service

router = APIRouter()


class SessionCreate(BaseModel):
    goal: str | None = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=8000)
    context: AnnotationContextHint | None = None


class ApproveBody(BaseModel):
    action_id: str
    approved: bool | None = None
    comment: str | None = Field(default=None, max_length=2000)
    edited_arguments: dict[str, Any] | None = None
    response: str | None = Field(default=None, min_length=1, max_length=4000)


class SessionRename(BaseModel):
    goal_text: str


class LlmTestBody(BaseModel):
    provider: str | None = None
    model: str | None = None


def _get_owned_session(db: Session, user: User, session_id: str) -> CopilotSession:
    sess = db.get(CopilotSession, session_id)
    if not sess or sess.owner_id != user.id:
        raise HTTPException(status_code=404, detail="会话不存在")
    return sess


def _check_enabled() -> None:
    if not get_settings().copilot_enabled:
        raise HTTPException(status_code=503, detail="Copilot 未启用")


@router.get("/llm/status")
def get_llm_status(
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    from app.copilot.llm import llm_status  # lazy: langchain +28 MB

    return {"ok": True, "data": llm_status()}


@router.post("/llm/test")
async def post_llm_test(
    body: LlmTestBody,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    from app.copilot.llm import test_llm_connection  # lazy: langchain +28 MB

    result = await test_llm_connection(provider=body.provider, model=body.model)
    return {"ok": result.get("ok", False), "data": result}


@router.get("/sessions")
def list_sessions(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    return {"ok": True, "data": sess_service.list_sessions(db, user)}


@router.post("/sessions")
def create_session(
    body: SessionCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    sess = CopilotSession(
        owner_id=user.id,
        goal_text=body.goal.strip() if body.goal else None,
        status="active",
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return {"ok": True, "data": sess_service.session_to_dict(sess)}


@router.get("/sessions/{session_id}")
def get_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    sess = _get_owned_session(db, user, session_id)
    return {"ok": True, "data": sess_service.session_to_dict(sess)}


@router.post("/sessions/{session_id}/messages")
async def post_message(
    session_id: str,
    body: MessageCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    sess = _get_owned_session(db, user, session_id)
    pending = sess_service.get_pending_action(db, session_id)
    if sess.status == "waiting_approval" and (
        pending is None or sess_service.pending_review_kind(pending) != "clarification"
    ):
        raise HTTPException(status_code=409, detail="请先处理待审批操作")

    from app.copilot.runner import run_message_turn  # lazy: langgraph +28 MB

    try:
        result = run_message_turn(
            db, user, sess, body.content.strip(), annotation_hint=body.context
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return {"ok": True, "data": result}


@router.post("/sessions/{session_id}/messages/stream")
async def post_message_stream(
    session_id: str,
    body: MessageCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> StreamingResponse:
    _check_enabled()
    sess = _get_owned_session(db, user, session_id)
    pending = sess_service.get_pending_action(db, session_id)
    if sess.status == "waiting_approval" and (
        pending is None or sess_service.pending_review_kind(pending) != "clarification"
    ):
        raise HTTPException(status_code=409, detail="请先处理待审批操作")

    events: list[dict] = []

    def sink(ev: dict) -> None:
        events.append(ev)

    from app.copilot.runner import run_message_turn, stream_sse_events  # lazy

    try:
        result = run_message_turn(
            db,
            user,
            sess,
            body.content.strip(),
            annotation_hint=body.context,
            event_sink=sink,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    all_events = events + [e for e in result.get("events", []) if e not in events]

    async def gen() -> AsyncIterator[str]:
        for chunk in stream_sse_events(all_events):
            yield chunk
        if not any(event.get("type") == "done" for event in all_events):
            yield f"event: done\ndata: {json.dumps({'status': result.get('status')}, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/sessions/{session_id}/approve")
async def approve_action(
    session_id: str,
    body: ApproveBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    sess = _get_owned_session(db, user, session_id)
    pending = sess_service.get_pending_action(db, session_id)
    if not pending or pending.id != body.action_id:
        raise HTTPException(status_code=404, detail="待审批操作不存在")
    review_kind = sess_service.pending_review_kind(pending)
    if review_kind == "clarification":
        if body.edited_arguments is not None:
            raise HTTPException(status_code=422, detail="澄清卡不接受 edited_arguments")
        if body.response is None:
            raise HTTPException(status_code=422, detail="澄清卡需要 response")
    elif body.approved is None:
        raise HTTPException(status_code=422, detail="审批卡需要 approved")

    from app.copilot.runner import run_approval_resume  # lazy: langgraph +28 MB

    try:
        result = await run_approval_resume(
            db,
            user,
            sess,
            pending,
            body.approved,
            body.comment,
            edited_arguments=body.edited_arguments,
            response=body.response,
        )
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.refresh(sess)
    return {
        "ok": True,
        "data": {
            **result,
            "session": sess_service.session_to_dict(sess),
        },
    }


@router.patch("/sessions/{session_id}")
def rename_session(
    session_id: str,
    body: SessionRename,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    sess = _get_owned_session(db, user, session_id)
    sess.goal_text = body.goal_text.strip() if body.goal_text else None
    db.commit()
    db.refresh(sess)
    return {"ok": True, "data": sess_service.session_summary_dict(sess)}


@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    sess = _get_owned_session(db, user, session_id)
    db.delete(sess)
    db.commit()
    return {"ok": True, "data": {"deleted": True}}
