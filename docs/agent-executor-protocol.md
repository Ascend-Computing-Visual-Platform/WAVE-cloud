# Agent Executor 协议规范

本地客户端（Executor）与 WAVE-cloud 服务器之间的通信协议。

## 概述

本地 Executor 是运行在用户机器上的独立进程，负责：
- 接收并执行来自云端 Agent 的命令（Shell、文件读写、训练启动等）
- 上报设备状态（GPU/CPU/磁盘）
- 执行已审批的操作提案

## 认证

Executor 使用 **Executor Token** 认证（区别于用户 JWT 和 `JOB_AGENT_SECRET`）。

| 环境变量 | 说明 |
|----------|------|
| `WAVE_API_URL` | WAVE-cloud 服务器地址（如 `http://127.0.0.1:5000`） |
| `EXECUTOR_TOKEN` | Executor 认证令牌（由服务器签发或预配置） |
| `WORKSPACE_ROOT` | 沙箱工作空间根目录（命令执行的默认 cwd） |

## 连接方式

通过 Socket.IO 连接到 `WAVE_API_URL`，连接时携带认证信息：

```python
import socketio

sio = socketio.Client()

sio.connect(
    WAVE_API_URL,
    auth={"token": user_jwt, "executor_token": EXECUTOR_TOKEN},
)
```

## Socket.IO 事件

### Executor → 服务器

| 事件 | 载荷 | 说明 |
|------|------|------|
| `executor_register` | `{ device_id, device_name, capabilities }` | 注册设备 |
| `executor_heartbeat` | `{ device_id, capabilities }` | 心跳（每 30s） |
| `executor_command_result` | `{ command_id, success, stdout, stderr, exit_code, data }` | 命令执行结果 |

### 服务器 → Executor

| 事件 | 载荷 | 说明 |
|------|------|------|
| `executor.register_ack` | `{ ok, registration_id?, error? }` | 注册确认 |
| `command.exec` | `{ command_id, command_type, payload, requires_approval, timeout_seconds }` | 执行命令 |

## 命令类型

### `exec` — 执行 Shell 命令

```json
{
  "command_id": "uuid",
  "command_type": "exec",
  "payload": {
    "command": "nvidia-smi",
    "cwd": ".",
    "env": {}
  },
  "requires_approval": false,
  "timeout_seconds": 60
}
```

**响应：**

```json
{
  "command_id": "uuid",
  "success": true,
  "stdout": "Wed May 20 16:00:00 2026\n+-----------------------------+...",
  "stderr": "",
  "exit_code": 0
}
```

### `read_file` — 读取文件

```json
{
  "command_id": "uuid",
  "command_type": "read_file",
  "payload": {
    "path": "src/train.py",
    "max_bytes": 65536
  }
}
```

**响应：**

```json
{
  "command_id": "uuid",
  "success": true,
  "data": {
    "content": "import torch\n...",
    "size_bytes": 1234,
    "truncated": false
  }
}
```

### `write_file` — 写入文件（已审批）

```json
{
  "command_id": "uuid",
  "command_type": "write_file",
  "payload": {
    "path": "configs/train.yaml",
    "content": "batch_size: 32\n..."
  },
  "requires_approval": false
}
```

### `patch_code` — 应用 diff（已审批）

```json
{
  "command_id": "uuid",
  "command_type": "patch_code",
  "payload": {
    "path": "src/train.py",
    "unified_diff": "--- a/src/train.py\n+++ b/src/train.py\n..."
  },
  "requires_approval": false
}
```

### `status` — 查询设备状态

```json
{
  "command_id": "uuid",
  "command_type": "status",
  "payload": {}
}
```

**响应：**

```json
{
  "command_id": "uuid",
  "success": true,
  "data": {
    "hostname": "my-workstation",
    "os": "Linux 5.15.0",
    "gpus": [
      { "name": "NVIDIA GeForce RTX 4090", "memory_total": 24564, "memory_used": 1024, "utilization": 15 }
    ],
    "cpu_count": 16,
    "memory_total_gb": 64,
    "memory_used_gb": 12,
    "disk_total_gb": 1000,
    "disk_used_gb": 256,
    "workspace_root": "/home/user/wave-workspace",
    "python_version": "3.12.0"
  }
}
```

## Capabilities 格式

注册时上报的 `capabilities` 字段：

```json
{
  "hostname": "my-workstation",
  "os": "Linux 5.15.0",
  "gpus": [
    { "name": "NVIDIA GeForce RTX 4090", "memory_mb": 24564 }
  ],
  "cpu_count": 16,
  "memory_gb": 64,
  "python_versions": ["3.12.0"],
  "docker_available": true,
  "conda_available": false
}
```

