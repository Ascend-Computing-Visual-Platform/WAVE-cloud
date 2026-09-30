# Changelog

本文件记录本仓库的显著变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

发布状态以 Git tag 与 GitHub Release 为准。首个公开版本为 **1.0.0**；其 tag 打在 `main` 上，
因此在本文件列出的改动全部进入 `main` 之后才会出现。

## [1.0.0] - 2026-09-30

首个公开版本。以下改动此前积累在 `dev`，随本次发布进入 `main`。

### Changed

- 前端包管理器统一为 **npm**：删除 `pnpm-lock.yaml` / `pnpm-workspace.yaml`，`packageManager` 固定为 npm；
  CI 与全部 Dockerfile 本就走 `npm ci`，此前两套锁文件并存。
- CI 不再默认指向国内镜像源（改为官方源，可用仓库变量 `NPM_REGISTRY` / `PIP_INDEX_URL` 覆盖）；全部 Actions 固定到 commit SHA。
- 根目录文档与示例中的真实基础设施标识（公网 IP、个人域名、真实 OBS 桶名、内网示例地址）改为占位符。
- 状态文档改为描述**规则**而非会过期的快照（状态以 `main` 为准，不再把"落后 N 个提交"这类数字写进文档）。
- `docs/members.md` 去掉真实姓名列，只保留 GitHub ID 与职责；贡献者身份通过 `.mailmap` 归并显示。
- `packaging/wave-client/` 的中文启动器改为 ASCII 文件名（`git mv`，历史保留），与同名 PowerShell 脚本对齐。
- 生产部署不再随 `push` 到 `main` 自动触发，改为手动 `workflow_dispatch`。

### Added

- 新增 CI 门禁：PR 增量密钥扫描（gitleaks）、完整历史定时密钥扫描（周度 + 手动）、仓库内 Markdown
  链接检查（`scripts/check_md_links.py`）、依赖审计（`npm audit --omit=dev` + `pip-audit`）。
- 新增 `.gitleaks.toml`：按提交 SHA 精确放行已人工确认、且已轮换失效的历史密钥；新出现的真实凭据仍会报警。
- 新增 `.mailmap`：合并同一贡献者的多个提交身份（仅影响显示，不改写历史）。
- 新增贡献者文档：`CONTRIBUTING.md`、`SECURITY.md`、`CODE_OF_CONDUCT.md`、issue/PR 模板、`CODEOWNERS`、
  `docs/getting-started.md`、`README.en.md`（与中文 README 互为入口）。
- 采用 **Apache-2.0** 许可证（含专利授权条款）；新增 `THIRD-PARTY-NOTICES.md` 与生成脚本
  `scripts/gen_third_party_notices.py`，涵盖 Font Awesome 等随仓库分发的第三方资源署名。
- 文档公私分层写入 `docs/README.md`（对外 / 专题 / 内部三层），内部资料集中于 `docs/internal/`；
  重构阶段报告由 `docs/reports/` 移入 `docs/internal/reports/`（`git mv`，历史保留）。
- 对外文档新增项目 Linear 工作区入口（`README.md`、`CONTRIBUTING.md`、`SECURITY.md`），三处均注明仅工作区成员可访问。

### Fixed

- **Python 依赖已知漏洞 91 → 0**（`pip-audit -r requirements.txt`）。分四批：Web/认证栈、Pillow 10.4 → 12.3、
  Agent 栈升级到 langgraph 1.x / langchain-core 1.x、以及 `python-jose` 替换为 **PyJWT**（连带消除无修复
  版本的 `ecdsa`）与 `paramiko` 3.5 → 5.0。
- 前端依赖漏洞：全量 `18`（含 1 critical）→ `2`（均为 vitest 的 breaking 升级项）；生产依赖 `9`（8 high）→ `0`。
  其中 `fmin>rollup` 的固定项此前只写在 pnpm 配置里，npm 安装路径从未生效。
- `ultralytics`（AGPL-3.0）移出默认安装，改为显式选装 `requirements-yolo.txt`，使默认部署与本仓库的
  Apache-2.0 许可一致。
- 修复仓库内全部失效文档内链（含指向不存在目录/文档的 9 条），并新增离线检查脚本。
- 修正 `SECURITY.md` 中一处**不实的控制声明**（原文称部署密钥位于受保护 Environment，实际 `deploy.yml`
  并未声明 `environment:`），改为实测边界并补充 fork 边界说明。
- `@vitest/coverage-v8` 与 `vitest` 版本重新对齐（此前 `npm ls` 报 invalid tree）；修复 `LoginFlow` 测试的异步超时抖动。

### Security

- 密钥扫描拆分为**PR 增量门禁**与**完整历史定时扫描**：前者拦新引入的凭据，后者覆盖历史。
- 安全文档补齐漏洞披露渠道（GitHub 私密报告为推荐渠道）与 5 个工作日确认承诺；CI 与部署的凭据边界写入 `SECURITY.md`。

### Removed

- 误提交的产物与快照：`output/playwright/*.png`、`.coverage`、`nvim.log`、`project-tree.txt`、LaTeX 中间文件。
- 根目录空壳锁文件 `package-lock.json`（89B）与 `uv.lock`（138B）；误提交的 `.agents/plugins/marketplace.json`。
