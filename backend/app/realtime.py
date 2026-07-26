from __future__ import annotations

import time
from typing import Any

import socketio
from sqlalchemy.orm import Session

from app.auth_utils import decode_token_safe
from app.config import get_settings
from app.database import SessionLocal
from app.db_models import TrainingJob

# Use server CORS settings — mirrors HTTP CORS behaviour.
# Empty list defers to python-socketio default (allow all); matched to HTTP middleware.
_settings = get_settings()
_cors = _settings.cors_origins

sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins=_cors if _cors else ["*"],
    logger=False,
    engineio_logger=False,
)


def user_room(user_id: int) -> str:
    return f"user:{user_id}"


def job_room(job_id: str) -> str:
    return f"job:{job_id}"


def workspace_room(workspace_id: int) -> str:
    return f"workspace:{workspace_id}"


def team_room(team_id: int) -> str:
    return f"team:{team_id}"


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


async def emit_project_version_changed(
    workspace_id: int,
    project_id: int,
    change: dict[str, Any],
) -> None:
    """通知工作区内所有连接的项目版本变更。"""
    await sio.emit(
        "project:version_changed",
        {"project_id": project_id, **change},
        room=f"workspace:{workspace_id}",
    )


async def emit_team_activity(
    team_id: int,
    event_type: str,
    data: dict[str, Any],
) -> None:
    """通知团队成员的活动事件。"""
    await sio.emit(
        "team:activity",
        {"type": event_type, **data},
        room=f"team:{team_id}",
    )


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


def _resolve_auth(auth: dict | None) -> tuple[int | None, str | None]:
    """解析 Socket.IO 认证，返回 (user_id, device_id)。

    支持两种认证模式:
      - Bearer token (用户 JWT) → 返回 user_id
      - X-Executor-Token header → 返回 device_id（executor 设备认证）
    """
    if not isinstance(auth, dict):
        return None, None

    # Executor 设备认证
    executor_token = auth.get("executor_token") or auth.get("x-executor-token")
    if executor_token:
        s = get_settings()
        expected = s.executor_auth_token
        if expected and executor_token == expected:
            return None, executor_token[:8]  # device_id = token prefix
        return None, None

    # 用户 JWT 认证
    token = auth.get("token")
    user_id = _resolve_user_id_from_token(token)
    return user_id, None


@sio.event
async def connect(sid: str, _environ: dict, auth: dict | None) -> bool:
    user_id, device_id = _resolve_auth(auth)

    if device_id:
        # Executor 设备认证
        await sio.save_session(sid, {"device_id": device_id, "type": "executor"})
        await sio.enter_room(sid, f"executor:{device_id}")
        return True

    if user_id is None:
        return False

    await sio.save_session(sid, {"user_id": user_id, "type": "user"})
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
