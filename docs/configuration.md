# 配置与环境变量

## Scope

- **覆盖**：`.env` 文件分层、后端 `Settings` 字段、前端 `VITE_*`、Docker Compose 环境传递。
- **不覆盖**：具体业务逻辑（见 [integrations.md](integrations.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `.env.example` | 环境变量模板（复制为 `.env`） |
| `.env.development` | Vite 开发默认 |
| `.env.local.example` | 本地覆盖示例 |
| `backend/app/config.py` | Pydantic Settings 定义 |
| `docker-compose.yml` | Compose 服务环境 |
| `docs/deploy-network.md` | 远程 API 不可达排查 |

## When to read

- 首次部署、切换数据库/OBS/OIDC、Docker 联调代理地址时。

---

## 文件分层

| 文件 | 加载方 | 说明 |
|------|--------|------|
| `.env.example` | 人工复制 | 模板，勿提交真实密钥 |
| `.env` | 后端 + Docker `api` | 仓库根；**覆盖** `backend/.env`（若存在） |
| `backend/.env` | 后端（可选） | 遗留路径，根 `.env` 优先 |
| `.env.development` | Vite（development 模式） | 默认 `VITE_USE_MOCK=false` 等 |
| `.env.local` | Vite | 本地覆盖，不提交 |

### 配置优先级

```mermaid
flowchart LR
    subgraph Backend["后端 Settings"]
        direction TB
        B1["backend/.env"]
        B2[".env (仓库根)"]
        B1 -->|被覆盖| B2
    end
    subgraph Frontend["前端 Vite"]
        direction TB
        F1[".env.development"]
        F2[".env.local"]
        F1 -->|被覆盖| F2
    end
```

**后端加载顺序**（`config.py`）：先 `backend/.env`，再仓库根 `.env`（后者覆盖）。`extra="ignore"` — 未在 `Settings` 声明的变量（如 `MIMO_*`）被忽略。

**前端**：`vite.config.ts` 的 `envDir` 指向仓库根；仅 `VITE_*` 暴露给 `import.meta.env`。

### 历史遗留变量

`.env.example` 中的 `SILICONFLOW_API_KEY` **未**映射到 `Settings`（历史注释），后端代码不使用此变量。

---

## 后端 Settings 字段

| 环境变量 | Settings 属性 | 默认 / 说明 |
|----------|---------------|-------------|
| `DATABASE_URL` | `database_url` | SQLite `backend/data/app.db` |
| `DATABASE_SSL_CA` | `database_ssl_ca` | 云库 SSL CA 路径 |
| `DATABASE_POOL_RECYCLE_SECONDS` | `database_pool_recycle_seconds` | `280`；SQLite 可忽略 |
| `JWT_SECRET` | `jwt_secret` | 生产必须修改 |
| — | `jwt_algorithm` | `HS256` |
| — | `jwt_expire_minutes` | `1440` |
| `CORS_ORIGINS` | `cors_origins` | `["*"]`；生产应配置具体域名（逗号分隔） |
| `LOG_LEVEL` | `log_level` | `INFO`；可选 `DEBUG` / `WARNING` / `ERROR` |
| `HW_AK` | `hw_ak` | OBS Access Key |
| `HW_SK` | `hw_sk` | OBS Secret Key |
| `OBS_URL` | `obs_url` | 桶访问域名（一个 URL；与 AK/SK 一并配置） |
| `OIDC_ISSUER` | `oidc_issuer` | |
| `OIDC_CLIENT_ID` | `oidc_client_id` | |
| `OIDC_CLIENT_SECRET` | `oidc_client_secret` | |
| `OIDC_REDIRECT_URI` | `oidc_redirect_uri` | 与前端回调一致 |
| `OIDC_AUTHORIZATION_ENDPOINT` 等 | 同名 | 发现文档不可用时的覆盖 |
| `HUAWEI_IAM_DEMO` | `huawei_iam_demo` | `true` 启用演示登录 |
| `CODEARTS_BASE_URL` | `codearts_base_url` | |
| `CODEARTS_TOKEN` | `codearts_token` | |
| `MODELARTS_PROJECT_ID` / `MODELARTS_ENDPOINT` | `modelarts_project_id` / `modelarts_endpoint` | 华为云训练预检 |
| `HUAWEI_MODELARTS_WORKSPACE_ID` / `HUAWEI_MODELARTS_POOL_ID` | 同名小写属性 | 可选工作空间与资源池 |
| `HUAWEI_OBS_DATA_BUCKET` / `HUAWEI_OBS_ARTIFACT_BUCKET` | 同名小写属性 | 训练数据与产物桶 |
| `HUAWEI_SWR_IMAGE` | `huawei_swr_image` | 训练镜像 |
| `WAVE_COMPUTE_PROVIDER_MODE` | `wave_compute_provider_mode` | `simulation`（默认）或 `live` 预检 |
| `AUTODL_ENABLE_REAL_CREATE` | `autodl_enable_real_create` | 默认 `false`；需同时处于 live 才会调用 create |
| `AUTODL_SMOKE_TRAINING` | `autodl_smoke_training` | 默认 `false`；首次联调时用官方 COCO8 跑真实 GPU 烟雾训练 |
| `AUTODL_API_BASE` / `AUTODL_TOKEN` | `autodl_api_base` / `autodl_token` | AutoDL 服务端配置 |
| `AUTODL_IMAGE_UUID` / `AUTODL_GPU_SPEC_UUID_*` | 对应小写属性 | 默认镜像与各 GPU 规格 UUID |
| `ALIYUN_*` | 对应小写属性 | PAI/OSS/ACR 预检；当前未创建真实作业 |
| `JOB_AGENT_SECRET` | `job_agent_secret` | 训练 Agent 上报密钥；请求头 `X-Agent-Token` |
| `COPILOT_ENABLED` | `copilot_enabled` | 是否启用 Copilot API，默认 `true` |
| `COPILOT_LLM_PROVIDER` | `copilot_llm_provider` | Provider 预设：`openai` \| `mimo` \| `mimo_cn` \| `custom`，默认 `custom` |
| `OPENAI_API_KEY` | `openai_api_key` | Copilot LLM（OpenAI 兼容） |
| `OPENAI_BASE_URL` | `openai_base_url` | `custom` 预设必填；其它预设可覆盖默认端点 |
| `COPILOT_MODEL` | `copilot_model` | 默认 `gpt-4o-mini` |
| `COPILOT_MAX_STEPS` | `copilot_max_steps` | 图步数上限 |
| `COPILOT_REQUIRE_APPROVAL` | `copilot_require_approval` | 敏感工具是否必须审批 |
| `DATA_DIR` | `data_dir` | 默认 `backend/data/files` |

`.env.example` 中的 `SILICONFLOW_API_KEY` **未**映射到 `Settings`（历史注释）。

---

## 前端 VITE_* 变量

| 变量 | 说明 |
|------|------|
| `VITE_API_BASE` | API 根路径，默认 `/api` |
| `VITE_USE_MOCK` | `true` 启用 `mockApi.ts` |
| `VITE_DEV_PROXY_TARGET` | Vite 代理目标，默认 `http://127.0.0.1:5000` |
| `VITE_SOCKET_URL` | Socket.IO 完整 URL（可选）；未设则连当前 origin + `/socket.io` 代理 |

### Docker Compose（`docker-compose.yml`）

**api 服务**：

- `env_file: .env`
- 开发 Compose 绑定 `./backend/data:/app/backend/data`（SQLite 与 `files/datasets/` 在仓库 `backend/data/`）

**web 服务**：

```yaml
VITE_DEV_PROXY_TARGET: http://api:5000
VITE_USE_MOCK: "false"
```

容器内 **不可** 将代理指向 `127.0.0.1:5000`（那是 web 容器自身）。

### 构建参数（镜像）

| 服务 | 参数 | 默认 |
|------|------|------|
| api | `PIP_INDEX_URL` | 阿里云 PyPI（失败回退清华 tuna） |
| web | `NPM_REGISTRY` | npmmirror（`frontend/Dockerfile` 内 `NPM_CONFIG_*` 含二进制镜像） |

本地非 Docker：安装前设置 `NPM_CONFIG_REGISTRY=https://registry.npmmirror.com`（或运行 [`scripts/ci-local.ps1`](../scripts/ci-local.ps1)）；pip 使用 `pip install -i https://mirrors.aliyun.com/pypi/simple/ --trusted-host mirrors.aliyun.com`。

---

## 远程部署与网络

服务器上 API 需监听 `0.0.0.0:5000`，并开放安全组/防火墙端口。本机可访问但远程不可访问时，按 [deploy-network.md](deploy-network.md) 排查。

快速验证：

```bash
curl http://127.0.0.1:5000/health
curl http://<server-ip>:5000/health
```

---

## MiMo / OpenAI 兼容 LLM 配置

Copilot 的 MiMo 预设通过 `COPILOT_LLM_PROVIDER=mimo` 或 `mimo_cn` 选择，凭据仍使用 `OPENAI_API_KEY`，可用 `OPENAI_BASE_URL` 覆盖端点。仓库没有独立的 `MIMO_API_KEY` Settings 字段。

实验性 `/api/agent` 的 `runner.py` 当前读取尚未定义的 `Settings.llm_api_key`；在配置契约修复前，不要把该路径写成已可配置的 LLM 功能。详见 [agent-executor-protocol.md](agent-executor-protocol.md)。

---

## 相关文档

- [copilot.md](copilot.md) — Copilot 环境变量与联调
- [integrations.md](integrations.md) — OIDC/OBS 行为
- [development-and-ci.md](development-and-ci.md) — 启动命令
- [README.md](README.md) — 文档索引
