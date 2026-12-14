# WAVE-cloud Documentation

**English** · [简体中文](i18n/zh-CN/docs/README.md) · [繁體中文](i18n/zh-TW/docs/README.md) · [日本語](i18n/ja/docs/README.md) · [Français](i18n/fr/docs/README.md) · [Español](i18n/es/docs/README.md)

Status statements are based on the code in **`main` (the production branch)**. Unreleased changes on `dev` are not reflected in status claims — before assuming a capability works today, verify whether it has landed in `main` (branch alignment tracked in #181). Code, tests, real provider/device verification, and reproducible artifacts take precedence over written claims.

> **Documentation languages**: Core entry points and reference documents default to **English** at canonical paths, with translations in Simplified Chinese, Traditional Chinese, Japanese, French, and Spanish under `docs/i18n/`. Specialized deep-dive topic docs in `docs/` are currently written in Simplified Chinese.

## Read these four first

| Document | Single responsibility |
|---|---|
| [project-progress.md](project-progress.md) | Implemented, partial, and unclosed capabilities, plus production blockers |
| [architecture-overview.md](architecture-overview.md) | System components, module responsibilities, and key data flows |
| [agent.md](agent.md) | WAVE Agent, Skills, MCP, approvals, security, and Executor boundaries |
| [development-and-ci.md](development-and-ci.md) | Local development, testing, CI, and deployment entry points |

New contributors should also read [getting-started.md](getting-started.md).

## Topic documentation

*(Currently authored in Simplified Chinese.)*

| Domain | Documents |
|---|---|
| Frontend & Backend | [frontend.md](frontend.md), [backend.md](backend.md), [ui.md](ui.md), [mobile-guide.md](mobile-guide.md) |
| Native Client | [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app) (HarmonyOS project and verification docs) |
| Training & Serving | [train-studio.md](train-studio.md), [model-serving.md](model-serving.md), [Six Cross-Disciplinary Demo Implementation Plans](cross-disciplinary-6-demo-plan.md) |
| Cloud & Integrations | [cloud-compute-integration.md](cloud-compute-integration.md), [modelarts-live-operations.md](modelarts-live-operations.md), [backend-b-cloud.md](backend-b-cloud.md), [integrations.md](integrations.md) |
| Configuration & Network | [configuration.md](configuration.md), [storage-file-structure.md](storage-file-structure.md), [deploy-network.md](deploy-network.md), [cloudflare-tunnel-demo.md](cloudflare-tunnel-demo.md), [production-readiness.md](production-readiness.md) |
| Huawei Cloud Web Deployment | [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md) |
| AppGallery Review Backend | [release/production-backend-readiness.md](release/production-backend-readiness.md), [release/account-deletion-operations.md](release/account-deletion-operations.md) |
| CCE / SWR Test Env Handoff | [cce-swr-deploy-guide.md](cce-swr-deploy-guide.md) |
| Other Product Features | [marketplace-community.md](marketplace-community.md), [tenant-tiers.md](tenant-tiers.md) |
| Project Archive | [project-description.md](project-description.md) (full project description), [built-from-scratch.md](built-from-scratch.md) (build-from-scratch log & rebuild handbook) |
| Engineering Evidence | [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md), [workflows-block-source-index.md](workflows-block-source-index.md), [members.md](members.md) |

## Status definitions

| Status | Criterion |
|---|---|
| Implemented | User entry point and real execution chain exist, backed by tests, real requests, or artifact evidence |
| Partial | Control plane or partial path works, but simulation, configuration, reliability, or verification gaps remain |
| Not closed | Design/placeholder only, or critical execution, security, or persistence links are unusable |

A page existing, an API existing, a simulated success, a single POC, a real closed loop, and production readiness must each be judged separately.

## Public docs vs. internal materials

**To be clear: this repository is being published openly, so "internal materials" means "written for the team itself and not curated for external readers", NOT "confidential".**
Anything unsuitable for public disclosure must be **deleted** before publication rather than merely tagged "internal" — labels do not provide security.

| Layer | Criterion | Representative documents |
|---|---|---|
| **Public** (project facade) | External readers can understand, run, and contribute using these docs | [getting-started.md](getting-started.md), [project-progress.md](project-progress.md), [architecture-overview.md](architecture-overview.md), [agent.md](agent.md), [development-and-ci.md](development-and-ci.md), [project-description.md](project-description.md), [built-from-scratch.md](built-from-scratch.md), [members.md](members.md) (real names removed) |
| **Topic** (technical details, also public-readable) | Deep dive on a single topic without internal team context | frontend / backend / ui / mobile-guide / train-studio / model-serving / integrations / configuration / deploy-network / storage-file-structure / tenant-tiers / marketplace-community / workflows-block-source-index / ascend-310-vision-8-models |
| **Internal** (must be reviewed case-by-case before release) | Team process logs, live ops status, dated plans or reports that expose internal context or stale conclusions if published as-is | `docs/internal/reports/*` (refactoring phase reports PDF/TeX, moved from `docs/reports/` on 2026-09-30), [demo1-platform-fixes.md](demo1-platform-fixes.md), [cross-disciplinary-6-demo-plan.md](cross-disciplinary-6-demo-plan.md), [cloudflare-tunnel-demo.md](cloudflare-tunnel-demo.md), [modelarts-live-operations.md](modelarts-live-operations.md), [cce-swr-deploy-guide.md](cce-swr-deploy-guide.md), AppGallery review & account-deletion ops under [release/](release/), [production-readiness.md](production-readiness.md) (including production topology & unclosed items) |

Rules and action items:

1. Any new **internal materials** must go under `docs/internal/`, and files inside `docs/internal/` must not be referenced by public docs.
2. Each internal document's retention is decided case by case: curate and move out if suitable for public docs, otherwise delete (Git history serves as the archive; see Maintenance Rule 5 below).
3. **Move executed on 2026-09-30 per decision**: `docs/reports/` (2 PDFs + 2 TeX refactoring reports) was moved as a whole into `docs/internal/reports/` and retained rather than deleted (decision tracked in issue #176). No links were broken — a full-repo check confirmed no doc linked to those files before moving.
4. Maintenance Rule 5 governs **new** delivery briefings and dated snapshots: do not add them to the active documentation tree. Existing historical reports follow rule 3 (placed in `docs/internal/`), with no new ones added.

## Maintenance rules

1. Project-level status belongs strictly in `project-progress.md`; topic docs must not make more optimistic claims.
2. Exact APIs follow FastAPI OpenAPI, router source code, and tests — do not duplicate full endpoint tables.
3. New features must always be verified across `frontend/src/App.tsx`, `backend/app/main.py`, the execution implementation, and tests.
4. Adapters, configuration previews, or fake providers do not prove real cloud capability.
5. Delivery briefings and dated snapshots are not kept in the active documentation tree; Git history is the archive.
6. For LaTeX, commit only intentionally retained `.tex`/`.pdf` files — never commit `.aux`, `.log`, or `.out`.

## Startup

```powershell
docker compose up --build
```

- Frontend: `http://127.0.0.1:5173`
- Health check: `http://127.0.0.1:5000/health`
