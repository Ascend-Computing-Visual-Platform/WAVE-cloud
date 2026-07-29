# 配置与环境变量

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
| `RATE_LIMIT_STRICT_PER_MINUTE` | 删除/停止等敏感操作限制 |
| `PASSWORD_MAX_FAILED_ATTEMPTS` | 登录失败锁定阈值 |
| `PASSWORD_LOCKOUT_MINUTES` | 锁定时间 |
| `DATABASE_POOL_SIZE`, `DATABASE_MAX_OVERFLOW` | MySQL/PostgreSQL 连接池 |

当前 rate limiter 不是共享存储，多 worker/多实例生产环境仍需 Redis 等实现。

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

后端支持通用 OIDC，以及 GitHub、微信和华为消费者账号相关 client 配置；CodeArts 使用 `CODEARTS_BASE_URL` / `CODEARTS_TOKEN`。详细行为见 [integrations.md](integrations.md)。所有 client secret 和 token 仅在服务端配置。

## AutoDL

关键开关和凭据：

```dotenv
WAVE_COMPUTE_PROVIDER_MODE=simulation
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
WAVE_TRAINING_AGENT_ENABLED=true
WAVE_JOB_SYNC_INTERVAL_SECONDS=30
```

- `JOB_AGENT_SECRET` 用于训练上报的 `X-Agent-Token`。
- `WAVE_TRAINING_AGENT_ENABLED` 由 Training Agent worker 直接读取，不是 `Settings` 字段。
- 启用后 lifespan 会认领本地 queued Job 并运行 `tools/wave_train.py`。
- 多 Gunicorn worker 会启动多份 worker；生产必须拆为独立服务或加分布式锁。

## WAVE Agent、兼容变量与 Executor

```dotenv
VELA_ENABLED=true
VELA_LLM_PROVIDER=deepseek
VELA_LLM_BASE_URL=
VELA_LLM_API_KEY=
VELA_LLM_MODEL=deepseek-v4-flash
VELA_LLM_TIMEOUT_SECONDS=45
VELA_PUBLIC_BASE_URL=http://localhost:5000
VELA_MCP_ALLOWED_HOSTS=["127.0.0.1:*","localhost:*"]
VELA_MCP_ALLOWED_ORIGINS=["http://127.0.0.1:*","http://localhost:*"]
```

- `VELA_LLM_PROVIDER` 支持 `deepseek`、`pangu` 和
  `openai_compatible`。每个会话可在后端声明的 DeepSeek V4 与盘古模型
  中选择；Provider/模型组合由 API 校验。
- DeepSeek 在 Base URL 为空时使用官方兼容地址；盘古和自定义 Provider
  必须配置兼容的 `/chat/completions` 服务地址。
- `VELA_LLM_API_KEY` 仅存在服务端。未设置时依次兼容
  `AGENT_LLM_API_KEY` / `OPENAI_API_KEY`；Base URL 兼容
  `OPENAI_BASE_URL`。新部署应只使用 `VELA_*`，逐步删除旧变量。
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
