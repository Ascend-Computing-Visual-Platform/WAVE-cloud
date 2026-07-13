"""Executor 命令分发器。

按算力目标（local/cloud）将命令分发给对应的 Executor。
本地目标通过 WebSocket 转发；云端目标通过 CodeArts/Job API。
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import (
    AgentActionProposal,
    CodeArtsBinding,
    ExecutorRegistration,
    TrainingJob,
)
from app.realtime import sio


async def dispatch_to_local_executor(
    db: Session,
    *,
    device_id: str,
    command_type: str,
    payload: dict[str, Any],
    requires_approval: bool = False,
    timeout_seconds: int = 60,
) -> dict[str, Any]:
    """将命令通过 Socket.IO 转发给本地 Executor。

    Executor 需在连接时注册到 user 房间外的 executor:{device_id} 房间。
    """
    executor = db.execute(
        select(ExecutorRegistration).where(ExecutorRegistration.device_id == device_id)
    ).scalar_one_or_none()

    if not executor:
        return {"ok": False, "error": "Executor 未注册"}

    # 检查心跳
    if executor.last_heartbeat_at:
        delta = datetime.now(timezone.utc) - executor.last_heartbeat_at
        if delta.total_seconds() > 60:
            return {"ok": False, "error": "Executor 离线"}

    command_id = str(uuid.uuid4())
    command_envelope = {
        "command_id": command_id,
        "command_type": command_type,
        "payload": payload,
        "requires_approval": requires_approval,
        "timeout_seconds": timeout_seconds,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    # 通过 Socket.IO 向 executor 房间发送命令
    room = f"executor:{device_id}"
    await sio.emit("command.exec", command_envelope, room=room)

    return {
        "ok": True,
        "data": {
            "command_id": command_id,
            "status": "dispatched",
            "target": device_id,
        },
    }


async def dispatch_approved_proposal(
    db: Session, proposal: AgentActionProposal
) -> dict[str, Any]:
    """审批通过后执行提案。"""
    if not proposal.payload_json:
        return {"ok": False, "error": "提案 payload 为空"}

    payload = json.loads(proposal.payload_json)
    action = payload.get("action", "")

    if proposal.target_kind == "local" and proposal.target_id:
        # 分发到本地 Executor
        command_type_map = {
            "write_file": "write_file",
            "patch_code": "patch_code",
            "run_training": "exec",
            "install_dependency": "exec",
        }
        command_type = command_type_map.get(action, "exec")
        result = await dispatch_to_local_executor(
            db,
            device_id=proposal.target_id,
            command_type=command_type,
            payload=payload,
            requires_approval=False,  # 已审批
        )
        # 记录 command_id 以便回执关联
        if result.get("ok") and result.get("data", {}).get("command_id"):
            proposal.command_id = result["data"]["command_id"]
            db.commit()
        return result

    elif proposal.target_kind == "cloud":
        # 云端执行
        if action == "migrate_job_to_cloud":
            job_id = payload.get("job_id")
            if not job_id:
                return {"ok": False, "error": "缺少 job_id"}
            job = db.get(TrainingJob, job_id)
            if not job:
                return {"ok": False, "error": "任务不存在"}
            from app.services import jobs as jobs_service

            job.mode = "cloud"
            job.status = "queued"
            job.db_meta_version = jobs_service.next_meta_version(job.db_meta_version)
            if not job.obs_checkpoint_key:
                job.obs_checkpoint_key = jobs_service.checkpoint_uri_for_job(job.id)
            db.commit()
            db.refresh(job)
            return {
                "ok": True,
                "data": {
                    "action": "migrate_job_to_cloud",
                    "job": jobs_service.job_to_dict(job),
                },
            }

        elif action == "create_repo_binding":
            b = CodeArtsBinding(
                owner_id=proposal.user_id,
                name=payload.get("name", "训练仓库"),
                repo_url=payload.get("repo_url", ""),
                default_branch=payload.get("default_branch", "main"),
            )
            db.add(b)
            db.commit()
            db.refresh(b)
            return {
                "ok": True,
                "data": {
                    "action": "create_repo_binding",
                    "binding_id": b.id,
                },
            }

    return {"ok": False, "error": f"不支持的操作: {action}"}
