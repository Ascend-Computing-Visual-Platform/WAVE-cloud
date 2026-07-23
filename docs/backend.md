# 后端架构

## 文档范围

本文维护 FastAPI 应用结构、当前路由挂载、认证、数据模型和执行边界。精确端点参数以 FastAPI OpenAPI、路由源码和测试为准；本文不再复制容易过期的全量端点表。

- 外部认证、OBS、CodeArts：见 [integrations.md](integrations.md)
- 环境变量：见 [configuration.md](configuration.md)
- TrainStudio：见 [train-studio.md](train-studio.md)
- 在线模型服务：见 [model-serving.md](model-serving.md)
- 云 Provider：见 [cloud-compute-integration.md](cloud-compute-integration.md)
- 项目级状态：见 [project-progress.md](project-progress.md)

## 关键入口

| 路径 | 用途 |
|---|---|
| `backend/app/main.py` | FastAPI、路由挂载、中间件、异常和 `asgi_app` |
| `backend/app/realtime.py` | Socket.IO 用户房间、训练事件和 Executor 事件 |
| `backend/app/config.py` | Pydantic Settings |
| `backend/app/database.py` | Engine、Session 和 `get_db` |
| `backend/app/models/` | ORM 模型 |
| `backend/app/db_models.py` | ORM facade |
| `backend/app/db_migrate.py` | 启动期兼容迁移辅助 |
| `backend/app/routers/` | HTTP 路由 |
| `backend/app/services/` | 领域服务、存储、工作流和 Provider |
| `backend/app/copilot/` | LangGraph Copilot |
| `backend/app/agent/` | 实验性 WAVE Agent / Executor 服务端 |
| `backend/tests/` | pytest |

## 启动与生命周期

开发环境：

