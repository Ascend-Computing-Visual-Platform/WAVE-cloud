# 安全策略 / Security Policy

## 支持的版本

只有 `main` 分支的最新提交处于维护状态。本项目尚未发布稳定版本，`dev` 与历史 tag 不保证获得安全修复。

## 报告漏洞

**请不要用公开 issue 报告安全问题。** 使用下面任一私密渠道：

1. **GitHub 私密漏洞报告（推荐）**：仓库 → `Security` → `Report a vulnerability`（GitHub Security Advisories 私密通道）。
2. 若该入口不可用：在仓库开一个**不含任何细节**的 issue，只说明需要私密沟通渠道，维护者会跟进。
3. **项目 Linear 工作区（团队成员）**：[https://linear.app/wave-cloud](https://linear.app/wave-cloud)。此渠道**仅工作区成员可访问**，用于团队内部跟踪与分派；外部报告者请使用上面两条。

请在报告中尽量包含：受影响版本/提交、复现步骤或 PoC、影响面评估，以及（如果有）建议的修复方向。**不要**附带真实的第三方账号凭据。

## 我们的承诺

- 5 个工作日内确认收到报告；
- 30 天内给出处置结论（修复、缓解或不修复并说明原因）；
- 在修复发布前不公开细节；如需公开致谢会先征得报告者同意。

## 范围

重点关注（但不限于）：

- 鉴权与会话：JWT 校验、OAuth 回调与一次性 grant、共享测试账号路径；
- 凭据存储：账号绑定的云 AK/SK（Fernet 加密）、OBS 预签名 URL 的有效期与范围；
- Agent 与工具面：`backend/app/vela/` 的工具白名单、proposal 审批、MCP 边界，以及历史 Executor POC 的隔离（它**不得**被接入 Skills/MCP）；
- 多租户隔离与配额：工作区/项目越权读取、配额绕过；
- 训练/部署链路：下发给远端执行器的脚本与命令注入面。

**不在范围**：需要生产者级物理访问、或者仅依赖已公开的示例占位符（`.env.example` 中的 `<bucket>` 之类）的发现。

## 仓库自身的防护

- CI 对**每次 PR 新增的提交**做 gitleaks 密钥扫描（`.github/workflows/ci.yml` 的 `secrets` job，随 PR 与 push 生效）。
- 对**完整历史**的 gitleaks 扫描在 `.github/workflows/secret-scan.yml`，按周定时 + 手动触发：历史遗留问题任何一次 push 都无法消除，把推送当触发条件只会让 `dev`/`main` 长期红灯，因此它与增量扫描分开。
- `.gitleaks.toml` 只按精确模式放行已人工确认的误报（测试夹具与文档示例），不放行任何真实凭据。

### CI 与部署的密钥边界（fork 场景）

仓库公开后，任何人都可以 fork 并提交 PR，因此 workflow 的触发方式与权限范围就是安全边界。当前实测状态：

| Workflow | 触发 | `permissions:` | 使用的 Secrets |
|---|---|---|---|
| `ci.yml` | `pull_request` [dev, main]、`push` [dev, main] | `contents: read` | 无 |
| `secret-scan.yml` | 周定时、`workflow_dispatch` | `contents: read` | 无 |
| `deploy.yml` | 仅 `workflow_dispatch`（手动） | `contents: read` | `DEPLOY_SSH_KEY`、`DEPLOY_HOST`、`DEPLOY_USER` |

据此得到的边界结论：

1. **PR 阶段拿不到任何凭据**：三个 workflow 都使用 `pull_request` 而非 `pull_request_target`，仓库中不存在 `pull_request_target`。来自 fork 的 PR 既不会获得 Secrets，`GITHUB_TOKEN` 也是只读的——未受信任的 PR 无法接触到 `DEPLOY_SSH_KEY`。
2. **部署只能由本仓库手动触发**：`deploy.yml` 现仅响应 `workflow_dispatch`，**不再随 `push` 到 `main` 自动运行**——在 `main` 尚无分支保护时，「能推 `main` 即能部署生产」是风险最高的默认值，也会让一次分支晋升变成一次静默发版。deploy job 仍带有 `github.repository == 'Ascend-Computing-Visual-Platform/WAVE-cloud'` 守卫，fork 中即使手动触发也不会执行。
3. **权限按最小化显式声明**：三个 workflow 都显式声明 `permissions: contents: read`，不依赖仓库默认权限（后者在新仓库中可能是读写）。

**仓库公开后需要补做的加固**（私有的 Free 计划下无法开启，属 WAV-55）：

- 给 `deploy.yml` 的 deploy job 增加 `environment: production`，并在 Environment 上配置 required reviewers 与分支限制，使生产部署必须经人工批准；
- 对 `main` 开启分支保护：要求 PR、要求 `ci.yml` 的检查通过、禁止直接推送；
- 中长期可考虑用 OIDC 短期凭据替代长期 `DEPLOY_SSH_KEY`，消除静态密钥。

**新增 workflow 时的检查清单**：不使用 `pull_request_target`；显式声明最小 `permissions:`；PR 触发的 job 不引用 `secrets.`；部署类 job 必须带仓库守卫。

---

## English summary

Only the latest `main` commit is maintained; there is no stable release yet. Report vulnerabilities **privately** via GitHub Security Advisories (repo → Security → Report a vulnerability) — never in a public issue. We acknowledge within 5 business days and give a disposition within 30 days. Highest-value areas: auth/session handling, encrypted cloud credential storage and OBS presigned URLs, the agent tool/approval boundary, tenant isolation, and the code paths that generate remote training/deploy commands.

**CI/deploy secret boundary:** all workflows use `pull_request` (never `pull_request_target`), declare least-privilege `permissions` (`contents: read`) and only `deploy.yml` references secrets (`DEPLOY_*`), which it now runs only on manual dispatch from this repository, never on a push (guarded by an explicit `github.repository` check). Fork pull requests therefore receive no secrets and no write token. Branch protection and a protected `production` environment for deployments are scheduled for immediately after the repository becomes public, since GitHub does not offer them on a private repository on the Free plan.
