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
| `backend/app/db_models.py` | ORM 模型 |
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
│   ├── logging.py        # structlog 结构化日志初始化
│   ├── storage_local.py  # 本地 data/files
│   ├── routers/          # auth, datasets, models, train, jobs, editor, media
│   └── services/         # oidc, obs, codearts, jobs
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
| `/api/model` | `routers/editor.py` | model（图编辑，非 models） |
| `/api/media` | `routers/media.py` | media |
| `/api/copilot` | `routers/copilot.py` | copilot（LangGraph 全流程助手） |
| `/api/workspaces` | `routers/workspaces.py` | workspaces |
| `/api/workspaces/{slug}/teams` | `routers/teams.py` | teams |
| `/api/workspaces/{slug}/projects` | `routers/projects.py` | projects |
| `/api/workspaces/{slug}/roles` | `routers/custom_roles.py` | custom_roles |

## 数据库迁移（Alembic）

- 配置：`backend/alembic.ini`、`backend/alembic/env.py`（读取根目录 `.env` 的 `DATABASE_URL`）。
- 生成迁移：`cd backend && python -m alembic revision --autogenerate -m "message"`
- 应用迁移：`cd backend && python -m alembic upgrade head`
- 本地/测试仍可用 `lifespan` 中的 `create_all`；生产建议以 Alembic 为准。

## 工作区权限解析

`app/services/permission_resolver.py` 中 `resolve_project_permission(db, user_id, project_id)` 优先级：

1. 工作区 `owner_id` 或成员角色 `owner`/`admin` → `admin`
2. `ProjectCollaborator` 直接权限
3. 用户所属团队的 `TeamProjectPermission` 取最大
4. 工作区成员默认（`member` + public/internal → read；`viewer` + public → read）
5. `FolderPermission` 封顶（含 `none` 时拒绝；否则取文件夹 granted 上限）
6. `CustomRole.permissions.project` JSON 封顶

项目写操作依赖：`dependencies.require_project_read|write|admin`。

