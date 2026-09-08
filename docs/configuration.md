# 配置与环境变量

## Per-user Huawei credential encryption

Set a stable Fernet key on the backend before users configure Huawei AK/SK in
Train Studio:

```dotenv
CREDENTIAL_ENCRYPTION_KEY=<fernet-key>
```

Generate it once with
`python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`
and store it in the deployment secret manager. Do not expose it as a `VITE_*`
variable. Rotating or losing this key makes existing encrypted user credentials
unreadable, so rotation requires a credential re-entry or migration procedure.

`HW_AK` and `HW_SK` remain optional server-level fallback credentials. A key
pair saved by an authenticated user takes precedence only for that user's
Huawei BSS, ModelArts and related OBS requests. Region, project, runtime,
flavor, endpoint and bucket values stay platform-managed environment settings.

## Compute mode and background synchronization

`WAVE_COMPUTE_PROVIDER_MODE` accepts only `simulation`, `live`, or `local`.
The backend normalizes whitespace, letter case, and one accidental pair of
outer shell quotes. Unknown values fail startup instead of silently selecting
simulation. Use the plain dotenv form below:

```dotenv
WAVE_COMPUTE_PROVIDER_MODE=live
```

Live managed training also needs a synchronization worker. Production should
run exactly one dedicated process:

```powershell
python -m app.tasks.job_sync_worker
```

Single-process local development may set `WAVE_JOB_SYNC_EMBEDDED=true` instead.
`GET /api/compute/providers/status` reports the active synchronization strategy
and whether an external worker is required. The worker synchronizes the linked
`TrainingJob` and `ComputeSession`, including status, logs, artifacts, and ONNX
model registration.

Rate limiting has per-method/per-path query and write buckets plus a broader
per-client fallback. `RATE_LIMIT_API_PER_MINUTE` controls each path and
`RATE_LIMIT_API_GLOBAL_PER_MINUTE` controls the fallback (default `1200`). The
fallback prevents changing job or session IDs from bypassing rate limits.

本文维护配置加载规则和关键环境变量。字段最终事实源是 `backend/app/config.py`、Vite 配置和直接读取环境变量的 worker 代码。

## 加载顺序

| 文件 | 加载方 | 说明 |
|---|---|---|
| `.env.example` | 人工复制 | 模板；不得提交真实密钥 |
| `backend/.env` | 后端，可选 | 遗留路径，先加载 |
| `.env` | 后端 / Docker | 仓库根，覆盖 `backend/.env` |
| `.env.development` | Vite | 开发默认值 |
| `.env.local` | Vite | 本机覆盖，不提交 |

Pydantic Settings 使用 `extra="ignore"`：拼错或未声明变量不会自动成为有效配置。Vite 只向浏览器暴露 `VITE_*`；任何 AK/SK、token 或 LLM key 都不能使用该前缀。

## 最小开发配置

```dotenv
JWT_SECRET=replace-with-a-long-random-secret
HUAWEI_IAM_DEMO=true
VITE_USE_MOCK=false
```

`HUAWEI_IAM_DEMO` 只用于本地开发，生产必须关闭。

## 生产模式

```dotenv
WAVE_PRODUCTION=true
JWT_SECRET=<long-random-secret>
CORS_ORIGINS=["https://wave.example.com"]
DATABASE_URL=postgresql+psycopg://...
```

启用 `WAVE_PRODUCTION` 后，默认 JWT secret、通配 CORS 或 SQLite 会阻止启动。该开关默认是 `false`，部署清单必须显式设置；只修改 Dockerfile 不会自动进入生产模式。

常用保护参数：

| 变量 | 用途 |
|---|---|
| `MAX_UPLOAD_SIZE_MB` / `MAX_UPLOAD_SIZE_BYTES` | 上传限制 |
| `RATE_LIMIT_ENABLED` | 进程内 limiter 开关 |
| `RATE_LIMIT_AUTH_PER_MINUTE` | 登录/注册限制 |
| `RATE_LIMIT_API_PER_MINUTE` | 普通 API 限制 |
| `RATE_LIMIT_INFERENCE_PER_MINUTE` | 已发布模型按 API Key 独立计算的推理限制 |
| `RATE_LIMIT_STRICT_PER_MINUTE` | 删除/停止等敏感操作限制 |
| `PASSWORD_MAX_FAILED_ATTEMPTS` | 登录失败锁定阈值 |
| `PASSWORD_LOCKOUT_MINUTES` | 锁定时间 |
| `DATABASE_POOL_SIZE`, `DATABASE_MAX_OVERFLOW` | MySQL/PostgreSQL 连接池 |

