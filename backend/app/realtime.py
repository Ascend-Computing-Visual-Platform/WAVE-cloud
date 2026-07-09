from __future__ import annotations

import time
from typing import Any

import socketio
from sqlalchemy.orm import Session

from app.auth_utils import decode_token_safe
from app.database import SessionLocal
from app.db_models import TrainingJob

sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins="*",
    logger=False,
    engineio_logger=False,
)


def user_room(user_id: int) -> str:
    return f"user:{user_id}"


def job_room(job_id: str) -> str:
    return f"job:{job_id}"


async def emit_job_metrics(job_id: str, owner_id: int, payload: dict[str, Any]) -> None:
    await sio.emit("job:metrics", payload, room=job_room(job_id))
    await sio.emit("job:metrics", payload, room=user_room(owner_id))


async def emit_job_log(job_id: str, owner_id: int, line: str) -> None:
    payload = {"line": line, "job_id": job_id}
    await sio.emit("job:log", payload, room=job_room(job_id))
    await sio.emit("job:log", payload, room=user_room(owner_id))


async def emit_copilot_event(
    owner_id: int,
    session_id: str,
    event: dict[str, Any],
) -> None:
    """Push Copilot graph progress to the user's Socket.IO room."""
    payload = {"session_id": session_id, **event}
    await sio.emit("copilot:event", payload, room=user_room(owner_id))


async def emit_activity_updated(owner_id: int, item: dict[str, Any]) -> None:
    await sio.emit("activity:updated", item, room=user_room(owner_id))


async def emit_agent_proposal(user_id: int, proposal_data: dict[str, Any]) -> None:
    """向用户推送新的审批提案通知。"""
    await sio.emit("agent:proposal", proposal_data, room=user_room(user_id))


async def emit_agent_message(user_id: int, message_data: dict[str, Any]) -> None:
    """向用户推送 Agent 对话消息。"""
    await sio.emit("agent:message", message_data, room=user_room(user_id))


# ---------------------------------------------------------------------------
# Executor 事件（本地客户端注册、心跳、命令结果）
# ---------------------------------------------------------------------------


@sio.event
async def executor_register(sid: str, data: dict | None) -> None:
    """本地 Executor 注册。"""
    if not isinstance(data, dict):
        return
    from app.agent.executor.router import handle_executor_register

    await handle_executor_register(sid, data, sio)


@sio.event
async def executor_heartbeat(sid: str, data: dict | None) -> None:
    """本地 Executor 心跳。"""
    if not isinstance(data, dict):
        return
    from app.agent.executor.router import handle_executor_heartbeat

    await handle_executor_heartbeat(sid, data, sio)


@sio.event
async def executor_command_result(sid: str, data: dict | None) -> None:
    """本地 Executor 命令执行结果回传。"""
    if not isinstance(data, dict):
        return
    from app.agent.executor.router import handle_executor_command_result

    await handle_executor_command_result(sid, data, sio)


def _resolve_user_id_from_token(token: str | None) -> int | None:
    if not token:
        return None
    payload = decode_token_safe(token.strip())
    if not payload or payload.get("typ") == "media":
        return None
    try:
        return int(payload["sub"])
    except (TypeError, ValueError, KeyError):
        return None


def _job_owned_by(db: Session, job_id: str, user_id: int) -> TrainingJob | None:
    job = db.get(TrainingJob, job_id)
    if not job or job.owner_id != user_id:
        return None
    return job


@sio.event
async def connect(sid: str, _environ: dict, auth: dict | None) -> bool:
    token = auth.get("token") if isinstance(auth, dict) else None
    user_id = _resolve_user_id_from_token(token)
    if user_id is None:
        return False
    await sio.save_session(sid, {"user_id": user_id})
    await sio.enter_room(sid, user_room(user_id))
    return True


@sio.event
async def disconnect(sid: str) -> None:
    await sio.save_session(sid, {})


@sio.event
async def job_subscribe(sid: str, data: dict | None) -> None:
    session = await sio.get_session(sid)
    user_id = session.get("user_id")
    if not user_id or not isinstance(data, dict):
        return
    job_id = data.get("job_id")
    if not job_id or not isinstance(job_id, str):
        return
    with SessionLocal() as db:
        if _job_owned_by(db, job_id, int(user_id)) is None:
            return
    await sio.enter_room(sid, job_room(job_id))


@sio.event
async def job_unsubscribe(sid: str, data: dict | None) -> None:
    if not isinstance(data, dict):
        return
    job_id = data.get("job_id")
    if job_id and isinstance(job_id, str):
        await sio.leave_room(sid, job_room(job_id))


def metrics_payload(
    *,
    loss: float,
    lr: float | None = None,
    epoch: float | None = None,
    job_id: str | None = None,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "loss": loss,
        "lr": lr if lr is not None else 0.0,
        "epoch": epoch if epoch is not None else time.time(),
    }
    if job_id:
        out["job_id"] = job_id
    return out