## 完整端点表

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| GET | `/health` | 无 | 健康检查 |
| POST | `/api/auth/login` | 无 | 表单登录 |
| POST | `/api/auth/register` | 无 | 注册 |
| GET | `/api/auth/huawei/authorize` | 无 | OIDC 授权 URL |
| POST | `/api/auth/huawei/token` | 无 | code 换应用 JWT |
| POST | `/api/auth/huawei/demo` | 无 | `HUAWEI_IAM_DEMO=true` 时演示 JWT |
| GET | `/api/datasets/` | Bearer | 列表 |
| POST | `/api/datasets/` | Bearer | 创建 |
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
| GET | `/api/jobs/` | Bearer | 当前用户训练任务列表 |
| POST | `/api/jobs/` | Bearer | 创建训练任务 |
| GET | `/api/jobs/{job_id}` | Bearer | 单任务详情 |
| PATCH | `/api/jobs/{job_id}` | Bearer | 更新状态 / commit / checkpoint |
| POST | `/api/jobs/{job_id}/start` | Bearer | 控制面：标记本地任务 `running`（不启训练进程） |
| POST | `/api/jobs/{job_id}/migrate` | Bearer | 本地 → 云端（`mode=cloud`, `status=queued`） |
| POST | `/api/jobs/{job_id}/metrics` | Agent | 上报指标 → Socket `job:metrics` |
| POST | `/api/jobs/{job_id}/logs` | Agent | 上报日志 → Socket `job:log` |
| POST | `/api/model/dsl/translate` | **无** | DSL → stub PyTorch |
| POST | `/api/model/workflow/validate` | **无** | 工作流图校验 |
| GET | `/api/media/dataset-image?tk=` | 媒体 JWT | 本地图片流 |
| GET | `/api/media/model-file?tk=` | 媒体 JWT | 本地模型文件流 |
| POST | `/api/workspaces/` | Bearer | 创建工作区 |
| GET | `/api/workspaces/` | Bearer | 当前用户工作区列表 |
| GET | `/api/workspaces/{slug}` | Bearer | 工作区详情 |
| PUT | `/api/workspaces/{slug}` | Bearer admin | 更新工作区 |
| DELETE | `/api/workspaces/{slug}` | Bearer owner | 删除工作区 |
| GET | `/api/workspaces/{slug}/members` | Bearer | 成员列表 |
| PUT | `/api/workspaces/{slug}/members/{user_id}/role` | Bearer admin | 修改成员角色 |
| DELETE | `/api/workspaces/{slug}/members/{user_id}` | Bearer admin | 移除成员 |
| POST | `/api/workspaces/{slug}/invites` | Bearer admin | 创建邀请 |
| GET | `/api/workspaces/{slug}/invites` | Bearer admin | 待处理邀请 |
| DELETE | `/api/workspaces/{slug}/invites/{token}` | Bearer admin | 撤销邀请 |
| POST | `/api/workspaces/join/{token}` | Bearer | 接受邀请 |
| POST | `/api/workspaces/{slug}/teams/` | Bearer admin | 创建团队 |
| GET | `/api/workspaces/{slug}/teams/` | Bearer | 团队列表（secret 过滤） |
| GET | `/api/workspaces/{slug}/teams/{team_slug}` | Bearer | 团队详情 |
| PUT | `/api/workspaces/{slug}/teams/{team_slug}` | Bearer maintainer/admin | 更新团队 |
| DELETE | `/api/workspaces/{slug}/teams/{team_slug}` | Bearer admin | 删除团队 |
| GET | `/api/workspaces/{slug}/teams/{team_slug}/members` | Bearer | 团队成员 |
| POST | `/api/workspaces/{slug}/teams/{team_slug}/members` | Bearer maintainer/admin | 添加成员 |
| PUT | `/api/workspaces/{slug}/teams/{team_slug}/members/{user_id}/role` | Bearer maintainer/admin | 修改团队角色 |
| DELETE | `/api/workspaces/{slug}/teams/{team_slug}/members/{user_id}` | Bearer maintainer/admin | 移除成员 |
| GET | `/api/workspaces/{slug}/teams/{team_slug}/projects` | Bearer | 团队项目权限矩阵 |
| PUT | `/api/workspaces/{slug}/teams/{team_slug}/projects/{project_slug}` | Bearer admin | 设置团队项目权限 |
| DELETE | `/api/workspaces/{slug}/teams/{team_slug}/projects/{project_slug}` | Bearer admin | 移除团队项目权限 |
| POST | `/api/workspaces/{slug}/projects/` | Bearer | 创建项目 |
| GET | `/api/workspaces/{slug}/projects/` | Bearer | 项目列表（按权限过滤） |
| GET | `/api/workspaces/{slug}/projects/{project_slug}` | Bearer read+ | 项目详情 |
| PUT | `/api/workspaces/{slug}/projects/{project_slug}` | Bearer admin | 更新项目 |
| DELETE | `/api/workspaces/{slug}/projects/{project_slug}` | Bearer admin | 删除项目 |
| POST | `/api/workspaces/{slug}/projects/{project_slug}/archive` | Bearer admin | 归档 |
| POST | `/api/workspaces/{slug}/projects/{project_slug}/unarchive` | Bearer admin | 恢复 |
| POST | `/api/workspaces/{slug}/projects/{project_slug}/move` | Bearer write+ | 移入文件夹 |
| GET | `/api/workspaces/{slug}/projects/folders` | Bearer | 文件夹列表 |
| POST | `/api/workspaces/{slug}/projects/folders` | Bearer admin | 创建文件夹 |
| PUT | `/api/workspaces/{slug}/projects/folders/{id}` | Bearer admin | 更新文件夹 |
| DELETE | `/api/workspaces/{slug}/projects/folders/{id}` | Bearer admin | 删除文件夹 |
| GET | `/api/workspaces/{slug}/projects/folders/{id}/permissions` | Bearer admin | 文件夹权限 |
| PUT | `/api/workspaces/{slug}/projects/folders/{id}/permissions` | Bearer admin | 批量设置文件夹权限 |
| GET | `/api/workspaces/{slug}/projects/{project_slug}/collaborators` | Bearer read+ | 协作者列表 |
| PUT | `/api/workspaces/{slug}/projects/{project_slug}/collaborators/{user_id}` | Bearer admin | 设置协作者 |
| DELETE | `/api/workspaces/{slug}/projects/{project_slug}/collaborators/{user_id}` | Bearer admin | 移除协作者 |
| GET | `/api/workspaces/{slug}/roles/` | Bearer admin | 自定义角色列表 |
| POST | `/api/workspaces/{slug}/roles/` | Bearer admin | 创建自定义角色 |
| PUT | `/api/workspaces/{slug}/roles/{role_id}` | Bearer admin | 更新角色 |
| DELETE | `/api/workspaces/{slug}/roles/{role_id}` | Bearer admin | 删除角色 |
| GET | `/api/copilot/sessions` | Bearer | Copilot 会话列表 |
| POST | `/api/copilot/sessions` | Bearer | 创建会话（可选 `goal`） |
| GET | `/api/copilot/sessions/{id}` | Bearer | 会话详情（含 `pipeline_config`、待审批） |
| POST | `/api/copilot/sessions/{id}/messages` | Bearer | 发送消息，运行 LangGraph 一轮 |
| POST | `/api/copilot/sessions/{id}/messages/stream` | Bearer | 同上，SSE 流式事件 |
| POST | `/api/copilot/sessions/{id}/approve` | Bearer | 批准/拒绝敏感工具（`action_id`, `approved`） |

