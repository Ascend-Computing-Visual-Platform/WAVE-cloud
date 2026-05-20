# 开发与 CI

## Scope

- **覆盖**：本地与 Docker 启动、测试命令、CI 工作流与本地脚本对齐关系。
- **不覆盖**：环境变量详解（见 [configuration.md](configuration.md)）、网络排查（见 [deploy-network.md](deploy-network.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `README.md` | 仓库根快速开始 |
| `docker-compose.yml` | Docker 开发编排 |
| `.python-version` / `.nvmrc` | Python 3.12 / Node 22 |
| `requirements.txt` / `requirements-dev.txt` | Python 依赖 |
| `frontend/package.json` | 前端脚本 |
| `.github/workflows/ci.yml` | GitHub Actions |
| `scripts/ci-local.ps1` / `ci-local.sh` | 本地完整检查 |
| `scripts/ci-integration.sh` | 与 CI 对齐的集成步骤 |
| `.pre-commit-config.yaml` | 提交前钩子 |

## When to read

- 配置开发机、跑全量检查、理解 PR CI 失败原因时。

---

## 运行环境版本

| 组件 | 约定文件 |
|------|----------|
| Python | `.python-version`（3.12）；`pyproject.toml` 要求 `>=3.11,<3.14` |
| Node.js | `.nvmrc`（22）；`frontend/package.json` `engines` |

---

## Docker 开发（推荐联调）

```bash
cp .env.example .env
# 编辑 .env：至少 JWT_SECRET；开发可 HUAWEI_IAM_DEMO=true、JOB_AGENT_SECRET（监控联调）

docker compose up --build
# 后台：docker compose up --build -d
# 停止：docker compose down
```

| 服务 | 端口 | URL |
|------|------|-----|
| web | 5173 | http://127.0.0.1:5173 |
| api | 5000 | http://127.0.0.1:5000/health |

远程访问将 `127.0.0.1` 换为服务器 IP；防火墙见 [deploy-network.md](deploy-network.md)。

---

## 本地开发（非 Docker）

### 后端

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate   # Linux/macOS
pip install -r ../requirements.txt
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

工作目录为 `backend/`；`.env` 放在**仓库根**即可被 `config.py` 加载。

> 必须使用 **`asgi_app`** 才能启用 Socket.IO；`app.main:app` 仅 REST，监控页 Socket 会一直 offline。

### 训练监控联调（Socket + Agent）

1. 登录前端 → **任务与迁移** 新建任务，记下 `job_id`。
2. 打开 **训练监控**，确认连接徽标为 **online**。
3. 在仓库根配置 `JOB_AGENT_SECRET` 后执行：

```bash
# 示例：向后端推送 5 步假指标/日志
set JOB_AGENT_SECRET=your-secret   # Windows
export JOB_AGENT_SECRET=your-secret # Linux/macOS
python backend/scripts/agent_ingest_demo.py --job-id <UUID> --steps 10
```

曲线与日志 tail 应随上报更新。详见 [backend.md](backend.md)「Socket.IO 与 Agent 上报」。

### Copilot（AI 助手）

1. 确保 `.env` 中 `COPILOT_ENABLED=true`（可选配置 `OPENAI_API_KEY`）。
2. 前端打开 **AI 助手**（`/copilot`），输入训练意图；敏感步骤需页面内 **批准**。
3. 联调用例与 API 说明见 [copilot.md](copilot.md)。

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_tools.py -v
```

### 前端

```bash
cd frontend
npm ci
npm run dev
```

Vite 从仓库根读取 `.env*`；默认代理到 `http://127.0.0.1:5000`。覆盖代理或 Mock：复制 `.env.local.example` → `.env.local`。

---

## 生产部署

### Docker 部署（推荐）

```bash
# 构建镜像（多阶段：Node 构建前端 + Python 运行后端）
docker build -f deploy/Dockerfile -t acvp-cloud:latest .

# 运行
docker run -d -p 5000:5000 --env-file .env --name acvp-cloud acvp-cloud:latest

# 或使用生产 compose
docker compose -f deploy/docker-compose.prod.yml up -d
```

### 裸机部署（Systemd + Nginx）

```bash
# 1. 克隆代码
git clone <repo-url> /opt/acvp-cloud
cd /opt/acvp-cloud

# 2. 创建虚拟环境并安装依赖
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 3. 构建前端
cd frontend && npm ci && npm run build && cd ..

# 4. 配置环境变量
cp .env.example .env
# 编辑 .env：设置 JWT_SECRET、CORS_ORIGINS 等

# 5. 安装 Systemd 服务
sudo cp deploy/systemd/acvp-cloud.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable acvp-cloud
sudo systemctl start acvp-cloud

# 6. 配置 Nginx
sudo cp deploy/nginx/nginx.conf /etc/nginx/sites-available/acvp-cloud
sudo ln -s /etc/nginx/sites-available/acvp-cloud /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

生产部署详细配置见 [backend.md](backend.md)「生产部署」章节。

---

## 测试

### 后端（pytest）

```bash
# 仓库根
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v
```

`pyproject.toml` 设置 `pythonpath = ["backend"]`。

### 前端（Vitest）

```bash
cd frontend
npm ci
npm run test
npm run build
```

CI 会验证 `frontend/dist/index.html` 存在。

---

## GitHub Actions CI

文件：`.github/workflows/ci.yml`

触发：`pull_request` / `push` 到 `dev`、`main`。

| Job | 内容 |
|-----|------|
| `pre-commit` | `pre-commit run --all-files`（含前端依赖安装） |
| `frontend` | `npm ci` → `test` → `build` → 上传 `frontend-dist` artifact |
| `backend-test` | `pip install -r requirements-dev.txt` → `pytest` |

`concurrency`：同 ref 新推送会取消进行中的 CI。

---

## 本地 CI 脚本

| 脚本 | 平台 | 行为 |
|------|------|------|
| `scripts/ci-local.ps1` | Windows | pre-commit + frontend test/build + backend pytest |
| `scripts/ci-local.sh` | Unix | pre-commit → `ci-integration.sh` |
| `scripts/ci-integration.sh` | Unix | 与 CI 的 frontend + backend-test 对齐 |

在仓库根执行。用于提交前自检，减少 PR 失败。

---

## pre-commit

```bash
pip install pre-commit
pre-commit install   # 可选：安装 git hook
pre-commit run --all-files
```

配置：`.pre-commit-config.yaml`（与 CI `pre-commit` job 一致）。

### 钩子清单

| 钩子 | 来源 | 说明 |
|------|------|------|
| `trailing-whitespace` | pre-commit-hooks | 删除行尾空格 |
| `end-of-file-fixer` | pre-commit-hooks | 确保文件以换行结尾 |
| `check-yaml` | pre-commit-hooks | 验证 YAML 语法 |
| `check-json` | pre-commit-hooks | 验证 JSON 语法（排除 `tsconfig.*.json`） |
| `check-toml` | pre-commit-hooks | 验证 TOML 语法 |
| `check-added-large-files` | pre-commit-hooks | 禁止 >1MB 文件 |
| `mixed-line-ending` | pre-commit-hooks | 统一 LF 换行 |
| `black` | psf/black | Python 格式化（`backend\|agent\|model-service`） |
| `flake8` | PyCQA/flake8 | Python lint（配置：`backend/.flake8`） |
| `frontend-eslint` | local | `npm --prefix frontend run lint` |
| `ci-integration` | local | `bash scripts/ci-integration.sh` |

### ci-integration.sh

`scripts/ci-integration.sh` 与 CI 的 `frontend` + `backend-test` job 对齐：

1. `cd frontend && npm ci && npm run test && npm run build`
2. 验证 `frontend/dist/index.html` 存在
3. 使用 `backend/.venv`（优先 `Scripts/python.exe`；不存在则自动创建）
4. `pip install -r requirements-dev.txt` 后 `cd backend && pytest tests/ -v --tb=short`

**Windows + WSL pre-commit**：若出现 `externally-managed-environment` 或 venv 无 pip，在 PowerShell 执行一次：

```powershell
.\scripts\ensure-backend-venv.ps1
```

不要在 WSL 里单独 `python3 -m venv` 覆盖已有 Windows venv（会生成无 pip 的 `bin/python` 软链）。

---

## 相关文档

- [configuration.md](configuration.md) — 环境变量
- [backend.md](backend.md) — 后端架构与生产部署
- [README.md](README.md) — 文档索引与任务导航
- [mimo-proxy.md](mimo-proxy.md) — MiMo 代理（非 CI 一部分）
