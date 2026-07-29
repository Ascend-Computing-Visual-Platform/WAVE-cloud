# 系统架构总览

本文只说明 WAVE-cloud 的系统组成、组件职责和关键数据流。完成状态统一见 [project-progress.md](project-progress.md)，生产风险见 [production-readiness.md](production-readiness.md)。

## 关键入口

| 路径 | 用途 |
|---|---|
| `frontend/src/App.tsx` | 浏览器路由和页面入口的最终事实源 |
| `frontend/src/api/` | REST / SSE 客户端 |
| `backend/app/main.py` | FastAPI、路由、middleware、lifespan 与 Socket.IO ASGI 合并 |
| `backend/app/realtime.py` | 用户房间、训练事件和 Executor Socket 事件 |
| `backend/app/routers/` | REST 路由；同时挂载到 `/api` 和 `/api/v1` |
| `backend/app/services/` | 存储、云 Provider、工作流、部署和领域服务 |
| `backend/app/tasks/` | Job 同步和可选 Training Agent worker |
| `backend/app/vela/` | 统一 WAVE Agent 的 Skill Registry、运行时、策略和 MCP |
| `backend/app/services/agent_gateway.py` | 内置 Agent 与外部 MCP 共用的受控工具网关 |
| `plugins/wave-agent/` | Codex/Claude/MCP 清单及唯一 Skills 内容源 |
| `tools/wave_train.py` | 本地 YOLO runner |
| `tools/wave_executor.py` | 实验性通用命令 Executor 客户端 |

MiMo 当前只是 Copilot 的 OpenAI 兼容 Provider 预设，不存在独立 `mimo_cursor_proxy.py` 服务。

## 系统上下文

```mermaid
flowchart TD
  UI[React SPA]
  API[FastAPI + Socket.IO]
  Data[(SQL database)]
  Store[Local files / OBS]
  Exec[Training Agent / Workflow / ONNX]
  Cloud[AutoDL / ModelArts / PAI]
  Device[Executor / Ascend POC]

  UI -->|REST / SSE / Socket.IO| API
  API --> Data
  API --> Store
  API --> Exec
  API --> Cloud
  API --> Device
```

| 层 | 当前职责 | 主要目录 |
|---|---|---|
| 表现层 | 项目、数据、工作流、训练、模型、Marketplace、WAVE Agent 和设置 | `frontend/src/pages/`, `frontend/src/components/` |
| API / 控制层 | 鉴权、workspace 权限、Agent/MCP、审批、任务状态、Provider 与部署接口 | `backend/app/routers/`, `backend/app/vela/` |
| 领域与持久化层 | SQLAlchemy 模型、文件、工作区/项目/任务/部署服务 | `backend/app/db_models.py`, `backend/app/services/` |
| 执行层 | Training Agent、runner、真实/模拟工作流 handler、ONNX Runtime、Executor POC | `backend/app/tasks/`, `tools/`, workflow/deployment services |
| 外部系统 | OBS、OAuth/OIDC、CodeArts、AutoDL、ModelArts、PAI、Ascend 设备 | Provider 与集成模块 |

控制面、adapter、一次 POC 和生产执行面必须分开判断。

## API 与存储

新客户端推荐 `/api/v1/*`；`/api/*` 保留向后兼容。开发环境由 Vite 代理 `/api` 和 `/socket.io`，生产由 Nginx/容器暴露同一 ASGI 应用。

```mermaid
flowchart LR
  Upload[Dataset / model upload]
  Mode{OBS configured?}
  OBS[Huawei OBS]
  Local[backend data files]
  Access[Presigned or media-token URL]

  Upload --> Mode
  Mode -->|yes| OBS --> Access
  Mode -->|no| Local --> Access
```

数据库支持 SQLite、MySQL 和 PostgreSQL；生产模式会拒绝 SQLite。OBS 未配置时回退本地文件，这种回退适合开发，不代表多实例共享存储已经解决。

## 本地训练

