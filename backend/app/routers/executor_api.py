"""Executor REST API — HTTP endpoints for wave_executor.py and WAVE-client.

wave_executor.py 通过 HTTP POST 注册/心跳/轮询/上报结果。
WAVE-client 通过 HTTP GET 列出设备、获取 GPU 信息。
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import ExecutorRegistration, User
from app.dependencies import get_current_user

router = APIRouter()


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------


class ExecutorRegisterRequest(BaseModel):
    name: str = ""
    hostname: str = ""
    platform: str = ""
    python_version: str = ""
    capabilities: list[str] = []
    tags: list[str] = []


class ExecutorHeartbeatRequest(BaseModel):
    capabilities: list[str] | None = None
    gpu_info: list[dict] | None = None


class CommandResultRequest(BaseModel):
    command_id: str
    status: str = "completed"
    exit_code: int = 0
    stdout: str = ""
    stderr: str = ""


# ---------------------------------------------------------------------------
# Executor-facing endpoints (called by wave_executor.py)
# ---------------------------------------------------------------------------


@router.post("/register")
def executor_register(
    body: ExecutorRegisterRequest,
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """注册 executor 设备。"""
    device_id = body.name or body.hostname or "unknown"

    existing = db.execute(
        select(ExecutorRegistration).where(
            ExecutorRegistration.device_id == device_id,
            ExecutorRegistration.user_id == user.id,
        )
    ).scalar_one_or_none()

    caps_json = json.dumps(
        {
            "capabilities": body.capabilities,
            "tags": body.tags,
            "platform": body.platform,
            "python_version": body.python_version,
        },
        ensure_ascii=False,
    )

    now = datetime.now(timezone.utc)
    if existing:
        existing.device_name = body.hostname or body.name
        existing.capabilities_json = caps_json
        existing.status = "online"
        existing.last_heartbeat_at = now
        db.commit()
        reg_id = existing.id
    else:
        reg = ExecutorRegistration(
            user_id=user.id,
            device_name=body.hostname or body.name or device_id,
            device_id=device_id,
            executor_token="",
            capabilities_json=caps_json,
            status="online",
            last_heartbeat_at=now,
        )
        db.add(reg)
        db.commit()
        db.refresh(reg)
        reg_id = reg.id

    return {"ok": True, "data": {"id": reg_id, "device_id": device_id}}


@router.post("/heartbeat")
def executor_heartbeat(
    body: ExecutorHeartbeatRequest,
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """处理 executor 心跳。"""
    device_name = request.headers.get("X-Executor-Name", "")
    if not device_name:
        return {"ok": False, "error": "missing X-Executor-Name header"}

    existing = db.execute(
        select(ExecutorRegistration).where(
            ExecutorRegistration.device_id == device_name,
            ExecutorRegistration.user_id == user.id,
        )
    ).scalar_one_or_none()

    if existing:
        existing.last_heartbeat_at = datetime.now(timezone.utc)
        existing.status = "online"
        if body.capabilities or body.gpu_info:
            caps = json.loads(existing.capabilities_json or "{}")
            if body.capabilities:
                caps["capabilities"] = body.capabilities
            if body.gpu_info:
                caps["gpu_info"] = body.gpu_info
            existing.capabilities_json = json.dumps(caps, ensure_ascii=False)
        db.commit()
        return {"ok": True}

    return {"ok": False, "error": "device not registered"}


@router.post("/poll")
def executor_poll(
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """拉取待执行的命令。当前返回空列表（命令通过 Socket.IO 推送）。"""
    return {"ok": True, "data": {"commands": []}}


@router.post("/result")
def executor_result(
    body: CommandResultRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """上报命令执行结果。"""
    # 存储结果到 DB（关联到 AgentActionProposal 如果存在）
    from app.db_models import AgentActionProposal

    proposal = db.execute(
        select(AgentActionProposal).where(
            AgentActionProposal.command_id == body.command_id
        )
    ).scalar_one_or_none()

    if proposal:
        proposal.execution_result_json = json.dumps(
            {
                "status": body.status,
                "exit_code": body.exit_code,
                "stdout": body.stdout,
                "stderr": body.stderr,
            },
            ensure_ascii=False,
        )
        if body.exit_code != 0:
            proposal.status = "failed"
        db.commit()

    return {"ok": True}


# ---------------------------------------------------------------------------
# Client-facing endpoints (called by WAVE-client desktop app)
# ---------------------------------------------------------------------------


@router.get("/devices")
def list_devices(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """列出当前用户的所有注册 executor 设备。"""
    rows = (
        db.execute(
            select(ExecutorRegistration).where(ExecutorRegistration.user_id == user.id)
        )
        .scalars()
        .all()
    )

    devices = []
    for r in rows:
        caps = {}
        try:
            caps = json.loads(r.capabilities_json or "{}")
        except (json.JSONDecodeError, TypeError):
            pass

        devices.append(
            {
                "id": r.id,
                "name": r.device_name or r.device_id,
                "hostname": r.device_id,
                "platform": caps.get("platform", ""),
                "capabilities": caps.get("capabilities", []),
                "tags": caps.get("tags", []),
                "status": r.status or "offline",
                "last_heartbeat": (
                    r.last_heartbeat_at.isoformat() if r.last_heartbeat_at else None
                ),
            }
        )

    return {"ok": True, "data": devices}


@router.get("/gpu-info")
def get_gpu_info(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """从已注册的 executor 设备获取 GPU 信息。"""
    rows = (
        db.execute(
            select(ExecutorRegistration).where(
                ExecutorRegistration.user_id == user.id,
                ExecutorRegistration.status == "online",
            )
        )
        .scalars()
        .all()
    )

    result = []
    for r in rows:
        caps = {}
        try:
            caps = json.loads(r.capabilities_json or "{}")
        except (json.JSONDecodeError, TypeError):
            pass

        gpu_info = caps.get("gpu_info", [])
        if gpu_info:
            result.append(
                {
                    "device_name": r.device_name or r.device_id,
                    "gpus": gpu_info,
                }
            )

    return {"ok": True, "data": result}


@router.get("/health")
def executor_health() -> dict:
    """检查本地 executor 进程是否在运行（通过 DB 中最近心跳判断）。"""
    from app.database import SessionLocal

    db = SessionLocal()
    try:
        recent = db.execute(
            text(
                "SELECT COUNT(*) FROM executor_registrations "
                "WHERE status = 'online' "
                "AND last_heartbeat_at > datetime('now', '-30 seconds')"
            )
        ).scalar()
        return {
            "ok": True,
            "data": {"local_executor_running": bool(recent)},
        }
    except Exception:
        return {"ok": True, "data": {"local_executor_running": False}}
    finally:
        db.close()
