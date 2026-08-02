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

数据库结构变更（工作区/团队/项目等）请使用 Alembic：

```bash
cd backend
python -m alembic upgrade head
```

> 必须使用 **`asgi_app`** 才能启用 Socket.IO；`app.main:app` 仅 REST，监控页 Socket 会一直 offline。

### 训练监控联调（Socket + Agent）

1. 登录前端 → 创建训练任务（默认 `queued`）。
2. 打开消费任务的页面，确认 Socket 连接徽标为 **online**。
3. 在仓库根配置 `JOB_AGENT_SECRET` 后执行：

```bash
# 示例：自动领取下一条 queued 任务，推送 5 步假指标/日志，并标记 succeeded
set JOB_AGENT_SECRET=your-secret   # Windows
export JOB_AGENT_SECRET=your-secret # Linux/macOS
python backend/scripts/agent_ingest_demo.py --steps 5
```

若要指定任务而不走领取队列：

```bash
python backend/scripts/agent_ingest_demo.py --job-id <UUID> --steps 5
```

若要演示失败回写：

```bash
python backend/scripts/agent_ingest_demo.py --steps 5 --fail-at 3
```

预期链路：`POST /api/jobs/agent/claim` 将任务从 `queued` 置为 `running`；metrics/logs 经 Socket.IO 回到网页；脚本结束后调用 `POST /api/jobs/{id}/finish` 将任务置为 `succeeded` 或 `failed`。详见 [backend.md](backend.md)「TrainingJob 执行闭环」。

### Copilot（AI 助手）

1. 确保 `.env` 中 `COPILOT_ENABLED=true`（可选配置 `OPENAI_API_KEY`）。
2. 前端打开 **AI 助手**（`/copilot`），输入训练意图；敏感步骤需页面内 **批准**。
3. 联调用例与 API 说明见 [copilot.md](copilot.md)。

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_llm.py backend/tests/test_copilot_tools.py -v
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

| Job | 何时运行 | 内容 |
|-----|----------|------|
| `changes` | 始终 | `dorny/paths-filter`：判断本次变更是否触及前端/后端 |
| `pre-commit` | 始终 | `SKIP=ci-integration` + `pre-commit run --all-files`（格式、Black、Flake8、ESLint；不重复跑 test/build） |
| `frontend` | 变更含 `frontend/**` 或 CI/脚本相关路径 | `npm ci` → `test:coverage` → `build` → 上传 `frontend-dist` |
| `backend-test` | 变更含 `backend/**` 等后端路径 | `pip install -r requirements-dev.txt` → `pytest --cov` |