当前 rate limiter 不是共享存储，多 worker/多实例生产环境仍需 Redis 等实现。
普通 GET 查询与 POST/PUT/PATCH 写操作分别计数，并按客户端、HTTP 方法和
接口路径隔离，两者都使用 `RATE_LIMIT_API_PER_MINUTE` 作为每分钟上限。
因此某个状态查询的高频请求不会耗尽工作区或项目创建的额度。前端工作区列表会合并并发请求并做短期缓存，
减少多个布局组件重复读取 `/workspaces/`。

## 数据库、文件与日志

```dotenv
DATABASE_URL=sqlite:///...
DATABASE_SSL_CA=
DATA_DIR=

HW_AK=
HW_SK=
HW_REGION=cn-east-3
OBS_BUCKET=
OBS_URL=
OBS_ENABLED=true

LOG_LEVEL=INFO
LOG_FILE_ENABLED=true
LOG_DB_ENABLED=true
LOG_DB_RETENTION_DAYS=90
```

OBS 配置不完整时回退本地文件。生产多实例必须使用共享存储或等价方案，不能依赖每个容器自己的 `DATA_DIR`。

## OAuth / OIDC 与 CodeArts

后端支持通用 OIDC，以及 GitHub、微信和华为 Account Kit 授权码登录；CodeArts 使用 `CODEARTS_BASE_URL` / `CODEARTS_TOKEN`。详细行为见 [integrations.md](integrations.md)。所有 client secret 和 Provider token 仅在服务端配置。

三方平台登记的回调必须指向后端，而不是前端：

```dotenv
GITHUB_REDIRECT_URI=https://api.wave.example.com/api/v1/auth/oauth/github/callback
WECHAT_REDIRECT_URI=https://api.wave.example.com/api/v1/auth/oauth/wechat/callback
HUAWEI_CONSUMER_REDIRECT_URI=https://api.wave.example.com/api/v1/auth/oauth/huawei-consumer/callback
OAUTH_WEB_CALLBACK_URI=https://wave.example.com/auth/callback
OAUTH_APP_CALLBACK_URI=waveapp://oauth/callback
WECHAT_MOBILE_APP_ID=<reviewed HarmonyOS mobile application AppID>
WECHAT_MOBILE_APP_SECRET=<server-side secret>
```

`AUTH_TEST_LOGIN_ENABLED` 默认关闭。它开启后允许任何能访问 API 的人进入固定测试账号，只能用于隔离的联调环境。`WAVE_PRODUCTION=true` 时后端会拒绝启动测试账号或 IAM demo，并强制 Web/Provider OAuth 回调使用 HTTPS。

HarmonyOS 微信登录必须使用微信开放平台中审核通过的移动应用及其 Bundle ID、Identifier 和签名配置。`WECHAT_MOBILE_APP_SECRET` 只配置在后端；App 通过 `/auth/wechat/native/authorize` 获取公开 AppID 和一次性 state，OpenSDK 返回的 code 再交给后端交换。

## AutoDL

关键开关和凭据：

```dotenv
WAVE_COMPUTE_PROVIDER_MODE=simulation
COMPUTE_MOCK_GRANT_ENABLED=false
AUTODL_API_BASE=https://api.autodl.com
AUTODL_TOKEN=
AUTODL_ENABLE_REAL_CREATE=false
AUTODL_SMOKE_TRAINING=false
AUTODL_PROJECT_TRAINING_ENABLED=false
AUTODL_AUTO_POWER_OFF_AFTER_TRAINING=true
AUTODL_SSH_WAIT_SECONDS=300
AUTODL_LIFECYCLE_WAIT_SECONDS=300
AUTODL_TRAINING_TIMEOUT_SECONDS=1800
AUTODL_MAX_DATASET_IMAGES=100
AUTODL_MAX_DATASET_BYTES=268435456
AUTODL_IMAGE_UUID=
AUTODL_DEFAULT_DATA_CENTERS=
```

