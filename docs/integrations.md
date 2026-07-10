# 外部集成（认证、存储与媒体访问）

## Scope

- **覆盖**：多 OAuth 提供商登录（华为 IAM/OIDC、GitHub、微信、华为账号）、OBS 与本地存储回退、CodeArts、媒体 JWT。
- **不覆盖**：通用 JWT 登录实现细节（见 [backend.md](backend.md)）、前端回调页 UI（见 [frontend.md](frontend.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `backend/app/routers/auth.py` | 登录、注册、所有 OAuth 端点 |
| `backend/app/services/oidc.py` | 华为 IAM 发现文档、JWKS、验签 |
| `backend/app/services/oauth_github.py` | GitHub OAuth 服务 |
| `backend/app/services/oauth_wechat.py` | 微信开放平台 OAuth 服务 |
| `backend/app/services/oauth_huawei_consumer.py` | 华为消费者账号 OAuth 服务 |
| `backend/app/services/obs.py` | OBS 预签名 |
| `backend/app/storage_local.py` | 本地 `data/files` |
| `backend/app/routers/media.py` | 本地文件 HTTP 代理 |
| `backend/app/auth_utils.py` | 应用 JWT、媒体 token |
| `backend/app/services/codearts.py` | CodeArts 仓库 API |
| `backend/app/realtime.py` | Socket.IO、`job:metrics` / `job:log` |
| `backend/app/routers/jobs.py` | 训练任务、迁移、Agent 上报 |
| `backend/scripts/agent_ingest_demo.py` | Agent 上报演示脚本 |
| `frontend/src/pages/AuthCallback.tsx` | 统一 OAuth 回调页 |
| `frontend/src/pages/Login.tsx` | 登录页（多 provider 按钮） |

## When to read

- 配置华为云账号、排查登录/图片无法显示、切换 OBS 与本地存储时。

---

## 认证架构概览

项目支持多种 OAuth 提供商，所有 OAuth 流程共享统一的用户解析逻辑：

```mermaid
flowchart TD
    A[用户点击 OAuth 登录] --> B[前端获取授权 URL]
    B --> C[浏览器跳转提供商登录页]
    C --> D[用户授权后回调]
    D --> E[前端用 code 换取应用 JWT]
    E --> F{_resolve_oauth_user}
    F -->|已有 OAuthAccount| G[返回关联用户]
    F -->|邮箱匹配| H[关联到现有用户]
    F -->|新用户| I[创建 User + OAuthAccount]
    G --> J[签发应用 JWT]
    H --> J
    I --> J
```

### 数据模型

- `User` 表：存储用户基本信息（username, email, avatar_url, password_hash）
- `OAuthAccount` 表：存储第三方登录绑定（provider, provider_user_id, email）
- 一个用户可绑定多个 OAuth 提供商
- 通过邮箱自动关联同一用户（不同提供商）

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

## GitHub OAuth

### GitHub 配置项

| 变量 | 说明 |
|------|------|
| `GITHUB_CLIENT_ID` | GitHub OAuth App Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App Client Secret |
| `GITHUB_REDIRECT_URI` | 回调地址，如 `http://localhost:5173/auth/callback?provider=github` |

### GitHub 申请步骤

1. 访问 https://github.com/settings/developers
2. 创建 OAuth App
3. Homepage URL 填 `http://localhost:5173`
4. Authorization callback URL 填 `http://localhost:5173/auth/callback?provider=github`

### GitHub 授权码流程

```mermaid
sequenceDiagram
  participant SPA as Frontend SPA
  participant API as FastAPI /api/auth
  participant GH as GitHub
  participant DB as Database

  SPA->>API: GET /github/authorize
  API-->>SPA: authorization_url
  SPA->>GH: 浏览器跳转 GitHub 登录
  GH-->>SPA: redirect ?code=...
  SPA->>API: POST /github/token { code }
  API->>GH: POST /login/oauth/access_token
  API->>GH: GET /api/user
  API->>DB: 按 github_id 创建或关联 User
  API-->>SPA: access_token 应用 JWT
```

### 用户信息

- GitHub 用户名 → `display_name`
- GitHub 头像 → `avatar_url`
- GitHub 邮箱 → `email`（用于跨 provider 关联）

---

## 微信开放平台登录

### 微信配置项

| 变量 | 说明 |
|------|------|
| `WECHAT_APP_ID` | 微信开放平台 AppID |
| `WECHAT_APP_SECRET` | 微信开放平台 AppSecret |
| `WECHAT_REDIRECT_URI` | 回调地址，如 `http://localhost:5173/auth/callback?provider=wechat` |

### 微信申请步骤

1. 访问 https://open.weixin.qq.com
2. 创建网站应用
3. 授权回调域填 `localhost:5173`

### 微信授权码流程

```mermaid
sequenceDiagram
  participant SPA as Frontend SPA
  participant API as FastAPI /api/auth
  participant WX as 微信开放平台
  participant DB as Database

  SPA->>API: GET /wechat/authorize
  API-->>SPA: authorization_url（PC 扫码）
  SPA->>WX: 用户扫码授权
  WX-->>SPA: redirect ?code=...
  SPA->>API: POST /wechat/token { code }
  API->>WX: GET /sns/oauth2/access_token
  API->>WX: GET /sns/userinfo
  API->>DB: 按 unionid 创建或关联 User
  API-->>SPA: access_token 应用 JWT
```

### 微信特殊说明

- 微信返回 `openid`（应用唯一）和 `unionid`（开放平台唯一）
- 优先使用 `unionid` 作为 `provider_user_id`（跨应用稳定）
- 微信不提供邮箱，无法通过邮箱关联其他 provider

---

## 华为消费者账号登录

### 华为消费者账号配置项

| 变量 | 说明 |
|------|------|
| `HUAWEI_CONSUMER_CLIENT_ID` | 华为开发者应用 Client ID |
| `HUAWEI_CONSUMER_CLIENT_SECRET` | 华为开发者应用 Client Secret |
| `HUAWEI_CONSUMER_REDIRECT_URI` | 回调地址，如 `http://localhost:5173/auth/callback?provider=huawei-consumer` |

### 华为消费者账号申请步骤

1. 访问 https://developer.huawei.com/consumer
2. 创建应用并开通「帐号服务」
3. 配置 OAuth 2.0 授权回调 URL

### 华为消费者账号授权码流程

```mermaid
sequenceDiagram
  participant SPA as Frontend SPA
  participant API as FastAPI /api/auth
  participant HW as 华为账号服务
  participant DB as Database

  SPA->>API: GET /huawei-consumer/authorize
  API-->>SPA: authorization_url
  SPA->>HW: 浏览器跳转华为账号登录
  HW-->>SPA: redirect ?code=...
  SPA->>API: POST /huawei-consumer/token { code }
  API->>HW: POST /oauth2/v3/token
  API->>HW: GET /rest.php (userinfo)
  API->>DB: 按 openid 创建或关联 User
  API-->>SPA: access_token 应用 JWT
```

### 华为消费者账号特殊说明

- 华为消费者账号与华为 IAM 是两套独立系统
- `openid` 作为 `provider_user_id`
- 可通过 id_token 的 `sub` 字段获取唯一标识

---

## 对象存储（OBS）与本地回退

### 判定逻辑（`services/obs.py`）

`obs_configured()` 为真需同时配置：`HW_AK`、`HW_SK`、`OBS_URL`（可解析出 endpoint 与桶名）。

| 场景 | 上传 | 访问 URL |
|------|------|----------|
| OBS 已配置 | 写入 OBS `storage_key` | `presign_get_url` 返回 HTTPS |
| OBS 未配置 | `storage_local.py` 写入 `DATA_DIR` | `presign` 返回 `/api/media/dataset-image?tk=...` |

相关环境变量：`HW_AK`, `HW_SK`, `OBS_URL`（三项均填才启用 OBS）。

### OBS 函数清单（`services/obs.py`）

| 函数 | 说明 |
|------|------|
| `obs_configured()` | 检查 AK + SK + OBS_URL 是否均已配置且可解析 |
| `presign_get_url(storage_key, expires_seconds)` | 生成 GET 预签名 URL，未配置 OBS 返回 None |
| `presign_put_url(storage_key, expires_seconds)` | 生成 PUT 预签名 URL |
| `put_object_bytes(storage_key, data, content_type)` | 直接上传字节到 OBS |
| `expires_at_iso(seconds)` | 返回 UTC 过期时间 ISO 字符串 |

`OBS_URL` 填 OBS 控制台桶概览中的**访问域名**，例如 `https://my-bucket.obs.cn-east-3.myhuaweicloud.com`；VPC 可用 `https://<vpce>/<桶名>`。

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

---

## 训练任务与实时监控

| 能力 | 路径 / 模块 |
|------|-------------|
| 任务持久化 | `training_jobs` 表、`routers/jobs.py` |
| 迁移云端 | `POST /api/jobs/{id}/migrate`（Bearer） |
| Agent 上报 | `POST /api/jobs/{id}/metrics`、`/logs`（`X-Agent-Token`） |
| 实时推送 | `app/realtime.py` → Socket 事件 `job:metrics`、`job:log` |

### 环境变量

| 变量 | 说明 |
|------|------|
| `JOB_AGENT_SECRET` | Agent HTTP 上报密钥；与请求头 `X-Agent-Token` 一致 |

未配置 `JOB_AGENT_SECRET` 时，上报接口在开发环境可接受 Bearer JWT（不推荐生产）。

### 数据流

1. 浏览器 Socket 连接时提交应用 JWT，进入 `user:{owner_id}` 房间。
2. 桌面/训练进程 Agent 调用 metrics/logs API（无需用户 Cookie，仅需 Agent 密钥与 `job_id`）。
3. 后端向 `user:{owner_id}` 与 `job:{job_id}` 广播；当前独立 `MonitorPage` 已移除，事件可由已订阅页面和 `connectionStore` 消费。

**云训练调度 worker** 尚未接入；`migrate` 仅更新数据库状态（`mode=cloud`, `status=queued`）。演示上报见 `backend/scripts/agent_ingest_demo.py` 与 [development-and-ci.md](development-and-ci.md)。

---

## WAVE Agent（实验性平台助手）

| 能力 | 路径 / 模块 |
|------|-------------|
| Agent 对话 | `POST /api/agent/chat`（Bearer） |
| 审批提案 | `GET/POST /api/agent/proposals/*` |
| 工具集 | `backend/app/agent/tools/`（Tier 0/1/2） |
| LangGraph 编排 | `backend/app/agent/graph.py` |
| 规则路由（无 LLM） | `backend/app/agent/runner.py`；当前受 Settings 字段不匹配阻断 |
| 本地 Executor | Socket.IO 服务端注册/心跳/分发；独立客户端未交付 |

`runner.py` 当前读取 `Settings.llm_api_key`，但 `backend/app/config.py` 未定义该字段；Socket 连接也只校验用户 JWT，尚未校验独立 Executor token。因此本节只记录代码入口，不代表该模块已通过可用性或安全验收。

### 审批门控（Tier 2）

修改代码、配置文件、启动训练、安装依赖等操作可通过 `propose_*` 工具生成 `AgentActionProposal`，再由 `POST .../approve` 批准。当前没有独立挂载的 WAVE Agent 页面，完整边界见 [agent-executor-protocol.md](agent-executor-protocol.md)。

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
