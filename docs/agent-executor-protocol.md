# WAVE Agent 与 Executor 协议

本文记录 `backend/app/agent/` 和本地 Executor 的当前实现、目标协议与安全边界。该模块仍属实验性能力，不应与已接前端的 [Copilot](copilot.md) 或 Training Agent HTTP 上报混为一谈。

项目级状态见 [project-progress.md](project-progress.md)。

## 三套机制的区别

| 机制 | API / 路径 | 当前用途 |
|---|---|---|
| Copilot | `/api/copilot`、`backend/app/copilot/` | 已接前端的对话、LangGraph、工具和审批控制面 |
| WAVE Agent | `/api/agent`、`backend/app/agent/` | 实验性平台工具、审批提案和 Executor 调度框架 |
| Training Agent | `/api/jobs/agent/claim`、metrics/logs/finish | 训练进程领取任务并回传状态 |

Copilot 和 WAVE Agent 是两套独立实现；Training Agent 是训练边车协议，不负责自然语言编排。

## 当前状态

| 能力 | 状态 | 代码与边界 |
|---|---|---|
| `/api/agent/status` | 已实现 | 返回工具分级统计，无需登录 |
| `/api/agent/sessions` | 部分实现 | 会话创建、列表和详情存在；未形成完整消息持久化 |
| `/api/agent/proposals` | 部分实现 | 查询、批准、拒绝和执行结果字段存在 |
| `/api/agent/chat` | 未闭环 | `runner.py` 读取未定义的 `Settings.llm_api_key`；认证后的请求会进入异常兜底 |
| 规则只读路由 | 代码存在 | 可按关键词调用平台只读工具，但受上述配置错误阻断 |
| LangGraph | 框架存在 | 图节点尚未注入可用 LLM 调用，不能视为完整智能体 |
| Executor 服务端 | 部分实现 | 注册、心跳、分发和结果广播已接 Socket.IO |
| Executor 客户端 | 未交付 | 仓库没有可安装、升级和运行的独立客户端 |
| Executor 鉴权 | 未闭环 | Socket 只验证用户 JWT；注册时写入空 `executor_token`，没有设备凭据或稳定归属校验 |
| 命令结果生命周期 | 未闭环 | 只广播结果，不持久化等待状态、超时、重试或取消 |

## REST 控制面

### Agent 对话

`POST /api/agent/chat`：

```json
{
  "message": "列出数据集",
  "session_id": null,
  "compute_target_kind": "local",
  "compute_target_id": "device-id"
}
```

当前 `backend/app/agent/runner.py` 会先访问 `Settings.llm_api_key`，但 `backend/app/config.py` 没有该字段。因此该入口不能作为可用交付能力。正式修复时应统一复用 Copilot 的 LLM Provider 契约，或显式定义独立配置，不能继续使用未声明字段。

### 审批提案

