# 系统架构总览

## 文档范围

本文只说明 WAVE-cloud 的系统组成、组件职责和关键数据流。项目级完成状态统一见 [project-progress.md](project-progress.md)；前后端实现细节见 [frontend.md](frontend.md) 与 [backend.md](backend.md)。

## 关键入口

| 路径 | 用途 |
|---|---|
| `frontend/src/App.tsx` | 浏览器路由和页面入口 |
| `frontend/src/api/` | REST/SSE 客户端 |
| `backend/app/main.py` | FastAPI、路由挂载、异常和 Socket.IO ASGI 合并 |
| `backend/app/realtime.py` | 用户房间、训练事件和实验性 Executor 事件 |
| `backend/app/routers/` | REST 路由 |
| `backend/app/services/` | 存储、云 Provider、工作流、任务和领域服务 |
| `backend/app/copilot/` | 已接前端的 LangGraph Copilot |
| `backend/app/agent/` | 实验性 WAVE Agent / Executor 服务端 |
| `tools/wave_train.py` | 可人工运行的本地 YOLO 训练入口 |
| `docker-compose.yml` | 本地开发编排 |

MiMo 不再由独立代理脚本接入；当前只作为 Copilot 的 OpenAI 兼容 LLM Provider 预设，配置见 [configuration.md](configuration.md)。

## 系统上下文

```mermaid
flowchart LR
  Browser[React SPA]
  API[FastAPI + Socket.IO]
  DB[(SQLite / MySQL / PostgreSQL)]
  FS[Local Files]
  OBS[Huawei OBS optional]
  OAuth[OAuth / OIDC providers]
  CodeArts[CodeArts optional]
  Cloud[AutoDL / ModelArts / PAI]
  Runner[Local Training Runner]
  Device[Ascend / Executor future]

  Browser -->|REST / SSE / Socket.IO| API
  API --> DB
  API --> FS
  API --> OBS
  API --> OAuth
  API --> CodeArts
  API -->|simulation / preflight / guarded create| Cloud
  Runner -->|claim, metrics, logs, finish| API
  API -. future dispatch .-> Device
```

## 分层结构

| 层 | 当前职责 | 主要目录 |
|---|---|---|
| 表现层 | 页面、画布、项目训练配置、市场、Copilot、响应式 UI | `frontend/src/pages/`, `frontend/src/components/` |
| 控制层 | REST API、鉴权、审批、任务状态、模拟计费、Provider 预检 | `backend/app/routers/`, `backend/app/copilot/` |
| 领域与持久化层 | SQLAlchemy 模型、文件存储、工作区/项目/任务服务 | `backend/app/models/`, `backend/app/services/` |
| 执行层 | 人工本地 runner、Training Agent 协议、工作流模拟 handler、实验性 Executor | `tools/`, `backend/scripts/`, `backend/app/agent/` |
| 外部基础设施 | OBS、OAuth/OIDC、CodeArts、AutoDL、ModelArts、PAI、Ascend 设备 | Provider 与集成模块 |

控制层与执行层必须区分：创建任务、改变状态或生成 payload，不等于已经启动真实训练或部署。

## 目录职责

| 目录 | 职责 |
|---|---|
| `frontend/` | React 19 + TypeScript + Vite 控制台 |
| `backend/` | FastAPI + SQLAlchemy 控制面和集成层 |
| `tools/` | 本地训练、Ascend POC 和运维辅助脚本 |
| `artifacts/` | 可复核的训练/设备验证产物；不是在线 artifact 服务 |
| `scripts/` | 本地 CI、Docker、训练启动和开发自动化脚本 |
| `docs/` | 当前文档体系 |
| `.github/workflows/` | CI |

## 主要请求流

### 浏览器控制面

```mermaid
sequenceDiagram
  participant UI as React SPA
  participant Vite as Vite / reverse proxy
  participant API as FastAPI
  participant DB as Database

  UI->>Vite: /api/*
  Vite->>API: forward
  API->>API: Bearer JWT / workspace authorization
  API->>DB: read or write domain state
  DB-->>API: result
  API-->>UI: { ok, data } or error
```

开发环境由 Vite 将 `/api` 和 `/socket.io` 代理到后端；生产部署方式见 [development-and-ci.md](development-and-ci.md)。

### 文件存储

