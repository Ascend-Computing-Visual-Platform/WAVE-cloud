#!/usr/bin/env python3
"""WAVE Executor 客户端 — 运行在 GPU/边缘设备上。

功能:
  1. 向 WAVE 服务端注册设备
  2. 心跳保活
  3. 接收并执行命令
  4. 上报结果

使用:
  python tools/wave_executor.py --server http://<host>:5000 --token <executor-auth-token>

环境变量:
  WAVE_EXECUTOR_SERVER: 服务端地址 (默认 http://127.0.0.1:5000)
  WAVE_EXECUTOR_TOKEN: 设备鉴权 token
  WAVE_EXECUTOR_NAME: 设备名称 (默认自动检测 hostname)
  WAVE_EXECUTOR_TAGS: 逗号分隔的设备标签 (如 gpu,linux,rtx4090)
  WAVE_EXECUTOR_CAPABILITIES: JSON 能力列表
"""

from __future__ import annotations

import json
import os
import platform
import signal
import socket
import subprocess
import sys
import time
from datetime import datetime, timezone
from typing import Any


# ---------------------------------------------------------------------------
# 配置
# ---------------------------------------------------------------------------

SERVER = os.environ.get("WAVE_EXECUTOR_SERVER", "http://127.0.0.1:5000").rstrip("/")
EXECUTOR_TOKEN = os.environ.get("WAVE_EXECUTOR_TOKEN", "")
EXECUTOR_NAME = os.environ.get(
    "WAVE_EXECUTOR_NAME",
    socket.gethostname().split(".")[0],
)
EXECUTOR_TAGS = [
    t.strip()
    for t in os.environ.get("WAVE_EXECUTOR_TAGS", "").split(",")
    if t.strip()
] or ["linux" if sys.platform != "win32" else "windows", "cpu"]

_HEARTBEAT_INTERVAL = int(os.environ.get("WAVE_EXECUTOR_HEARTBEAT", "15"))


# ---------------------------------------------------------------------------
# 能力检测
# ---------------------------------------------------------------------------


def detect_capabilities() -> list[str]:
    """自动检测设备能力（GPU、NPU、Docker 等）。"""
    caps: list[str] = ["python"]

    # Docker
    try:
        subprocess.run(["docker", "--version"], capture_output=True, timeout=5)
        caps.append("docker")
    except Exception:
        pass

    # GPU (NVIDIA)
    try:
        result = subprocess.run(
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if result.returncode == 0 and result.stdout.strip():
            caps.append("gpu:nvidia")
            gpu_name = result.stdout.strip().split("\n")[0]
            caps.append(f"gpu:{gpu_name.strip()}")
    except Exception:
        pass

    # Ascend NPU
    try:
        if os.path.exists("/usr/local/Ascend") or os.path.exists("/usr/local/HiAI"):
            caps.append("gpu:ascend")
    except Exception:
        pass

    # PyTorch
    try:
        import torch
        caps.append("pytorch")
        if torch.cuda.is_available():
            caps.append("cuda")
    except ImportError:
        pass

    # TensorFlow
    try:
        import tensorflow  # noqa: F401
        caps.append("tensorflow")
    except ImportError:
        pass

    # 额外能力
    extra = json.loads(os.environ.get("WAVE_EXECUTOR_CAPABILITIES", "[]"))
    caps.extend(extra)

    return caps


# ---------------------------------------------------------------------------
# HTTP helpers
# ---------------------------------------------------------------------------


def _api_post(path: str, body: dict | None = None, timeout: int = 15) -> dict | None:
    import urllib.request

    url = f"{SERVER}{path}"
    data = json.dumps(body).encode("utf-8") if body else None
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {EXECUTOR_TOKEN}",
        "X-Executor-Name": EXECUTOR_NAME,
    }
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read())
    except Exception as exc:
        print(f"[executor] API error {path}: {exc}", file=sys.stderr)
        return None


def _api_get(path: str, timeout: int = 10) -> dict | None:
    import urllib.request

    url = f"{SERVER}{path}"
    headers = {
        "Authorization": f"Bearer {EXECUTOR_TOKEN}",
        "X-Executor-Name": EXECUTOR_NAME,
    }
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read())
    except Exception:
        return None


# ---------------------------------------------------------------------------
# 命令执行
# ---------------------------------------------------------------------------


