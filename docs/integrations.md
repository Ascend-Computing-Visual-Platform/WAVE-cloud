# 外部集成

## 文档范围

本文维护外部认证、OBS、本地媒体回退、CodeArts 和 Training Agent 上报的集成契约。云训练 Provider 见 [cloud-compute-integration.md](cloud-compute-integration.md)，完整环境变量见 [configuration.md](configuration.md)。

项目级完成状态只在 [project-progress.md](project-progress.md) 维护。

## 集成状态

| 集成 | 当前能力 | 主要边界 |
|---|---|---|
| 本地账号 + JWT | 已实现 | 生产必须更换 JWT secret |
| 华为 IAM / OIDC | 代码与配置入口存在 | 依赖真实 IdP 配置；demo 仅用于开发 |
| GitHub OAuth | 代码与配置入口存在 | 依赖 OAuth App 和回调配置 |
| 微信开放平台 | 代码与配置入口存在 | 依赖网站应用资质；通常无邮箱 |
| 华为消费者账号 | 代码与配置入口存在 | 与华为 IAM 是不同身份系统 |
| Huawei OBS | 已实现可选模式 | AK/SK/URL 完整时启用，否则回退本地 |
| 本地媒体 token | 已实现 | 只允许访问 token 中指定的 storage key |
| CodeArts Repo | 部分实现 | 仓库绑定和元数据读取；提交/审查/版本事务未闭环 |
| Training Agent 上报 | 已实现控制面 | 缺真实常驻 runner 和安全设备身份体系 |

## 关键代码

| 路径 | 用途 |
|---|---|
| `backend/app/routers/auth.py` | 本地认证和 OAuth 路由 |
| `backend/app/services/oidc.py` | 华为 IAM/OIDC 发现、JWKS 和验签 |
| `backend/app/services/oauth_github.py` | GitHub OAuth |
| `backend/app/services/oauth_wechat.py` | 微信 OAuth |
| `backend/app/services/oauth_huawei_consumer.py` | 华为消费者账号 OAuth |
| `frontend/src/pages/auth/Login.tsx` | 登录页 |
| `frontend/src/pages/auth/AuthCallback.tsx` | OAuth 统一回调 |
| `backend/app/services/obs.py` | OBS 上传、列表和预签名 |
| `backend/app/storage_local.py` | 本地文件回退 |
| `backend/app/routers/media.py` | 本地媒体代理 |
| `backend/app/services/codearts.py` | CodeArts API client |
| `backend/app/routers/train.py` | 仓库绑定 API |
| `backend/app/routers/jobs.py` | Training Agent claim/metrics/logs/finish |
| `backend/app/realtime.py` | Socket.IO 广播 |

## 应用 JWT

本地登录和第三方登录最终都签发 WAVE 应用 JWT。业务 API 使用：

```http
Authorization: Bearer <token>
```

JWT 配置：

```env
JWT_SECRET=
```

生产要求：

- 使用足够长的随机 secret。
- 不在前端、仓库、日志或截图中暴露 token。
- 业务接口除 JWT 外还必须校验 owner/workspace 权限。

## OAuth 统一流程

```mermaid
sequenceDiagram
  participant UI as Browser
  participant API as FastAPI
  participant IdP as OAuth/OIDC Provider
  participant DB as Database

  UI->>API: request authorization URL
  API-->>UI: authorization URL
  UI->>IdP: browser redirect
  IdP-->>UI: callback with code
  UI->>API: exchange code
  API->>IdP: token/userinfo/JWKS
  API->>DB: resolve or create User/OAuthAccount
  API-->>UI: WAVE application JWT
```

`User` 与 `OAuthAccount` 分离，一个用户可绑定多个 Provider。可用邮箱时可关联已有用户；没有可靠邮箱时应使用 Provider 的稳定用户标识。

## 华为 IAM / OIDC

```env
OIDC_ISSUER=
OIDC_CLIENT_ID=
OIDC_CLIENT_SECRET=
OIDC_REDIRECT_URI=http://127.0.0.1:5173/auth/callback
OIDC_AUTHORIZATION_ENDPOINT=
OIDC_TOKEN_ENDPOINT=
OIDC_USERINFO_ENDPOINT=
OIDC_JWKS_URI=
HUAWEI_IAM_DEMO=false
```

