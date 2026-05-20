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
| `HW_AK` | `hw_ak` | OBS Access Key |
| `HW_SK` | `hw_sk` | OBS Secret Key |
| `HW_REGION` | `hw_region` | `cn-east-3` |
| `OBS_BUCKET` | `obs_bucket` | 未设则本地存储 |
| `OBS_ENDPOINT` | `obs_endpoint` | 可选完整 endpoint URL |
| `OIDC_ISSUER` | `oidc_issuer` | |
| `OIDC_CLIENT_ID` | `oidc_client_id` | |
| `OIDC_CLIENT_SECRET` | `oidc_client_secret` | |
| `OIDC_REDIRECT_URI` | `oidc_redirect_uri` | 与前端回调一致 |
| `OIDC_AUTHORIZATION_ENDPOINT` 等 | 同名 | 发现文档不可用时的覆盖 |
| `HUAWEI_IAM_DEMO` | `huawei_iam_demo` | `true` 启用演示登录 |
| `CODEARTS_BASE_URL` | `codearts_base_url` | |
| `CODEARTS_TOKEN` | `codearts_token` | |
<<<<<<< Updated upstream
=======
| `JOB_AGENT_SECRET` | `job_agent_secret` | 训练 Agent 上报密钥；请求头 `X-Agent-Token` |
| `EXECUTOR_TOKEN_SECRET` | `executor_token_secret` | 本地 Executor 认证（可选） |
| `LLM_PROVIDER` | `llm_provider` | Agent LLM 提供商，默认 `openai` |
| `LLM_API_KEY` | `llm_api_key` | Agent LLM API Key（未配置则规则路由） |
| `LLM_MODEL` | `llm_model` | Agent 模型名，默认 `gpt-4o` |
| `LLM_BASE_URL` | `llm_base_url` | 兼容 OpenAI 的 API Base URL（可选） |
>>>>>>> Stashed changes
| `DATA_DIR` | `data_dir` | 默认 `backend/data/files` |

`.env.example` 中的 `SILICONFLOW_API_KEY` **未**映射到 `Settings`（历史注释）。

---

## 前端 VITE_* 变量

| 变量 | 说明 |
|------|------|
| `VITE_API_BASE` | API 根路径，默认 `/api` |
| `VITE_USE_MOCK` | `true` 启用 `mockApi.ts` |
| `VITE_DEV_PROXY_TARGET` | Vite 代理目标，默认 `http://127.0.0.1:5000` |
| `VITE_SOCKET_URL` | Socket.IO（后端未实现） |

### Docker Compose（`docker-compose.yml`）

**api 服务**：

- `env_file: .env`
- 卷 `backend_data:/app/backend/data`（持久化 SQLite 与本地文件）

**web 服务**：

```yaml
VITE_DEV_PROXY_TARGET: http://api:5000
VITE_USE_MOCK: "false"
```

容器内 **不可** 将代理指向 `127.0.0.1:5000`（那是 web 容器自身）。

### 构建参数（镜像）

| 服务 | 参数 | 默认 |
|------|------|------|
| api | `PIP_INDEX_URL` | 清华 tuna（可改官方 PyPI） |
| web | `NPM_REGISTRY` | npmmirror（可改 npmjs） |

---

## 远程部署与网络

服务器上 API 需监听 `0.0.0.0:5000`，并开放安全组/防火墙端口。本机可访问但远程不可访问时，按 [deploy-network.md](deploy-network.md) 排查。

快速验证：

```bash
curl http://127.0.0.1:5000/health
curl http://<server-ip>:5000/health
```

---

## MiMo 代理变量

MiMo 相关变量（`MIMO_API_KEY` 等）**不在** `.env.example` 中，也不进入后端 `Settings`。见 [mimo-proxy.md](mimo-proxy.md)。

---

## 相关文档

- [integrations.md](integrations.md) — OIDC/OBS 行为
- [development-and-ci.md](development-and-ci.md) — 启动命令
- [README.md](README.md) — 文档索引
