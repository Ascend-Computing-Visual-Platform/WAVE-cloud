# 开发与 CI

[English](../../../development-and-ci.md) · **简体中文** · [繁體中文](../../zh-TW/docs/development-and-ci.md) · [日本語](../../ja/docs/development-and-ci.md) · [Français](../../fr/docs/development-and-ci.md) · [Español](../../es/docs/development-and-ci.md)

本文说明本地/Docker 启动、测试命令和 `.github/workflows/ci.yml` 的**当前实际行为**。环境变量见 [configuration.md](../../../configuration.md)，生产门槛见 [production-readiness.md](../../../production-readiness.md)。

## 运行环境

| 组件 | 约定 |
|---|---|
| Python | `.python-version`（3.12）；`pyproject.toml` 要求 `>=3.11,<3.14` |
| Node.js | `.nvmrc` / GitHub Actions 使用 22.x |
| Python 依赖 | `requirements.txt`, `requirements-dev.txt` |
| 前端依赖 | `frontend/package.json`, `frontend/package-lock.json` |

## Docker 开发

```bash
cp .env.example .env
# 编辑 .env；至少替换 JWT_SECRET

docker compose up --build
# 后台：docker compose up --build -d
# 停止：docker compose down
```

| 服务 | URL |
|---|---|
| 前端 | `http://127.0.0.1:5173` |
| 后端健康检查 | `http://127.0.0.1:5000/health` |

远程访问与防火墙见 [deploy-network.md](../../../deploy-network.md)。

## 本地开发

### 后端

```bash
python -m venv backend/.venv
# Windows: backend\.venv\Scripts\activate
source backend/.venv/bin/activate
pip install -r requirements.txt
cd backend
python -m alembic upgrade head
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

必须使用 `app.main:asgi_app` 才会包含 Socket.IO；`app.main:app` 只有 REST。

### 前端

```bash
cd frontend
npm ci
npm run dev
```

Vite 从仓库根读取 `.env*`，开发代理默认指向 `http://127.0.0.1:5000`。

## Training Agent 联调

仓库当前同时保留两种方式：

| 方式 | 用途 | 是否运行真实 runner |
|---|---|---|
| `backend/scripts/agent_ingest_demo.py` | 仅验证 claim、日志、指标和 finish 协议 | 否，推送演示指标 |
| `backend/app/tasks/training_agent_worker.py` | 后端 lifespan 中可选启动的本地 worker | 是，拉起 `tools/wave_train.py` |

真实 worker 需要同时配置：

```dotenv
JOB_AGENT_SECRET=replace-me
WAVE_TRAINING_AGENT_ENABLED=true
```

它适合单进程受控开发环境。生产 Gunicorn 使用多个 Web worker 时，每个进程都会运行 lifespan；在引入独立队列/分布式锁前，不要据此部署多个 Training Agent。

协议演示：

```bash
python backend/scripts/agent_ingest_demo.py --steps 5
python backend/scripts/agent_ingest_demo.py --steps 5 --fail-at 3
```

## 测试与检查

### 前端

```bash
cd frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

### 后端

```bash
pip install -r requirements-dev.txt
flake8 backend/ --config backend/.flake8
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

本地需要 `pytest-xdist`；它由 `requirements-dev.txt` 提供。

### 本地集成脚本

| 脚本 | 作用 |
|---|---|
| `scripts/ci-local.ps1` | Windows 本地完整检查 |
| `scripts/ci-local.sh` | Unix 本地完整检查 |
| `scripts/ci-integration.sh` | 前端 test/build + 后端 pytest 的集成检查 |

这些脚本用于提交前自检，但**不是当前 GitHub Actions job 的逐行镜像**；CI 的准确命令以 `.github/workflows/ci.yml` 为准。

## GitHub Actions 的实际行为

触发条件：`pull_request` 或 `push` 到 `dev`、`main`。同一 ref 的新运行会取消旧运行。

当前所有 job 均无条件运行，且**没有路径过滤**：

| Job | 每次是否运行 | 实际步骤 |
|---|---|---|
| `frontend` | 是 | Node 22 → `npm ci --ignore-scripts` → `lint:ci` → `test:ci` → `build` |
| `backend` | 是 | Python 版本文件 → 安装 `uv`/dev 依赖 → Flake8 → `black==24.10.0 --check` → `pytest -n auto --dist worksteal` |
| `docs` | 是 | `python3 scripts/check_md_links.py` |
| `secrets` | 是 | 对本分支新增提交执行 `gitleaks` 扫描 |
| `hygiene` | 是 | 文件卫生类 `pre-commit` hooks |
| `dependencies` | 是（观察模式） | `npm audit --omit=dev` + `pip-audit -r requirements.txt` |

因此仅修改 `docs/**` 时，前后端 job 也会运行。仓库当前**不存在**文档旧版本所写的 `changes` 或 `backend-test` job，也不存在 docs-only 自动 skip。

## pre-commit

`.pre-commit-config.yaml` 是本地钩子配置（CI 的 `hygiene` job 仅运行其中的文件卫生类 hook）：

```bash
pip install pre-commit
pre-commit install
pre-commit install --hook-type pre-push
pre-commit run --all-files
```

主要钩子包括：文件格式检查、Black、Flake8、前端 ESLint、前端测试，以及 pre-push 阶段的 `ci-integration`。修改 CI 时应同时决定是否同步本地钩子，不能在文档中假设两者自动一致。

## 生产镜像

```bash
docker build -f deploy/Dockerfile -t wave-cloud:latest .
docker compose -f deploy/docker-compose.prod.yml up -d
```

当前生产镜像使用 Gunicorn + 4 个 Uvicorn worker。部署前必须：

- 设置 `WAVE_PRODUCTION=true`；
- 使用非默认 JWT secret、非通配 CORS 和非 SQLite 数据库；
- 配置真实 Nginx 域名/证书；
- 解决进程内限流和每个 Web worker 启动后台任务的问题。

完整检查见 [production-readiness.md](../../../production-readiness.md)。

## Copilot 专项测试

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_llm.py backend/tests/test_copilot_tools.py -v
```

功能与配置见 [backend.md](../../../backend.md)（`/api/copilot`）。