`COMPUTE_MOCK_GRANT_ENABLED` 只控制平台开发/演示账本充值，默认关闭。即使开启也不会连接支付渠道或 Provider 钱包；生产环境必须保持 `false`。

GPU 规格通过 `AUTODL_GPU_SPEC_UUID_*` 配置。真实 create/training 可能立即产生费用；仅在受控验收期间开启，并在结束后确认实例已关机/释放。完整边界见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 华为 ModelArts / BSS

```dotenv
MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=
MODELARTS_FLAVOR_ID=
MODELARTS_FLAVOR_MAP=
MODELARTS_ENGINE_ID=
MODELARTS_BOOT_FILE=
HUAWEI_MODELARTS_WORKSPACE_ID=
HUAWEI_MODELARTS_POOL_ID=
HUAWEI_OBS_DATA_BUCKET=
HUAWEI_OBS_ARTIFACT_BUCKET=
HUAWEI_OBS_CODE_URI=
HUAWEI_SWR_IMAGE=
HUAWEI_BILLING_ENABLED=true
HUAWEI_BSS_ENDPOINT=https://bss.myhuaweicloud.com
```

ModelArts 当前复用 `HW_AK`、`HW_SK`、`HW_REGION` 与 `MODELARTS_PROJECT_ID`；不存在独立 `HUAWEI_AK` / `HUAWEI_SK` Settings 字段。操作见 [modelarts-live-operations.md](modelarts-live-operations.md)。

## 阿里云 PAI

`config.py` 声明了独立契约：

```dotenv
ALIYUN_REGION=cn-hangzhou
ALIYUN_ACCESS_KEY_ID=
ALIYUN_ACCESS_KEY_SECRET=
ALIYUN_PAI_ENDPOINT=
ALIYUN_PAI_WORKSPACE_ID=
ALIYUN_PAI_RESOURCE_ID=
ALIYUN_PAI_ECS_SPEC=
ALIYUN_OSS_DATA_URI=
ALIYUN_OSS_ARTIFACT_URI=
ALIYUN_ACR_IMAGE=
```

但是当前 `aliyun_pai.py` 仍混用 ModelArts/Huawei 字段。上述变量是**目标配置契约**，不是“PAI 已可用”的证明；修复 adapter 并完成真实验收前保持 live 关闭。

## Training Agent 与云同步

```dotenv
JOB_AGENT_SECRET=<shared-secret>
WAVE_TRAINING_AGENT_ENABLED=false
WAVE_TRAINING_PYTHON=D:\path\to\cuda-env\python.exe
WAVE_TRAINING_AGENT_RUNNER_ID=local-gpu
WAVE_JOB_SYNC_INTERVAL_SECONDS=30
```

- `JOB_AGENT_SECRET` 用于训练上报的 `X-Agent-Token`。
- `WAVE_TRAINING_AGENT_ENABLED` 由 Training Agent worker 直接读取，不是 `Settings` 字段。
- 推荐让 Web/API 保持 `false`，用 `backend/scripts/run_training_agent.py` 作为独立进程启动 Agent。
- `WAVE_TRAINING_PYTHON` 指向具备 CUDA、Ultralytics 和 ONNX 的训练解释器。
- Agent 空闲时轮询 `/api/jobs/agent/claim`，训练过程中持续调用 `/api/jobs/agent/heartbeat`，并唯一领取本地 queued Job。

## WAVE Agent、兼容变量与 Executor

