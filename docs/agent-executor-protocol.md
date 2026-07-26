# WAVE Agent 与 Executor 协议

本文记录 `backend/app/agent/`、Executor REST API 和 `tools/wave_executor.py` 的当前实现与安全边界。该模块是实验性 POC，不应与 [Copilot](copilot.md) 或 Training Agent 混为一谈。

## 三套机制

| 机制 | 路径 | 当前用途 |
|---|---|---|
| Copilot | `/api/copilot`, `backend/app/copilot/` | 已接前端的对话、规划、工具和审批控制面 |
| WAVE Agent | `/api/agent`, `backend/app/agent/` | 实验性会话、提案和本地执行编排 |
| Training Agent | `/api/jobs/agent/*`, `tasks/training_agent_worker.py` | 认领训练任务并拉起 `tools/wave_train.py` |

Training Agent 是训练 worker，不接收自然语言；Executor 是可运行通用命令的高风险组件。

## 当前事实

| 能力 | 状态 | 实现边界 |
|---|---|---|
| Agent session / message | 部分实现 | 会话与消息已持久化；前端实验页未在 `App.tsx` 挂载 |
| Agent LLM | 部分实现 | 使用 `AGENT_LLM_API_KEY`，无值时回退 `OPENAI_API_KEY`；仍需单独验收 Provider/模型行为 |
| Agent proposal | 部分实现 | 提案、批准/拒绝和执行结果字段已持久化 |
| 平台工具 | 部分实现 | COCO 导出和线性 DSL→PyTorch 已接真实实现；其余工具需逐项看边界 |
| Executor REST API | 部分实现 | register、heartbeat、poll、result、devices、gpu-info、health 已挂载 |
| Executor 客户端 | POC | `tools/wave_executor.py` 可注册、心跳、轮询和执行 shell/python/docker |
| 设备归属 | 部分实现 | 注册与设备列表按当前用户隔离；设备专用 token 仍为空 |
| 命令下发 | 未闭环 | REST `poll` 固定返回空列表，注释称命令走 Socket.IO；HTTP 客户端因此收不到命令 |
| 结果持久化 | 部分实现 | 可把结果写入关联 proposal；缺统一命令队列、超时、取消、重试和幂等 |
| 安全隔离 | 未闭环 | 客户端使用 `shell=True` 运行任意命令，没有白名单、签名、sandbox 或资源限制 |

## REST 路径

Executor router 同时挂载到：

```text
/api/agent/executor/*
/api/v1/agent/executor/*
```

推荐新客户端使用 `/api/v1`。主要端点：

| 方法 | 路径后缀 | 当前行为 |
|---|---|---|
| POST | `/register` | 用当前用户 JWT 注册/更新设备；设备 ID 在用户范围内匹配 |
| POST | `/heartbeat` | 依赖用户 JWT 和 `X-Executor-Name` 更新心跳/GPU 信息 |
| POST | `/poll` | 当前始终返回空 `commands` |
| POST | `/result` | 按 `command_id` 把输出写入 Agent proposal |
| GET | `/devices` | 列出当前用户设备 |
| GET | `/gpu-info` | 聚合当前用户在线设备上报的 GPU 信息 |
| GET | `/health` | Executor 控制面健康检查 |

这些端点都依赖普通用户 Bearer JWT；`executor_auth_token` 配置并未形成设备专用鉴权契约。

## 客户端契约问题

`tools/wave_executor.py` 使用 `WAVE_EXECUTOR_TOKEN` 作为 Bearer token。当前服务端把它当普通用户 JWT 校验，而不是独立设备 token。脚本中“token 缺失可未鉴权运行”的提示与服务端实际要求不一致。

在修复前：

- `WAVE_EXECUTOR_TOKEN` 必须是有效用户 JWT 才可能注册；
- 不要把长期用户 JWT 写入设备镜像或共享配置；
- 不要声称已经完成设备身份、自动注册或长期凭据轮换；
- 不要将客户端部署到含敏感凭据或生产数据的主机。

## 命令与结果生命周期

目标状态应是：

```text
批准 proposal → 持久化 command → 设备领取
             → 受限执行 → 结果/审计 → 终态
```

当前只有 proposal、Socket/REST 框架和结果字段；REST poll 没有读取持久命令队列。因此“API 和客户端都存在”不等于链路可用。

最低闭环要求：

1. 命令先持久化，再由设备基于游标/租约领取；服务重启后不丢失。
2. command 必须绑定 user/workspace/device，result 查询也必须验证同一归属。
3. 使用短期设备凭据，支持吊销、轮换和重放保护；不复用用户 JWT。
4. 明确 queued/leased/running/succeeded/failed/cancelled/timed_out 状态和幂等键。
5. 断线、重复 poll、重复 result、超时和取消有确定行为。

## 安全基线

在以下控制完成前，Executor 默认关闭且仅限隔离开发机：

- 命令类型与参数白名单，禁止把任意字符串传给 `shell=True`；
- 命令签名、短期设备身份、nonce/重放保护和最小权限；
- 容器/VM sandbox、只读文件系统、网络出口限制和 CPU/GPU/内存/时间配额；
- stdout/stderr 大小限制、敏感信息脱敏和不可抵赖审计；
- 用户批准界面明确展示实际可执行命令、目标设备和风险；
- 安装、升级、回滚、吊销和离线设备处置流程。

即使 Agent 已经生成并经用户批准 proposal，也不能跳过上述执行边界。

## 配置

| 环境变量 | 当前用途 |
|---|---|
| `AGENT_ENABLED` | 控制实验性 Agent |
| `AGENT_LLM_API_KEY` | Agent 独立 LLM key；可回退到 `OPENAI_API_KEY` |
| `EXECUTOR_AUTH_TOKEN` | 已声明配置，但当前 REST router 未用于设备鉴权 |
| `WAVE_EXECUTOR_TOKEN` | 客户端 Bearer token；当前实际需要有效用户 JWT |

配置只证明入口可设置，不证明安全协议已完成。
