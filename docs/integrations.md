# 外部集成

本文维护外部认证、OBS、本地媒体、CodeArts 和 Training Agent 的集成契约。云 Provider 见 [cloud-compute-integration.md](cloud-compute-integration.md)，环境变量见 [configuration.md](configuration.md)。

## 当前状态

| 集成 | 状态 | 主要边界 |
|---|---|---|
| 本地账号 + JWT | 已实现 | 生产模式会拒绝默认 secret；资源仍需 owner/workspace 校验 |
| 通用 OIDC / 华为 IAM | 部分实现 | 代码和配置存在，依赖真实 IdP 验收；demo 仅用于开发 |
| GitHub OAuth | 后端协议已实现 | state、PKCE、授权码交换、可信邮箱和一次性 WAVE grant 已测试；仍依赖 OAuth App 凭据和真实账号验收 |
| 微信开放平台 | 后端协议已实现 | Web 使用网站扫码 OAuth；HarmonyOS 使用原生 OpenSDK；两者均由后端交换 code 并解析 openid/unionid，分别依赖已审核网站/移动应用 |
| 华为账号 Account Kit | 后端协议已实现 | 使用当前 token 与 userinfo 服务；不再读取未验签 ID token；依赖 AGC 应用配置 |
| Huawei OBS | 已实现 | 配置完整时上传/预签名，否则回退本地 |
| 本地媒体 token | 已实现 | 只允许访问 token 指定 storage key |
| CodeArts Repo | 部分实现 | 仓库绑定和元数据读取；提交、审查和原子版本事务未闭环 |
| Training Agent HTTP | 已实现 | claim/logs/metrics/finish 已接入 |
| Auto-Annotator (GPU) | 已实现 | 独立 GPU 微服务，共享 Bearer token；模型缓存与加载锁为进程内，必须单 worker 部署 |
| Training Agent worker | 已实现（受控） | 显式启用后运行 `tools/wave_train.py`；生产多 worker 协调未解决 |
| Executor | POC | 与 Training Agent 不同；见 [agent-executor-protocol.md](agent-executor-protocol.md) |

## 应用 JWT 与 OAuth

本地登录和第三方登录最终签发 WAVE 应用 JWT：

```http
Authorization: Bearer <token>
```

统一流程：

```mermaid
sequenceDiagram
  participant UI as Browser / HarmonyOS App
  participant API as FastAPI
  participant IdP as OAuth / OIDC
  participant DB as Database

  UI->>API: request authorization URL (+ App binding challenge)
  API-->>UI: authorization URL
  UI->>IdP: redirect and authorize
  IdP-->>API: callback code + state
  API->>IdP: token / userinfo / JWKS
  API->>DB: resolve User and OAuthAccount
  API-->>UI: 90 秒一次性 grant
  UI->>API: exchange grant + matching flow (+ App verifier)
  API-->>UI: WAVE JWT
```

`User` 与 `OAuthAccount` 分离。可用且经过 Provider 可信验证的邮箱才可参与账号关联；微信等没有可靠邮箱时使用稳定的 Provider user ID。

生产要求：

- 设置 `WAVE_PRODUCTION=true` 和足够长的随机 `JWT_SECRET`；
- 回调 URL、Issuer、client 和 secret 与 Provider 控制台完全一致；
- OIDC ID token 使用 JWKS 验签；
- GitHub 使用 S256 PKCE，所有 Provider 都校验一次性随机 `state`；
- HarmonyOS 微信 OpenSDK 只接收公开移动 AppID，AppSecret 和 access token 始终留在后端；
- Web 使用 sessionStorage 校验 flow；App 另生成 256-bit verifier，后端只保存 SHA-256 challenge，verifier 仅存 Asset Store 并在 grant 兑换时提交；
- 即使其他应用截获 `waveapp://` 回调中的 grant 与 flow，没有 verifier 也无法兑换 WAVE JWT；
- WAVE JWT 不得出现在 Provider 回调、浏览器历史或 App Deep Link；
- 禁止在 URL、前端存储、日志、截图或 issue 中泄露 token/secret；
- `HUAWEI_IAM_DEMO` 必须关闭。

华为 Account Kit 的华为账号与华为云企业 IAM 子用户不是同一种身份。企业 IAM 登录继续使用通用 OIDC/联邦 IdP 配置；普通用户按钮使用 Account Kit。

## OBS 与本地文件

```dotenv
HW_AK=
HW_SK=
HW_REGION=cn-east-3
OBS_URL=
```

```mermaid
flowchart LR
  File[Dataset / model]
  Ready{OBS ready?}
  OBS[Private OBS]
  Local[DATA_DIR]
  Access[Presigned / media token]

  File --> Ready
  Ready -->|yes| OBS --> Access
  Ready -->|no| Local --> Access
```

