# 配置与环境变量

## 文档范围

本文维护 `.env` 分层、后端 `Settings`、前端 `VITE_*` 和云 Provider 配置。具体业务行为见对应专题文档：

- 认证、OBS、CodeArts：[integrations.md](integrations.md)
- TrainStudio：[train-studio.md](train-studio.md)
- 云算力：[cloud-compute-integration.md](cloud-compute-integration.md)
- 开发与部署：[development-and-ci.md](development-and-ci.md)

## 配置文件分层

| 文件 | 加载方 | 说明 |
|---|---|---|
| `.env.example` | 人工复制 | 模板；不得填入并提交真实密钥 |
| `backend/.env` | 后端，可选 | 遗留路径，先加载 |
| `.env` | 后端、Docker API | 仓库根，覆盖 `backend/.env` |
| `.env.development` | Vite | development 默认值 |
| `.env.local` | Vite | 本机覆盖，不提交 |
| `.env.local.example` | 人工复制 | 前端本地覆盖示例 |

后端加载顺序由 `backend/app/config.py` 决定：先 `backend/.env`，再仓库根 `.env`。Pydantic Settings 使用 `extra="ignore"`，未声明变量不会自动成为可用配置。

Vite 的 `envDir` 指向仓库根，只会把 `VITE_*` 暴露给浏览器。

## 最小开发配置

```env
JWT_SECRET=replace-with-a-long-random-secret
HUAWEI_IAM_DEMO=true
VITE_USE_MOCK=false
```

需要 Training Agent 演示时补：

```env
JOB_AGENT_SECRET=replace-with-a-random-agent-secret
```

生产环境必须关闭 IAM demo，并配置明确的 `CORS_ORIGINS`。

## 后端核心 Settings

### 数据库与安全

| 环境变量 | Settings 字段 | 默认/说明 |
|---|---|---|
| `DATABASE_URL` | `database_url` | 默认 SQLite `backend/data/app.db` |
| `DATABASE_SSL_CA` | `database_ssl_ca` | 云数据库 CA 文件 |
| `DATABASE_POOL_RECYCLE_SECONDS` | `database_pool_recycle_seconds` | 默认 280 秒 |
| `JWT_SECRET` | `jwt_secret` | 生产必须修改 |
| `CORS_ORIGINS` | `cors_origins` | 默认 `[*]`；生产应限制来源 |
| `DATA_DIR` | `data_dir` | 默认 `backend/data/files` |

### 日志

| 环境变量 | 说明 |
|---|---|
| `LOG_LEVEL` | DEBUG / INFO / WARNING / ERROR |
| `LOG_DIR` | 日志目录 |
| `LOG_FILE_ENABLED` | 文件日志开关 |
| `LOG_FILE_MAX_BYTES` | 单文件大小 |
| `LOG_FILE_BACKUP_COUNT` | 滚动文件数量 |
| `LOG_DB_ENABLED` | WARNING+ 数据库日志开关 |
| `LOG_DB_RETENTION_DAYS` | 数据库日志保留天数 |

### OAuth / OIDC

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

GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_REDIRECT_URI=http://localhost:5173/auth/callback?provider=github

WECHAT_APP_ID=
WECHAT_APP_SECRET=
WECHAT_REDIRECT_URI=http://localhost:5173/auth/callback?provider=wechat