```bash
cd backend
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

- 必须使用 `asgi_app` 才能同时启用 FastAPI 与 Socket.IO。
- `app.main:app` 仅提供 HTTP，训练实时事件和 Executor Socket 不可用。
- 健康检查：`GET /health`，无 `/api` 前缀。
- lifespan 会创建数据目录、执行 `Base.metadata.create_all()` 和一组兼容迁移函数。
- 正式数据库变更应优先使用 Alembic；启动期 `ensure_*_schema` 主要用于兼容现有开发库。

完整启动、测试和生产部署命令见 [development-and-ci.md](development-and-ci.md)。

## 路由挂载

所有业务路由在 `/api` 下，由 `backend/app/main.py` 挂载。

| 前缀 | 模块 | 主要职责 |
|---|---|---|
| `/api/auth` | `routers/auth.py` | 本地登录、注册和 OAuth/OIDC |
| `/api/datasets` | `datasets.py`, `datasets_bulk.py`, `datasets_analytics.py` | 数据集、图片、标注、批处理和分析 |
| `/api/models` | `routers/models.py` | 模型文件上传、列表和下载 |
| `/api/detect` 等 | `routers/detect.py` | 检测相关入口；以路由源码为准 |
| `/api/train` | `routers/train.py` | CodeArts 仓库绑定 |
| `/api/jobs` | `routers/jobs.py` | TrainingJob、迁移、Agent 上报和 checkpoint |
| `/api/task-templates`, `/api/task-specs/*` | `routers/task_specs.py` | TrainStudio 模板和任务规格校验 |
| `/api/pipelines/*` | `routers/pipelines.py` | Pipeline preview、dry-run 和 Job 创建 |
| `/api/compute/*` | `routers/compute.py` | 模拟算力市场、报价、余额、会话、受控 AutoDL create 和实例生命周期辅助路由 |
| `/api/model` | `routers/editor.py` | DSL 翻译 stub 和基础工作流结构校验 |
| `/api/media` | `routers/media.py` | 本地文件媒体 token 访问 |
| `/api/copilot` | `routers/copilot.py` | Copilot 会话、SSE、审批和 LLM 状态 |
| `/api/agent` | `agent/api.py` | 实验性 WAVE Agent 会话、提案和状态 |
| `/api/preferences` | `routers/preferences.py` | 用户偏好 |
| `/api/workspaces` | `workspaces.py`, `trash.py` | 工作区、成员、档位、用量和回收站 |
| `/api/workspaces/{workspace_slug}/projects` | `projects.py`, `versions.py` | 项目、文件夹和版本 |
| `/api/workspaces/{workspace_slug}/teams` | `teams.py` | 团队、成员和项目权限 |
| `/api/workspaces/{workspace_slug}/roles` | `custom_roles.py` | 自定义角色 |
| `/api/workflows` | `workflows_api.py`, `workflow_runs.py` | 保存、软删除、运行、单步调试和验证 |
| `/api/activity` | `routers/activity.py` | 最近任务和会话活动 |
| `/api/logs` | `routers/logs.py` | 前端错误上报和日志查询 |
| `/api/marketplace` | `routers/marketplace.py` | 市场资源和社区 |
| `/api/deploy` | `routers/deploy.py` | 持久化 ONNX 在线服务、服务级 API Key、真实图片推理，以及云 readiness/STS 契约 |

注意：`/api/model` 是图编辑/DSL API；`/api/models` 是模型文件 API。

## 统一响应与异常

多数接口返回：

```json
{ "ok": true, "data": {} }
```

业务失败通常返回：

```json
{ "ok": false, "error": "..." }
```

同时保留 FastAPI `HTTPException` 语义。全局处理器覆盖：

- 422 请求校验错误
- 402 `TIER_REQUIRED`
- 403 `FEATURE_NOT_ENABLED`
- 409 `TIER_DOWNGRADE_BLOCKED`
- 500 未处理异常

前端通过 `unwrapApi()` 解析信封，并对 402 弹出升级引导。

## 认证边界

### 用户接口

`get_current_user` 解析 `Authorization: Bearer <JWT>`，JWT 由 `auth_utils.py` 签发。业务查询必须进一步校验 owner、workspace membership 或 admin 权限。

### 媒体接口

图片和模型文件在本地存储模式下使用短期媒体 JWT，因为 `<img>` 等资源请求不方便附加 Bearer Header。

### Training Agent

Training Agent 使用 `X-Agent-Token` 与 `JOB_AGENT_SECRET`。它负责 claim、metrics、logs 和 finish，不等同于 Copilot 或实验性 WAVE Agent。

### Executor

实验性 Executor 当前仍使用用户 JWT 建立 Socket，设备 token 尚未接入握手验证，不能作为安全完成的远程执行方案。

## 主要领域模型

| 领域 | 代表模型 | 说明 |
|---|---|---|
| 用户与 OAuth | `User`, `OAuthAccount` | 本地账号和第三方账号绑定 |
| 工作区与权限 | `Workspace`, `WorkspaceMember`, `Team`, `CustomRole` | 工作区、成员、团队、角色和档位 |
| 项目 | `Project`, `ProjectFolder`, `ProjectVersion` | 项目、嵌套文件夹、版本和归档 |
| 数据集 | `Dataset`, `DatasetImage`, `AnnotationTask` | 图片、标注任务和分析数据 |
| 模型 | `ModelFile` | 用户上传 artifact |
| 在线服务 | `DeploymentService`, `DeploymentApiKey` | 模型发布状态、调用统计和不可逆 Key 摘要 |
| 工作流 | `SavedWorkflow` | JSON spec、文件夹和软删除 |
| 训练 | `TrainingJob`, `CodeArtsBinding` | 任务状态、配置快照、commit 和 checkpoint |
| 算力与计费 | `ComputeSession`, `BillingAccount`, `BillingLedger` | 模拟报价、冻结、扣费和 Provider 快照 |
| Copilot | `CopilotSession`, `CopilotMessage`, `CopilotPendingAction` | 会话、消息和审批 |
| 实验性 Agent | `AgentSession`, `AgentActionProposal`, `ExecutorRegistration` | 提案和 Executor 服务端状态 |
| 市场与社区 | `MarketplaceAsset`, `MarketplaceSave`, `CommunityThread`, `CommunityReply` | 资源和讨论 |
| 日志 | `SystemLog` | WARNING+ 数据库日志 |

精确字段和关系以 `backend/app/models/` 为准。

## 数据隔离

- 用户私有资源通常校验 `owner_id`。
- 工作区资源通过 membership、角色或 admin 权限校验。
- 404 常用于隐藏他人资源存在性。
- `workspace_id` 尚未完全贯通所有历史资源；Business 全资源隔离仍需持续收敛。

## 存储

| 场景 | 写入 | 访问 |
|---|---|---|
| OBS 已配置 | Huawei OBS | HTTPS 预签名 URL |
| OBS 未配置 | `backend/data/files` | `/api/media/*?tk=...` |

`storage_local.py` 负责路径清理和防穿越；`services/obs.py` 负责 OBS URL 解析、上传、列表和预签名。

## 实时通信

Socket.IO 主要事件：

| 方向 | 事件 | 用途 |
|---|---|---|
| 服务端 -> 浏览器 | `job:metrics` | 训练指标 |
| 服务端 -> 浏览器 | `job:log` | 训练日志 |
| 服务端 -> 浏览器 | `copilot:event` | Copilot 节点进度 |
| 服务端 -> 浏览器 | `activity:updated` | 活动更新 |
| 浏览器 -> 服务端 | `job_subscribe`, `job_unsubscribe` | 任务房间 |
| Executor -> 服务端 | `executor_register`, `executor_heartbeat`, `executor_command_result` | 实验性设备协议 |
| 服务端 -> Executor | `command.exec` | 已审批命令分发 |

详细 Executor 安全边界见 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 执行能力边界

### TrainingJob

- `/start` 主要改变数据库状态，不直接启动训练进程。
- claim/metrics/logs/finish 已形成 HTTP 控制闭环。
- `backend/scripts/agent_ingest_demo.py` 默认发送模拟指标。
- `tools/wave_train.py` 仍需人工脚本启动，尚未接入常驻 Agent。

### Workflows

- `workflow_runs.py` 提供完整运行、单步调试和验证入口。
- `workflow_engine.py` 可解析 `$inputs` / `$steps` 引用并顺序执行。
- 当前大部分 step handler 返回模拟数据；运行成功不等于真实模型训练、推理或部署成功。
- `editor.py` 的 DSL -> PyTorch 仍是 stub。

### 在线模型服务

- `/api/deploy/services` 支持发布、查看、停止、启动、重启、轮换 Key 和删除服务。
- `/api/deploy/inference/{service_id}` 使用 `X-API-Key` 鉴权，通过 ONNX Runtime CPU 执行真实图片推理。
- 服务、状态、调用统计和 Key 摘要保存在数据库中；后端重启后仍然存在，运行时 Session 按需重建。
- 当前只接受 ONNX 图像模型，不等同于 ModelArts、PAI-EAS 或 Kubernetes 云端弹性部署。
- 完整接口、模型约束与验收结果见 [model-serving.md](model-serving.md)。

### Compute Provider

- 默认 SKU、库存、价格、余额和账变为模拟数据。
- AutoDL 只有在 `live` 和 `AUTODL_ENABLE_REAL_CREATE=true` 时调用 create。
- `/sessions/{id}/stop` 只结算模拟 `running` 会话，不会调用真实 Provider stop/release。
- ModelArts/PAI 没有真实 create adapter。

### Copilot 与 WAVE Agent

- Copilot 已接前端，可执行控制面工具和审批。
- Copilot 创建/启动任务仍不替代真实 runner。
- 实验性 WAVE Agent 的 `runner.py` 当前读取未定义的 `Settings.llm_api_key`，chat 配置契约未闭环。

## 扩展约定

1. 在 `backend/app/routers/` 增加路由模块。
2. 在 `main.py` 显式挂载，避免“文件存在但 API 不可达”。
3. 需登录接口使用 `get_current_user`，并补 owner/workspace 权限校验。
4. 新表或字段提供 Alembic migration；不要只依赖 `create_all`。
5. Provider 密钥只放服务端环境变量或密钥管理系统。
6. 新能力必须在 `backend/tests/` 增加测试，并同步更新对应专题文档。

## 测试

```bash
pip install -r requirements-dev.txt
cd backend
pytest tests/ -v
```

完整 CI 口径见 [development-and-ci.md](development-and-ci.md)。