主要接口：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/agent/proposals` | 查询当前用户提案，可按状态过滤 |
| GET | `/api/agent/proposals/{id}` | 查询 payload 和执行结果 |
| POST | `/api/agent/proposals/{id}/approve` | 批准后调用 `dispatch_approved_proposal` |
| POST | `/api/agent/proposals/{id}/reject` | 拒绝提案并记录原因 |

批准接口会把状态依次更新为 `approved`，再根据分发结果写为 `executed` 或 `failed`。当前没有事务级命令回执等待；“已分发”不代表客户端已经执行成功。

## 当前 Socket.IO 认证

`backend/app/realtime.py` 的 `connect` 只验证应用 JWT：

```python
sio.connect(
    WAVE_API_URL,
    auth={"token": user_jwt},
)
```

连接成功后，服务端保存 `user_id` 并加入 `user:{user_id}` 房间。Executor 再发送 `executor_register`，服务端加入 `executor:{device_id}` 房间。

### 当前高风险问题

`backend/app/agent/executor/router.py` 的注册逻辑按全局唯一 `device_id` 查询记录：

- 新设备写入 `executor_token=""`。
- 已存在设备会直接把 `user_id` 改为当前 Socket 用户。
- 注册请求不校验设备 token、证书、签名或原所有者。
- Socket 握手只证明用户已登录，不证明该用户控制相应设备。

因此，仅知道某个 `device_id` 的已登录用户可能重新绑定设备归属。当前实现不能用于生产环境，也不能视为完成了多租户隔离。

`EXECUTOR_TOKEN` / `EXECUTOR_TOKEN_SECRET` 目前不是有效配置契约。上线前必须实现设备凭据签发、轮换、吊销、设备归属校验和 Socket 握手认证。

## Socket.IO 事件

### Executor → 服务端

| 事件 | 载荷 | 当前行为 |
|---|---|---|
| `executor_register` | `{ device_id, device_name, capabilities }` | 创建或更新注册记录，加入设备房间 |
| `executor_heartbeat` | `{ device_id, capabilities }` | 更新 `last_heartbeat_at`、状态和能力 |
| `executor_command_result` | `{ command_id, success, stdout, stderr, exit_code, data }` | 广播为 `agent:command_result` |

### 服务端 → Executor

| 事件 | 载荷 | 当前行为 |
|---|---|---|
| `executor.register_ack` | `{ ok, registration_id?, device_id?, error? }` | 返回注册结果 |
| `command.exec` | `{ command_id, command_type, payload, requires_approval, timeout_seconds, timestamp }` | 向 `executor:{device_id}` 房间下发命令 |

分发前会检查最近心跳；超过 60 秒则返回“Executor 离线”。当前没有后台任务主动把数据库状态更新为 `offline`。

## 命令分发

`dispatch_approved_proposal()` 根据 `target_kind` 分流：

| 目标 | 当前行为 |
|---|---|
| `local` | 把提案转换为 `command.exec`，发送到设备房间 |
| `cloud` + `migrate_job_to_cloud` | 只修改 TrainingJob 为 `mode=cloud,status=queued` |
| `cloud` + `create_repo_binding` | 创建 CodeArts binding |

云端分支没有创建真实云实例或训练作业；相关真实 Provider 状态见 [cloud-compute-integration.md](cloud-compute-integration.md)。

### 目标命令类型

| 类型 | 目标用途 | 当前客户端实现 |
|---|---|---|
| `status` | 查询 GPU、CPU、磁盘和运行环境 | 未交付 |
| `exec` | 执行白名单命令或已审批训练命令 | 未交付 |
| `read_file` | 读取工作区文件 | 未实现 |
| `write_file` | 写入已审批文件 | 未实现 |
| `patch_code` | 应用已审批补丁 | 未实现 |

示例命令：

```json
{
  "command_id": "uuid",
  "command_type": "exec",
  "payload": {
    "command": "nvidia-smi",
    "cwd": "."
  },
  "requires_approval": false,
  "timeout_seconds": 60,
  "timestamp": "2026-07-10T00:00:00+00:00"
}
```

## 上线前必须补齐

1. 独立 Executor 客户端、安装包、升级和卸载机制。
2. 设备级 token 或证书，并在握手和注册时校验设备归属。
3. 禁止仅凭用户 JWT 和可猜测的 `device_id` 冒充或重新绑定设备。
4. 工作区根目录绑定、路径规范化和防路径穿越。
5. 参数化命令执行和严格白名单，禁止未经校验的 `shell=True`。
6. `read_file`、`write_file`、`patch_code` 的真实实现和审计日志。
7. 命令状态持久化、回执关联、超时、取消、重试和断线恢复。
8. 设备离线后台同步和重复连接处理。
9. 注册越权、跨用户设备 ID、心跳伪造、命令分发和审批执行集成测试。

在以上项目完成前，本协议只能作为服务端开发草案，不能作为已通过安全验收的远程执行方案。
