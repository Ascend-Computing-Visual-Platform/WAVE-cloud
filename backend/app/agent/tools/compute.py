"""Tier 0/1 算力工具。

与本地 Executor 或云端 CodeArts 交互的只读 + 低危写入工具。
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

from langchain_core.tools import tool
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agent.policy import is_shell_command_allowed
from app.agent.schemas import (
    ComputeTargetInput,
    EmptyInput,
    ListRemoteDirInput,
    ReadRemoteFileInput,
    ShellCommandInput,
)
from app.db_models import ExecutorRegistration, TrainingJob, CodeArtsBinding


def _get_db() -> Session:
    from app.database import SessionLocal

    return SessionLocal()


# ---------------------------------------------------------------------------
# Tier 0 — 算力探测（只读）
# ---------------------------------------------------------------------------


@tool("list_compute_targets", args_schema=EmptyInput)
def list_compute_targets_tool(user_id: int) -> str:
    """列出所有可用的算力目标：已连接的本地 Executor 和已绑定的云端资源。"""
    db = _get_db()
    try:
        targets = []

        # 本地 Executor
        executors = (
            db.execute(
                select(ExecutorRegistration).where(
                    ExecutorRegistration.user_id == user_id
                )
            )
            .scalars()
            .all()
        )
        for ex in executors:
            # 检查心跳是否在 60 秒内
            is_online = False
            if ex.last_heartbeat_at:
                delta = datetime.now(timezone.utc) - ex.last_heartbeat_at
                is_online = delta.total_seconds() < 60
            targets.append(
                {
                    "kind": "local",
                    "id": ex.device_id,
                    "label": ex.device_name,
                    "status": "online" if is_online else "offline",
                    "capabilities": (
                        json.loads(ex.capabilities_json)
                        if ex.capabilities_json
                        else None
                    ),
                }
            )

        # 云端 CodeArts 绑定
        bindings = (
            db.execute(
                select(CodeArtsBinding).where(CodeArtsBinding.owner_id == user_id)
            )
            .scalars()
            .all()
        )
        for b in bindings:
            targets.append(
                {
                    "kind": "cloud",
                    "id": b.id,
                    "label": f"{b.name} ({b.repo_url})",
                    "status": "online",  # 云端假定可用
                }
            )

        # 云端训练任务（running 状态）
        running_jobs = (
            db.execute(
                select(TrainingJob).where(
                    TrainingJob.owner_id == user_id,
                    TrainingJob.mode == "cloud",
                    TrainingJob.status == "running",
                )
            )
            .scalars()
            .all()
        )
        for j in running_jobs:
            targets.append(
                {
                    "kind": "cloud",
                    "id": j.id,
                    "label": f"Job: {j.name}",
                    "status": "busy",
                }
            )

        return json.dumps({"ok": True, "data": targets}, ensure_ascii=False)
    finally:
        db.close()


@tool("get_compute_status", args_schema=ComputeTargetInput)
def get_compute_status_tool(user_id: int, target_kind: str, target_id: str) -> str:
    """获取指定算力目标的状态信息（GPU/CPU/磁盘/工作目录）。本地目标需 Executor 在线。"""
    if target_kind == "local":
        db = _get_db()
        try:
            executor = db.execute(
                select(ExecutorRegistration).where(
                    ExecutorRegistration.user_id == user_id,
                    ExecutorRegistration.device_id == target_id,
                )
            ).scalar_one_or_none()
            if not executor:
                return json.dumps(
                    {"ok": False, "error": "本地 Executor 未注册"},
                    ensure_ascii=False,
                )
            # 检查心跳
            is_online = False
            if executor.last_heartbeat_at:
                delta = datetime.now(timezone.utc) - executor.last_heartbeat_at
                is_online = delta.total_seconds() < 60
            caps = (
                json.loads(executor.capabilities_json)
                if executor.capabilities_json
                else {}
            )
            return json.dumps(
                {
                    "ok": True,
                    "data": {
                        "device_id": executor.device_id,
                        "device_name": executor.device_name,
                        "status": "online" if is_online else "offline",
                        "capabilities": caps,
                        "last_heartbeat": (
                            executor.last_heartbeat_at.isoformat()
                            if executor.last_heartbeat_at
                            else None
                        ),
                    },
                },
                ensure_ascii=False,
            )
        finally:
            db.close()
    else:
        # 云端：返回任务/绑定信息
        db = _get_db()
        try:
            job = db.get(TrainingJob, target_id)
            if job:
                return json.dumps(
                    {
                        "ok": True,
                        "data": {
                            "kind": "cloud",
                            "id": job.id,
                            "name": job.name,
                            "status": job.status,
                            "mode": job.mode,
                        },
                    },
                    ensure_ascii=False,
                )
            binding = db.get(CodeArtsBinding, target_id)
            if binding:
                return json.dumps(
                    {
                        "ok": True,
                        "data": {
                            "kind": "cloud",
                            "id": binding.id,
                            "name": binding.name,
                            "repo_url": binding.repo_url,
                        },
                    },
                    ensure_ascii=False,
                )
            return json.dumps(
                {"ok": False, "error": "云端目标不存在"},
                ensure_ascii=False,
            )
        finally:
            db.close()


# ---------------------------------------------------------------------------
# Tier 1 — 算力控制面
# ---------------------------------------------------------------------------


@tool("execute_shell_readonly", args_schema=ShellCommandInput)
async def execute_shell_readonly_tool(
    user_id: int, command: str, target_kind: str = "local", target_id: str = ""
) -> str:
    """在算力目标上执行白名单内的只读 Shell 命令（如 nvidia-smi、ls、df 等）。

    仅允许安全的只读命令，任何不在白名单内的命令将被拒绝。
    本地目标需要 Executor 在线并通过 WebSocket 转发。
    """
    if not is_shell_command_allowed(command):
        return json.dumps(
            {
                "ok": False,
                "error": f"命令 '{command}' 不在白名单内，仅允许只读命令。如需执行敏感命令，请使用 propose_* 工具提交审批。",
            },
            ensure_ascii=False,
        )

    if target_kind == "local":
        # 本地执行需通过 Executor WebSocket
        # 当前为 stub：检查 Executor 是否在线
        db = _get_db()
        try:
            executor = db.execute(
                select(ExecutorRegistration).where(
                    ExecutorRegistration.user_id == user_id,
                    ExecutorRegistration.device_id == target_id,
                )
            ).scalar_one_or_none()
            if not executor:
                return json.dumps(
                    {
                        "ok": False,
                        "error": "本地 Executor 未注册，请先启动本地客户端。",
                    },
                    ensure_ascii=False,
                )
            is_online = False
            if executor.last_heartbeat_at:
                delta = datetime.now(timezone.utc) - executor.last_heartbeat_at
                is_online = delta.total_seconds() < 60
            if not is_online:
                return json.dumps(
                    {
                        "ok": False,
                        "error": "本地 Executor 离线，请检查客户端是否运行。",
                    },
                    ensure_ascii=False,
                )
            from app.agent.executor.dispatch import dispatch_to_local_executor

            result = await dispatch_to_local_executor(
                db,
                device_id=target_id,
                command_type="exec",
                payload={"command": command, "cwd": "."},
            )
            if result.get("ok"):
                return json.dumps(
                    {
                        "ok": True,
                        "data": {
                            "command_id": result["data"]["command_id"],
                            "command": command,
                            "target": target_id,
                            "status": "dispatched",
                        },
                    },
                    ensure_ascii=False,
                )
            return json.dumps(result, ensure_ascii=False)
        finally:
            db.close()
    else:
        # 云端：暂不支持直接 shell
        return json.dumps(
            {
                "ok": False,
                "error": "云端算力暂不支持直接 Shell 命令，请通过训练任务操作。",
            },
            ensure_ascii=False,
        )


@tool("read_remote_file", args_schema=ReadRemoteFileInput)
async def read_remote_file_tool(
    user_id: int,
    path: str,
    max_bytes: int = 65536,
    target_kind: str = "local",
    target_id: str = "",
) -> str:
    """读取算力目标上的文件片段（限制最大 64KB）。路径必须在工作空间白名单内。"""
    from app.agent.policy import is_path_allowed_for_read, is_path_sensitive

    if is_path_sensitive(path):
        return json.dumps(
            {
                "ok": False,
                "error": f"路径 '{path}' 包含敏感文件，读取需要审批。请使用 propose_write_file 提交提案。",
            },
            ensure_ascii=False,
        )

    if not is_path_allowed_for_read(path):
        return json.dumps(
            {
                "ok": False,
                "error": f"路径 '{path}' 不在允许读取的目录范围内。",
            },
            ensure_ascii=False,
        )

    if target_kind == "local" and target_id:
        db = _get_db()
        try:
            from app.agent.executor.dispatch import dispatch_to_local_executor

            result = await dispatch_to_local_executor(
                db,
                device_id=target_id,
                command_type="read_file",
                payload={"path": path, "max_bytes": max_bytes},
            )
            if result.get("ok"):
                return json.dumps(
                    {
                        "ok": True,
                        "data": {
                            "command_id": result["data"]["command_id"],
                            "path": path,
                            "status": "dispatched",
                        },
                    },
                    ensure_ascii=False,
                )
            return json.dumps(result, ensure_ascii=False)
        finally:
            db.close()
    else:
        return json.dumps(
            {"ok": False, "error": "云端暂不支持远程文件读取"},
            ensure_ascii=False,
        )


@tool("list_remote_directory", args_schema=ListRemoteDirInput)
async def list_remote_directory_tool(
    user_id: int,
    path: str = ".",
    target_kind: str = "local",
    target_id: str = "",
) -> str:
    """列出算力目标上指定目录的内容。仅限工作空间白名单目录。"""
    from app.agent.policy import is_path_allowed_for_read

    if not is_path_allowed_for_read(path):
        return json.dumps(
            {
                "ok": False,
                "error": f"路径 '{path}' 不在允许的目录范围内。",
            },
            ensure_ascii=False,
        )

    if target_kind == "local" and target_id:
        db = _get_db()
        try:
            from app.agent.executor.dispatch import dispatch_to_local_executor

            result = await dispatch_to_local_executor(
                db,
                device_id=target_id,
                command_type="list_dir",
                payload={"path": path},
            )
            if result.get("ok"):
                return json.dumps(
                    {
                        "ok": True,
                        "data": {
                            "command_id": result["data"]["command_id"],
                            "path": path,
                            "status": "dispatched",
                        },
                    },
                    ensure_ascii=False,
                )
            return json.dumps(result, ensure_ascii=False)
        finally:
            db.close()
    else:
        return json.dumps(
            {"ok": False, "error": "云端暂不支持远程目录列表"},
            ensure_ascii=False,
        )


# ---------------------------------------------------------------------------
# 所有算力工具列表
# ---------------------------------------------------------------------------

COMPUTE_TOOLS = [
    list_compute_targets_tool,
    get_compute_status_tool,
    execute_shell_readonly_tool,
    read_remote_file_tool,
    list_remote_directory_tool,
]
