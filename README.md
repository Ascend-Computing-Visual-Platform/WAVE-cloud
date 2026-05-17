# acvp-cloud

Web 控制台：React（`frontend/`）+ FastAPI（`backend/`）。对接华为 IAM/OIDC、OBS、云数据库与 CodeArts 的扩展位已预留。

- 功能与需求分析：[docs/requirements.md](docs/requirements.md)
- 逐日构建排期：[plan.md](plan.md)

## 运行环境

- **Python**： [.python-version](.python-version)（与 CI 一致）；兼容范围见 [pyproject.toml](pyproject.toml) 的 `requires-python`。
- **Node.js**： [.nvmrc](.nvmrc)；与 `frontend/package.json` 中 `engines.node` 一致。

## Docker 部署

使用根目录 [docker-compose.yml](docker-compose.yml) 同时启动 API 与前端开发服务（基础镜像经 DaoCloud 同步 Docker Hub `library`，国内可匿名拉取）。

**前置**：安装 [Docker](https://docs.docker.com/get-docker/) 与 Docker Compose v2；在仓库根目录准备环境变量：

```bash
cp .env.example .env
```

按需编辑 `.env`（如 `JWT_SECRET`、`HUAWEI_IAM_DEMO=true` 以使用 IAM 演示登录）。Compose 会为 `api` 服务加载该文件；`web` 通过 `VITE_DEV_PROXY_TARGET=http://api:5000` 与 `VITE_USE_MOCK=false` 联调真实后端。

**启动**（首次或 Dockerfile / 依赖变更后加 `--build`）：

```bash
docker compose up --build
```

后台运行：

```bash
docker compose up --build -d
```

**访问**：

| 服务 | 地址 |
|------|------|
| 前端（Vite） | http://127.0.0.1:5173 |
| 后端 API | http://127.0.0.1:5000 |

停止并移除容器（保留 `backend_data` 卷中的 SQLite 等数据）：

```bash
docker compose down
```

海外构建若需改用官方 PyPI，可在 `docker-compose.yml` 的 `api.build.args` 中切换注释的 `PIP_INDEX_URL` / `PIP_TRUSTED_HOST`。

## 本地开发（非 Docker）

后端与前端分别在 `backend/`、`frontend/` 目录按 [.python-version](.python-version)、[.nvmrc](.nvmrc) 安装依赖。Vite 从仓库根读取 `.env*`；[.env.development](.env.development) 默认 `VITE_USE_MOCK=false`（经 Vite 代理 `/api` 到 `VITE_DEV_PROXY_TARGET`）。需覆盖代理或临时 Mock 时，复制 [.env.local.example](.env.local.example) 为 `.env.local`。

## 测试

在已安装依赖的环境中于仓库根执行：

```bash
pip install -r requirements-dev.txt && cd backend && pytest tests/ -v
cd frontend && npm ci && npm run test && npm run build
```
