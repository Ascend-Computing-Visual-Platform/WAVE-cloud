# WAVE-cloud 架构

[English](../../../architecture-overview.md) · **简体中文** · [繁體中文](../../zh-TW/docs/architecture-overview.md) · [日本語](../../ja/docs/architecture-overview.md) · [Français](../../fr/docs/architecture-overview.md) · [Español](../../es/docs/architecture-overview.md)

本文只描述组件职责和数据流；当前完成度与风险统一见 [project-progress.md](project-progress.md)。

## 关键入口

| 路径 | 职责 |
|---|---|
| `frontend/src/App.tsx` | 浏览器路由和用户入口事实源 |
| `frontend/src/api/` | REST、SSE 与 Socket.IO 客户端 |
| `backend/app/main.py` | FastAPI、middleware、路由、lifespan 和 Socket.IO ASGI |
| `backend/app/routers/` | `/api` 与 `/api/v1` 兼容路由 |
| `backend/app/services/` | 项目、存储、云 Provider、训练、工作流、Agent 和部署服务 |
| `backend/app/tasks/` | Training Agent 与云任务同步 worker |
| `backend/app/vela/` | WAVE Agent Skill 选择、LLM、策略和 MCP 协议 |
| `backend/app/services/agent_gateway.py` | 内置 Agent 与外部 MCP 共用的固定工具网关 |
| `services/auto-annotator/` | 独立 GPU 自动标注微服务（Ultralytics YOLO），经 HTTP 供工作流调用 |
| `plugins/wave-agent/` | Codex/Claude/MCP 插件与 Skills 发布源；后端保留经校验的运行时镜像 |
| `tools/wave_train.py` | 本地 YOLO runner |
| `tools/wave_executor.py` | 未挂载的历史通用命令 POC |

## 系统分层

```mermaid
flowchart TD
  UI[React SPA]
  API[FastAPI + Socket.IO]
  DB[(SQL database)]
  Store[Local files / OBS]
  Exec[Workflow / Training Agent / ONNX]
  Cloud[AutoDL / ModelArts / PAI]
  Device[Ascend POC]
  Annot[Auto-Annotator GPU]

  UI -->|REST / SSE / Socket.IO| API
  API --> DB
  API --> Store
  API --> Exec
  API --> Cloud
  API --> Device
  Exec --> Annot
```

- 表现层：项目、数据、标注、工作流、训练、模型、部署、Marketplace、Agent 和设置。
- 控制层：鉴权、workspace/project 权限、任务状态、Provider、proposal 与审计。
- 持久化层：SQLAlchemy、SQLite/MySQL/PostgreSQL、本地文件或 OBS。
- 执行层：工作流 handler、Training Agent、云任务同步、ONNX Runtime、GPU 自动标注服务。
- 外部系统：OAuth/OIDC、OBS、CodeArts、AutoDL、ModelArts、PAI 和设备环境。

新客户端使用 `/api/v1/*`；`/api/*` 作为兼容路径。生产模式拒绝 SQLite，但多实例共享存储、任务队列和分布式限流仍需部署层解决。

## 数据与训练

```mermaid
flowchart LR
  Data["上传/标注/版本"] --> Export["不可变快照/COCO"]
  Export --> Job[TrainingJob]
  Job --> Local[Training Agent]
  Job --> Provider[Cloud Provider]
  Local --> Artifact["日志/指标/模型"]
  Provider --> Artifact
```

- OBS 配置完整时使用对象存储和预签名访问；否则回退本地文件。
- 本地 Training Agent 认领任务并运行 `wave_train.py`。
- 云 Provider 通过 registry 统一 submit/status/stop；同步 worker 回写 Job 和 artifact。
- 页面、TaskSpec、执行命令和 artifact metadata 必须使用同一参数语义。

## 工作流与模型

```mermaid
flowchart LR
  Canvas[Workflow canvas] --> Saved[SavedWorkflow]
  Saved --> Validate[validate/run-step/run]
  Validate --> Real["真实 handlers"]
  Validate --> Sim["显式模拟 handlers"]
```

工作流编辑器与执行引擎分离。模型代码生成只覆盖可映射为 `nn.Sequential` 的线性块；未知块不得被解释为任意 DAG 编译成功。

## Agent

```mermaid
flowchart LR
  Builtin[/agent] --> Router[Conversation Router]
  Router --> Chat[Contextual LLM Chat]
  Router --> Runtime[Skill Runtime]
  External[Codex/Claude/MCP] --> MCP[/api/v1/mcp]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy[scope / tenant / tier]
  Policy --> Services[Application Services]
```

内置与外部 Agent 共用 Skills、工具网关、权限、proposal 和审计。训练/部署执行必须经过网页人工批准。详见 [agent.md](agent.md)。

## 部署与版本分工

- WAVE-cloud：多用户控制面、云 Provider、公共 Agent/MCP 和服务器部署。
- WAVE-client：独立仓库中的本机私有运行版；固定本地存储、本地算力和回环访问。
- ONNX Serving：当前真实链路是单机 CPU Runtime。
- Ascend 310：当前是设备 POC，尚未并入统一发布生命周期。

共享代码不代表两种 Edition 具有相同运行权限或网络边界。
