# Changelog

本文件记录本仓库的显著变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

发布状态以 Git tag 与 GitHub Release 为准；尚未发布 1.0（见仓库 issue「定版本、写 CHANGELOG 并打首个公开 tag」）。

## [Unreleased]

### Changed

- 前端包管理器统一为 **npm**：删除 `pnpm-lock.yaml` / `pnpm-workspace.yaml`，`packageManager` 固定为 npm；
  CI 与全部 Dockerfile 本就走 `npm ci`，此前两套锁文件并存。
- CI 不再默认指向国内镜像源（改为官方源，可用仓库变量覆盖）；全部 Actions 固定到 commit SHA。
- 根目录文档与示例中的真实基础设施标识（公网 IP、个人域名、真实 OBS 桶名、内网示例地址）改为占位符。

### Added

- 新增 CI 门禁：PR 增量密钥扫描（gitleaks）、完整历史定时密钥扫描、仓库内 Markdown 链接检查（`scripts/check_md_links.py`）、
  依赖审计（观察模式，`npm audit --omit=dev` + `pip-audit`）。
- 新增 `.mailmap`：合并同一贡献者的多个提交身份（仅影响显示，不改写历史）。
- 新增 `.gitleaks.toml`：按精确模式放行已人工确认的误报，真实凭据仍会报警。
- 新增贡献者文档：`CONTRIBUTING.md`、`SECURITY.md`、`CODE_OF_CONDUCT.md`、issue/PR 模板。

### Fixed

- 前端依赖漏洞：全量 `18`（含 1 critical）→ `2`（均为 vitest 的 breaking 升级项）；生产依赖 `9`（8 high）→ `0`。
  其中 `fmin>rollup` 的固定项此前只写在 pnpm 配置里，npm 安装路径从未生效。
- `@vitest/coverage-v8` 与 `vitest` 版本重新对齐（此前 `npm ls` 报 invalid tree）。
- 修复仓库内全部失效文档内链（含指向不存在目录/文档的 9 条）。

### Removed

- 误提交的产物与快照：`output/playwright/*.png`、`.coverage`、`nvim.log`、`project-tree.txt`、LaTeX 中间文件。
- 根目录空壳锁文件 `package-lock.json`（89B）与 `uv.lock`（138B）。