- 优先读取 OIDC discovery document。
- discovery 不可用时可显式配置 endpoint。
- ID token 应通过 JWKS 验签。
- `HUAWEI_IAM_DEMO=true` 只用于开发演示，不连接真实 IdP。

## GitHub OAuth

```env
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_REDIRECT_URI=http://localhost:5173/auth/callback?provider=github
```

OAuth App 的 callback 必须与配置完全一致。GitHub 用户名、头像和可用邮箱可用于创建或关联用户。

## 微信开放平台

```env
WECHAT_APP_ID=
WECHAT_APP_SECRET=
WECHAT_REDIRECT_URI=http://localhost:5173/auth/callback?provider=wechat
```

优先使用 `unionid`，不可用时使用 `openid`。微信通常不提供邮箱，因此不能依赖邮箱自动合并账号。

## 华为消费者账号

```env
HUAWEI_CONSUMER_CLIENT_ID=
HUAWEI_CONSUMER_CLIENT_SECRET=
HUAWEI_CONSUMER_REDIRECT_URI=http://localhost:5173/auth/callback?provider=huawei-consumer
```

华为消费者账号与企业 IAM/OIDC 是两套系统，配置和用户标识不能混用。

## OBS 与本地文件

OBS 模式需要：

```env
HW_AK=
HW_SK=
OBS_URL=
```

```mermaid
flowchart TD
  Write[Dataset or model file] --> Ready{OBS configured?}
  Ready -->|yes| OBS[Write OBS]
  Ready -->|no| FS[Write DATA_DIR]
  OBS --> Signed[Presigned HTTPS URL]
  FS --> Token[Media JWT URL]
```

- OBS 桶应保持私有。
- 前端不接触 AK/SK。
- 未配置 OBS 时，文件默认保存到 `backend/data/files`。
- 本地图片和模型通过 `/api/media/*?tk=...` 访问。
- 媒体 token 与用户 Bearer JWT 不同，只应授权单个 storage key 和有限有效期。

华为云 checkpoint 和 STS 专项见 [backend-b-cloud.md](backend-b-cloud.md)。

## CodeArts Repo

当前能力：

- 保存用户的仓库绑定。
- 读取或模拟仓库元数据。
- 为训练配置保存仓库 URL/分支信息。

尚未闭环：

- 将生成代码提交到 CodeArts。
- 自动创建分支/PR/MR。
- AI code review。
- commit、数据库元数据和 OBS checkpoint 的原子版本事务。
- 失败回滚和权限细分。

未配置 `CODEARTS_BASE_URL` / `CODEARTS_TOKEN` 时，不应把 stub 元数据描述为真实 CodeArts 联通。

## Training Agent 上报

```env
JOB_AGENT_SECRET=
```

主要接口：

```text
POST /api/jobs/agent/claim
POST /api/jobs/{job_id}/metrics
POST /api/jobs/{job_id}/logs
POST /api/jobs/{job_id}/finish
```

请求使用：

```http
X-Agent-Token: <JOB_AGENT_SECRET>
```

后端将指标和日志通过 Socket.IO 广播到用户或任务房间。`backend/scripts/agent_ingest_demo.py` 用于演示控制链路，默认数据不代表真实训练。

当前安全边界：

- `JOB_AGENT_SECRET` 是共享密钥，不是完整设备身份系统。
- 缺少每设备凭据、轮换、吊销和细粒度任务授权。
- 真实 runner 尚未自动接入 `tools/wave_train.py`。

实验性 Executor 的设备鉴权问题见 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 排查顺序

1. 检查 [configuration.md](configuration.md) 中变量名是否与 `Settings` 一致。
2. 确认回调 URL、Issuer、OBS URL 和区域信息准确。
3. 调用 readiness/status 接口，确认只缺预期配置。
4. 检查后端日志中的 request ID 和上游状态码。
5. OAuth 问题核对 Provider 控制台回调配置。
6. OBS 问题先确认三项配置和桶权限，再检查 storage key。
7. Training Agent 问题检查 `JOB_AGENT_SECRET`、任务 owner 和 Socket 启动方式。

不得把真实 secret 粘贴到 issue、文档、前端输入或聊天记录。
