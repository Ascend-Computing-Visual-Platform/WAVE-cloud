# 开发、测试与 CI

> 本文只描述当前仓库实际可执行的开发/验证方式。生产状态见 [production-readiness.md](production-readiness.md)。

## 1. 运行时版本

| 组件 | 当前约定 |
|---|---|
| Python | `.python-version`；`pyproject.toml` 约束 `>=3.11,<3.14` |
| Node.js | `.nvmrc` / GitHub Actions 使用 Node 22 |
| Python 依赖 | `requirements.txt`、`requirements-dev.txt` |
| 前端 CI 锁文件 | `frontend/package-lock.json` |
| 前端严格依赖检查 | 同时保留 `frontend/pnpm-lock.yaml` / `pnpm-workspace.yaml` |

仓库目前同时保留 npm 与 pnpm 锁文件：

- **GitHub Actions 的事实源是 npm**：`npm ci --ignore-scripts`。
- pnpm 用于本地严格依赖安装/验证，可发现 npm hoist 掩盖的“直接 import 但未声明直接依赖”问题。
- 修改 `package.json` 时，两份 lockfile 都必须同步；不能只更新其中一个。

## 2. Docker 开发启动

```bash
cp .env.example .env
# 至少替换 JWT_SECRET；不要提交 .env
docker compose up --build
```

默认：

- Web：`http://127.0.0.1:5173`
- API：`http://127.0.0.1:5000`
- Health：`http://127.0.0.1:5000/health`

停止：

```bash
docker compose down
```

Windows/Linux 辅助脚本：

- `scripts/docker-dev.ps1`
- `scripts/docker-dev.sh`

## 3. 本地后端

```bash
python -m venv .venv
# 激活虚拟环境后
pip install -r requirements-dev.txt
cd backend
python -m alembic upgrade head
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

必须使用 `app.main:asgi_app` 才包含 Socket.IO；`app.main:app` 只代表 FastAPI 应用本体。

### 后端提交前检查

```bash
flake8 backend/ --config backend/.flake8
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

2026-08-24 release-prep 基线：**663 passed, 3 skipped**。

## 4. 本地前端

### 与 CI 完全一致

```bash
cd frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

2026-08-24 release-prep 基线：

- ESLint：通过。
- Vitest：**52 files / 249 tests passed**。
- Production build：通过。

如果本地 `.eslintcache` 来自不同的依赖布局（例如先 pnpm 后 npm），type-aware ESLint 可能读取陈旧缓存并产生大量假阳性。先清理本地 `.eslintcache` 后再判断源码是否有问题；CI 的缓存 key/内容策略仍应以 `.github/workflows/ci.yml` 为准。

### pnpm 严格依赖验证

```bash
cd frontend
corepack pnpm install --frozen-lockfile
corepack pnpm test
corepack pnpm build
```

该路径会严格限制未声明的直接依赖。当前已显式声明 `@codemirror/language`、`@lezer/highlight`，并允许当前 esbuild 版本执行必要的 postinstall。

## 5. GitHub Actions

当前 `.github/workflows/ci.yml` 在：

- PR → `dev` / `main`
- Push → `dev` / `main`

触发两个 job：

| Job | 步骤 |
|---|---|
| Frontend | Node 22 → npm clean install → ESLint → Vitest → Vite build |
| Backend | Python version file → uv/dev requirements → Flake8 → parallel pytest |

目前没有 docs-only 路径跳过，因此文档 PR 也会触发完整 CI。

## 6. 本地 CI 辅助脚本

| 脚本 | 用途 |
|---|---|
| `scripts/ci-local.ps1` | Windows 全量本地检查 |
| `scripts/ci-local.sh` | Unix 全量本地检查 |
| `scripts/ci-integration.sh` | 前后端集成检查 |

脚本是便利入口，**GitHub Actions 的最终事实源仍是 `.github/workflows/ci.yml`**。

## 7. Training Agent 开发联调

存在两类东西，不要混用：

| 入口 | 用途 | 是否真实训练 |
|---|---|---|
| `backend/scripts/agent_ingest_demo.py` | 协议演示：claim/log/metric/finish | 否 |
| `backend/app/tasks/training_agent_worker.py` | 领取 Job 并拉起 `tools/wave_train.py` | 是 |

真实本地 worker 至少需要：

```dotenv
JOB_AGENT_SECRET=...
WAVE_TRAINING_AGENT_ENABLED=true
```

它适合开发/比赛受控环境。多 Gunicorn Web worker 会重复执行 lifespan；在独立 worker/分布式锁完成前，不把“嵌入式 worker”作为生产级队列方案。

## 8. 生产镜像

```bash
docker build -f deploy/Dockerfile -t wave-cloud:latest .
docker compose -f deploy/docker-compose.prod.yml up -d
```

生产至少要求：

- `WAVE_PRODUCTION=true`
- 强 JWT secret
- HTTPS CORS allowlist
- 外部 MySQL/PostgreSQL/GaussDB 类数据库
- 真实 TLS 反向代理
- 数据库连接/迁移可用
- Secret 不进入镜像/仓库

详细门禁见 [production-readiness.md](production-readiness.md)。

## 9. 发布前最小门禁

在打比赛/发布 tag 前至少确认：

1. `git diff --check` 通过。
2. 后端全量 pytest 通过。
3. 前端 npm CI 路径通过。
4. pnpm strict install/build 通过（用于依赖完整性补充验证）。
5. Secret scan 无真实凭据。
6. 生产或演示目标环境的 `/health` 与登录实际通过。
7. 只从当前 release commit 导出源码，不打包 `.git`、`.env`、本地数据、模型大文件和签名私钥。