```mermaid
flowchart TD
  Upload[Dataset / model upload] --> Config{OBS configured?}
  Config -->|yes| OBS[Write OBS]
  Config -->|no| Local[Write backend/data/files]
  OBS --> Presign[HTTPS presigned URL]
  Local --> Media[Media JWT URL]
```

OBS 仅在 `HW_AK`、`HW_SK`、`OBS_URL` 可用时启用；否则自动回退本地文件。详见 [integrations.md](integrations.md)。

### TrainStudio 与 TrainingJob

```mermaid
flowchart LR
  TrainUI[ProjectTrainPage / TrainStudio]
  Spec[TaskSpec]
  Preview[Pipeline preview / dry-run]
  Job[TrainingJob queued]
  Agent[Training Agent]
  Runner[wave_train.py]
  Socket[Socket.IO]

  TrainUI --> Spec --> Preview --> Job
  Agent -->|claim| Job
  Agent -->|metrics / logs / finish| Job
  Job --> Socket --> TrainUI
  Agent -. not yet integrated .-> Runner
```

当前 `POST /api/jobs/{id}/start` 只更新控制面状态；真实训练自动拉起仍是缺口。

### 云算力

```mermaid
flowchart LR
  UI[TrainStudio]
  Quote[Mock catalog / quote]
  Session[ComputeSession]
  Preflight[Provider readiness and payload]
  AutoDL[AutoDL create optional]
  Worker[Lifecycle sync worker missing]

  UI --> Quote --> Session --> Preflight
  Preflight -->|guarded live create| AutoDL
  AutoDL -. status/log/artifact .-> Worker
```

默认 SKU、库存、价格、余额和计费均为模拟。Provider 真实边界见 [cloud-compute-integration.md](cloud-compute-integration.md)。

### 工作流

```mermaid
flowchart LR
  Canvas[Workflow Canvas]
  Saved[SavedWorkflow]
  RunAPI[run / run-step / validate]
  Engine[workflow_engine]
  Handlers[Step handlers]

  Canvas --> Saved --> RunAPI --> Engine --> Handlers
```

运行 API 已存在，但当前大部分 handler 返回可预测的模拟数据，不能作为真实训练、推理或部署执行证明。

## 三类 Agent

| 名称 | 入口 | 职责 |
|---|---|---|
| Copilot | `/api/copilot`, `/copilot` | 对话、规划、审批和控制面工具调用 |
| Training Agent | `/api/jobs/agent/claim` 等 | 训练进程领取任务并回传指标、日志和终态 |
| WAVE Agent / Executor | `/api/agent`, Socket Executor 事件 | 实验性平台工具、提案和远程执行框架 |

三者不是同一套机制。详细边界见 [copilot.md](copilot.md) 和 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 关键实现边界

- `editor.py` 的 DSL -> PyTorch 仍返回 stub。
- `workflow_engine.py` 可编排步骤，但 29 个 handler 全是模拟实现。
- COCO 导出仍为 stub。
- Training Agent 上报链路存在，但真实 runner 未自动接入。
- AutoDL 只接通受控 create；生命周期同步未接。
- ModelArts/PAI 没有真实 create adapter。
- 实验性 WAVE Agent 的 LLM 配置契约和 Executor 鉴权未闭环。
- Ascend 310 结果是 POC 证据，不是在线部署系统。
- 支付/计费：`StubPaymentProvider` 无真实支付渠道；余额为模拟 dev-grant。
- 速率限制：`RateLimiter` 为内存 defaultdict，多 Worker 各自独立计数，限流失效。
- OBS STS：`/api/deploy/obs-sts` 返回 501，未实现临时凭证签发。
- 基础设施：无 HTTPS（Nginx 仅 80）、无监控告警、无数据库备份、生产 Dockerfile 单 Worker。

最新状态和优先级只在 [project-progress.md](project-progress.md) 维护。

## 相关文档

- [project-progress.md](project-progress.md) — 当前实现状态
- [frontend.md](frontend.md) — 页面与路由
- [backend.md](backend.md) — 后端模块与路由前缀
- [train-studio.md](train-studio.md) — 训练配置控制面
- [cloud-compute-integration.md](cloud-compute-integration.md) — 云 Provider
- [integrations.md](integrations.md) — 认证、存储和外部系统
- [development-and-ci.md](development-and-ci.md) — 启动、测试和部署
