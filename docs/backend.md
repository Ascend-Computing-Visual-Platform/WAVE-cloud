# 后端架构（FastAPI）

## Scope

- **覆盖**：`backend/` 目录结构、路由表、认证依赖、响应格式、ORM 关系、存储策略、扩展新 API 的惯例。
- **不覆盖**：华为 OIDC/OBS 实现细节（见 [integrations.md](integrations.md)）、前端调用方式（见 [frontend.md](frontend.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `backend/app/main.py` | FastAPI 应用、`asgi_app`（Socket.IO 合并）、lifespan 建表、请求日志中间件 |
| `backend/app/realtime.py` | Socket.IO 服务、房间广播、`job:metrics` / `job:log` |
| `backend/app/config.py` | `Settings` 与环境变量 |
| `backend/app/database.py` | Engine、Session、`get_db` |
| `backend/app/db_models.py` | ORM 模型 facade（实现位于 `app/models/`） |
| `backend/app/models/` | ORM 按领域拆分（user / project / workspace 等） |
| `backend/app/services/augmentation_registry.py` | 数据增强步骤注册表 |
| `backend/app/services/preprocessing_registry.py` | 预处理步骤注册表 |
| `backend/app/services/compute_market.py` | 模拟算力市场 SKU、库存、价格、运行环境估算，覆盖 AutoDL / 华为云 / 阿里云 |
| `backend/app/services/compute_providers/` | Provider readiness、payload 预览与受控 AutoDL client |
| `backend/app/agent/` | 实验性 WAVE Agent 工具、提案与 Executor 服务端 |
| `backend/app/db_migrate.py` | 数据库迁移辅助脚本 |
| `backend/app/dependencies.py` | `get_current_user` |
| `backend/app/auth_utils.py` | 密码哈希、JWT、媒体 token |
| `backend/app/logging.py` | structlog 结构化日志初始化 |
| `backend/app/storage_local.py` | 本地文件存储（防路径穿越） |
| `backend/app/routers/` | HTTP 路由按领域拆分 |
| `backend/app/services/` | OIDC、OBS、CodeArts 客户端 |
| `backend/tests/` | pytest |

## When to read

- 新增或修改 REST API、数据库模型、认证逻辑时。
- 排查 401/404 或响应体 `ok: false` 时。
- 实现文件上传/下载、需要理解 presign 流程时。

---

## 目录结构

```
backend/
├── app/
│   ├── main.py           # FastAPI + asgi_app（Socket.IO）、请求日志中间件、全局异常处理
│   ├── realtime.py       # Socket.IO 事件与广播
│   ├── config.py         # Settings（读根目录 .env）
│   ├── database.py       # SQLAlchemy
│   ├── db_models.py      # ORM
│   ├── dependencies.py   # Bearer → User、Agent 令牌校验
│   ├── auth_utils.py
│   ├── logging.py        # structlog 结构化日志初始化（文件滚动 + DB 批量写入）
│   ├── slug_utils.py     # slug 规范化与工作区内唯一随机后缀
│   ├── storage_local.py  # 本地 data/files
│   ├── routers/          # auth, datasets, models, train, jobs, editor, media, workspaces, projects, workflows_api
│   └── services/         # oidc, obs, codearts, jobs, workspaces, projects
├── scripts/
│   └── agent_ingest_demo.py  # Agent 上报示例
├── Dockerfile            # 开发用（uvicorn）
└── tests/
```

生产部署配置位于 `deploy/` 目录（见「生产部署」章节）。

## 启动与生命周期

- **开发运行（含 Socket.IO）**：`uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000`（工作目录为 `backend/`）。
- **生产运行**：`gunicorn app.main:asgi_app --bind 0.0.0.0:5000 --workers 2 --worker-class uvicorn.workers.UvicornWorker --timeout 120`。
- **仅 HTTP 测试**：pytest 的 `TestClient` 仍挂载 `app`（FastAPI），不经过 Socket 握手。
- **lifespan**（`main.py`）：`ensure_data_dirs()` → `Base.metadata.create_all(bind=engine)`。
- **健康检查**：`GET /health` → `{"ok": true}`（无 `/api` 前缀）。

## 路由挂载（`main.py`）

所有业务路由在 **`/api`** 下：

| 挂载前缀 | 模块 | 标签 |
|----------|------|------|
| `/api/auth` | `routers/auth.py` | auth |
| `/api/datasets` | `routers/datasets.py` | datasets |
| `/api/models` | `routers/models.py` | models |
| `/api/train` | `routers/train.py` | train |
| `/api/jobs` | `routers/jobs.py` | jobs |
| `/api/task-templates`, `/api/task-specs/*` | `routers/task_specs.py` | task-specs |
| `/api/pipelines/*` | `routers/pipelines.py` | pipelines |
| `/api/compute/*` | `routers/compute.py` | compute |
| `/api/model` | `routers/editor.py` | model（图编辑，非 models） |
| `/api/media` | `routers/media.py` | media |
| `/api/agent` | `agent/api.py` | agent（实验性，见协议文档） |
| `/api/copilot` | `routers/copilot.py` | copilot（LangGraph 全流程助手） |
| `/api/marketplace` | `routers/marketplace.py` | marketplace / community |
| `/api/workspaces` | `routers/workspaces.py` | 工作区列表/创建、成员、额度 |
| `/api/activity` | `routers/activity.py` | 活动流（任务 + Copilot 会话） |
| `/api/workflows` | `routers/workflows_api.py` | 工作流列表、`/chat`、按 `url_slug` 读写 spec |
| `/api/workspaces/{workspace_slug}/projects` | `routers/projects.py` | 项目、文件夹 |
| `/api/workspaces/{workspace_slug}/teams` | `routers/teams.py` | 团队列表/详情/成员/项目权限 |
| `/api/workspaces/{workspace_slug}/roles` | `routers/custom_roles.py` | 自定义角色 |
| `/api/deploy` | `routers/deploy.py` | API Key、推理 stub |

### Workflows API（`workflows_api.py`，前缀 `/api/workflows`）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/workflows/` | 列表 |
| POST | `/api/workflows/` | 创建 |
| POST | `/api/workflows/chat` | Body: `{ message, workflow? }` → `{ reply, updatedWorkflow? }` |
| GET | `/api/workflows/{url_slug}` | 返回 JSON spec；无记录时默认 inputs/steps/outputs |
| POST | `/api/workflows/{url_slug}` | Body: `{ spec, name? }` 持久化到 `saved_workflows` |

ORM：`Workspace`、`WorkspaceMember`、`Project`、`ProjectFolder`、`SavedWorkflow`（见 `db_models.py`）。lifespan 中 `create_all` + `ensure_saved_workflows_schema`；生产建议 W8 起 Alembic（含 `project_folders` 嵌套文件夹迁移）。

## 完整端点表

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| GET | `/health` | 无 | 健康检查 |
| GET | `/api/auth/me` | Bearer | 当前用户资料（含 `avatar_url`） |
| POST | `/api/auth/login` | 无 | 表单登录 |
| POST | `/api/auth/register` | 无 | 注册 |
| GET | `/api/auth/huawei/authorize` | 无 | OIDC 授权 URL |
| POST | `/api/auth/huawei/token` | 无 | code 换应用 JWT |
| POST | `/api/auth/huawei/demo` | 无 | `HUAWEI_IAM_DEMO=true` 时演示 JWT |
| GET | `/api/datasets/` | Bearer | 列表 |
| POST | `/api/datasets/` | Bearer | 创建 |
| GET | `/api/datasets/{id}` | Bearer | 数据集详情 |
| GET | `/api/datasets/{id}/images` | Bearer | 图片列表 |
| POST | `/api/datasets/{id}/images` | Bearer | 上传 |
| GET | `/api/datasets/{id}/images/{image_id}/presign` | Bearer | 预签名/媒体 URL |
| GET | `/api/datasets/{id}/export?format=json\|coco` | Bearer | 导出（coco 为 stub） |
| GET | `/api/datasets/{id}/tasks` | Bearer | 标注任务列表 |
| PATCH | `/api/datasets/{id}/tasks/{task_id}` | Bearer | 更新任务状态 |
| POST | `/api/datasets/{id}/annotations` | Bearer | 保存矩形框标注 JSON |
| GET | `/api/models/` | Bearer | 模型文件列表 |
| POST | `/api/models/upload` | Bearer | 上传 |
| GET | `/api/models/{model_id}/presign-download` | Bearer | 下载 URL |
| GET | `/api/train/repos` | Bearer | CodeArts 绑定列表 |
| POST | `/api/train/repos` | Bearer | 创建绑定 |
| GET | `/api/task-templates` | Bearer | TrainStudio 任务模板 |
| POST | `/api/task-specs/validate` | Bearer | 校验低代码训练任务规格 |
| POST | `/api/task-specs/validate-yolo` | Bearer | 校验本地 YOLO 数据集结构 |
| POST | `/api/pipelines/preview` | Bearer | 生成 Pipeline Preview |
| POST | `/api/pipelines/dry-run` | Bearer | 生成 Provider dry-run 命令，不执行训练 |
| POST | `/api/pipelines/jobs` | Bearer | 从 TrainStudio spec 创建 queued TrainingJob，并保存 spec/preview/dry-run 快照 |
| GET | `/api/compute/skus` | Bearer | 模拟算力 SKU 列表，可按 `provider` / `chip` 过滤；`provider` 支持 `autodl`、`huawei_cloud`、`aliyun_cloud` |
| GET | `/api/compute/providers/status` | Bearer | Provider 模式、就绪项与缺失项；不返回密钥值 |
| GET | `/api/compute/account` | Bearer | 查询当前用户模拟余额；首次访问创建 100 CNY 初始余额 |
| POST | `/api/compute/account/dev-grant` | Bearer | 开发用模拟充值，body: `{ amount_cny }` |
| POST | `/api/compute/quote` | Bearer | 按 TrainStudio task spec、Provider、显卡和时长返回 SKU、运行环境、预估费用、替代 SKU |
| POST | `/api/compute/sessions` | Bearer | 默认创建模拟会话；双开关开启且配置完整时可提交 AutoDL create |
| GET | `/api/compute/sessions/{session_id}` | Bearer | 查询算力会话 |
| POST | `/api/compute/sessions/{session_id}/stop` | Bearer | 只结算模拟 `running` 会话；当前不会调用真实 Provider stop/release |
| GET | `/api/jobs/` | Bearer | 当前用户训练任务列表 |
| POST | `/api/jobs/` | Bearer | 创建训练任务 |
| GET | `/api/jobs/{job_id}` | Bearer | 单任务详情 |
| PATCH | `/api/jobs/{job_id}` | Bearer | 更新状态 / commit / checkpoint |
| POST | `/api/jobs/{job_id}/start` | Bearer | 控制面：标记本地任务 `running`（不启训练进程） |
| POST | `/api/jobs/{job_id}/migrate` | Bearer | 本地 → 云端（`mode=cloud`, `status=queued`） |
| POST | `/api/jobs/agent/claim` | Agent | 领取下一条 queued 任务并标记 running |
| POST | `/api/jobs/{job_id}/metrics` | Agent | 上报指标 → Socket `job:metrics` |
| POST | `/api/jobs/{job_id}/logs` | Agent | 上报日志 → Socket `job:log` |
| POST | `/api/jobs/{job_id}/finish` | Agent | 写入成功/失败终态、摘要与可选 checkpoint |
| POST | `/api/model/dsl/translate` | **无** | DSL → stub PyTorch |
| POST | `/api/model/workflow/validate` | **无** | 工作流图校验 |
| GET | `/api/media/dataset-image?tk=` | 媒体 JWT | 本地图片流 |
| GET | `/api/media/model-file?tk=` | 媒体 JWT | 本地模型文件流 |
| GET | `/api/copilot/sessions` | Bearer | Copilot 会话列表 |
| POST | `/api/copilot/sessions` | Bearer | 创建会话（可选 `goal`） |
| GET | `/api/copilot/sessions/{id}` | Bearer | 会话详情（含 `pipeline_config`、待审批） |
| PATCH | `/api/copilot/sessions/{id}` | Bearer | 重命名会话（`goal_text`） |
| DELETE | `/api/copilot/sessions/{id}` | Bearer | 删除会话 |
| POST | `/api/copilot/sessions/{id}/messages` | Bearer | 发送消息，运行 LangGraph 一轮 |
| POST | `/api/copilot/sessions/{id}/messages/stream` | Bearer | 同上，SSE 流式事件 |
| POST | `/api/copilot/sessions/{id}/approve` | Bearer | 批准/拒绝敏感工具（`action_id`, `approved`） |
| GET | `/api/copilot/llm/status` | Bearer | LLM 配置与 Provider 列表 |
| POST | `/api/copilot/llm/test` | Bearer | 探测 LLM 连通性 |
| GET | `/api/agent/status` | 无 | 实验性 WAVE Agent 工具统计 |
| POST | `/api/agent/chat` | Bearer | 实验性对话入口；当前配置契约未闭环 |
| GET/POST | `/api/agent/proposals/*` | Bearer | 提案查询、批准与拒绝 |
| GET/POST/PATCH | `/api/marketplace/assets*` | Bearer | 市场资源列表、草稿、更新、发布与收藏 |
| GET/POST | `/api/marketplace/community/threads*` | Bearer | 社区主题与回复 |
| GET | `/api/workspaces/` | Bearer | 工作区列表（无则自动创建默认）；含 `plan_tier` |
| GET | `/api/workspaces/{slug}/tier` | Bearer | 档位 + `workspace_tier_config` + `upgrade_url` |
| PATCH | `/api/workspaces/{slug}/tier` | Bearer admin | 切换 `standard` / `business`（降级冲突 409） |
| PATCH | `/api/workspaces/{slug}/tier/config` | Bearer admin | Business 配置（Standard 调用返回 402） |
| GET | `/api/workspaces/{slug}/usage` | Bearer | 本月额度用量（Copilot 会话 + 训练任务计数） |
| GET | `/api/workspaces/{slug}/members` | Bearer | 成员列表 |
| POST | `/api/workspaces/{slug}/members` | Bearer | 按用户名邀请成员 |
| DELETE | `/api/workspaces/{slug}` | Bearer admin | 永久删除工作区及 scoped 资源 |
| GET | `/api/workspaces/{slug}/trash` | Bearer | 回收站：`type` 为 `workflow`（`deleted_at`）或 `project`（`archived_at`），按删除时间倒序 |
| POST | `/api/workspaces/{slug}/trash/{item_type}/{item_id}/restore` | Bearer | 恢复回收站项；`item_type` 支持 `workflow`、`project` |
| DELETE | `/api/workspaces/{slug}/trash/{item_type}/{item_id}` | Bearer | 永久删除回收站项（purge） |
| GET | `/api/workspaces/{slug}/projects/folders` | Bearer | 列出文件夹（`?parent=` 按父 slug 过滤，缺省为根级） |
| GET | `/api/workspaces/{slug}/projects/folders/{folder_slug}` | Bearer | 文件夹详情 |
| POST | `/api/workspaces/{slug}/projects/folders` | Bearer | 创建文件夹（支持 `parent_slug` / `parent_id`） |
| PUT | `/api/workspaces/{slug}/projects/folders/{folder_slug}` | Bearer | 更新文件夹名称/描述/排序 |
| DELETE | `/api/workspaces/{slug}/projects/folders/{folder_slug}` | Bearer | 删除文件夹；body `project_action`: `move_to_parent`（项目与子文件夹上移）或 `archive`（归档子树内全部项目并删除子文件夹） |
| GET | `/api/workspaces/{slug}/projects` | Bearer | 项目列表；无 `group` 时仅根级（`folder_id IS NULL`）；`?group={folder_slug}` 为文件夹内项目 |
| POST | `/api/logs/report` | 无 / Bearer | 前端错误上报；查询见 `GET /api/logs/`（需登录） |
| GET | `/api/workspaces/{slug}/teams/{team_slug}` | Bearer | 团队详情 |
| GET/POST | `/api/workspaces/{slug}/teams/{team_slug}/members` | Bearer | 团队成员 |
| GET/PUT | `/api/workspaces/{slug}/teams/{team_slug}/projects/{project_slug}` | Bearer | 团队项目权限 |
| DELETE | `/api/workflows/{url_slug}` | Bearer | 软删除工作流（进入回收站） |
| GET | `/api/activity/` | Bearer | 最近动态（`?limit=20`） |

> **命名**：仓库同时存在 **Copilot**（`/api/copilot`）、实验性 **WAVE Agent**（`/api/agent`）和 **Training Agent**（`X-Agent-Token` 领取/上报/完成）三套机制。边界见 [project-progress.md](project-progress.md) 和 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 统一响应约定

多数业务接口返回 JSON 信封：

```json
{ "ok": true, "data": { ... } }
```

失败时常见：

```json
{ "ok": false, "error": "描述" }
```

或 FastAPI `HTTPException`（如 401 `detail: "未登录"`）。

**租户档位**（402/403/409）见 [tenant-tiers.md](tenant-tiers.md)；`code` 字段如 `TIER_REQUIRED`、`FEATURE_NOT_ENABLED`。

前端通过 `unwrapApi()`（`frontend/src/api/client.ts`）解析 `ok` 字段；402 由全局拦截器弹出升级引导。

## 认证

- **Bearer JWT**：`dependencies.get_current_user` 解析 `Authorization: Bearer <token>`，`sub` 为用户 id（整数）。
- **签发**：`auth_utils.create_access_token`，HS256，`JWT_SECRET`。
- **媒体访问**：`create_media_token` / `decode_media_token`（`typ=media`），供 `<img src>` 无 Header 场景；见 [integrations.md](integrations.md)。
- **训练 Agent**：`dependencies.verify_job_agent` — 已配置 `JOB_AGENT_SECRET` 时要求请求头 `X-Agent-Token`；未配置时仅开发环境允许 Bearer JWT 作为兜底。

### auth_utils 函数清单

| 函数 | 说明 |
|------|------|
| `hash_password(plain)` | bcrypt 哈希 |
| `verify_password(plain, hashed)` | 密码校验 |
| `create_access_token(subject, extra)` | 签发应用 JWT（exp=24h） |
| `decode_token_safe(token)` | 安全解码，失败返回 None |
| `create_media_token(storage_key, expires_seconds)` | 签发短期媒体 JWT（`typ=media`, `sk=storage_key`） |
| `decode_media_token(token)` | 解码媒体 token，返回 storage_key |

## 数据模型（`db_models.py`）

| 表 | 实体 | 要点 |
|----|------|------|
| `users` | `User` | `username`, `password_hash`, `iam_sub` |
| `datasets` | `Dataset` | `label_config_json` |
| `dataset_images` | `DatasetImage` | `storage_key` |
| `annotation_tasks` | `AnnotationTask` | `status`, `annotation_json` |
| `model_files` | `ModelFile` | 用户上传的模型 artifact |
| `codearts_bindings` | `CodeArtsBinding` | 训练仓库 URL/分支 |
| `training_jobs` | `TrainingJob` | `status`, `mode`, `git_commit`, `obs_checkpoint_key`, `db_meta_version`, `config_json`（TrainStudio spec/preview/dry-run 快照） |
| `billing_accounts` | `BillingAccount` | 用户模拟 CNY 余额与冻结金额 |
| `billing_ledgers` | `BillingLedger` | 模拟充值、冻结、扣费、释放等账变流水 |
| `compute_sessions` | `ComputeSession` | Provider、SKU、状态、实例 ID、运行环境快照、Provider payload、费用快照 |
| `marketplace_assets` 等 | `MarketplaceAsset` 等 | 市场资源、收藏、社区主题与回复 |
| `agent_sessions` / `agent_action_proposals` | `AgentSession` / `AgentActionProposal` | 实验性 Agent 会话与审批提案 |
| `executor_registrations` | `ExecutorRegistration` | Executor 设备注册、能力与心跳 |

### ORM 关系与约束

```mermaid
erDiagram
    users ||--o{ datasets : "owner_id"
    users ||--o{ model_files : "owner_id"
    users ||--o{ codearts_bindings : "owner_id"
    users ||--o{ training_jobs : "owner_id"
    users ||--o| billing_accounts : "owner_id"
    users ||--o{ billing_ledgers : "owner_id"
    users ||--o{ compute_sessions : "owner_id"
    training_jobs ||--o{ compute_sessions : "job_id"
    compute_sessions ||--o{ billing_ledgers : "session_id"
    datasets ||--o{ dataset_images : "dataset_id (cascade delete)"
    datasets ||--o{ annotation_tasks : "dataset_id (cascade delete)"
    dataset_images ||--o| annotation_tasks : "image_id (1:1, unique)"
```

- **级联删除**：删除 Dataset 时自动删除关联的 DatasetImage 和 AnnotationTask。
- **1:1 关系**：每个 DatasetImage 最多对应一个 AnnotationTask（`image_id` 有 unique 约束）。
- **数据隔离**：所有业务查询均校验 `owner_id == current_user.id`，非所有者返回 404。
- **算力市场第一版**：余额、计费、SKU 与库存仍是模拟数据。AutoDL create 只有在 live 模式和显式 real-create 开关同时开启时才会发送；其余生命周期与华为云/阿里云创建未接。所有 Provider 密钥只允许保存在服务端。

### AnnotationTask 状态机

| 状态 | 含义 | 触发方式 |
|------|------|----------|
| `pending` | 待标注 | 创建图片时自动创建 |
| `in_progress` | 标注中 | 前端进入标注页时 |
| `completed` | 已完成 | 保存标注后 |
| `skipped` | 已跳过 | 用户主动跳过 |

### TrainingJob 状态与模式

| 字段 | 取值 | 说明 |
|------|------|------|
| `status` | `queued` \| `running` \| `succeeded` \| `failed` \| `paused` | 任务生命周期 |
| `mode` | `local` \| `cloud` | `migrate` 后变为 `cloud` 并重新 `queued`；TrainStudio 云 provider 创建时直接写 `cloud` |
| `config_json` | JSON 字符串 | 普通 `/api/jobs` 创建时保存 `hyperparams`；`/api/pipelines/jobs` 保存 `source=\"train_studio\"`、`task_spec`、`pipeline_preview`、`dry_run`、`warnings` |

## Socket.IO 与 Agent 上报

依赖：`python-socketio`（见仓库根 `requirements.txt`）。

```mermaid
sequenceDiagram
  participant SPA as 浏览器
  participant SIO as Socket.IO
  participant API as FastAPI
  participant Agent as 训练 Agent

  SPA->>SIO: connect(auth.token=JWT)
  SIO->>SIO: enter room user:{owner_id}
  Agent->>API: POST /api/jobs/{id}/metrics|logs<br/>X-Agent-Token
  API->>SIO: emit job:metrics / job:log
  SIO-->>SPA: connectionStore 更新
```

| 房间 | 成员 | 用途 |
|------|------|------|
| `user:{user_id}` | 该用户所有已连接客户端 | 默认接收该用户全部任务事件 |
| `job:{job_id}` | 显式 `job_subscribe` 的客户端 | 按任务过滤（可选） |

**Socket 事件（服务端 → 客户端）**

| 事件 | 载荷 | 说明 |
|------|------|------|
| `job:metrics` | `{ epoch, loss, lr, job_id? }` | 训练指标 |
| `copilot:event` | `{ session_id, type, ... }` | Copilot 图节点进度（发往 `user:{id}` 房间） |
| `activity:updated` | 活动项摘要 | 预留：任务/会话状态变更推送 |
| `job:log` | `{ line, job_id? }` | 日志行 |

**Socket 事件（客户端 → 服务端）**

| 事件 | 载荷 | 说明 |
|------|------|------|
| `job_subscribe` | `{ job_id }` | 加入 `job:{id}`（须拥有该任务） |
| `job_unsubscribe` | `{ job_id }` | 离开任务房间 |

**Agent HTTP 上报**

```bash
# 需配置 JOB_AGENT_SECRET，请求头 X-Agent-Token
curl -X POST http://127.0.0.1:5000/api/jobs/<JOB_ID>/metrics \
  -H "X-Agent-Token: $JOB_AGENT_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"epoch": 1, "loss": 0.52, "lr": 0.001}'

curl -X POST http://127.0.0.1:5000/api/jobs/<JOB_ID>/logs \
  -H "X-Agent-Token: $JOB_AGENT_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"line": "epoch=1 loss=0.52"}'
```

本地演示脚本：`backend/scripts/agent_ingest_demo.py`（见 [development-and-ci.md](development-and-ci.md)）。

> **注意**：未使用 `asgi_app` 启动时，REST API 仍可用，但 Socket.IO 与监控页实时推送不可用。

## 文件上传与预签名流程

### 上传（以数据集图片为例）

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as FastAPI
    participant OBS as Huawei OBS (optional)
    participant FS as Local FS

    FE->>API: POST /api/datasets/{id}/images (multipart)
    API->>API: 生成 storage_key = {prefix}/{uuid12}_{filename}
    alt OBS 已配置
        API->>OBS: put_object_bytes(storage_key, data)
    else OBS 未配置
        API->>FS: write_local_file(storage_key, data)
    end
    API->>API: 创建 DatasetImage + AnnotationTask
    API-->>FE: { ok: true, data: { image_id, task_id } }
```

### 预签名下载

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as FastAPI
    participant OBS as Huawei OBS (optional)

    FE->>API: GET /api/datasets/{id}/images/{img_id}/presign
    alt OBS 已配置
        API->>OBS: presign_get_url(storage_key)
        API-->>FE: { url: "https://obs...?Signature=...", expires_at }
    else OBS 未配置
        API->>API: create_media_token(storage_key) → tk
        API-->>FE: { url: "/api/media/dataset-image?tk=...", expires_at }
    end
    FE->>FE: <img src={url} />
```

- `storage_key` 格式：`{prefix}/{uuid12}_{sanitized_filename}`（由 `storage_local.new_storage_key` 生成）。
- 媒体 token 有效期默认 24 小时，`typ=media`，载荷含 `sk`（storage_key）。

## 扩展新路由（惯例）

1. 在 `backend/app/routers/` 新建或扩展模块，定义 `router = APIRouter()`。
2. 需登录端点注入：`user: Annotated[User, Depends(get_current_user)]`。
3. 在 `main.py` 的 `api` 上 `include_router(..., prefix="...", tags=[...])`。
4. 若涉及新表，在 `db_models.py` 增加模型（注意：当前使用 `create_all`，生产若 DBA 管 DDL 需自行迁移）。
5. 在 `backend/tests/` 补充 pytest。

## CORS

`main.py` 中 `CORSMiddleware` 的 `allow_origins` 从 `Settings.cors_origins` 读取，默认 `["*"]`。生产环境应通过环境变量 `CORS_ORIGINS` 配置为具体域名。

## 结构化日志

后端使用 `structlog` 输出结构化日志（开发环境彩色文本，生产环境 JSON）。

**用法**：
```python
from app.logging import get_logger
logger = get_logger("app.routers.auth")
logger.info("user_login", user_id=123, provider="local")
```

**请求日志中间件**自动记录每个请求的方法、路径、状态码和耗时（ms）。轮询端点（如 `GET /api/jobs`）的日志被过滤。

**持久化**：`data/logs/` 下 `app.log` / `error.log` / `access.log`（按大小滚动）；WARNING+ 异步写入 `system_logs` 表（`ensure_system_logs_schema`）。项目/团队 slug 冲突时使用 `{base}-{12位随机}`，不再使用 `-1`、`-2` 序号后缀。

## 生产部署

生产部署配置位于 `deploy/` 目录：

| 文件 | 用途 |
|------|------|
| `deploy/Dockerfile` | 多阶段构建（Node 构建前端 + Python 运行后端），使用 Gunicorn + UvicornWorker |
| `deploy/docker-compose.prod.yml` | 生产环境 Docker Compose 编排 |
| `deploy/nginx/nginx.conf` | Nginx 反向代理配置（含 Socket.IO WebSocket 升级） |
| `deploy/systemd/acvp-cloud.service` | Systemd 服务文件（裸机部署） |

### Docker 部署

```bash
# 构建镜像
docker build -f deploy/Dockerfile -t acvp-cloud:latest .

# 运行
docker run -p 5000:5000 --env-file .env acvp-cloud:latest

# 或使用 compose
docker compose -f deploy/docker-compose.prod.yml up -d
```

### 裸机部署（Systemd）

```bash
# 1. 创建虚拟环境并安装依赖
cd /opt/acvp-cloud/backend
python -m venv ../.venv
source ../.venv/bin/activate
pip install -r ../requirements.txt

# 2. 安装 Systemd 服务
sudo cp deploy/systemd/acvp-cloud.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable acvp-cloud
sudo systemctl start acvp-cloud

# 3. 配置 Nginx
sudo cp deploy/nginx/nginx.conf /etc/nginx/sites-available/acvp-cloud
sudo ln -s /etc/nginx/sites-available/acvp-cloud /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 相关文档

- [copilot.md](copilot.md) — LangGraph Copilot、审批流、Tool 与白名单脚本
- [integrations.md](integrations.md) — OIDC、OBS、媒体 token
- [configuration.md](configuration.md) — `Settings` 与环境变量
- [architecture-overview.md](architecture-overview.md) — stub 清单
- [development-and-ci.md](development-and-ci.md) — 启动与部署命令
