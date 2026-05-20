# 外部集成（华为云与媒体访问）

## Scope

- **覆盖**：华为 IAM/OIDC 登录流、OBS 与本地存储回退、CodeArts、媒体 JWT。
- **不覆盖**：通用 JWT 登录实现细节（见 [backend.md](backend.md)）、前端回调页 UI（见 [frontend.md](frontend.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `backend/app/routers/auth.py` | 登录、注册、华为 OIDC |
| `backend/app/services/oidc.py` | 发现文档、JWKS、验签 |
| `backend/app/services/obs.py` | OBS 预签名 |
| `backend/app/storage_local.py` | 本地 `data/files` |
| `backend/app/routers/media.py` | 本地文件 HTTP 代理 |
| `backend/app/auth_utils.py` | 应用 JWT、媒体 token |
| `backend/app/services/codearts.py` | CodeArts 仓库 API |
| `frontend/src/pages/AuthCallback.tsx` | OIDC 回调页 |

## When to read

- 配置华为云账号、排查登录/图片无法显示、切换 OBS 与本地存储时。

---

## 华为 IAM / OIDC

### 配置项（环境变量 → `Settings`）

| 变量 | 字段 |
|------|------|
| `OIDC_ISSUER` | `oidc_issuer` |
| `OIDC_CLIENT_ID` | `oidc_client_id` |
| `OIDC_CLIENT_SECRET` | `oidc_client_secret` |
| `OIDC_REDIRECT_URI` | `oidc_redirect_uri`（如 `http://127.0.0.1:5173/auth/callback`） |
| `OIDC_*_ENDPOINT` / `OIDC_JWKS_URI` | 发现失败时的手工覆盖 |
| `HUAWEI_IAM_DEMO` | `huawei_iam_demo` — 开发演示，不走真实 IdP |

### 授权码流程

```mermaid
sequenceDiagram
  participant SPA as Frontend SPA
  participant API as FastAPI /api/auth
  participant IdP as Huawei IAM OIDC
  participant DB as Database

  SPA->>API: GET /huawei/authorize
  API-->>SPA: authorization_url
  SPA->>IdP: 浏览器跳转登录
  IdP-->>SPA: redirect ?code=...
  SPA->>API: POST /huawei/token { code }
  API->>IdP: token endpoint 换 id_token
  API->>IdP: JWKS 验签 id_token / userinfo
  API->>DB: 按 iam_sub 创建或更新 User
  API-->>SPA: access_token 应用 JWT
```

### 演示模式

`HUAWEI_IAM_DEMO=true` 时：

- `GET /api/auth/huawei/authorize` 返回 `mode: demo` 提示。
- 前端应调用 `POST /api/auth/huawei/demo` 获取演示 JWT（仅开发）。

### 实现要点（`services/oidc.py`）

- `load_oidc_endpoints`：拉取 `/.well-known/openid-configuration` 或用手工端点。
- `verify_id_token`：JWKS 验签。
- `fetch_userinfo`：可选补充用户信息。

---

## 对象存储（OBS）与本地回退

### 判定逻辑（`services/obs.py`）

`obs_configured()` 为真需同时配置：`HW_AK`、`HW_SK`、`OBS_BUCKET`。

| 场景 | 上传 | 访问 URL |
|------|------|----------|
| OBS 已配置 | 写入 OBS `storage_key` | `presign_get_url` 返回 HTTPS |
| OBS 未配置 | `storage_local.py` 写入 `DATA_DIR` | `presign` 返回 `/api/media/dataset-image?tk=...` |

相关环境变量：`HW_AK`, `HW_SK`, `HW_REGION`, `OBS_BUCKET`, `OBS_ENDPOINT`。

### OBS 函数清单（`services/obs.py`）

| 函数 | 说明 |
|------|------|
| `obs_configured()` | 检查 AK + SK + Bucket 是否均已配置 |
| `presign_get_url(storage_key, expires_seconds)` | 生成 GET 预签名 URL，未配置 OBS 返回 None |
| `presign_put_url(storage_key, expires_seconds)` | 生成 PUT 预签名 URL |
| `put_object_bytes(storage_key, data, content_type)` | 直接上传字节到 OBS |
| `expires_at_iso(seconds)` | 返回 UTC 过期时间 ISO 字符串 |

OBS 连接端点格式：`https://obs.{region}.myhuaweicloud.com`。

### 本地存储（`storage_local.py`）

| 函数 | 说明 |
|------|------|
| `ensure_data_dirs()` | 创建 `data_dir` 和 SQLite 所在目录 |
| `local_path_for_key(storage_key)` | 将 storage_key 转换为本地绝对路径，**防路径穿越** |
| `write_local_file(rel_key, data, content_type)` | 写入本地文件（自动创建父目录） |
| `new_storage_key(prefix, filename)` | 生成存储 key：`{prefix}/{uuid12}_{sanitized_filename}` |

- 默认目录：`backend/data/files`（由 `DATA_DIR` 或 `Settings.data_dir` 控制）。
- 路径拼接防穿越；`ensure_data_dirs()` 在应用启动时创建目录。

---

## 媒体 JWT（无 Bearer 的图片访问）

浏览器 `<img>` 无法带 `Authorization`，因此对**本地文件**使用短期媒体令牌：

1. 已登录用户请求 `presign` 类接口。
2. 后端 `create_media_token(storage_key)` 签发 JWT（`typ=media`, `sk=storage_key`）。
3. 前端使用 `/api/media/dataset-image?tk=...` 或 `model-file?tk=...`。
4. `media.py` 用 `decode_media_token` 校验后流式返回文件。

应用登录 JWT 与媒体 JWT 共用 `JWT_SECRET`，载荷字段不同。

---

## CodeArts / 训练仓库

| 变量 | 说明 |
|------|------|
| `CODEARTS_BASE_URL` | 如 `https://devcloud.cn-north-4.huaweicloud.com` |
| `CODEARTS_TOKEN` | API 访问令牌 |

- `GET/POST /api/train/repos`：持久化 `CodeArtsBinding`，并尝试拉取仓库元数据。
- `services/codearts.py`：有 token 时请求 DevCloud API；否则返回 **stub** 元数据（分支、描述等占位）。

### CodeArts 函数清单（`services/codearts.py`）

| 函数 | 说明 |
|------|------|
| `list_repo_branches_stub(repo_url)` | 未配置 API 时返回占位分支列表 |
| `fetch_repo_metadata(repo_url)` | 异步获取仓库元数据：配置了 token 则调用 DevCloud API，否则返回 stub |

API 调用：`GET {codearts_base_url}/v4/repos` + `PRIVATE-TOKEN` header。

**无真实训练任务调度**；监控页主要消费前端 UI 与占位 jobs API。

---

## WAVE Agent（平台助手）

| 能力 | 路径 / 模块 |
|------|-------------|
| Agent 对话 | `POST /api/agent/chat`（Bearer） |
| 审批提案 | `GET/POST /api/agent/proposals/*` |
| 工具集 | `backend/app/agent/tools/`（Tier 0/1/2 共 36 个） |
| LangGraph 编排 | `backend/app/agent/graph.py` |
| 规则路由（无 LLM） | `backend/app/agent/runner.py` |
| 本地 Executor | Socket.IO `executor_register` / `command.exec` |

### 环境变量

| 变量 | 说明 |
|------|------|
| `LLM_API_KEY` | 配置后启用 LangGraph + LLM；未配置则用关键词规则调用只读工具 |
| `LLM_MODEL` | 默认 `gpt-4o` |
| `EXECUTOR_TOKEN_SECRET` | 本地 Executor 认证（可选） |

### 审批门控（Tier 2）

修改代码、配置文件、启动训练、安装依赖等操作通过 `propose_*` 工具生成 `AgentActionProposal`，用户在 Web **AI Agent** 页或 `POST .../approve` 批准后才执行。详见 [agent-executor-protocol.md](agent-executor-protocol.md)。

### Socket 事件（Agent 相关）

| 事件 | 方向 | 说明 |
|------|------|------|
| `agent:proposal` | 服务端 → 浏览器 | 新审批提案 |
| `executor_register` | Executor → 服务端 | 设备注册 |
| `command.exec` | 服务端 → Executor | 下发命令 |
| `executor_command_result` | Executor → 服务端 | 执行结果 |

---

## 数据库（GaussDB / 云库）

通过 `DATABASE_URL` 连接，可选 `DATABASE_SSL_CA`、`DATABASE_POOL_RECYCLE_SECONDS`。

示例见 [configuration.md](configuration.md)。SQLite 为默认，数据文件位于 `backend/data/app.db`。

---

## 相关文档

- [configuration.md](configuration.md) — 完整环境变量表
- [backend.md](backend.md) — `/api/auth`、`/api/media` 端点
- [frontend.md](frontend.md) — `/auth/callback`
