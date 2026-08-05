# WAVE-cloud

WAVE 的 Web 控制台 monorepo：React（`frontend/`）+ FastAPI（`backend/`）。当前重点是数据集与标注、工作流、训练配置、任务控制、资源市场和 Agent 辅助；真实训练执行与云端回写仍在补齐。

- **文档总索引**：[docs/README.md](docs/README.md)
- **愿景与当前进度**：[docs/project-progress.md](docs/project-progress.md)
- **系统边界**：[docs/architecture-overview.md](docs/architecture-overview.md)
- **开发与测试**：[docs/development-and-ci.md](docs/development-and-ci.md)
- **Grounded Annotation Copilot**：[docs/agent/grounded-annotation-agent.md](docs/agent/grounded-annotation-agent.md)

## 运行环境

- **Python**： [.python-version](.python-version)（与 CI 一致）；兼容范围见 [pyproject.toml](pyproject.toml) 的 `requires-python`。
- **Node.js**： [.nvmrc](.nvmrc)；与 `frontend/package.json` 中 `engines.node` 一致。

## Docker 部署

使用根目录 [docker-compose.yml](docker-compose.yml) 同时启动 API 与前端开发服务（基础镜像经 DaoCloud 同步 Docker Hub `library`，国内可匿名拉取）。

**前置**：安装 [Docker](https://docs.docker.com/get-docker/) 与 Docker Compose v2；安装 [Docker BuildKit](https://docs.docker.com/build/buildkit)；在仓库根目录准备环境变量：

```bash
cp .env.example .env
```

按需编辑 `.env`（如 `JWT_SECRET`、`HUAWEI_IAM_DEMO=true` 以使用 IAM 演示登录）。Compose 会为 `api` 服务加载该文件；`web` 通过 `VITE_DEV_PROXY_TARGET=http://api:5000` 与 `VITE_USE_MOCK=false` 联调真实后端。

安装

**启动**（首次或 Dockerfile / 依赖变更后加 `--build`）：

```bash
docker compose up --build
```

后台运行：

```bash
docker compose up --build -d
```

前台开发（推荐，Ctrl+C 一次即可退出，无底部交互菜单）：

```bash
# Windows PowerShell
./scripts/docker-dev.ps1 --build

# Linux / macOS
./scripts/docker-dev.sh --build
```

若直接 `docker compose up`，新版 Compose 会在停止后显示 `v/o/w/d` 菜单并占用终端，需再按一次 Ctrl+C 或输入 `d` 分离。

**访问**：

| 场景 | 前端（Vite） | 后端 API |
| --- | --- | --- |
| 本机开发访问 | [http://127.0.0.1:5173](http://127.0.0.1:5173) | [http://127.0.0.1:5000](http://127.0.0.1:5000) |
| 远程访问服务器 | `http://<server-ip>:5173` | `http://<server-ip>:5000` |

停止并移除容器（开发数据在 `backend/data/`，由绑定挂载保留）：

```bash
docker compose down
```

海外构建若需改用官方 PyPI，可在 `docker-compose.yml` 的 `api.build.args` 中切换注释的 `PIP_INDEX_URL` / `PIP_TRUSTED_HOST`。

服务器部署后若本地电脑无法访问，请参考 [docs/deploy-network.md](docs/deploy-network.md) 排查监听地址、端口映射与防火墙策略。

## 本地开发（非 Docker）

后端与前端分别在 `backend/`、`frontend/` 目录按 [.python-version](.python-version)、[.nvmrc](.nvmrc) 安装依赖。国内源：npm 使用 **npmmirror**（`package-lock.json` 与 [`frontend/Dockerfile`](frontend/Dockerfile) 中 `NPM_CONFIG_*`）；pip 使用 **阿里云 PyPI**（`docker-compose.yml` / [`backend/Dockerfile`](backend/Dockerfile)）。本地可执行 [`scripts/ci-local.ps2`](scripts/ci-local.ps1) 或 [`scripts/ci-integration.sh`](scripts/ci-integration.sh)，脚本会设置上述镜像环境变量。Vite 从仓库根读取 `.env*`；[.env.development](.env.development) 默认 `VITE_USE_MOCK=false`（经 Vite 代理 `/api` 到 `VITE_DEV_PROXY_TARGET`）。需覆盖代理或临时 Mock 时，复制 [.env.local.example](.env.local.example) 为 `.env.local`。

## 测试

在已安装依赖的环境中于仓库根执行：

```bash
pip install -r requirements-dev.txt && cd backend && pytest tests/ -v
cd frontend && npm ci && npm run test && npm run build
```

## Grounded Annotation Copilot

Copilot 的 annotation 路径只把经服务端鉴权和重新解析后的项目、数据集、批次、图片与编辑器状态交给 LangGraph。
写操作始终先形成待审批 action，审批后才 apply，并独立 verification。没有配置 provider 时，服务端仍返回
确定性的 readiness/blocker 指导，且不会调用工具或写数据库。

将 `.env.example` 复制为本地 `.env` 后，使用 `backend/scripts/probe_copilot_provider.py` 发现 custom provider 的
DeepSeek model；该脚本只显示 DeepSeek model ID 与清洗后的错误，绝不显示 key、headers、request object 或响应体。
完整架构、SSE 与“安全帽检测”演示流程见 [grounded annotation agent 文档](docs/agent/grounded-annotation-agent.md)。
