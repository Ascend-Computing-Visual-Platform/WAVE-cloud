# WAVE Agent 与 Executor 协议

本文记录 `backend/app/agent/` 和本地 Executor 的**当前实现**与**目标协议**。该模块仍属实验性能力，不应与已经接入前端的 [Copilot](copilot.md) 或 Training Agent HTTP 上报混为一谈。

## 当前状态

| 能力 | 状态 | 代码/边界 |
|---|---|---|
| `/api/agent/status` | 已实现 | 返回工具分级统计，无需登录 |
| `/api/agent/sessions`、`proposals` | 部分实现 | ORM、查询、批准/拒绝接口存在 |
| `/api/agent/chat` | 未闭环 | `runner.py` 读取 `Settings.llm_api_key`，但当前 `Settings` 未定义该字段；认证后的对话路径需先修复配置契约 |
| 规则只读路由 | 代码存在 | 可按关键词选择平台只读工具，但受上述配置错误阻断 |
| LangGraph | 框架存在 | `agent_node` 尚未注入实际 LLM 调用，不能视为完整智能体 |
| Executor 服务端 | 部分实现 | 注册、心跳、命令分发、结果广播已写入 Socket.IO 服务端 |
| Executor 客户端 | 未交付 | 仓库没有可安装/运行的独立客户端；旧文档中的 Python 代码只是示意骨架 |
| Executor 鉴权 | 未闭环 | Socket 连接当前只验证用户 JWT；`executor_token` 校验函数未接入 `connect` |

## 与另外两套机制的区别

| 机制 | API | 用途 |
|---|---|---|
| Copilot | `/api/copilot` | 已接前端的会话、工具和审批控制面 |
| WAVE Agent | `/api/agent` | 实验性平台工具与 Executor 调度框架 |
| Training Agent | `/api/jobs/agent/claim`、`/metrics`、`/logs`、`/finish` | 训练进程领取任务并回传状态 |

## 当前 Socket.IO 认证

`app/realtime.py` 的 `connect` 只接受应用 JWT：

```python
sio.connect(
    WAVE_API_URL,
    auth={"token": user_jwt},
)
```

连接成功后，服务端把 Socket 加入 `user:{user_id}` 房间。Executor 再发送 `executor_register`，服务端创建或更新 `ExecutorRegistration`，并加入 `executor:{device_id}` 房间。

> `EXECUTOR_TOKEN` / `EXECUTOR_TOKEN_SECRET` 目前不是有效配置契约。正式上线前必须把设备凭据签发、轮换、吊销和 Socket 握手校验接入服务端。

## 已注册事件

### Executor -> 服务端

| 事件 | 载荷 | 当前行为 |
|---|---|---|
| `executor_register` | `{ device_id, device_name, capabilities }` | 注册设备并加入设备房间 |
| `executor_heartbeat` | `{ device_id, capabilities }` | 更新在线时间和设备能力 |
| `executor_command_result` | `{ command_id, success, stdout, stderr, exit_code, data }` | 广播为 `agent:command_result` |

### 服务端 -> Executor

| 事件 | 载荷 | 当前行为 |
|---|---|---|
| `executor.register_ack` | `{ ok, registration_id?, device_id?, error? }` | 注册结果 |
| `command.exec` | `{ command_id, command_type, payload, requires_approval, timeout_seconds }` | 向 `executor:{device_id}` 房间下发命令 |

服务端 60 秒未收到心跳时，命令分发会把设备视为离线；当前没有后台任务主动把数据库状态改为 `offline`。

## 目标命令类型

| 类型 | 用途 | 当前客户端实现 |
|---|---|---|
| `status` | 查询 GPU/CPU/磁盘和运行环境 | 仅文档骨架 |
| `exec` | 执行白名单命令或已审批训练命令 | 仅文档骨架 |
| `read_file` | 读取工作区文件 | 未实现 |
| `write_file` | 写入已审批文件 | 未实现 |
| `patch_code` | 应用已审批补丁 | 未实现 |

示例命令信封：

```json
{
  "command_id": "uuid",
  "command_type": "exec",
  "payload": {
    "command": "nvidia-smi",
    "cwd": "."
  },
  "requires_approval": false,
  "timeout_seconds": 60
}
```

示例结果：

```json
{
  "command_id": "uuid",
  "success": true,
  "stdout": "...",
  "stderr": "",
  "exit_code": 0,
  "data": {}
}
```

## 审批与安全边界

服务端已经定义 Tier 0/1/2 工具分级和 `AgentActionProposal`。写文件、改代码、启动训练等提案获批后，`dispatch_approved_proposal` 可以生成 Executor 命令。

仍需补齐：

1. 独立 Executor 客户端及安装/升级机制。
2. 设备级 token 或证书认证，禁止仅凭用户 JWT 冒充 Executor。
3. 客户端工作区路径解析与防穿越。
4. Shell 参数化执行；避免把未校验字符串交给 `shell=True`。
5. `read_file`、`write_file`、`patch_code` 的真实实现与审计日志。
6. 命令结果持久化、超时、取消、重试和断线恢复。
7. 针对注册、越权设备 ID、心跳、命令分发和审批执行的集成测试。

在这些项目完成前，本协议只能作为服务端开发契约，不能作为已通过安全验收的远程执行方案。
