# 贡献指南 / Contributing

> English summary at the bottom. 仓库主要文档为中文；欢迎英文 issue、PR 与文档改进。

## 开始之前

- 需要 **Docker**（联调）或本地 **Python 3.12**（`.python-version`）+ **Node.js 22**（`.nvmrc`）。
- 前端**只用 npm**（`package.json` 的 `packageManager` 已固定为 npm）。仓库不接受 pnpm/Bun 等锁文件，`.gitignore` 也会拦住它们。
- 后端依赖以根目录 `requirements.txt` / `requirements-dev.txt` 为准；根目录的 `pyproject.toml` 只放 pytest 与 coverage 配置。

## 本地开发

```bash
# 一键联调（前端 http://127.0.0.1:5173，API http://127.0.0.1:5000）
cp .env.example .env
docker compose up --build

# 后端：直接跑
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# 前端：直接跑
cd frontend
npm ci
npm run dev
```

Windows 使用 `./scripts/docker-dev.ps1 --build`、`./scripts/ci-local.ps1` 等等价脚本。

## 提交前自检

```bash
# 与 CI 对齐的完整本地检查（pre-commit + 集成测试）
bash scripts/ci-local.sh        # Windows: .\scripts\ci-local.ps1

# 只跑单侧
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
cd frontend && npm run lint:ci && npm run test:ci && npm run build
```

`npm run lint:ci` 会先跑 `tsc -b`（类型检查）再跑 eslint；`npm run test:ci` 是 CI 实际执行的测试命令。覆盖率命令 `npm run test:coverage` 偶发受 vitest v8 provider 的上游竞态影响（见 [#193](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/issues/193)），CI 不跑它。

## 提交规范

- **Conventional Commits**：`feat:`、`fix(scope):`、`ci(scope):`、`docs:`、`chore:`、`refactor:`。scope 用模块名（`detect`、`deploy`、`annotate`…）。
- 一个 PR 只做一件事；大改动拆成可独立 review 的提交。
- 提交信息里说明**为什么**，而不只是改了什么。
- 变更作者身份请使用你自己的 GitHub 账号，不要伪造他人身份；多人共用的机器上注意 `git config user.email`。

## Pull Request

- 目标分支：`dev`（日常集成）。`main` 是发布分支，只接受 `dev` 经 review 的合并或紧急修复。
- 必须写清：**改了什么 / 为什么 / 怎么验证**。附上实际命令与输出，不要只写"测试通过"。
- 新增或修改行为时同步更新测试；涉及能力边界的改动同时更新 `docs/project-progress.md`（它是项目状态口径的唯一事实源）。
- CI 必须全绿：Frontend、Backend、Docs、Secret scan。
- 本项目**不需要签署 CLA / DCO**。

## UI 语言与文案

- 当前**只提供 `zh-CN`**：`frontend/src/i18n/index.ts` 的 `lng`/`fallbackLng` 都是 `zh-CN`，资源仅 `i18n/locales/zh-CN/*.json`。
- 新增/修改 UI 文案写进对应命名空间的 JSON，**不要硬编码**在组件里；在新增语言资源之前不要把文案改成英文。
- 面向外部贡献者的完整入门（环境、自检命令、PR 流程）见 [docs/getting-started.md](docs/getting-started.md)。

## 文档约定

- 文档索引见 [`docs/README.md`](docs/README.md)。
- 允许的能力表述必须与 `docs/project-progress.md` 的「已实现 / 部分实现 / 未闭环」一致：Adapter、配置预览、模拟成功、单次 POC 都不能写成"已打通"。
- 仓库内相对链接由 `python3 scripts/check_md_links.py` 检查（CI 的 Docs job）。
- 不要把真实凭据、真实公网 IP、个人域名、真实桶名或成员真实姓名写进仓库；示例一律用占位符。

## 安全

发现漏洞请不要开公开 issue，走 [SECURITY.md](SECURITY.md) 的私密渠道。

## 联系维护者

- **项目 Linear 工作区**：[https://linear.app/wave-cloud](https://linear.app/wave-cloud)——团队的项目看板与内部沟通渠道，**仅工作区成员可访问**。
- 非成员请走 GitHub：功能与缺陷用对应的 issue 表单；安全问题走 [SECURITY.md](SECURITY.md) 的私密渠道。

---

## English summary

## English summary

- Requirements: Docker (for the full stack) or Python 3.12 + Node.js 22 for local runs.
- **npm only** for the frontend (also for `frontend/package.json`); pnpm/Bun lockfiles are rejected and git-ignored. Backend dependencies come from `requirements.txt` / `requirements-dev.txt`.
- Run `bash scripts/ci-local.sh` before pushing; it mirrors CI (`.ps1` equivalents exist for Windows).
- Conventional Commits, one concern per PR, PRs target `dev`. No CLA/DCO required.
- Report security issues privately via [SECURITY.md](SECURITY.md), not public issues.
- Maintainers coordinate in the project Linear workspace (https://linear.app/wave-cloud), which is members-only; non-members should use GitHub issues.
