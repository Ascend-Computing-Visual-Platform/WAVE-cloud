# Security Policy

**English** · [简体中文](docs/i18n/zh-CN/SECURITY.md) · [繁體中文](docs/i18n/zh-TW/SECURITY.md) · [日本語](docs/i18n/ja/SECURITY.md) · [Français](docs/i18n/fr/SECURITY.md) · [Español](docs/i18n/es/SECURITY.md)

## Supported versions

Only the latest commit on the `main` branch is actively maintained. This project has not released a stable version yet; `dev` and historical tags are not guaranteed to receive security fixes.

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues.** Use any of the private channels below:

1. **GitHub Private Vulnerability Reporting (recommended)**: Repository → `Security` → `Report a vulnerability` (private GitHub Security Advisories channel).
2. If that entry point is unavailable: open an issue in the repository **without any technical details**, stating only that you need a private communication channel, and maintainers will follow up.
3. **Project Linear workspace (team members only)**: [https://linear.app/wave-cloud](https://linear.app/wave-cloud). This channel is **restricted to workspace members** for internal triage and assignment; external reporters should use the two channels above.

Please include as much of the following as possible: affected versions/commits, reproduction steps or PoC, impact assessment, and (if available) suggested remediation. **Never** attach real third-party account credentials.

## Our commitments

- Acknowledge receipt within 5 business days;
- Provide a disposition within 30 days (fix, mitigation, or decline with explanation);
- Do not disclose details publicly prior to a fix release; public credit will only be given with the reporter's prior consent.

## Scope

Areas of primary interest include (but are not limited to):

- Authentication & sessions: JWT validation, OAuth callbacks and one-time grants, shared test-account paths;
- Credential storage: account-bound cloud AK/SK (Fernet encryption), OBS presigned URL expiration and scope;
- Agent & tool surface: tool allowlists in `backend/app/vela/`, proposal approval, MCP boundaries, and isolation of the historical Executor POC (which **must never** be wired into Skills/MCP);
- Multi-tenant isolation & quotas: cross-workspace/cross-project unauthorized reads, quota bypasses;
- Training/deployment pipelines: scripts dispatched to remote executors and command injection surfaces.

**Out of scope**: findings that require physical access at the provider level, or that rely solely on publicly documented example placeholders (such as `<bucket>` in `.env.example`).

## Repository safeguards

- CI runs gitleaks secret scanning on **commits added by each PR** (the `secrets` job in `.github/workflows/ci.yml`, triggered on PRs and pushes).
- Full-history gitleaks scanning runs in `.github/workflows/secret-scan.yml` on a weekly schedule plus manual dispatch: historical leaks cannot be erased by any single push, and triggering on pushes would keep `dev`/`main` permanently red, so it is kept separate from incremental scanning.
- `.gitleaks.toml` only allowlists manually verified false positives (test fixtures and doc examples) by exact pattern, never any real credentials.

### CI and deployment secret boundary (fork scenario)

Once the repository is public, anyone can fork it and open PRs, so workflow triggers and permissions form the security boundary. Current verified state:

| Workflow | Trigger | `permissions:` | Secrets used |
|---|---|---|---|
| `ci.yml` | `pull_request` [dev, main], `push` [dev, main] | `contents: read` | None |
| `secret-scan.yml` | Weekly cron, `workflow_dispatch` | `contents: read` | None |
| `deploy.yml` | `workflow_dispatch` only (manual) | `contents: read` | `DEPLOY_SSH_KEY`, `DEPLOY_HOST`, `DEPLOY_USER` |

Resulting security boundaries:

1. **PRs receive zero secrets**: all three workflows use `pull_request` rather than `pull_request_target`; `pull_request_target` does not exist in the repository. Fork PRs receive neither Secrets nor a writable `GITHUB_TOKEN` — untrusted PRs cannot access `DEPLOY_SSH_KEY`.
2. **Deployments can only be triggered manually from this repository**: `deploy.yml` now responds only to `workflow_dispatch` and **no longer runs automatically on push to `main`** — without branch protection on `main`, "whoever can push `main` deploys production" is the highest-risk default and would turn a branch promotion into a silent production release. The deploy job also keeps a `github.repository == 'Ascend-Computing-Visual-Platform/WAVE-cloud'` guard, so even manual dispatch in a fork will not execute it.
3. **Least-privilege permissions declared explicitly**: all three workflows explicitly declare `permissions: contents: read` instead of relying on repository defaults (which may be read-write on newer repositories).

**Post-public hardening scheduled** (unavailable on a private Free-plan repository, tracked under WAV-55):

- Add `environment: production` to the deploy job in `deploy.yml`, with required reviewers and branch restrictions configured on the Environment so production deployments require human approval;
- Enable branch protection on `main`: require PRs, require `ci.yml` checks to pass, and forbid direct pushes;
- Over the medium/long term, consider replacing the long-lived `DEPLOY_SSH_KEY` with short-lived OIDC credentials to eliminate static keys.

**Checklist when adding a workflow**: never use `pull_request_target`; explicitly declare minimal `permissions:`; never reference `secrets.` in PR-triggered jobs; always guard deployment jobs with a repository check.
