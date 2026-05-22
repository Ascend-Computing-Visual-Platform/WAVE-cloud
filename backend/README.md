# WAVE-cloud 后端（FastAPI）

## 环境变量

在**仓库根目录**复制 `.env.example` 为 `.env` 并按需填写。若仍保留 `backend/.env`，会先加载它再加载根 `.env`（根目录覆盖同名变量）。

### 数据库（含华为 GaussDB）

- **DATABASE_URL**
  - 默认：`sqlite:///…/backend/data/app.db`（由代码解析为绝对路径，与启动目录无关）。
  - **GaussDB(for MySQL)**：与 MySQL 协议兼容，例如
    `mysql+pymysql://用户:密码@主机:3306/库名?charset=utf8mb4`
    密码含 `@#` 等字符时请做 URL 编码。
  - **GaussDB(openGauss) 等 PostgreSQL 协议**：例如
    `postgresql+psycopg://用户:密码@主机:端口/库名`
    需已安装依赖 `psycopg`（见仓库根目录 `requirements.txt`）。
- **DATABASE_SSL_CA**：可选，PEM 格式的 CA 证书路径。配置后，MySQL 驱动使用 `ssl.ca`，PostgreSQL 使用 `sslmode=verify-ca` 与 `sslrootcert`。
- **DATABASE_POOL_RECYCLE_SECONDS**：默认 `280`。云库常回收空闲连接，非 SQLite 时启用 `pool_recycle`；设为 `0` 可关闭。

启动时会 `create_all` 建表；生产库若由 DBA 管理 DDL，请保证与 [`app/db_models.py`](app/db_models.py) 一致且账号有相应权限。

### 安全与认证

- **JWT_SECRET**：生产必须替换为长随机串。
- **华为 IAM OIDC**：`OIDC_ISSUER`、`OIDC_CLIENT_ID`、`OIDC_CLIENT_SECRET`、`OIDC_REDIRECT_URI`（须与前端回调地址完全一致）。后端会优先请求 `{ISSUER}/.well-known/openid-configuration` 解析授权、Token、UserInfo、JWKS 地址；若发现文档不可用，可设置：
  - `OIDC_AUTHORIZATION_ENDPOINT`
  - `OIDC_TOKEN_ENDPOINT`
  - `OIDC_USERINFO_ENDPOINT`
  - `OIDC_JWKS_URI`
  换码后若响应中含 **id_token**，将使用 **JWKS 验签**；否则依赖 **access_token + userinfo**。同一登录中若两者均含 `sub`，则必须一致。
- **HUAWEI_IAM_DEMO**：`true` 时可通过 `POST /api/auth/huawei/demo` 获取演示 JWT。**生产务必关闭。**

### 其它

- **华为 OBS**：`HW_AK`、`HW_SK`、`OBS_URL`；未配置时在本地 `data/files` 存文件，预签名接口返回带 `tk` 的本地媒体 URL。
- **CodeArts**：`CODEARTS_BASE_URL`、`CODEARTS_TOKEN`（可选；未配置则仓库元数据为占位）。
- **训练 Agent**：`JOB_AGENT_SECRET` — `POST /api/jobs/{id}/metrics|logs` 请求头 `X-Agent-Token`；事件经 Socket.IO 推送到已登录前端。

## 启动

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
pip install -r ..\requirements.txt
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

生产环境建议关闭自动重载：

```bash
uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000
```

> Socket.IO 与 REST 合并为 `asgi_app`；勿使用 `app.main:app` 启动，否则监控页 WebSocket 不可用。

前端 `npm run dev` 会将 `/api` 与 `/socket.io` 代理到本服务；环境变量从**仓库根目录**的 `.env*` 读取。

### Agent 上报演示

```bash
# 仓库根 .env 中设置 JOB_AGENT_SECRET 后
python backend/scripts/agent_ingest_demo.py --job-id <任务UUID> --steps 10
```

详见 [`docs/backend.md`](../docs/backend.md)、[`docs/development-and-ci.md`](../docs/development-and-ci.md)。

## 健康检查

- 本机：`GET http://127.0.0.1:5000/health`
- 远程：`GET http://<server-ip>:5000/health`
