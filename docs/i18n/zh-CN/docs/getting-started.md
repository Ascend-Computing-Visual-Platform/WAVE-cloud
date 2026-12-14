# 开发者入门（面向外部贡献者）

[English](../../../getting-started.md) · **简体中文** · [繁體中文](../../zh-TW/docs/getting-started.md) · [日本語](../../ja/docs/getting-started.md) · [Français](../../fr/docs/getting-started.md) · [Español](../../es/docs/getting-started.md)

本文件面向**第一次接触本仓库的外部贡献者**：怎么把项目跑起来、怎么改、提交前要过什么、以及有哪些坑。
目标是让你在 30 分钟内能跑通并提交一个可审查的 PR。

> 更细的环境变量、训练 Agent 联调等内容见 [development-and-ci.md](development-and-ci.md) 与 [configuration.md](../../../configuration.md)；
> 项目当前状态（哪些能用、哪些是部分实现）见 [project-progress.md](project-progress.md)。

## 仓库结构

| 目录 | 内容 |
|---|---|
| `frontend/` | React + Vite + TypeScript 控制台（状态管理 zustand，UI 文案走 i18n） |
| `backend/` | FastAPI 服务：鉴权、工作区/项目、数据集、训练与部署 API、Agent（`backend/app/vela/`） |
| `tools/` | 训练/推理/部署工具脚本。**注意**：其中部分脚本会被单独上传到远端训练环境，因此必须保持自包含（不要依赖同目录的兄弟模块） |
| `deploy/` · `k8s/` | 华为云 / CCE 的部署清单与示例 |
| `packaging/wave-client/` | 本地客户端打包（Docker + 启停脚本） |
| `docs/` | 文档。对外文档与内部资料的区分见 [docs/README.md](README.md) |
| `scripts/` | 与 CI 对齐的本地检查脚本与工具 |

## 前置条件

| 依赖 | 版本 | 说明 |
|---|---|---|
| Python | 3.12（兼容 3.11–3.13） | 见 `.python-version` 与 `pyproject.toml` |
| Node.js | 22 | 见 `.nvmrc`，与 `frontend/package.json` 的 `engines.node` 一致 |
| uv | 最新 | CI 用它装依赖（`pip install uv`） |
| Docker | 可选 | 一键联调用；不装也可以分别启动 |
| git + SSH key | — | 往本仓库推送需要，见 [CONTRIBUTING.md](../CONTRIBUTING.md) |

## 跑起来

### A. Docker 一键联调（最省事）

```bash
cp .env.example .env      # 至少替换 JWT_SECRET
docker compose up --build
```

| 服务 | 地址 |
|---|---|
| 前端 | http://127.0.0.1:5173 |
| API | http://127.0.0.1:5000 |

Windows 用 `./scripts/docker-dev.ps1 --build`；停止用 `docker compose down`。

### B. 分别启动（改代码时更快）

```bash
# 后端（依赖装到仓库根）
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v          # 先确认环境可用

# 前端
cd frontend
npm ci
npm run dev
```

## 先装好本地钩子

`pre-commit` 与 `black` **不在** `requirements-dev.txt` 里，需要单独装一次（与 [development-and-ci.md](development-and-ci.md) 一致）：

```bash
pip install pre-commit
pre-commit install                      # 提交时
pre-commit install --hook-type pre-push # 推送时（会跑 ci-integration）
pre-commit run --all-files              # 手动全量跑一次
```

## 提交前必须跑的自检

CI 的判定标准就是下面这些命令。**推之前先本地跑一遍**，能省掉一整轮 CI 往返：

```bash
# 与 CI 对齐的完整本地检查（pre-commit + 集成测试）
bash scripts/ci-local.sh                # Windows: .\scripts\ci-local.ps1

# 或者只跑你改动的那一侧
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
pre-commit run black --all-files        # 或 uvx black==24.10.0 --check backend/（CI 用的就是 24.10.0）
cd frontend && npm run lint:ci && npm run test:ci && npm run build
python3 scripts/check_md_links.py       # 文档相对链接
```

几个容易踩的点：

- **black 与 flake8 的列宽不同**：flake8 配置为 120 列，而 CI 同时跑 `black==24.10.0 --check`（默认 88 列）。两个都要过，长行怎么断由 black 决定——只过其中一个不代表能过 CI。`black` 由 pre-commit 或单独安装提供，不在 `requirements-dev.txt` 里。
- **`npm run test:coverage` 不在 CI 路径上**：它偶发受 vitest v8 provider 的上游竞态影响（见 issue #193），CI 跑的是 `test:ci`。
- **后端测试较慢**（4 核上一轮约 20 分钟）：改依赖或框架版本时先跑一个关键词子集拿信号，再跑整套作为门禁；`-n auto --dist worksteal` 是 CI 用的分片方式。
- pre-commit 装好后会在提交/推送时自动跑；`scripts/ci-local.sh` 是手动等价物。

## PR 流程

1. **所有 PR 的目标分支是 `dev`**。`main` 是生产分支，不接受直接 PR，也不接受强制推送。
2. 提交信息用 Conventional Commits（`fix(detect):`、`ci(deploy):`、`docs:` …），scope 用模块名。
3. CI 门禁：Frontend、Backend、Docs（相对链接）、Secret scan（仅本分支新增提交）、Repo hygiene（文件卫生类 hook）、Dependency audit（advisory，不阻塞）。
4. **需要至少一次审查。** 检查全绿不等于审查通过；如果有审查被请求但没发生（例如机器人配额失败），请等审查完成再合。
5. 首次贡献建议先开 issue 描述意图，避免大改动被否。

## UI 语言支持范围

**当前只提供 `zh-CN`**，这不是猜测，是配置事实：

- `frontend/src/i18n/index.ts` 里 `lng` 与 `fallbackLng` 均为 `zh-CN`，`resources` 只注册了 `zh-CN`；
- 文案资源在 `frontend/src/i18n/locales/zh-CN/*.json`（10 个命名空间：`common` / `nav` / `workspace` / `workflows` / `agent` / `projects` / `auth` / `deploy` / `models` / `trainStudio`）。

对贡献者的要求：

- 新增或修改 UI 文案**一律写进对应命名空间的 JSON**，不要硬编码在组件里；
- 在没有新增语言资源之前，不要把界面文案改成英文或其它语言；
- 想加一门语言：新增 `i18n/locales/<lng>/` 目录、在 `index.ts` 注册并加切换入口——可以先开 issue 讨论范围。

## 可选依赖与许可证

- 默认安装（`requirements.txt`）在 **Apache-2.0** 下是干净的。
- **YOLO 训练/推理依赖 `ultralytics`，它以 AGPL-3.0 分发**，因此**不在默认安装里**。需要时显式安装：`pip install -r requirements-yolo.txt`，安装并使用即表示你接受 AGPL-3.0（对 ultralytics 自身及你分发/提供网络服务的组合作品）。缺依赖时代码会给出可执行的提示，而不是抛裸 `ImportError`。
- 第三方依赖的许可证与归属要求见 [THIRD-PARTY-NOTICES.md](../../../../THIRD-PARTY-NOTICES.md)。

## 安全与沟通渠道

- **漏洞：不要开公开 issue**，走 [SECURITY.md](../SECURITY.md) 里的私密渠道。
- 一般问题与建议：用仓库的 issue 表单；提交前请先搜一下是否已有同类 issue。
- 关于 Agent 工具白名单、proposal 审批与 MCP 边界的改动，属安全敏感面，请在 PR 描述里说明动机。
