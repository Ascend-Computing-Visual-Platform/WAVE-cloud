# WAVE-cloud 架构总览

> 本文只回答“代码和运行组件怎样组成系统”。完成度统一看 [project-progress.md](project-progress.md)。

## 1. 运行拓扑

```mermaid
flowchart LR
  Browser[React SPA]
  API[FastAPI + Socket.IO]
  DB[(SQL Database)]
  Files[Local Files / OBS]
  Jobs[Training / Workflow Jobs]
  LocalAgent[Local Training Agent]
  Cloud[AutoDL / ModelArts / PAI]
  ONNX[ONNX Runtime Service]
  Agent[WAVE Agent / MCP]

  Browser -->|REST / SSE / Socket.IO| API
  API --> DB
  API --> Files
  API --> Jobs
  API --> ONNX
  API --> Agent
  Jobs --> LocalAgent
  Jobs --> Cloud
  LocalAgent --> API
  Cloud --> API
```

WAVE-cloud 的核心是一个多用户 Web 控制面。API 负责权限、状态和资源编排；训练/推理等实际计算由本地 runner、云 Provider 或模型服务完成。

## 2. 代码结构

| 路径 | 角色 |
|---|---|
| `frontend/src/App.tsx` | Web 路由事实源 |
| `frontend/src/pages/` | 页面级功能 |
| `frontend/src/api/` | REST/SSE/Socket.IO 客户端 |
| `backend/app/main.py` | FastAPI、Socket.IO、middleware、lifespan、路由注册 |
| `backend/app/routers/` | HTTP API |
| `backend/app/services/` | 业务服务、Provider、存储、训练、工作流、模型服务 |
| `backend/app/tasks/` | Training Agent / 云任务同步等后台任务 |
| `backend/app/models.py` | 主要 SQLAlchemy 数据模型 |
| `backend/app/schemas/` | TaskSpec 等结构化输入 |
| `backend/app/vela/` | WAVE Agent 的 LLM、Skill、策略和 MCP |
| `backend/app/services/agent_gateway.py` | Agent 固定工具网关与权限边界 |
| `tools/wave_train.py` | Detect / Segment / Classify 本地训练 runner |
| `tools/wave_track.py` | 跟踪组合 runner |
| `deploy/` | 生产镜像、Nginx、云部署模板 |

## 3. API 与持久化

后端同时注册：

- `/api/v1/*`：推荐的新客户端路径。
- `/api/*`：兼容路径。

主要持久化：

- SQLAlchemy：开发可用 SQLite；生产模式强制外部数据库。
- 数据/模型文件：本地文件或 OBS，具体结构见 [storage-file-structure.md](storage-file-structure.md)。
- Agent/任务状态：数据库为主要控制面；部分运行态仍依赖进程内对象，因此多 Worker 场景需要额外治理。

生产数据库不可达时，登录、health 和其他需要 Session 的接口会受影响。当前源码为 MySQL/PostgreSQL 增加 driver-level connect timeout，避免网络故障时无限等待；数据库本身仍是硬依赖。

## 4. 数据与训练链

```mermaid
flowchart LR
  Upload[上传/导入] --> Annotate[标注/版本]
  Annotate --> Snapshot[训练数据物化]
  Snapshot --> Spec[TaskSpec]
  Spec --> Job[TrainingJob]
  Job --> Local[Training Agent]
  Job --> Remote[Cloud Provider]
  Local --> Artifacts[日志/指标/权重/ONNX]
  Remote --> Artifacts
  Artifacts --> Registry[项目模型库]
```

当前平台自有 runner 的主任务类型：

- `detect`
- `segment`
- `classify`

跟踪通过 `wave_track.py` 等组合链实现，不应和三种训练任务混成一个 runner 能力。

训练页、TaskSpec、runner 命令和 artifact metadata 必须保持同义；任何默认回退都应显式可见。

## 5. 云 Provider

统一控制面的目标是让训练任务通过 Provider adapter 创建、查询、停止并同步 artifact，但各 Provider 的完成度不同：

- AutoDL：已有真实最小训练闭环。
- 华为 ModelArts：已有真实最小训练闭环，包含 OBS artifact/BSS 相关验证。
- 阿里云 PAI：已有 Adapter，但未完成同等级真实账号验收。

因此“统一接口”不等于“所有云均生产可用”。详见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 6. Workflow

```mermaid
flowchart LR
  Canvas[Workflow Canvas] --> Saved[SavedWorkflow]
  Saved --> Validate[Validate]
  Validate --> Run[Run / Run Step]
  Run --> Real[Real Handler]
  Run --> Sim[Explicit Simulation / Placeholder]
```

编辑器和执行器分离。当前有部分真实 handler，也保留模拟/占位路径；必须在结果层区分来源。

训练架构代码生成只覆盖受支持的线性模型子集，不能把任意画布 DAG 自动等同为可执行 PyTorch 网络。

## 7. WAVE Agent 与 MCP

```mermaid
flowchart LR
  WebAgent[/agent] --> Runtime[Skill Runtime]
  MCPClient[Codex / Claude / MCP Client] --> MCP[/api/v1/mcp]
  Runtime --> Gateway[Agent Tool Gateway]
  MCP --> Gateway
  Gateway --> Policy[Auth / Tenant / Tier / Approval]
  Policy --> Services[WAVE Services]
```

设计原则：

- Agent 不直接拥有数据库/云/Shell 的无限权限。
- 内置 Agent 与 MCP 共用固定 schema 工具。
- 训练/部署等高风险操作先生成 proposal，再由网页批准。
- DeepSeek、盘古、OpenAI-compatible 是 LLM 提供方选择，不改变工具权限。

详见 [agent.md](agent.md)。

## 8. 模型服务与 Ascend

当前统一口径：

- **ONNX Runtime**：已验证单机 CPU 在线推理，是当前最完整的 Serving 链。
- **Ascend 310**：已有多类模型/算法设备 POC，但未并入统一模型发布、版本、回滚、监控生命周期。
- 其他部署 UI/配置：按具体 handler 判断，不因页面存在而宣称生产可用。

## 9. 三个产品仓库的边界

| 产品 | 运行边界 |
|---|---|
| WAVE-cloud | 多用户 Web 控制面、云 Provider、公共 API、WAVE Agent/MCP |
| WAVE-client | 本地隐私版；数据、训练、产物留本机；本地算力；回环访问 |
| WAVE-app | HarmonyOS 原生客户端；通过 WAVE-cloud 生产 API 使用平台能力 |

三者共享产品理念和部分核心实现，但网络权限、数据边界和发布方式不同，文档不得混写。
