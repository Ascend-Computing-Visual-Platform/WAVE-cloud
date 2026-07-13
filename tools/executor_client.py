#!/usr/bin/env python3
"""WAVE Executor 客户端 — 运行在用户本地机器上的 Agent 执行器。

通过 Socket.IO 连接到 WAVE 服务端，注册为 Executor，
接收 command.exec / command.read_file / command.list_dir / command.write_file /
command.patch_code 事件，在本地执行后回传结果。

用法:
    python executor_client.py \
        --wave-api-url http://localhost:8000 \
        --jwt YOUR_JWT_TOKEN \
        --device-name "My RTX4090 Workstation"
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import signal
import subprocess
import sys
import time
import traceback
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import socketio


async def get_gpu_info() -> dict[str, Any]:
    """探测 GPU 信息。"""
    try:
        proc = await asyncio.create_subprocess_exec(
            "nvidia-smi",
            "--query-gpu=name,memory.total,memory.used,utilization.gpu",
            "--format=csv,noheader",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await proc.communicate()
        if proc.returncode != 0:
            return {"gpu_available": False, "error": stderr.decode().strip()}
        lines = stdout.decode().strip().split("\n")
        gpus = []
        for line in lines:
            if not line.strip():
                continue
            parts = [p.strip() for p in line.split(",")]
            if len(parts) >= 4:
                gpus.append(
                    {
                        "name": parts[0],
                        "memory_total": parts[1],
                        "memory_used": parts[2],
                        "utilization": parts[3],
                    }
                )
        return {"gpu_available": len(gpus) > 0, "gpus": gpus}
    except FileNotFoundError:
        return {"gpu_available": False, "note": "nvidia-smi not found"}


def get_system_info() -> dict[str, Any]:
    """收集系统基本信息。"""
    try:
        import platform

        uname = platform.uname()
    except Exception:
        uname = None
    return {
        "hostname": os.uname().nodename if hasattr(os, "uname") else "unknown",
        "platform": uname.system if uname else sys.platform,
        "python_version": sys.version.split()[0],
        "pid": os.getpid(),
    }


def get_capabilities() -> dict[str, Any]:
    """构建 Executor 能力描述。"""
    caps = {"system": get_system_info()}
    # GPU 信息异步获取，在注册时填充
    return caps


class ExecutorClient:
    """Socket.IO Executor 客户端。"""

    def __init__(
        self,
        wave_api_url: str,
        jwt: str,
        device_name: str = "Local Executor",
        device_id: str | None = None,
        workspace_root: str = ".",
        ping_interval: int = 15,
    ):
        self.wave_api_url = wave_api_url.rstrip("/")
        self.jwt = jwt
        self.device_name = device_name
        self.device_id = device_id or f"executor-{uuid.uuid4().hex[:12]}"
        self.workspace_root = Path(workspace_root).resolve()
        self.ping_interval = ping_interval
        self.connected = False
        self.sio = socketio.AsyncClient(logger=False, engineio_logger=False)
        self._setup_handlers()

    def _setup_handlers(self) -> None:
        sio = self.sio

        @sio.event
        async def connect() -> None:
            print(f"[executor] Connected to {self.wave_api_url}")
            self.connected = True
            # 注册
            await self._register()

            # 启动心跳
            asyncio.create_task(self._heartbeat_loop())

        @sio.event
        async def disconnect() -> None:
            print("[executor] Disconnected")
            self.connected = False

        @sio.event
        async def connect_error(data: dict) -> None:
            print(f"[executor] Connection error: {data}")
            self.connected = False

        @sio.on("executor.register_ack")
        async def on_register_ack(data: dict) -> None:
            if data.get("ok"):
                print(
                    f"[executor] Registered: device={self.device_id} "
                    f"reg_id={data.get('registration_id')}"
                )
            else:
                print(f"[executor] Registration failed: {data.get('error')}")
                await self.sio.disconnect()

        @sio.on("command.exec")
        async def on_command(data: dict) -> None:
            await self._handle_command(data)

    async def _register(self) -> None:
        caps = get_capabilities()
        caps["gpu"] = await get_gpu_info()
        caps["workspace_root"] = str(self.workspace_root)

        await self.sio.emit(
            "executor_register",
            {
                "device_id": self.device_id,
                "device_name": self.device_name,
                "capabilities": caps,
            },
        )
        print(f"[executor] Sent registration: device={self.device_id}")

    async def _heartbeat_loop(self) -> None:
        while self.connected:
            await asyncio.sleep(self.ping_interval)
            if not self.connected:
                break
            try:
                caps = get_capabilities()
                caps["gpu"] = await get_gpu_info()
                await self.sio.emit(
                    "executor_heartbeat",
                    {
                        "device_id": self.device_id,
                        "capabilities": caps,
                    },
                )
            except Exception as e:
                print(f"[executor] Heartbeat error: {e}")

    async def _handle_command(self, data: dict) -> None:
        command_id = data.get("command_id", "unknown")
        command_type = data.get("command_type", "exec")
        payload = data.get("payload", {})
        timeout = data.get("timeout_seconds", 60)

        print(
            f"[executor] Received command: id={command_id} type={command_type}"
        )

        result: dict[str, Any] = {
            "command_id": command_id,
            "success": False,
            "stdout": "",
            "stderr": "",
            "exit_code": None,
            "data": {},
        }

        try:
            if command_type == "exec":
                result = await self._exec_shell(payload, timeout)
            elif command_type in ("read_file", "write_file", "patch_code", "list_dir"):
                result = await self._exec_file_op(command_type, payload, timeout)
            elif command_type == "status":
                caps = get_capabilities()
                caps["gpu"] = await get_gpu_info()
                result = {
                    "command_id": command_id,
                    "success": True,
                    "stdout": "",
                    "stderr": "",
                    "exit_code": 0,
                    "data": caps,
                }
            else:
                result["stderr"] = f"Unknown command type: {command_type}"
        except asyncio.TimeoutError:
            result["stderr"] = f"Command timed out after {timeout}s"
            result["exit_code"] = -1
        except Exception as e:
            result["stderr"] = f"Command error: {e}\n{traceback.format_exc()}"
            result["exit_code"] = -1

        await self.sio.emit("executor_command_result", result)
        print(
            f"[executor] Sent result: id={command_id} "
            f"success={result['success']}"
        )

    async def _exec_shell(
        self, payload: dict, timeout: int
    ) -> dict[str, Any]:
        command = payload.get("command", "")
        cwd = payload.get("cwd", ".")

        work_dir = (self.workspace_root / cwd).resolve()
        # 安全检查：工作目录必须在 workspace_root 内
        try:
            work_dir.relative_to(self.workspace_root)
        except ValueError:
            return {
                "command_id": "unknown",
                "success": False,
                "stdout": "",
                "stderr": f"Path traversal blocked: {cwd}",
                "exit_code": -1,
                "data": {},
            }

        try:
            proc = await asyncio.create_subprocess_shell(
                command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(work_dir),
            )
            stdout, stderr = await asyncio.wait_for(
                proc.communicate(), timeout=timeout
            )
            return {
                "command_id": "unknown",
                "success": proc.returncode == 0,
                "stdout": stdout.decode("utf-8", errors="replace")[-65536:],
                "stderr": stderr.decode("utf-8", errors="replace")[-16384:],
                "exit_code": proc.returncode,
                "data": {},
            }
        except FileNotFoundError:
            return {
                "command_id": "unknown",
                "success": False,
                "stdout": "",
                "stderr": f"Command not found: {command.split()[0]}",
                "exit_code": -1,
                "data": {},
            }

    async def _exec_file_op(
        self, command_type: str, payload: dict, timeout: int
    ) -> dict[str, Any]:
        path = payload.get("path", "")
        if not path:
            return {
                "command_id": "unknown",
                "success": False,
                "stdout": "",
                "stderr": "No path specified",
                "exit_code": -1,
                "data": {},
            }

        full_path = (self.workspace_root / path).resolve()
        try:
            full_path.relative_to(self.workspace_root)
        except ValueError:
            return {
                "command_id": "unknown",
                "success": False,
                "stdout": "",
                "stderr": f"Path traversal blocked: {path}",
                "exit_code": -1,
                "data": {},
            }

        if command_type == "read_file":
            max_bytes = payload.get("max_bytes", 65536)
            try:
                content = full_path.read_text(encoding="utf-8")[:max_bytes]
                return {
                    "command_id": "unknown",
                    "success": True,
                    "stdout": content,
                    "stderr": "",
                    "exit_code": 0,
                    "data": {
                        "path": str(full_path),
                        "bytes_read": len(content.encode("utf-8")),
                    },
                }
            except FileNotFoundError:
                return {
                    "command_id": "unknown",
                    "success": False,
                    "stdout": "",
                    "stderr": f"File not found: {path}",
                    "exit_code": -1,
                    "data": {},
                }
            except Exception as e:
                return {
                    "command_id": "unknown",
                    "success": False,
                    "stdout": "",
                    "stderr": f"Read error: {e}",
                    "exit_code": -1,
                    "data": {},
                }

        elif command_type == "write_file":
            content = payload.get("content", "")
            try:
                full_path.parent.mkdir(parents=True, exist_ok=True)
                full_path.write_text(content, encoding="utf-8")
                return {
                    "command_id": "unknown",
                    "success": True,
                    "stdout": f"Written {len(content)} bytes to {path}",
                    "stderr": "",
                    "exit_code": 0,
                    "data": {
                        "path": str(full_path),
                        "bytes_written": len(content.encode("utf-8")),
                    },
                }
            except Exception as e:
                return {
                    "command_id": "unknown",
                    "success": False,
                    "stdout": "",
                    "stderr": f"Write error: {e}",
                    "exit_code": -1,
                    "data": {},
                }

        elif command_type == "patch_code":
            unified_diff = payload.get("unified_diff", "")
            backup_path = full_path.with_suffix(full_path.suffix + ".wave.bak")
            try:
                # 保存备份
                if full_path.exists():
                    full_path.rename(backup_path)
                # 写入 unsupported diff（简化：直接用 patch 命令）
                proc = await asyncio.create_subprocess_shell(
                    f"patch -p1 < /dev/stdin",
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    cwd=str(self.workspace_root),
                )
                stdout, stderr = await asyncio.wait_for(
                    proc.communicate(input=unified_diff.encode()),
                    timeout=timeout,
                )
                if proc.returncode != 0:
                    # 恢复备份
                    if backup_path.exists():
                        backup_path.rename(full_path)
                    return {
                        "command_id": "unknown",
                        "success": False,
                        "stdout": stdout.decode("utf-8", errors="replace"),
                        "stderr": stderr.decode("utf-8", errors="replace"),
                        "exit_code": proc.returncode,
                        "data": {},
                    }
                # patch 成功，删除备份
                if backup_path.exists():
                    backup_path.unlink()
                return {
                    "command_id": "unknown",
                    "success": True,
                    "stdout": f"Applied patch to {path}",
                    "stderr": "",
                    "exit_code": 0,
                    "data": {"path": str(full_path)},
                }
            except Exception as e:
                if backup_path.exists():
                    backup_path.rename(full_path)
                return {
                    "command_id": "unknown",
                    "success": False,
                    "stdout": "",
                    "stderr": f"Patch error: {e}",
                    "exit_code": -1,
                    "data": {},
                }

        elif command_type == "list_dir":
            try:
                if not full_path.exists():
                    return {
                        "command_id": "unknown",
                        "success": False,
                        "stdout": "",
                        "stderr": f"Directory not found: {path}",
                        "exit_code": -1,
                        "data": {},
                    }
                entries = []
                for entry in sorted(full_path.iterdir()):
                    try:
                        stat = entry.stat()
                        entries.append(
                            {
                                "name": entry.name,
                                "is_dir": entry.is_dir(),
                                "size": stat.st_size if entry.is_file() else 0,
                                "mtime": datetime.fromtimestamp(
                                    stat.st_mtime, tz=timezone.utc
                                ).isoformat(),
                            }
                        )
                    except OSError:
                        entries.append(
                            {"name": entry.name, "is_dir": entry.is_dir(), "error": True}
                        )
                return {
                    "command_id": "unknown",
                    "success": True,
                    "stdout": json.dumps(entries, ensure_ascii=False, indent=2),
                    "stderr": "",
                    "exit_code": 0,
                    "data": {"path": str(full_path), "entries": entries},
                }
            except Exception as e:
                return {
                    "command_id": "unknown",
                    "success": False,
                    "stdout": "",
                    "stderr": f"List error: {e}",
                    "exit_code": -1,
                    "data": {},
                }

        return {
            "command_id": "unknown",
            "success": False,
            "stdout": "",
            "stderr": f"Unknown file operation: {command_type}",
            "exit_code": -1,
            "data": {},
        }

    async def connect(self) -> None:
        print(f"[executor] Connecting to {self.wave_api_url} ...")
        print(f"[executor] Device: {self.device_name} ({self.device_id})")
        print(f"[executor] Workspace: {self.workspace_root}")

        await self.sio.connect(
            self.wave_api_url,
            auth={"token": self.jwt},
            wait_timeout=10,
        )

    async def disconnect(self) -> None:
        if self.connected:
            await self.sio.disconnect()

    async def wait(self) -> None:
        """等待直到断开连接。"""
        await self.sio.wait()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="WAVE Executor Client",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument(
        "--wave-api-url",
        default=os.environ.get("WAVE_API_URL", "http://localhost:8000"),
        help="WAVE 服务端地址 (default: $WAVE_API_URL or http://localhost:8000)",
    )
    parser.add_argument(
        "--jwt",
        default=os.environ.get("WAVE_JWT", ""),
        help="用户 JWT token (default: $WAVE_JWT)",
    )
    parser.add_argument(
        "--device-name",
        default=os.environ.get("WAVE_DEVICE_NAME", "Local Executor"),
        help="设备名称",
    )
    parser.add_argument(
        "--device-id",
        default=os.environ.get("WAVE_DEVICE_ID"),
        help="设备 ID (不提供则自动生成)",
    )
    parser.add_argument(
        "--workspace",
        default=os.environ.get("WAVE_WORKSPACE", "."),
        help="工作区根目录 (default: $WAVE_WORKSPACE or .)",
    )
    parser.add_argument(
        "--ping-interval",
        type=int,
        default=15,
        help="心跳间隔 (秒, default: 15)",
    )
    args = parser.parse_args()

    if not args.jwt:
        print("ERROR: JWT token required. Use --jwt or set WAVE_JWT env var.")
        sys.exit(1)

    client = ExecutorClient(
        wave_api_url=args.wave_api_url,
        jwt=args.jwt,
        device_name=args.device_name,
        device_id=args.device_id,
        workspace_root=args.workspace,
        ping_interval=args.ping_interval,
    )

    loop = asyncio.new_event_loop()

    def shutdown() -> None:
        print("\n[executor] Shutting down...")
        loop.create_task(client.disconnect())

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, shutdown)
        except NotImplementedError:
            pass  # Windows 不支持 add_signal_handler

    try:
        loop.run_until_complete(client.connect())
        loop.run_until_complete(client.wait())
    except KeyboardInterrupt:
        pass
    except Exception as e:
        print(f"[executor] Fatal error: {e}")
        sys.exit(1)
    finally:
        loop.run_until_complete(client.disconnect())
        loop.close()


if __name__ == "__main__":
    main()