```mermaid
flowchart LR
  UI[TrainStudio]
  Job[TrainingJob queued]
  Agent[Training Agent]
  Runner[wave_train.py]
  Report[logs / metrics / finish]

  UI --> Job
  Agent -->|claim| Job
  Agent --> Runner
  Runner --> Report --> Job
```

`training_agent_worker.py` 在显式启用后会自动认领本地任务并拉起真实 runner，不再只是上报协议。但 TrainStudio 的部分参数位于嵌套 `task_spec`，worker 仍主要读取顶层字段，可能回退到默认数据和参数。它由 FastAPI lifespan 启动；多 Gunicorn worker 会各启动一份，因此生产必须拆分为独立 worker 或加入分布式锁。

## 云训练

```mermaid
flowchart TD
  Job[TrainingJob / TaskSpec]
  Registry[Provider registry]
  A[AutoDL]
  H[ModelArts]
  P[PAI adapter]
  Sync[Job sync worker]
  Artifact[Project artifacts]

  Job --> Registry
  Registry --> A
  Registry --> H
  Registry --> P
  A --> Sync --> Artifact
  H --> Sync
```

- AutoDL：真实钱包、创建、训练、状态、artifact、关机/释放已验收。
- ModelArts：真实创建、状态/日志、停止和 OBS artifact 已验收。
- PAI：adapter 存在，但当前配置字段映射错误且未实测，不属于可用真实闭环。
- SKU、库存和价格仍可能来自参考/模拟目录；Provider 账单才是费用事实。

详见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 工作流与模型代码

```mermaid
flowchart LR
  Canvas[Workflow canvas]
  Saved[Saved workflow]
  Engine[Run / run-step / validate]
  Real[Real handlers]
  Mock[Simulated handlers]

  Canvas --> Saved --> Engine
  Engine --> Real
  Engine --> Mock
```

工作流同时包含真实与模拟 handler。COCO 导出、训练和模型导出等路径已有真实实现；其余标记 `_simulated` 的 block 不能作为真实执行证据。

`editor.py` 可把常见 Conv2d、pool、BN、activation、Dropout、Linear 等**线性顺序块**翻译为 PyTorch `nn.Sequential`；未知块降级为 stub。它不是任意 DAG 编译器。

## 在线服务与端侧

| 路径 | 当前性质 |
|---|---|
| ONNX model serving | 持久化服务、API Key、CPU ONNX Runtime 和真实图片 inference |
| 通用 deploy inference | 仍有固定结果占位端点，不能与 ONNX serving 混写 |
| Ascend 310 | 八类模型/算法的设备 POC，未接统一发布/回滚/监控 |
| Executor | REST/Socket/客户端框架存在，但命令 poll、设备凭据和隔离未闭环 |

## WAVE Agent、Training Agent 与 Executor

| 名称 | 入口 | 职责 |
|---|---|---|
| WAVE Agent | `/api/v1/agent`, `/agent`, `/api/v1/mcp` | 统一产品 Agent；内置对话和外部插件共用 Skills、Gateway 与审批 |
| Training Agent | `/api/jobs/agent/*`, `tasks/training_agent_worker.py` | 认领训练任务、运行 runner、回传日志/指标/终态 |
| Executor | 当前不挂载；历史 `tools/wave_executor.py` | 高风险通用命令 POC，不属于 WAVE Agent 可执行工具 |

`/api/copilot` 与 `/copilot` 仅保留兼容别名/跳转。架构与安全边界见
[vela-architecture.md](vela-architecture.md)、
[vela-security.md](vela-security.md) 和
[agent-executor-protocol.md](agent-executor-protocol.md)。

## 生产边界

- `WAVE_PRODUCTION=true` 会执行严格启动检查，但部署必须显式设置该值。
- 速率限制是进程内实现，与 4 worker 生产镜像不匹配。
- lifespan 后台任务会按 Web worker 重复启动。
- Nginx 的 TLS 域名和证书仍是模板。
- 支付、共享任务队列、监控告警、备份恢复验收尚未闭环。

这些风险只在 [production-readiness.md](production-readiness.md) 维护，项目状态只在 [project-progress.md](project-progress.md) 维护。
