# 后端架构（FastAPI）

## Scope

- **覆盖**：`backend/` 目录结构、路由表、认证依赖、响应格式、ORM 关系、存储策略、扩展新 API 的惯例。
- **不覆盖**：华为 OIDC/OBS 实现细节（见 [integrations.md](integrations.md)）、前端调用方式（见 [frontend.md](frontend.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `backend/app/main.py` | 应用实例、`/api` 路由注册、lifespan 建表 |
| `backend/app/config.py` | `Settings` 与环境变量 |
| `backend/app/database.py` | Engine、Session、`get_db` |
| `backend/app/db_models.py` | ORM 模型 |
| `backend/app/dependencies.py` | `get_current_user` |
| `backend/app/auth_utils.py` | 密码哈希、JWT、媒体 token |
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
│   ├── main.py           # FastAPI 入口
│   ├── config.py         # Settings（读根目录 .env）
│   ├── database.py       # SQLAlchemy
│   ├── db_models.py      # ORM
│   ├── dependencies.py   # Bearer → User
│   ├── auth_utils.py
│   ├── storage_local.py  # 本地 data/files
│   ├── routers/          # auth, datasets, models, train, jobs, editor, media
│   └── services/         # oidc, obs, codearts
├── Dockerfile
└── tests/
```

## 启动与生命周期

- **运行**：`uvicorn app.main:app --host 0.0.0.0 --port 5000`（工作目录为 `backend/`）。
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
| GET | `/api/jobs/` | **无** | 占位任务列表 |
| POST | `/api/jobs/{job_id}/migrate` | **无** | 占位迁移 |
| POST | `/api/model/dsl/translate` | **无** | DSL → stub PyTorch |
| POST | `/api/model/workflow/validate` | **无** | 工作流图校验 |
| GET | `/api/media/dataset-image?tk=` | 媒体 JWT | 本地图片流 |
| GET | `/api/media/model-file?tk=` | 媒体 JWT | 本地模型文件流 |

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

### ORM 关系与约束

```mermaid
erDiagram
    users ||--o{ datasets : "owner_id"
    users ||--o{ model_files : "owner_id"
    users ||--o{ codearts_bindings : "owner_id"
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

`main.py` 中 `CORSMiddleware` 允许 `allow_origins=["*"]`（开发友好；生产应收紧）。

## 相关文档

- [integrations.md](integrations.md) — OIDC、OBS、媒体 token
- [configuration.md](configuration.md) — `Settings` 与环境变量
- [architecture-overview.md](architecture-overview.md) — stub 清单
