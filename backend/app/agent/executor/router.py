"""本地 Executor WebSocket 路由。

本地客户端通过 Socket.IO 连接到服务器，注册为 Executor，
接收 command.exec 命令并返回 command.result 结果。
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

import socketio
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.db_models import AgentActionProposal, ExecutorRegistration


async def handle_executor_register(
    sid: str, data: dict, sio_server: socketio.AsyncServer
) -> None:
    """处理 Executor 注册事件。"""
    device_id = data.get("device_id")
    device_name = data.get("device_name", "Unknown Device")
    capabilities = data.get("capabilities", {})

    if not device_id:
        await sio_server.emit(
            "executor.register_ack",
            {"ok": False, "error": "缺少 device_id"},
            room=sid,
        )
        return

    # 从 Socket session 获取 user_id
    session_data = await sio_server.get_session(sid)
    user_id = session_data.get("user_id")
    if not user_id:
        await sio_server.emit(
            "executor.register_ack",
            {"ok": False, "error": "未认证"},
            room=sid,
        )
        return

    db: Session = SessionLocal()
    try:
        # 查找或创建注册记录
        existing = db.execute(
            select(ExecutorRegistration).where(
                ExecutorRegistration.device_id == device_id
            )
        ).scalar_one_or_none()

        if existing:
            existing.user_id = user_id
            existing.device_name = device_name
            existing.capabilities_json = json.dumps(capabilities)
            existing.status = "online"
            existing.last_heartbeat_at = datetime.now(timezone.utc)
            db.commit()
            reg_id = existing.id
        else:
            reg = ExecutorRegistration(
                user_id=user_id,
                device_name=device_name,
                device_id=device_id,
                executor_token="",
                capabilities_json=json.dumps(capabilities),
                status="online",
                last_heartbeat_at=datetime.now(timezone.utc),
            )
            db.add(reg)
            db.commit()
            db.refresh(reg)
            reg_id = reg.id

        # 加入 executor 房间
        await sio_server.enter_room(sid, f"executor:{device_id}")
        await sio_server.emit(
            "executor.register_ack",
            {"ok": True, "registration_id": reg_id, "device_id": device_id},
            room=sid,
        )
    finally:
        db.close()


async def handle_executor_heartbeat(
    sid: str, data: dict, sio_server: socketio.AsyncServer
) -> None:
    """处理 Executor 心跳事件。"""
    device_id = data.get("device_id")
    if not device_id:
        return

    session_data = await sio_server.get_session(sid)
    user_id = session_data.get("user_id")
    if not user_id:
        return

    db: Session = SessionLocal()
    try:
        executor = db.execute(
            select(ExecutorRegistration).where(
                ExecutorRegistration.device_id == device_id,
                ExecutorRegistration.user_id == user_id,
            )
        ).scalar_one_or_none()

        if executor:
            executor.last_heartbeat_at = datetime.now(timezone.utc)
            executor.status = "online"
            # 更新 capabilities（GPU 信息等）
            caps = data.get("capabilities")
            if caps:
                executor.capabilities_json = json.dumps(caps)
            db.commit()
    finally:
        db.close()


async def handle_executor_command_result(
    sid: str, data: dict, sio_server: socketio.AsyncServer
) -> None:
    """处理 Executor 命令执行结果。"""
    command_id = data.get("command_id")
    if not command_id:
        return

    # 将结果广播给用户（Agent 可通过此事件获取执行结果）
    session_data = await sio_server.get_session(sid)
    user_id = session_data.get("user_id")
    if user_id:
        await sio_server.emit(
            "agent:command_result",
            {
                "command_id": command_id,
                "success": data.get("success", False),
                "stdout": data.get("stdout", ""),
                "stderr": data.get("stderr", ""),
                "exit_code": data.get("exit_code"),
                "data": data.get("data", {}),
            },
            room=f"user:{user_id}",
        )

        # 回写提案执行结果
        db: Session = SessionLocal()
        try:
            proposal = db.execute(
                select(AgentActionProposal).where(
                    AgentActionProposal.command_id == command_id,
                    AgentActionProposal.status == "executed",
                )
            ).scalar_one_or_none()
            if proposal:
                proposal.execution_result_json = json.dumps(
                    {
                        "success": data.get("success", False),
                        "stdout": data.get("stdout", ""),
                        "stderr": data.get("stderr", ""),
                        "exit_code": data.get("exit_code"),
                        "data": data.get("data", {}),
                    },
                    ensure_ascii=False,
                )
                if not data.get("success"):
                    proposal.status = "failed"
                db.commit()
        finally:
            db.close()


# 需要在 main.py 或 realtime.py 中注册这些事件
# 这里提供注册函数
def register_executor_events(sio_server: socketio.AsyncServer) -> None:
    """注册 Executor 相关的 Socket.IO 事件处理器。"""

    @sio_server.event
    async def executor_register(sid: str, data: dict | None) -> None:
        if isinstance(data, dict):
            await handle_executor_register(sid, data, sio_server)

    @sio_server.event
    async def executor_heartbeat(sid: str, data: dict | None) -> None:
        if isinstance(data, dict):
            await handle_executor_heartbeat(sid, data, sio_server)

    @sio_server.event
    async def executor_command_result(sid: str, data: dict | None) -> None:
        if isinstance(data, dict):
            await handle_executor_command_result(sid, data, sio_server)
