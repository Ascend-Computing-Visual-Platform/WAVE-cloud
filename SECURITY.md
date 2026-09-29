# 安全策略 / Security Policy

## 支持的版本

只有 `main` 分支的最新提交处于维护状态。本项目尚未发布稳定版本，`dev` 与历史 tag 不保证获得安全修复。

## 报告漏洞

**请不要用公开 issue 报告安全问题。** 使用下面任一私密渠道：

1. **GitHub 私密漏洞报告（推荐）**：仓库 → `Security` → `Report a vulnerability`（GitHub Security Advisories 私密通道）。
2. 若该入口不可用：在仓库开一个**不含任何细节**的 issue，只说明需要私密沟通渠道，维护者会跟进。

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

- CI 对**每次 PR 新增的提交**做 gitleaks 密钥扫描，并对**完整历史**做定时扫描（见 `.github/workflows/ci.yml`、`.github/workflows/secret-scan.yml`）。
- `.gitleaks.toml` 只按精确模式放行已人工确认的误报（测试夹具与文档示例），不放行任何真实凭据。
- 生产部署密钥仅存在于 GitHub Secrets 与受保护 Environment；fork 不会取得它们。

---

## English summary

Only the latest `main` commit is maintained; there is no stable release yet. Report vulnerabilities **privately** via GitHub Security Advisories (repo → Security → Report a vulnerability) — never in a public issue. We acknowledge within 5 business days and give a disposition within 30 days. Highest-value areas: auth/session handling, encrypted cloud credential storage and OBS presigned URLs, the agent tool/approval boundary, tenant isolation, and the code paths that generate remote training/deploy commands.