HUAWEI_CONSUMER_CLIENT_ID=
HUAWEI_CONSUMER_CLIENT_SECRET=
HUAWEI_CONSUMER_REDIRECT_URI=http://localhost:5173/auth/callback?provider=huawei-consumer
```

### OBS 与 CodeArts

```env
HW_AK=
HW_SK=
OBS_URL=
CODEARTS_BASE_URL=
CODEARTS_TOKEN=
```

OBS 只有在 `HW_AK`、`HW_SK`、`OBS_URL` 都可用时启用；否则自动回退本地文件。

### 华为云训练/部署

```env
MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=
HUAWEI_MODELARTS_WORKSPACE_ID=
HUAWEI_MODELARTS_POOL_ID=
HUAWEI_OBS_DATA_BUCKET=
HUAWEI_OBS_ARTIFACT_BUCKET=
HUAWEI_SWR_IMAGE=
SWR_ENDPOINT=
SWR_NAMESPACE=
FUNCTIONGRAPH_ENDPOINT=
FUNCTIONGRAPH_URN=
```

当前代码没有独立的 `HUAWEI_AK`、`HUAWEI_SK` 或 `HUAWEI_PROJECT_ID` Settings 字段。不要使用与代码不一致的旧变量名。

### 算力 Provider

```env
WAVE_COMPUTE_PROVIDER_MODE=simulation
AUTODL_API_BASE=https://api.autodl.com
AUTODL_ENABLE_REAL_CREATE=false
AUTODL_SMOKE_TRAINING=false
AUTODL_PROJECT_TRAINING_ENABLED=false
AUTODL_AUTO_POWER_OFF_AFTER_TRAINING=true
AUTODL_SSH_WAIT_SECONDS=300
AUTODL_TRAINING_TIMEOUT_SECONDS=1800
AUTODL_MAX_DATASET_IMAGES=100
AUTODL_MAX_DATASET_BYTES=268435456
AUTODL_TOKEN=
AUTODL_DEFAULT_DATA_CENTERS=
AUTODL_IMAGE_UUID=
AUTODL_GPU_SPEC_UUID_RTX_3080=
AUTODL_GPU_SPEC_UUID_RTX_3090=v-48g-350w
AUTODL_GPU_SPEC_UUID_RTX_4080=v-32g-p
AUTODL_GPU_SPEC_UUID_RTX_4090=v-48g
AUTODL_GPU_SPEC_UUID_RTX_5090=5090-p
AUTODL_GPU_SPEC_UUID_RTX_5090D=
AUTODL_GPU_SPEC_UUID_H800=h800
AUTODL_GPU_SPEC_UUID_RTX_PRO_6000=pro6000-p
AUTODL_GPU_SPEC_UUID_RTX_4090D=4090D

ALIYUN_REGION=cn-hangzhou
ALIYUN_ACCESS_KEY_ID=
ALIYUN_ACCESS_KEY_SECRET=
ALIYUN_PAI_WORKSPACE_ID=
ALIYUN_PAI_RESOURCE_ID=
ALIYUN_OSS_DATA_URI=
ALIYUN_ACR_IMAGE=