def execute_command(command: dict[str, Any]) -> dict[str, Any]:
    """执行服务端下发的单个命令。

    command 格式:
      {
        "id": "cmd-uuid",
        "type": "shell" | "python" | "docker",
        "payload": "echo hello" | "print(1+1)" | "docker run ...",
        "timeout_seconds": 300,
        "env": {"KEY": "value"},
        "work_dir": "/tmp"
      }
    """
    cmd_id = command.get("id", "unknown")
    cmd_type = command.get("type", "shell")
    payload = command.get("payload", "")
    timeout = command.get("timeout_seconds", 300)
    env = command.get("env", {})
    work_dir = command.get("work_dir") or os.getcwd()

    result: dict[str, Any] = {
        "command_id": cmd_id,
        "status": "completed",
        "exit_code": 0,
        "stdout": "",
        "stderr": "",
        "started_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        if cmd_type == "shell":
            proc = subprocess.run(
                payload,
                shell=True,
                capture_output=True,
                text=True,
                timeout=timeout,
                cwd=work_dir,
                env={**os.environ, **env},
            )
        elif cmd_type == "python":
            proc = subprocess.run(
                [sys.executable, "-c", payload],
                capture_output=True,
                text=True,
                timeout=timeout,
                cwd=work_dir,
                env={**os.environ, **env},
            )
        elif cmd_type == "docker":
            proc = subprocess.run(
                payload,
                shell=True,
                capture_output=True,
                text=True,
                timeout=timeout,
                cwd=work_dir,
                env={**os.environ, **env},
            )
        else:
            result["status"] = "failed"
            result["stderr"] = f"unsupported command type: {cmd_type}"
            return result

        result["exit_code"] = proc.returncode
        result["stdout"] = proc.stdout[:50000]
        result["stderr"] = proc.stderr[:50000]
        if proc.returncode != 0:
            result["status"] = "failed"

    except subprocess.TimeoutExpired:
        result["status"] = "timeout"
        result["stderr"] = f"command timed out after {timeout}s"
    except Exception as exc:
        result["status"] = "failed"
        result["stderr"] = str(exc)

    result["completed_at"] = datetime.now(timezone.utc).isoformat()
    return result


# ---------------------------------------------------------------------------
# 注册与心跳
# ---------------------------------------------------------------------------


def register_device() -> dict | None:
    """向服务端注册设备。"""
    caps = detect_capabilities()
    body = {
        "name": EXECUTOR_NAME,
        "hostname": socket.gethostname(),
        "platform": platform.platform(),
        "python_version": platform.python_version(),
        "capabilities": caps,
        "tags": EXECUTOR_TAGS,
    }
    resp = _api_post("/api/agent/executor/register", body)
    return resp


def send_heartbeat() -> bool:
    """发送心跳。"""
    resp = _api_post("/api/agent/executor/heartbeat")
    if resp and resp.get("ok"):
        return True
    return False


def poll_commands() -> list[dict]:
    """拉取待执行的命令。"""
    resp = _api_post("/api/agent/executor/poll")
    if resp and resp.get("ok"):
        data = resp.get("data", {})
        return data.get("commands", [])
    return []


def report_result(command_result: dict) -> bool:
    """上报命令执行结果。"""
    resp = _api_post("/api/agent/executor/result", command_result)
    return resp is not None and resp.get("ok", False)


# ---------------------------------------------------------------------------
# 主循环
# ---------------------------------------------------------------------------

_running = True


def _signal_handler(signum, frame):
    global _running
    print(f"\n[executor] received signal {signum}, shutting down...")
    _running = False


def main() -> int:
    global _running

    if not EXECUTOR_TOKEN:
        print("[executor] WAVE_EXECUTOR_TOKEN not set. Using unauthenticated mode.", file=sys.stderr)

    print(f"[executor] Name: {EXECUTOR_NAME}")
    print(f"[executor] Server: {SERVER}")

    caps = detect_capabilities()
    print(f"[executor] Capabilities: {caps}")

    # 注册设备
    print("[executor] Registering...")
    reg = register_device()
    if reg and reg.get("ok"):
        print(f"[executor] Registered as: {reg.get('data', {}).get('id', 'unknown')}")
    else:
        print("[executor] Registration may have failed — continuing in poll-only mode")

    signal.signal(signal.SIGINT, _signal_handler)
    signal.signal(signal.SIGTERM, _signal_handler)

    print(f"[executor] Heartbeat interval: {_HEARTBEAT_INTERVAL}s")
    print("[executor] Listening for commands...")

    last_heartbeat = 0
    while _running:
        now = time.time()

        # 心跳
        if now - last_heartbeat >= _HEARTBEAT_INTERVAL:
            ok = send_heartbeat()
            if ok:
                print(f"[executor] Heartbeat OK at {datetime.now().strftime('%H:%M:%S')}")
            else:
                print("[executor] Heartbeat failed", file=sys.stderr)
            last_heartbeat = now

        # 拉取命令
        try:
            commands = poll_commands()
            for cmd in commands:
                print(f"[executor] Executing command: {cmd.get('id', '?')} ({cmd.get('type', '?')})")
                result = execute_command(cmd)
                ok = report_result(result)
                if ok:
                    print(f"[executor] Result reported: {cmd.get('id', '?')} → {result.get('status')}")
                else:
                    print(f"[executor] Failed to report result for {cmd.get('id', '?')}", file=sys.stderr)
        except Exception as exc:
            print(f"[executor] Poll error: {exc}", file=sys.stderr)

        time.sleep(1)

    print("[executor] Stopped.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