- 前端永远不接触 AK/SK。
- OBS 未配置时，本地媒体通过 `/api/media/*?tk=...` 或 `/api/v1/media/*?tk=...` 访问。
- 媒体 token 与用户 JWT 不同，只授权单个 storage key 和有限有效期。
- 本地回退不适合无共享卷的多实例生产环境。
- OBS IAM/STS 的当前限制见 [backend-b-cloud.md](backend-b-cloud.md)。

## CodeArts Repo

当前可以保存仓库绑定并读取/模拟元数据，也可把仓库 URL/分支写入训练配置。尚未形成：

- 生成代码的可靠提交、分支和 PR/MR 流程；
- AI review 的可审计结果；
- commit、数据库元数据、数据版本和 checkpoint 的原子事务；
- 失败回滚、权限细分和 token 轮换。

没有配置 `CODEARTS_BASE_URL` / `CODEARTS_TOKEN` 时，模拟元数据必须标记为模拟。

## Training Agent

### HTTP 协议

```text
POST /api/jobs/agent/claim
POST /api/jobs/agent/heartbeat
GET  /api/jobs/agent/status
POST /api/jobs/{job_id}/metrics
POST /api/jobs/{job_id}/logs
POST /api/jobs/{job_id}/finish
```

同一端点也存在 `/api/v1` 前缀。Agent 使用：

```http
X-Agent-Token: <JOB_AGENT_SECRET>
```

日志和指标写入后通过 Socket.IO 广播到用户/任务房间。
独立 worker 的 heartbeat 会携带脱敏的 Python、NVIDIA GPU、驱动、CUDA 和依赖检查结果；
`GET /api/jobs/agent/status` 将这些结果提供给训练页。不得在 capabilities 中加入环境变量值、
访问令牌或完整密钥。

### 两种运行方式

| 方式 | 行为 |
|---|---|
| `backend/scripts/agent_ingest_demo.py` | 演示 claim/上报/finish，指标是模拟的 |
| `backend/app/tasks/training_agent_worker.py` | 认领本地 queued Job，拉起 `tools/wave_train.py`，流式上报并结束任务 |

真实 worker 配置：

```dotenv
JOB_AGENT_SECRET=<random-shared-secret>
WAVE_TRAINING_AGENT_ENABLED=true
```

它已经接入真实 runner，所以旧的“只有上报协议、没有常驻 runner”结论失效。但仍有重要边界：

- `JOB_AGENT_SECRET` 是共享密钥，不是设备身份系统；
- worker 跟随 FastAPI lifespan 启动，Gunicorn 多 worker 会启动多份；
- 缺独立可靠队列、分布式锁、取消/恢复、进程隔离和细粒度任务授权；
- 生产环境应把训练 worker 与 Web API 分离。

## Auto-Annotator（GPU 自动标注）

「自动标注整个批次」由独立的 GPU 微服务执行，源码见 `services/auto-annotator/`。

```dotenv
WAVE_ANNOTATOR_URL=http://<gpu-server-ip>:8090
WAVE_ANNOTATOR_TOKEN=<与服务的 WAVE_ANNOT_AUTH_TOKEN 相同的共享密钥>
WAVE_ANNOTATOR_MEDIA_BASE=
```

- 平台 → 服务：`POST /api/predict`、`POST /api/predict/batch`，使用 Bearer 共享密钥。
- 服务 → 平台：通过 `/api/media/dataset-image?tk=...`（媒体 token）或预签名 URL 回取图像；`WAVE_ANNOTATOR_MEDIA_BASE` 指定服务可达的本平台地址，留空回退 `VELA_PUBLIC_BASE_URL`。
- 未配置 `WAVE_ANNOTATOR_URL` 时工作流步骤回退到 mock 桩；已配置但请求失败时步骤直接失败，不伪造标注。
- 返回的框由前端复用既有转换逻辑转成 LabelStudio 结果，保存后进入「待审核」；通过审核才纳入数据集。零检测的图像标记为未标注。
- 服务端边界：模型缓存、LRU 与加载锁都是进程内状态，必须**单 worker** 运行；`--workers N` 会让显存占用翻 N 倍。横向扩展应改为多进程 + 多 GPU。并发行为与部署要求见 `services/auto-annotator/README.md`。

## 排查顺序

1. 对照 [configuration.md](configuration.md) 与源码确认变量名，避免旧名称被静默忽略。
2. 检查 OAuth 回调、Issuer、OBS URL、region 和 Provider 控制台配置。
3. readiness 只能证明配置完整，不证明真实链路已经验收。
4. 使用 request ID 定位后端日志和上游状态码。
5. Training Agent 同时检查 `JOB_AGENT_SECRET`、`WAVE_TRAINING_AGENT_ENABLED`、任务归属和是否重复启动 worker。
6. 禁止把真实 secret 粘贴到文档、issue、前端输入或聊天记录。