```dotenv
VELA_ENABLED=true
VELA_LLM_PROVIDER=deepseek
VELA_DEEPSEEK_BASE_URL=https://api.deepseek.com
VELA_DEEPSEEK_API_KEY=
VELA_DEEPSEEK_MODEL=deepseek-v4-flash
VELA_PANGU_BASE_URL=https://api.modelarts-maas.com/v2
VELA_PANGU_API_KEY=
VELA_PANGU_MODEL=openpangu-2.0-flash
# 旧版完整 Endpoint 覆盖项，仅迁移兼容时使用
VELA_PANGU_ENDPOINT=
VELA_OPENAI_COMPATIBLE_BASE_URL=
VELA_OPENAI_COMPATIBLE_API_KEY=
VELA_OPENAI_COMPATIBLE_MODEL=
VELA_LLM_TIMEOUT_SECONDS=45
VELA_PUBLIC_BASE_URL=http://localhost:5000
VELA_MCP_ALLOWED_HOSTS=["127.0.0.1:*","localhost:*"]
VELA_MCP_ALLOWED_ORIGINS=["http://127.0.0.1:*","http://localhost:*"]
```

- `VELA_ENABLED=false` 同时关闭 Agent 会话 API、PAT API 和 MCP。
- WAVE Agent 产品 UI 仅提供 `deepseek` 与 `pangu` 二选一；后端仍保留
  `openai_compatible` 作为兼容能力。
- `deepseek` 固定调用官方 Chat Completions 路径，使用独立
  `VELA_DEEPSEEK_*`。`pangu` 默认使用华为云 ModelArts MaaS 标准 API V2：
  `https://api.modelarts-maas.com/v2/chat/completions`，由
  `VELA_PANGU_BASE_URL` 自动拼接 `/chat/completions`，API Key 填写在
  `VELA_PANGU_API_KEY`；可选模型为 `openpangu-2.0-pro` 与
  `openpangu-2.0-flash`。`VELA_PANGU_ENDPOINT` 仅用于旧部署的完整 Endpoint
  覆盖。`openai_compatible` 使用独立的 Base URL、Key 和模型。
- Provider 凭据不交叉回退。旧 `VELA_LLM_*`、`AGENT_LLM_API_KEY`、
  `OPENAI_API_KEY` 和 `OPENAI_BASE_URL` 只作为
  `openai_compatible` 的迁移兼容输入。
- `/llm/status` 只报告配置是否完整，并固定把连通性标为
  `not_tested`；只有显式调用 `/llm/test` 才会发送真实请求并证明当次连通。
- `VELA_PUBLIC_BASE_URL` 默认对应仓库后端端口 `5000`。生产必须改为
  HTTPS 公网 origin，并把 MCP Host/Origin 收紧为精确值。
- `COPILOT_*` API 和配置只保留迁移兼容；产品入口统一为 WAVE Agent。
- 历史 Executor router 已从产品挂载移除，任意命令能力不向 Agent/MCP
  暴露。

安装与安全边界见 [vela-mcp.md](vela-mcp.md)、
[vela-security.md](vela-security.md) 和
[agent-executor-protocol.md](agent-executor-protocol.md)。

## 前端 Vite 变量

| 变量 | 用途 |
|---|---|
| `VITE_API_BASE` | API base；当前默认兼容路径 `/api` |
| `VITE_USE_MOCK` | 前端 Mock 开关 |
| `VITE_DEV_PROXY_TARGET` | Vite 开发代理目标 |
| `VITE_SOCKET_URL` | 可选 Socket.IO URL |
| `VITE_WAVE_GITHUB_REPO` | 工作流“查看源码”仓库 |
| `VITE_WAVE_GITHUB_BRANCH` | 工作流“查看源码”分支 |

任何新增 `VITE_*` 都会进入浏览器构建产物，禁止存放密钥。

## 配置维护规则

1. 新变量先加入 `Settings` 或记录为明确的直接环境读取，再更新 `.env.example` 和本文。
2. 同一 Provider 不得复用另一 Provider 的凭据、region、bucket 或 image 字段。
3. readiness 只报告缺失项，不能返回 secret 值。
4. 模拟/preview/live 必须显式区分，真实计费开关默认关闭。
5. 配置模板不是生产验收；生产清单见 [production-readiness.md](production-readiness.md)。
6. 华为云网站部署变量模板见 `deploy/huawei-cloud/.env.runtime.example`，目标拓扑见 [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md)。
