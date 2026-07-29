"""Copilot REST API — LangGraph workflow sessions."""

from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.db_models import CopilotSession, User
from app.dependencies import get_current_user
from app.services import copilot_session as sess_service

router = APIRouter()


class SessionCreate(BaseModel):
    goal: str | None = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=8000)


class ApproveBody(BaseModel):
    action_id: str
    approved: bool
    comment: str | None = None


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
def post_message(
    session_id: str,
    body: MessageCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    sess = _get_owned_session(db, user, session_id)
    if sess.status == "waiting_approval":
        raise HTTPException(status_code=409, detail="请先处理待审批操作")

    from app.copilot.runner import run_message_turn  # lazy: langgraph +28 MB

    try:
        result = run_message_turn(db, user, sess, body.content.strip())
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
    if sess.status == "waiting_approval":
        raise HTTPException(status_code=409, detail="请先处理待审批操作")

    import asyncio as aio

    queue: aio.Queue[dict | None] = aio.Queue()

    def sink(ev: dict) -> None:
        try:
            queue.put_nowait(ev)
        except aio.QueueFull:
            pass

    from app.copilot.runner import run_message_turn  # lazy

    async def gen() -> AsyncIterator[str]:
        import json as _json

        # Run graph in thread, collect result
        task = aio.ensure_future(
            aio.to_thread(
                run_message_turn, db, user, sess, body.content.strip(), event_sink=sink
            )
        )

        # Yield events as they arrive
        while True:
            try:
                ev = await aio.wait_for(queue.get(), timeout=0.05)
            except aio.TimeoutError:
                if task.done():
                    break
                continue
            if ev is None:
                break
            yield f"event: {ev.get('type', 'message')}\ndata: {_json.dumps(ev, ensure_ascii=False)}\n\n"

        # Drain remaining events
        while not queue.empty():
            try:
                ev = queue.get_nowait()
                if ev:
                    yield f"event: {ev.get('type', 'message')}\ndata: {_json.dumps(ev, ensure_ascii=False)}\n\n"
            except aio.QueueEmpty:
                break

        try:
            result = task.result()
        except RuntimeError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

        # Emit final events from result
        for ev in result.get("events", []):
            yield f"event: {ev.get('type', 'message')}\ndata: {_json.dumps(ev, ensure_ascii=False)}\n\n"

        yield f"event: done\ndata: {_json.dumps({'status': result.get('status')}, ensure_ascii=False)}\n\n"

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

    from app.copilot.runner import run_approval_resume  # lazy: langgraph +28 MB

    try:
        result = await run_approval_resume(
            db,
            user,
            sess,
            pending,
            body.approved,
            body.comment,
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