# Huawei Cloud BSS account balance (server-side only)
HUAWEI_BILLING_ENABLED=true
HUAWEI_BSS_ENDPOINT=https://bss.myhuaweicloud.com
HUAWEI_BILLING_PORTAL_URL=https://account.huaweicloud.com/usercenter/
```

安全默认值：

- `WAVE_COMPUTE_PROVIDER_MODE=simulation`
- `AUTODL_ENABLE_REAL_CREATE=false`
- `AUTODL_SMOKE_TRAINING=false`
- `AUTODL_PROJECT_TRAINING_ENABLED=false`

只有明确进行真实联调时才临时打开开关，完成后应立即关闭。

AutoDL 真实联调边界：

- `AUTODL_TOKEN` 只能放在本机 `.env`、部署密钥或环境变量中，不得写入仓库、前端 `VITE_*` 或请求体。
- `AUTODL_GPU_SPEC_UUID_*` 按所选 SKU 的 GPU 型号读取。公开规格默认值为：3090-48G=`v-48g-350w`、4080(S)-32G=`v-32g-p`、4090-48G=`v-48g`、5090-32G=`5090-p`、H800-80G=`h800`、RTX PRO 6000-96G=`pro6000-p`、RTX 4090D=`4090D`。
- AutoDL Pro API 当前未公开 RTX 3080 和 RTX 5090D 的规格 ID，因此这两项在 AutoDL 前端选项中标记为不可用；不要虚构 UUID。其他 Provider 的同名芯片不受此限制。
- `AUTODL_ENABLE_REAL_CREATE=true` 允许 `/api/compute/sessions` 真实创建实例，也允许 `/api/compute/autodl/instances/{instance_uuid}/power-on` 开机，可能产生费用。
- `AUTODL_PROJECT_TRAINING_ENABLED=true` 会在扣费创建前校验并导出当前网页项目数据集，实例 SSH 就绪后上传 YOLO 数据、执行受限测试训练，并将阶段、日志尾部和产物路径写回 ComputeSession。
- 项目测试训练当前仅支持 YOLO 目标检测，要求 2 至 100 张已完成矩形框标注的图片；远程训练强制使用 YOLO11n、最多 3 epochs、单卡，避免误发长任务。
- `AUTODL_AUTO_POWER_OFF_AFTER_TRAINING=true` 会在训练成功或失败后尝试关机，但不会释放实例。确认产物已下载后再人工释放。
- `/api/compute/autodl/instances`、`/images/private`、`/status`、`/snapshot` 可用于人工联调；snapshot 响应会对 password、token、secret 等字段递归脱敏。
- 真实联调结束后应确认实例已关机并释放，然后关闭所有 `AUTODL_*_TRAINING` 和真实创建开关。

### Training Agent

```env
JOB_AGENT_SECRET=
```

用于 `X-Agent-Token`。它是当前共享密钥，不是完整设备凭据系统。

### Copilot

```env
COPILOT_ENABLED=true
COPILOT_LLM_PROVIDER=custom
OPENAI_API_KEY=
OPENAI_BASE_URL=
COPILOT_MODEL=gpt-4o-mini
COPILOT_MAX_STEPS=12
COPILOT_REQUIRE_APPROVAL=true
```

Provider 预设：`openai`、`mimo`、`mimo_cn`、`custom`。MiMo 使用 `OPENAI_API_KEY` 和 OpenAI 兼容接口，没有独立 `MIMO_API_KEY` Settings。

实验性 `/api/agent` 与 Copilot 是两套实现。`backend/app/agent/runner.py` 当前读取未定义的 `Settings.llm_api_key`；在修复前，不存在可用的 `LLM_API_KEY` 配置契约。

## 前端 Vite 变量

| 变量 | 默认/用途 |
|---|---|
| `VITE_API_BASE` | 默认 `/api` |
| `VITE_USE_MOCK` | 是否启用前端 Mock |
| `VITE_DEV_PROXY_TARGET` | 默认本机后端 `http://127.0.0.1:5000` |
| `VITE_SOCKET_URL` | 可选 Socket.IO 完整 URL；未设时使用当前 origin |
| `VITE_WAVE_GITHUB_REPO` | 工作流“查看源码”目标仓库 |
| `VITE_WAVE_GITHUB_BRANCH` | 工作流“查看源码”目标分支 |

当前源码中的 GitHub 跳转默认值仍是历史仓库：

```text
Vedaru/WAVE-cloud
main
```

在组织仓库的 `dev` 环境中应覆盖：

```env
VITE_WAVE_GITHUB_REPO=Ascend-Computing-Visual-Platform/WAVE-cloud
VITE_WAVE_GITHUB_BRANCH=dev
```

否则工作流工具栏的源码链接会跳到旧仓库或错误分支。详见 [workflows-block-source-index.md](workflows-block-source-index.md)。

## Docker Compose

API 服务通过根目录 `.env` 读取后端变量。Web 服务在容器内应使用：

```yaml
VITE_DEV_PROXY_TARGET: http://api:5000
VITE_USE_MOCK: "false"
```

容器内不能把代理指向 `127.0.0.1:5000`，因为那是 Web 容器自身。

## 遗留变量

`.env.example` 中仍可能包含 `SILICONFLOW_API_KEY` 等历史变量。只要 `backend/app/config.py` 没有对应 Settings 字段，当前 FastAPI 应用就不会读取它。保留此类变量时应明确其使用方；无使用方时应后续从模板移除。

## 安全规则

1. `.env`、`.env.local` 和真实密钥不得提交。
2. Provider readiness 只能返回缺失项，不能返回密钥值。
3. 前端只能接收 `VITE_*`；任何 secret 都不能使用 `VITE_` 前缀。
4. 日志和异常不得输出完整 token、AK/SK、OAuth secret 或云请求签名。
5. 共享 Agent secret 需要定期轮换；正式 Executor 应使用设备级凭据。
6. 真实云开关应默认关闭，并在测试环境隔离外部请求。

## 快速验证

```bash
curl http://127.0.0.1:5000/health
```

配置 Provider 后，通过各自 status/readiness API 检查缺失项，而不是在日志中打印 Settings。完整启动与 CI 见 [development-and-ci.md](development-and-ci.md)。
