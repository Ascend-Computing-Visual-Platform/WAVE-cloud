# WAVE Agent 与历史 Executor 边界

面向用户的产品 Agent 已统一为 [WAVE Agent](vela-architecture.md)。
本文保留历史 `backend/app/agent/`、Executor router 和
`tools/wave_executor.py` 的审计结论，说明它们为什么不能接入当前
Skill/MCP 工具面。Training Agent 仍是独立训练 worker。

## 三套机制

| 机制 | 路径 | 当前用途 |
|---|---|---|
| WAVE Agent | `/api/v1/agent`, `/agent`, `/api/v1/mcp` | 统一对话、Skills、受控工具、PAT 和 proposal |
| Training Agent | `/api/jobs/agent/*`, `tasks/training_agent_worker.py` | 认领训练任务并拉起 `tools/wave_train.py` |
| Executor | 当前不挂载；历史代码保留 | 任意命令 POC，等待完整设备安全闭环 |

`/api/copilot` 是 WAVE Agent 的兼容别名。Training Agent 不接收自然语言；
Executor 是高风险通用命令组件，不属于 Agent。

## 当前事实

| 能力 | 状态 | 实现边界 |
|---|---|---|
| WAVE Agent session / message | 已实现 | 统一会话、消息、前端 `/agent` 与兼容迁移已接入 |
| WAVE Agent LLM | 已实现配置层 | DeepSeek、盘古和 OpenAI-compatible 凭据隔离；真实可用性只由 `/llm/test` 或线上验收证明 |
| WAVE Agent proposal | 已实现 | Tier 2 prepare、人类批准、幂等执行和一次性部署 Key |
| WAVE Agent 工具 | 已实现受控集合 | 15 个固定 schema 工具，共用 Tool Gateway；没有任意执行器 |
| Executor REST API | 未挂载 | 历史 register/heartbeat/poll/result router 不在 `main.py` 产品路由中 |
| Executor 客户端 | POC | `tools/wave_executor.py` 可注册、心跳、轮询和执行 shell/python/docker |
| 设备归属 | 部分实现 | 注册与设备列表按当前用户隔离；设备专用 token 仍为空 |
| 命令下发 | 未闭环 | REST `poll` 固定返回空列表，注释称命令走 Socket.IO；HTTP 客户端因此收不到命令 |
| 结果持久化 | 部分实现 | 可把结果写入关联 proposal；缺统一命令队列、超时、取消、重试和幂等 |
| 安全隔离 | 未闭环 | 客户端使用 `shell=True` 运行任意命令，没有白名单、签名、sandbox 或资源限制 |

## 历史 REST 路径

旧设计曾计划把 Executor router 挂载到：

```text
/api/agent/executor/*
/api/v1/agent/executor/*
```

当前 `backend/app/main.py` 没有挂载这些路径；请求不能进入该 POC。历史
router 中曾定义：

| 方法 | 路径后缀 | 当前行为 |
|---|---|---|
| POST | `/register` | 用当前用户 JWT 注册/更新设备；设备 ID 在用户范围内匹配 |
| POST | `/heartbeat` | 依赖用户 JWT 和 `X-Executor-Name` 更新心跳/GPU 信息 |
| POST | `/poll` | 当前始终返回空 `commands` |
| POST | `/result` | 按 `command_id` 把输出写入 Agent proposal |
| GET | `/devices` | 列出当前用户设备 |
| GET | `/gpu-info` | 聚合当前用户在线设备上报的 GPU 信息 |
| GET | `/health` | Executor 控制面健康检查 |

即使将来重新启用，也不能直接复用这些实现：它们依赖普通用户 Bearer
JWT，`executor_auth_token` 没有形成设备专用鉴权契约，HTTP `poll`
也没有持久命令队列。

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
| `VELA_ENABLED` | 同时控制 Agent API、PAT 和 MCP |
| `VELA_DEEPSEEK_*` | DeepSeek 官方接口、独立 Key 与模型 |
| `VELA_PANGU_*` | 完整 MaaS Endpoint、独立 Key、模型/部署 ID 与鉴权格式 |
| `VELA_OPENAI_COMPATIBLE_*` | 自定义兼容服务 Base URL、Key 与模型 |
| `AGENT_LLM_API_KEY` | 仅作为 OpenAI-compatible 旧部署兼容回退 |
| `EXECUTOR_AUTH_TOKEN` | 已声明配置，但当前 REST router 未用于设备鉴权 |
| `WAVE_EXECUTOR_TOKEN` | 客户端 Bearer token；当前实际需要有效用户 JWT |

Executor 配置只证明历史字段存在，不证明安全协议已完成，也不会使 router
自动挂载。