仅改 `docs/**`、根目录 `.md` 等文档时：`frontend` / `backend-test` 会 **skipped**，只跑轻量 `pre-commit`。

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
pre-commit install                      # commit：格式 + lint（快）
pre-commit install --hook-type pre-push # push：ci-integration（test+build+pytest）
pre-commit run --all-files              # 与 CI lint job 一致（不含 ci-integration）
pre-commit run --all-files --hook-stage pre-push   # 本地跑完整集成检查
```

配置：`.pre-commit-config.yaml`。CI 的 `pre-commit` job 设置 `SKIP=ci-integration`，测试由 `frontend` / `backend-test` job 负责，避免重复耗时。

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
| `frontend-eslint` | local | 由 pre-commit 的跨平台 Python 环境执行 `scripts/run_npm.py`（含 WCAG 2.x / ARIA 静态检查，见下） |
| `ci-integration` | local（**仅 pre-push**） | 由跨平台 Python 环境执行 `scripts/ci_integration.py` |

### 前端无障碍 ESLint（WCAG 2.x / ARIA APG）

对 `frontend/src/**` 与 `frontend/tests/**` 做 **静态** JSX 无障碍检查，对齐 WCAG 2.x 常见失败模式与 [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)。

**工具链**

| 项 | 说明 |
|----|------|
| 插件 | [`eslint-plugin-jsx-a11y`](https://github.com/jsx-eslint/eslint-plugin-jsx-a11y) v6，`flatConfigs.recommended` |
| 配置 | [`frontend/eslint.config.js`](../frontend/eslint.config.js)（含 react-router `Link` 的 `anchor-is-valid`） |
| 触发 | `npm --prefix frontend run lint`、pre-commit `frontend-eslint`、CI `pre-commit` job |

**依赖说明**：`@testing-library/react` 需安装 peer [`@testing-library/dom`](../frontend/package.json)（测试里 `screen` / `waitFor` 等类型与 ESLint 解析）；`eslint-plugin-jsx-a11y@6.x` 官方 peer 尚未声明 ESLint 10，通过 [`frontend/.npmrc`](../frontend/.npmrc) 的 `legacy-peer-deps=true` 安装，待上游 [#1081](https://github.com/jsx-eslint/eslint-plugin-jsx-a11y/issues/1081) 合并后可移除。

**规则与标准（节选）**

| ESLint 规则 | 主要标准 / 实践 |
|-------------|-----------------|
| `label-has-associated-control` | WCAG 1.3.1、3.3.2；表单标签可编程关联 |
| `alt-text` | WCAG 1.1.1 非文本内容 |
| `anchor-is-valid` | WCAG 2.4.4；ARIA APG（链接 vs 按钮） |
| `click-events-have-key-events` | WCAG 2.1.1 键盘可操作 |
| `no-autofocus` | WCAG 2.4.3 焦点顺序 |
| `role-has-required-aria-props` | ARIA APG 各 widget 必填状态 |
| `role-supports-aria-props` | ARIA 1.2 属性与角色兼容 |
| `tabindex-no-positive` | 可聚焦顺序（键盘导航） |

完整规则表：[Supported Rules](https://github.com/jsx-eslint/eslint-plugin-jsx-a11y#supported-rules)。

**本地命令**

```bash
cd frontend
npm run lint          # tsc -b + 全部 ESLint（与 CI 一致）
npx eslint src        # 仅源码（含 a11y）
npx eslint tests      # 仅测试
```

**局限**

- 不检查运行期对比度、动画、真实读屏播报。
- Tab、live region 等复杂模式需结合 ARIA APG 做人工评审。
- 画布 / 流程图等隔离指针事件时，应在 ESLint 例外处写清注释（例如 React Flow 面板）。

**更严规则**：在 `frontend/eslint.config.js` 将 `flatConfigs.recommended` 换为 `flatConfigs.strict`（含 `control-has-associated-label` 等），并分批修复存量告警。

### ci-integration.sh

`scripts/ci-integration.sh` 与 CI 的 `frontend` + `backend-test` job 对齐：

1. `cd frontend && npm ci --ignore-scripts && npm run test && npm run build`（`build`/`dev` 会执行 `copy-fontawesome`，不在 `npm ci` 的 postinstall 里改写已跟踪资源）
2. 验证 `frontend/dist/index.html` 存在
3. 使用 `backend/.venv`（优先 `Scripts/python.exe`；不存在则自动创建）
4. `pip install -r requirements-dev.txt` 后 `cd backend && pytest tests/ -v --tb=short`

**Windows + WSL pre-commit**：若出现 `externally-managed-environment`、venv 无 pip，或 `backend/.venv` 仍指向已卸载的 Python，在 PowerShell 执行一次：

```powershell
.\scripts\ensure-backend-venv.ps1
```

不要在 WSL 里单独 `python3 -m venv` 覆盖已有 Windows venv（会生成无 pip 的 `bin/python` 软链）。

Windows CI 脚本按 `WAVE_PYTHON`、`.codex-test-venv`、`backend/.venv`、系统 `python` 的顺序探测，并实际运行 `--version` 验证解释器；仅有残留文件但无法启动的旧 venv 不会再被选中。

---

## 相关文档

- [configuration.md](configuration.md) — 环境变量
- [backend.md](backend.md) — 后端架构与生产部署
- [README.md](README.md) — 文档索引与任务导航
- [copilot.md](copilot.md) — Copilot LLM 预设与联调（非 CI 一部分）