> **命名**：**Copilot**（LLM 编排）与 **Training Agent**（`X-Agent-Token` 上报 metrics/logs）是两套机制。Copilot 代码在 `backend/app/copilot/`；检查点 SQLite 默认 `backend/data/copilot_checkpoints.db`。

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

前端通过 `unwrapApi()`（`frontend/src/api/client.ts`）解析 `ok` 字段。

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
| `training_jobs` | `TrainingJob` | `status`, `mode`, `git_commit`, `obs_checkpoint_key`, `db_meta_version`, 可选 `wave_project_id` |
| `workspaces` | `Workspace` | `slug`, `owner_id`, `visibility` |
| `workspace_members` | `WorkspaceMember` | `role`, 可选 `custom_role_id` |
| `workspace_invites` | `WorkspaceInvite` | `token`, `expires_at`, `used_at` |
| `teams` | `Team` | `slug`, `visibility`（visible/secret） |
| `team_members` | `TeamMember` | `role`（maintainer/member） |
| `project_folders` | `ProjectFolder` | `position` 排序 |
| `projects` | `Project` | `slug`, `visibility`, `project_type`, `has_git` |
| `team_project_permissions` | `TeamProjectPermission` | 团队↔项目权限矩阵 |
| `project_collaborators` | `ProjectCollaborator` | 用户直接协作者 |
| `folder_permissions` | `FolderPermission` | 文件夹级 subject user/team |
| `custom_roles` | `CustomRole` | `permissions` JSON |
| `github_import_jobs` | `GithubImportJob` | GitHub 权限同步任务 |

`datasets` / `model_files` / `codearts_bindings` / `training_jobs` 含可选 **`wave_project_id`**（FK → `projects.id`）。`codearts_bindings.project_id` 仍为华为 CodeArts 项目 ID。

### ORM 关系与约束

```mermaid
erDiagram
    users ||--o{ datasets : "owner_id"
    users ||--o{ model_files : "owner_id"
    users ||--o{ codearts_bindings : "owner_id"
    users ||--o{ training_jobs : "owner_id"
    datasets ||--o{ dataset_images : "dataset_id (cascade delete)"
    datasets ||--o{ annotation_tasks : "dataset_id (cascade delete)"
    dataset_images ||--o| annotation_tasks : "image_id (1:1, unique)"
```

- **级联删除**：删除 Dataset 时自动删除关联的 DatasetImage 和 AnnotationTask。
- **1:1 关系**：每个 DatasetImage 最多对应一个 AnnotationTask（`image_id` 有 unique 约束）。
- **数据隔离**：所有业务查询均校验 `owner_id == current_user.id`，非所有者返回 404。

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
| `mode` | `local` \| `cloud` | `migrate` 后变为 `cloud` 并重新 `queued` |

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