## 安全约束

1. **白名单命令**：Tier 1 的 `execute_shell_readonly` 仅允许安全的只读命令（`nvidia-smi`、`ls`、`df` 等）。
2. **敏感命令需审批**：任何文件写入、代码修改、训练启动等操作，必须经过用户在 Web 端审批后才下发。
3. **路径限制**：文件操作限制在 `WORKSPACE_ROOT` 内，禁止路径穿越。
4. **超时**：命令执行超时后自动终止（默认 60s，可按命令指定）。

## 心跳与重连

- Executor 每 **30 秒** 发送一次 `executor_heartbeat`。
- 服务器 **60 秒** 未收到心跳则标记为 offline。
- Socket.IO 自动重连（指数退避）。

## 错误处理

命令执行失败时：

```json
{
  "command_id": "uuid",
  "success": false,
  "stdout": "",
  "stderr": "Permission denied: /root/secret.txt",
  "exit_code": 1
}
```

## Python Executor 骨架

```python
"""WAVE-cloud 本地 Executor 骨架。"""

import os
import platform
import subprocess
import uuid

import socketio

WAVE_API_URL = os.environ.get("WAVE_API_URL", "http://127.0.0.1:5000")
EXECUTOR_TOKEN = os.environ.get("EXECUTOR_TOKEN", "")
WORKSPACE_ROOT = os.environ.get("WORKSPACE_ROOT", os.path.expanduser("~"))
DEVICE_ID = os.environ.get("DEVICE_ID", str(uuid.getnode()))
DEVICE_NAME = os.environ.get("DEVICE_NAME", platform.node())

sio = socketio.Client(reconnection=True, reconnection_delay_max=30)


def get_capabilities() -> dict:
    """收集设备能力信息。"""
    caps = {
        "hostname": platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "cpu_count": os.cpu_count() or 1,
    }
    try:
        result = subprocess.run(
            ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
            capture_output=True, text=True, timeout=5,
        )
        if result.returncode == 0:
            caps["gpus"] = []
            for line in result.stdout.strip().split("\n"):
                parts = line.split(", ")
                if len(parts) == 2:
                    caps["gpus"].append({"name": parts[0], "memory": parts[1]})
    except (FileNotFoundError, subprocess.TimeoutExpired):
        caps["gpus"] = []
    return caps


@sio.event
def connect():
    print(f"[Executor] 已连接到 {WAVE_API_URL}")
    sio.emit("executor_register", {
        "device_id": DEVICE_ID,
        "device_name": DEVICE_NAME,
        "capabilities": get_capabilities(),
    })


@sio.event
def disconnect():
    print("[Executor] 已断开连接")


@sio.on("executor.register_ack")
def on_register_ack(data):
    if data.get("ok"):
        print(f"[Executor] 注册成功: {data.get('registration_id')}")
    else:
        print(f"[Executor] 注册失败: {data.get('error')}")


@sio.on("command.exec")
def on_command_exec(data):
    command_id = data.get("command_id", "")
    command_type = data.get("command_type", "")
    payload = data.get("payload", {})
    timeout = data.get("timeout_seconds", 60)

    print(f"[Executor] 收到命令: {command_type} (id={command_id[:8]})")

    if command_type == "exec":
        cmd = payload.get("command", "")
        cwd = payload.get("cwd", WORKSPACE_ROOT)
        try:
            result = subprocess.run(
                cmd, shell=True, capture_output=True, text=True,
                timeout=timeout, cwd=cwd,
            )
            sio.emit("executor_command_result", {
                "command_id": command_id,
                "success": result.returncode == 0,
                "stdout": result.stdout,
                "stderr": result.stderr,
                "exit_code": result.returncode,
            })
        except subprocess.TimeoutExpired:
            sio.emit("executor_command_result", {
                "command_id": command_id,
                "success": False,
                "stderr": f"命令超时 ({timeout}s)",
                "exit_code": -1,
            })
    elif command_type == "status":
        sio.emit("executor_command_result", {
            "command_id": command_id,
            "success": True,
            "data": get_capabilities(),
        })
    else:
        sio.emit("executor_command_result", {
            "command_id": command_id,
            "success": False,
            "stderr": f"不支持的命令类型: {command_type}",
        })


def main():
    print(f"[Executor] 连接到 {WAVE_API_URL}...")
    print(f"[Executor] 设备: {DEVICE_NAME} (ID: {DEVICE_ID})")
    sio.connect(
        WAVE_API_URL,
        auth={"executor_token": EXECUTOR_TOKEN},
    )
    sio.wait()


if __name__ == "__main__":
    main()
```
